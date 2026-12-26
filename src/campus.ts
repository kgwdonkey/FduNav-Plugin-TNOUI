import type { LibraryCrowding } from '@host/shared/library'
export const portal = 'https://my.fudan.edu.cn/simple_list/stqk'
export const halls = ['旦苑', '南区食堂', '北区食堂']
type Occupancy = LibraryCrowding['items']
const rooms: Record<string, RegExp> = {
    理科图书馆: /理科(图书)?馆|理图/,
    文科图书馆: /文科(图书)?馆|文图/,
    邯郸校区: /理科(图书)?馆|文科(图书)?馆|理图|文图/,
    枫林校区: /医科(图书)?馆|枫林|康泉/,
    枫林康泉图书馆: /医科(图书)?馆|枫林|康泉/,
    张江图书馆: /张江/,
    江湾图书馆: /江湾/,
    江湾校区: /江湾/,
    张江校区: /张江/
}
export function libraryInfo(name: string, items: Occupancy) {
    if (!Object.hasOwn(rooms, name)) return null
    const rows = items.filter((x) => rooms[name].test(x.name))
    if (!rows.length && name === '邯郸校区') rows.push(...items.filter((x) => x.name.includes('邯郸')))
    const count =
        rows.length && rows.every((x) => x.count !== null)
            ? rows.reduce((s, x) => s + (x.count ?? 0), 0)
            : null
    return { rows, count }
}
export type MealRow = { name: string; hall: string; current: number; peak: number }
function hallName(s: string) {
    if (/咖啡|南苑|教工/.test(s)) return ''
    if (s.includes('旦苑')) return '旦苑'
    if (s.startsWith('北区')) return '北区食堂'
    if (s.startsWith('南区')) return '南区食堂'
    return ''
}
// Read plain scalar arrays only. The portal's scripts are never executed.
function scalarArray(raw: string): string[] | null {
    const parts = raw.slice(1, -1).trim().replace(/,\s*$/, '').split(',')
    if (!parts.length || parts.length > 200) return null
    const out: string[] = []
    for (const part of parts) {
        const token = part.trim().match(/^(?:(['"])([^'"<>]{0,100})\1|(\d{1,7}))$/)
        if (!token) return null
        out.push((token[2] ?? token[3]).replace(/\\n|\r?\n/g, ' · ').trim())
    }
    return out
}
export function readDining(html: string): MealRow[] {
    if (html.length > 2000000) throw Error('页面过大，请在校方页面查看。')
    if (/authserver\/login|统一身份认证登录|id=["']password["']/.test(html))
        throw Error('需要登录，请打开校方页面。')
    const out = new Map<string, MealRow>()
    for (const script of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
        const lists = [...script[1].matchAll(/\[[^\[\]]{1,14000}\]/g)].map(match => {
            const before = script[1].slice(Math.max(0, match.index - 72), match.index)
            const key = /([a-zA-Z_]\w*)\s*[:=]\s*$/.exec(before)?.[1].toLowerCase() ?? ''
            return { key, values: scalarArray(match[0]) }
        })
        const numbers = (array: string[] | null | undefined) =>
            !!array?.length && array.every(value => /^\d{1,7}$/.test(value))
        for (let i = 0; i < lists.length; i++) {
            const names = lists[i].values
            if (!names?.some(hallName)) continue
            const candidates: typeof lists = []
            for (let j = i + 1; j < lists.length && numbers(lists[j].values); j++) candidates.push(lists[j])
            const named = (pattern: RegExp) => candidates.filter(item => pattern.test(item.key))
            const current = named(/^(?:cur|current)$/)
            const peak = named(/^(?:peak|peaks|max)$/)
            const explicit = current.length === 1 && peak.length === 1
            if (!explicit && (candidates.length !== 2 || current.length || peak.length ||
                candidates.some(item => /(?:ids?|code|index)$/.test(item.key)))) {
                throw Error('就餐数据列无法可靠辨认，请打开校方页面。')
            }
            const cur = (explicit ? current[0] : candidates[0]).values
            const peaks = (explicit ? peak[0] : candidates[1]).values
            if (!cur || !peaks || names.length !== cur.length || names.length !== peaks.length)
                throw Error('就餐数据列不完整，请打开校方页面。')
            names.forEach((name, j) => {
                const hall = hallName(name)
                if (!hall) return
                const previous = out.get(name)
                const current = Number(cur[j]), peak = Number(peaks[j])
                if (current > peak || (previous && (previous.current !== current || previous.peak !== peak)))
                    throw Error('就餐数据存在冲突，请打开校方页面。')
                out.set(name, { name, hall, current, peak })
            })
        }
    }
    if (!out.size)
        throw Error(
            /仅在|用餐时段|非就餐/.test(html)
                ? '当前不在校方数据开放时段。'
                : '未取得有效就餐数据，请在校方页面核对。'
        )
    return Array.from(out.values())
}
export function mealTime(minute: number) {
    if (minute >= 390 && minute < 570) return '早餐时段'
    if (minute >= 630 && minute < 810) return '午餐时段'
    if (minute >= 990 && minute < 1170) return '晚餐时段'
    return '常规餐期外'
}
