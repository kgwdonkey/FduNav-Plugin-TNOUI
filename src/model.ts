import { routeQuery } from './shuttle.ts'
import { departureStop } from './stops.ts'
import { roomsOf } from './schedule.ts'
import { maps, siteIds, siteTitles, type Site, type Place } from './atlas.ts'
export type { Place } from './atlas.ts'
import type { CalendarOccurrence } from '@host/shared/calendar'
import type { PluginPageLink } from '@host/shared/plugins'
import type { Todo } from '@host/shared/todos'

export const districts = [
    [204, 238, '嘉 定 区', 36, 10],
    [553, 146, '宝 山 区', 38, -19],
    [515, 431, '普 陀 区', 29, 20],
    [495, 617, '长 宁 区', 26, -15],
    [696, 385, '静 安 区', 24, 66],
    [795, 355, '虹 口 区', 21, 60],
    [977, 351, '杨 浦 区', 31, -25],
    [809, 597, '黄 浦 区', 22, 60],
    [650, 748, '徐 汇 区', 25, -33],
    [470, 771, '闵 行 区', 29, 9],
    [1165, 512, '浦 东 新 区', 43, -17],
    [1070, 268, '黄 浦 江', 14, 70],
    [1069, 740, '张江高科', 13, 0]
] as const
export const grounds = [
    [782, 181, '邯 郸 校 区', 34, -18],
    [1400, 218, '东 区', 28, -20],
    [189, 185, '北 区', 33, -18],
    [621, 1290, '南 区', 35, -16]
] as const
export const campuses: Place[] = (
    [
        { id: 'handan', name: '邯郸校区', x: 870, y: 290, address: '邯郸路220号' },
        { id: 'jiangwan', name: '江湾校区', x: 880, y: 141, address: '淞沪路2005号' },
        { id: 'fenglin', name: '枫林校区', x: 697, y: 670, address: '医学院路138号' },
        { id: 'zhangjiang', name: '张江校区', x: 1178, y: 693, address: '张衡路825号' }
    ] as const
).map((p) => ({ ...p, kind: '校区', zone: '上海' }))
export function priority(p: Place) {
    if (p.id) return 0
    const rank = maps[p.site ?? 'handan'].major.indexOf(p.name)
    return rank >= 0 ? rank : p.kind === '宿舍' || /号楼$/.test(p.name) ? 100 : 50
}
export const locations: Place[] = maps.handan.places
export const allPlaces: Place[] = [
    ...campuses,
    ...siteIds.flatMap((id) => [...maps[id].places, ...maps[id].streets])
]
export const byName = new Map(allPlaces.map((p) => [p.name, p]))
const normal = (s: string) =>
    s
        .normalize('NFKC')
        .toLowerCase()
        .replace(/\s|[·\-（）()]/g, '')
        .replace(/(\d+)#/, '$1号楼')
        .replace(/([南北东])区(?:学生)?(?:公寓|宿舍)/, '$1区')
const keywords = allPlaces.map((p) => ({
    p,
    keys: [
        p.name,
        p.label ?? '',
        ...(p.aliases?.split(' ') ?? []),
        p.address ?? '',
        ...(p.gate ? ['校门', '入口'] : [])
    ]
        .filter(Boolean)
        .map(normal)
}))
const matchers = keywords
    .filter(({ p }) => !p.id && !p.kind.endsWith('道路') && p.kind !== '校车站' && !p.gate)
    .flatMap(({ p, keys }) =>
        keys
            .filter(
                (k) =>
                    k.length >= 2 &&
                    ![
                        '图书馆',
                        '食堂',
                        '办公楼',
                        '教学楼',
                        '自习室',
                        '篮球场',
                        '宿舍',
                        '学生宿舍',
                        '餐厅',
                        '大门',
                        '校车站'
                    ].includes(k)
            )
            .map((k) => ({ p, k }))
    )
    .sort((a, b) => b.k.length - a.k.length)
const abbreviations: Record<string, [Site, string]> = {
    h1: ['handan', '第一教学楼'],
    h2: ['handan', '第二教学楼'],
    h3: ['handan', '第三教学楼'],
    h4: ['handan', '第四教学楼'],
    h5: ['handan', '第五教学楼'],
    h6: ['handan', '第六教学楼'],
    hgd: ['handan', '光华楼'],
    hgx: ['handan', '光华楼'],
    hgdz: ['handan', '光华楼东主楼'],
    hgxz: ['handan', '光华楼西主楼'],
    hgdf: ['handan', '光华楼东辅楼'],
    hgxf: ['handan', '光华楼西辅楼'],
    ja: ['jiangwan', '江湾A教学楼'],
    jb: ['jiangwan', '江湾智华楼'],
    f1: ['fenglin', '枫林第一教学楼'],
    f2: ['fenglin', '枫林第二教学楼'],
    z2: ['zhangjiang', '张江第二教学楼']
}
function explicitSite(q: string) {
    return siteIds.find((id) => q.includes(siteTitles[id]))
}
export function building(value: string) {
    const q = normal(value)
    if (!q) return
    const named = explicitSite(q)
    const local = named ? q.replace(siteTitles[named], '').replace(/^校区/, '') : q
    const room = local.match(/^(h[g][dx][zf]?|h[1-6]|j[ab]|f[12]|z2)\d{2,5}(?!\d)/i)
    const code = room && abbreviations[room[1]]
    if (code) return !named || named === code[0] ? byName.get(code[1]) : undefined
    if (/^[hjfz][a-z0-9]{1,5}\d/i.test(local)) return
    const exact = byName.get(value)
    if (exact && !exact.id && !exact.kind.endsWith('道路')) return exact
    const withoutRoom = normal(value).replace(/\d+室?$/, '')
    if (!named && withoutRoom.startsWith('光华楼') && byName.has(withoutRoom)) return byName.get(withoutRoom)
    if (named)
        return matchers.find(
            ({ k, p }) =>
                p.site === named &&
                (q.includes(k) || local.includes(k) || normal(p.name) === siteTitles[named] + local)
        )?.p
    // Keep unqualified traditional shorthand scoped to Handan. Unique,
    // campus-specific names (e.g. 康泉图书馆) work without a prefix too.
    const handan = matchers.find(
        ({ k, p }) => p.site === 'handan' && !/^[a-z]{1,3}\d?$/.test(k) && q.includes(k)
    )
    const other = matchers.find(
        ({ k, p }) => p.site !== 'handan' && k.length >= 3 && !/^\d+号楼$/.test(k) && q.includes(k)
    )
    return other && (!handan || other.k.length > handan.k.length) ? other.p : handan?.p
}
export function findPlaces(query: string, kind = '全部', filter?: Site, prefer?: Site) {
    const q = normal(query)
    if (kind === '全部' || kind === '校车站') {
        const route = routeQuery(q)
        if (route) {
            const stop = departureStop(route.from, route.to)
            return stop ? [byName.get(stop.name)!] : []
        }
    }
    const named = explicitSite(q)
    const site = named ?? filter
    const stem = named ? q.replace(siteTitles[named], '').replace(/^校区/, '') : q
    const gateQuery = ['校门', '入口门', '各校门'].includes(stem)
    const roadsQuery = ['道路', '路名', '校园道路'].includes(stem)
    const known = q ? building(q) : undefined
    const fav = named ?? filter ?? prefer
    const matches = (s: string) =>
        s === q || (!!named && !!stem && (s === stem || s === siteTitles[named] + stem))
    return keywords
        .filter(
            ({ p }) =>
                (kind === '全部' ||
                    p.kind === kind ||
                    (kind === '校门' && p.gate) ||
                    (kind === '道路' && p.kind.endsWith('道路'))) &&
                (!gateQuery || p.gate) &&
                (!roadsQuery || p.kind.endsWith('道路')) &&
                (!site || p.site === site || p.id === site)
        )
        .map(({ p, keys }) => {
            const localAlias = fav && p.site === fav && keys.some((k) => k === q || k === siteTitles[fav] + q)
            const score =
                !q || gateQuery || roadsQuery
                    ? 2
                    : !stem && p.id === named
                      ? -4
                      : normal(p.name) === q
                        ? fav && p.site !== fav
                            ? -1
                            : -3
                        : localAlias
                          ? -2
                          : keys.some(matches) || known === p
                            ? 0
                            : keys.some((s) => s.startsWith(q) || (!!named && !!stem && s.startsWith(stem)))
                              ? 1
                              : keys.some((s) => s.includes(q) || (!!named && !!stem && s.includes(stem)))
                                ? 2
                                : normal(p.zone + p.kind + p.name).includes(q)
                                  ? 3
                                  : 9
            return { p, score }
        })
        .filter((item) => item.score < 9)
        .sort(
            (a, b) =>
                a.score - b.score ||
                Number(b.p.site === prefer) - Number(a.p.site === prefer) ||
                priority(a.p) - priority(b.p) ||
                a.p.name.localeCompare(b.p.name, 'zh-CN', { numeric: true })
        )
        .map((item) => item.p)
}
export function campusOf(location: string) {
    return explicitSite(location) ?? building(location)?.site ?? null
}
export function orderTodos(list: Todo[]) {
    return list
        .slice()
        .sort(
            (a, b) =>
                Number(a.completed) - Number(b.completed) ||
                (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
                a.dueTime.localeCompare(b.dueTime) ||
                a.title.localeCompare(b.title)
        )
}
export function deadline(t: Todo, today: string) {
    if (t.completed) return '已完成'
    if (!t.dueDate) return '无期限'
    return t.dueDate === today
        ? t.dueTime || '今天'
        : [t.dueDate.slice(5), t.dueTime].filter(Boolean).join(' ')
}
export function titleIcon(text: string): import('./Glyphs').Glyph {
    if (/实验报告|课程报告|考试|论文|测验|作业|提交|答辩/.test(text)) return 'exam'
    if (/实验|实训/.test(text)) return 'lab'
    if (/计算机|算法|程序|编程|软件|数据结构|人工智能|Python|coding/i.test(text)) return 'code'
    if (/化学|材料|有机/.test(text)) return 'chemistry'
    if (/生物|生命|医学|生态/.test(text)) return 'biology'
    if (/物理|力学|天文|量子|电磁|光学/.test(text)) return 'science'
    if (/高数|数学|代数|统计|分析|几何|概率|微积分/.test(text)) return 'math'
    if (/体育|体测|球|泳|跑步|健身|武术/.test(text)) return 'sport'
    if (/英语|英文|日语|法语|德语|外语|语言|口语/.test(text)) return 'language'
    if (/历史|史纲|考古|文化史/.test(text)) return 'history'
    if (/思政|政治|法律|马克思|安全教育|思想|社会主义|形势|道德/.test(text)) return 'civics'
    if (/艺术|音乐|绘画|美术|戏剧/.test(text)) return 'arts'
    if (/读|写作|文学|书|哲学/.test(text)) return 'literature'
    if (/讲座|讲堂|研讨课|演讲/.test(text)) return 'lecture'
    if (/会|讨论|小组|面谈/.test(text)) return 'meeting'
    if (/提醒|预约|截止|日程/.test(text)) return 'reminder'
    return 'course'
}
export function circledCourse(items: CalendarOccurrence[], minute: number) {
    return items.find((item) => !item.allDay && item.endMinute > minute) ?? items.find((i) => i.allDay)
}
export function pluginTarget(route: string, links: readonly PluginPageLink[], source?: string) {
    if (!route.startsWith('plugin.')) return
    const id = route.slice(7)
    const key = id.includes('/') ? route : source ? `plugin.${source}/${id}` : ''
    return links.find((link) => key === link.route || key.startsWith(link.route + '/') || key.startsWith(link.route + '?'))?.route
}
export type Layout = 'decisions' | 'overview' | 'campus' | 'week'
export const layoutItems: Record<Layout, string> = {
    decisions: '事件与决议',
    overview: '校园总览',
    campus: '校区地图',
    week: '教学周报'
}
export function asLayout(value: unknown): Layout {
    return typeof value === 'string' && Object.hasOwn(layoutItems, value) ? (value as Layout) : 'decisions'
}

export function destinations(location: string) {
    return [
        ...new Set(
            roomsOf(location)
                .map((v) => building(v) ?? campuses.find((c) => c.id === campusOf(v)))
                .filter((p) => !!p)
        )
    ]
}
