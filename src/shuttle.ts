import offline from './shuttle-autumn.json' with { type: 'json' }
import { siteTitles, siteIds, type Site } from './atlas.ts'
import { stops, type Stop } from './stops.ts'

export const term = {
    title: '2026年秋季学期校车运行时刻表',
    label: '2026 秋季',
    url: 'https://www.xyfw.fudan.edu.cn/14/bf/c39309a464063/page.htm',
    period: { start: '2026-09-19', end: '2027-01-09' },
    weekdays: ['2026-09-20'],
    holidays: [
        ['2026-09-25', '2026-09-27'], ['2026-10-01', '2026-10-07'],
        ['2026-10-10', '2026-10-10'], ['2027-01-01', '2027-01-03']
    ],
    handanMorningClosure: '2026-11-21'
}
export const schedulePage = term.url
export const noticePage = 'https://www.xyfw.fudan.edu.cn/16531/list.htm'
export type ServiceDay = 'weekday' | 'weekend'
export type Choice = 'today' | 'tomorrow' | ServiceDay
type Period = typeof term.period
export type Timetable = Record<ServiceDay, Record<string, string>> & { period: Period }
export const bundled: Timetable = { ...offline, period: term.period }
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
export function dayFor(clock: Clock, choice: Choice, period = term.period) {
    const manual = choice === 'weekday' || choice === 'weekend'
    const date = new Date(clock.date + 'T00:00:00Z')
    if (choice === 'tomorrow') date.setUTCDate(date.getUTCDate() + 1)
    const iso = date.toISOString().slice(0, 10)
    const kind: ServiceDay = manual
        ? choice
        : term.weekdays.includes(iso)
          ? 'weekday'
          : [6, 0].includes(date.getUTCDay())
            ? 'weekend'
            : 'weekday'
    const special = term.holidays.some(([start, end]) => iso >= start && iso <= end)
    const outside = iso < period.start || iso > period.end
    const warning = manual
        ? ''
        : outside
          ? `该日期不在班表有效期（${period.start} 至 ${period.end}）内，可查公告或按常规班表参考。`
          : special
            ? '假期或调休日，请以校方专项通知为准。'
            : ''
    return { kind, iso, warning, manual, outside }
}
export function trips(table: Timetable, clock: Clock, choice: Choice, from: Site, to: Site) {
    const day = dayFor(clock, choice, table.period)
    const route = table[day.kind][from + '-' + to]
    const suspended = !day.manual && day.iso === term.handanMorningClosure && (from === 'handan' || to === 'handan')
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
function dateLabel(year: string, month: string, day: string) {
    const iso = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0')
    const parsed = new Date(iso + 'T00:00:00Z')
    if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== iso) throw Error('班表生效日期无效')
    return iso
}

export function schedulePeriod(html: string): Period {
    const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/<[^>]*>/g, '').normalize('NFKC').replace(/(?:&nbsp;|\s)/gi, '')
    if (!text.includes(term.title)) return term.period
    const ranges = [...text.matchAll(/(?:执行日期|执行时间|有效期|运行日期|运行时间)(?:为)?[:]?自?(20\d\d)年(\d{1,2})月(\d{1,2})日(?:至|到|—|-)(20\d\d)年(\d{1,2})月(\d{1,2})日/g)]
    if (!ranges.length) return term.period
    if (ranges.length !== 1) throw Error('班表生效日期不明确')
    const [, y1, m1, d1, y2, m2, d2] = ranges[0]
    const start = dateLabel(y1, m1, d1), end = dateLabel(y2, m2, d2)
    if (start > end || start > term.period.end || end < term.period.start ||
        Date.parse(end) - Date.parse(start) > 183 * 86400000) throw Error('班表生效日期与学期不符')
    return { start, end }
}

export type PdfItem = { str: string; transform: number[] }
export function parsePages(pages: PdfItem[][], period = term.period): Timetable {
    // The arrow is the direction, each outer column is an independent departure.
    // Only accept this term's full layout. Never replace a valid list with a partial one.
    const table: Timetable = { weekday: {}, weekend: {}, period }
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
            if (text === term.title) {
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
