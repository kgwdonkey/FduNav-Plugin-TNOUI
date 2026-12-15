import offline from './shuttle-autumn.json' with { type: 'json' }
import { siteTitles, siteIds, type Site } from './atlas.ts'
import { stops, type Stop } from './stops.ts'

export const schedulePage = 'https://www.xyfw.fudan.edu.cn/14/bf/c39309a464063/page.htm'
export const noticePage = 'https://www.xyfw.fudan.edu.cn/16531/list.htm'
export type ServiceDay = 'weekday' | 'weekend'
export type Choice = 'today' | 'tomorrow' | ServiceDay
export type Timetable = Record<ServiceDay, Record<string, string>>
export const bundled: Timetable = offline
export const dayNames = { today: '今天', tomorrow: '明天', weekday: '工作日', weekend: '双休日' }
export type Clock = { date: string; minute: number }
export function shanghai(now: Date): Clock {
    const local = new Date(now.getTime() + 8 * 3600_000)
    return {
        date: local.toISOString().slice(0, 10),
        minute: local.getUTCHours() * 60 + local.getUTCMinutes()
    }
}
export function asMinute(t: string) {
    return Number(t.slice(0, 2)) * 60 + Number(t.slice(-2))
}
export function dayFor(clock: Clock, choice: Choice) {
    const manual = choice === 'weekday' || choice === 'weekend'
    const date = new Date(clock.date + 'T00:00:00Z')
    if (choice === 'tomorrow') date.setUTCDate(date.getUTCDate() + 1)
    const iso = date.toISOString().slice(0, 10)
    const kind: ServiceDay = manual
        ? choice
        : iso === '2026-09-20'
          ? 'weekday'
          : [6, 0].includes(date.getUTCDay())
            ? 'weekend'
            : 'weekday'
    const special =
        (iso >= '2026-09-25' && iso <= '2026-09-27') ||
        (iso >= '2026-10-01' && iso <= '2026-10-07') ||
        iso === '2026-10-10' ||
        (iso >= '2027-01-01' && iso <= '2027-01-03')
    const warning = manual
        ? ''
        : iso < '2026-09-19' || iso > '2027-01-09'
          ? '日期超出本版校历范围，请核对最新校方公告。'
          : special
            ? '假期或调休日，请以校方专项通知为准。'
            : ''
    return { kind, iso, warning, manual }
}
export function trips(table: Timetable, clock: Clock, choice: Choice, from: Site, to: Site) {
    const day = dayFor(clock, choice)
    const route = table[day.kind][from + '-' + to]
    const suspended = !day.manual && day.iso === '2026-11-21' && (from === 'handan' || to === 'handan')
    const times =
        day.warning || !route ? [] : route.split(' ').filter((t) => !suspended || asMinute(t) >= 720)
    const next = day.manual
        ? undefined
        : times.find((t) => choice === 'tomorrow' || asMinute(t) >= clock.minute)
    const wait = next && choice === 'today' ? asMinute(next) - clock.minute : null
    return { ...day, times, next, wait, suspended }
}
export function nextAt(stop: Stop, table: Timetable, clock: Clock, choice: Choice = 'today') {
    const choices = stop.destinations.map((to) => ({ to, ...trips(table, clock, choice, stop.site, to) }))
    return choices
        .sort((a, b) => (a.next ?? a.times[0] ?? '99').localeCompare(b.next ?? b.times[0] ?? '99') || 0)
        .sort((a, b) => Number(!!b.next) - Number(!!a.next))[0]
}
export function nearestDeparture(site: Site, table: Timetable, clock: Clock) {
    return stops
        .filter((s) => s.site === site)
        .map((stop) => ({ stop, next: nextAt(stop, table, clock).next }))
        .sort((a, b) => (a.next ?? '99').localeCompare(b.next ?? '99'))[0].stop
}
export function stopStatus(s: Stop, table: Timetable, clock: Clock) {
    const item = nextAt(s, table, clock)
    if (item.warning) return '查公告'
    if (item.next) return siteTitles[item.to] + ' ' + item.next
    return item.times.length ? '今日已收班' : '今日无班次'
}
export function parseSourceLink(html: string) {
    if (html.length > 500000) throw Error('页面格式变更')
    const urls = [...html.matchAll(/\bpdfsrc\s*=\s*["'](\/_upload\/article\/files\/[a-f\d/-]+\.pdf)["']/gi)]
    if (urls.length !== 1 || !html.includes('校车时刻表')) throw Error('未找到校车时刻表')
    return new URL(urls[0][1], schedulePage).href
}
export type PdfItem = { str: string; transform: number[] }
export function parsePages(pages: PdfItem[][]): Timetable {
    // The arrow is the direction, each outer column is an independent departure.
    // Only accept this term's full layout. Never replace a valid list with a partial one.
    const table: Timetable = { weekday: {}, weekend: {} }
    const lookup = (name: string) => siteIds.find((id) => siteTitles[id] === name)
    let a: Site | undefined,
        b: Site | undefined,
        mode: ServiceDay = 'weekday',
        num = 0,
        verified = false,
        title = false
    const fail = (): never => {
        throw Error('班表内容不完整或版式变更')
    }
    for (const page of pages) {
        const rows = new Map<number, PdfItem[]>()
        for (const piece of page) {
            if (!piece.str.trim()) continue
            const top = Math.round(piece.transform[5])
            const y = [top, top - 1, top + 1].find((t) => rows.has(t)) ?? top
            const row = rows.get(y) ?? []
            row.push(piece)
            rows.set(y, row)
        }
        for (const [, items] of [...rows].sort(([y], [z]) => z - y)) {
            const text = items
                .sort((x, y) => x.transform[4] - y.transform[4])
                .map((v) => v.str)
                .join('')
                .normalize('NFKC')
                .replace(/\s/g, '')
            if (/^2026年秋季学期校车运行时刻表$/.test(text)) {
                title = true
                continue
            }
            const h = text.match(
                /^(\d+)[.、](邯郸|枫林|江湾|张江)[—–-]+(邯郸|枫林|江湾|张江)\((工作日|双休日)\)$/
            )
            if (h) {
                if (!title || +h[1] !== ++num || (num > 1 && !verified)) fail()
                a = lookup(h[2])
                b = lookup(h[3])
                mode = h[4] === '工作日' ? 'weekday' : 'weekend'
                verified = false
                if (!a || !b || a === b || table[mode][a + '-' + b]) fail()
                continue
            }
            if (!a || !b) {
                if (text !== '附件:') fail()
                continue
            }
            if (text === siteTitles[a] + '线路走向' + siteTitles[b]) {
                verified = true
                continue
            }
            if (!verified) fail()
            const trip = text.match(/^(\d{1,2}:\d{2})?(←)?[—–-]+(→)?(\d{1,2}:\d{2})?$/)
            if (!trip || !!trip[1] !== !!trip[3] || !!trip[4] !== !!trip[2] || (!trip[1] && !trip[4]))
                return fail()
            for (const [src, dst, raw] of [
                [a, b, trip[1]],
                [b, a, trip[4]]
            ]) {
                if (!raw) continue
                const t = raw.padStart(5, '0')
                if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) fail()
                const key = src + '-' + dst
                const list = table[mode][key]
                if (list && list.slice(-5) >= t) fail()
                table[mode][key] = list ? list + ' ' + t : t
            }
        }
    }
    if (num !== 10 || !verified) fail()
    for (const kind of ['weekday', 'weekend'] as const) {
        const expected = Object.keys(bundled[kind])
        if (Object.keys(table[kind]).length !== expected.length) fail()
        for (const key of expected) {
            const n = table[kind][key]?.split(' ').length,
                prev = bundled[kind][key].split(' ').length
            if (!n || n < Math.ceil(prev * 0.7) || n > prev * 2) fail()
        }
    }
    return table
}

export interface TripIntent {
    to: Site
    day: Choice
}
export function routeQuery(text: string) {
    const route = text
        .normalize('NFKC')
        .replace(/[\s·-]/g, '')
        .match(
            /^(?:校车|班车)?(邯郸|江湾|枫林|张江)(?:校区)?(?:去|到|至|往|→|—|>|赴)?(邯郸|江湾|枫林|张江)(?:校区)?(?:校车站?|班车|时刻表)?$/
        )
    if (!route) return
    const from = siteIds.find((id) => siteTitles[id] === route[1]),
        to = siteIds.find((id) => siteTitles[id] === route[2])
    if (from && to) return { from, to }
}
