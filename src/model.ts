import { roomsOf } from './schedule.ts'
import { streets } from './roads.ts'
import points from './places.json' with { type: 'json' }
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
    [748, 712, '邯 郸 路', 17, -19],
    [1400, 218, '东 区', 28, -20],
    [189, 185, '北 区', 33, -18],
    [621, 1290, '南 区', 35, -16],
    [1091, 1090, '国 年 路', 16, 61]
] as const
export type Place = {
    name: string
    x: number
    y: number
    zone: string
    kind: string
    aliases?: string
    outline?: number[]
    approx?: boolean
    id?: string
    address?: string
}
export const campuses = [
    { id: 'handan', name: '邯郸校区', x: 870, y: 290, address: '邯郸路220号' },
    { id: 'jiangwan', name: '江湾校区', x: 880, y: 141, address: '淞沪路2005号' },
    { id: 'fenglin', name: '枫林校区', x: 697, y: 670, address: '医学院路138号' },
    { id: 'zhangjiang', name: '张江校区', x: 1178, y: 693, address: '张衡路825号' }
].map((p) => ({ ...p, kind: '校区', zone: '上海' }))
const important = [
    '光华楼',
    '第三教学楼',
    '理科图书馆',
    '逸夫楼',
    '第二教学楼',
    '第四教学楼',
    '第一教学楼',
    '第五教学楼',
    '第六教学楼',
    '旦苑',
    '校医院',
    '复旦大学站',
    '正大体育馆',
    '北区食堂',
    '南区食堂',
    '新闻学院教学楼',
    '本部正门',
    '相辉堂',
    '文科图书馆',
    '化学楼',
    '老校门',
    '北区体育馆',
    '光华楼前草坪',
    '南区正门',
    '学生活动中心',
    '东区艺术馆',
    '本部东门',
    '北区南门',
    '文科楼',
    '燕园',
    '南区游泳馆'
]
export const priority = (p: Place) =>
    p.id
        ? 0
        : important.includes(p.name)
          ? important.indexOf(p.name)
          : p.kind === '宿舍' || /号楼$/.test(p.name)
            ? 100
            : 50
export const locations: Place[] = points.slice().sort((a, b) => priority(a) - priority(b))
export const allPlaces: Place[] = [...campuses, ...locations, ...streets]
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
    keys: [p.name, ...(p.aliases?.split(' ') ?? []), p.address ?? ''].filter(Boolean).map(normal)
}))
const matchers = keywords
    .filter(({ p }) => !p.id && p.kind !== '校内道路')
    .flatMap(({ p, keys }) => keys.map((k) => ({ k, p })))
    .sort((a, b) => b.k.length - a.k.length)
export function building(value: string) {
    if (/张江|江湾|枫林/.test(value)) return
    const place = normal(value).replace(/^邯郸(校区)?/, '')
    const standard = place.match(/^h([1-6])\d{3,4}(?=$|[^0-9])/i)
    if (standard) return byName.get('第' + '一二三四五六'[Number(standard[1]) - 1] + '教学楼')
    if (/^h[gd][xdfz]\d{2,}/i.test(place)) return byName.get('光华楼')
    return matchers.find(({ k }) => !/^h\d$/.test(k) && place.includes(k))?.p
}
export function findPlaces(query: string, kind = '全部') {
    let q = normal(query)
    const known = building(q)
    if (known && (/\d{2,}$/.test(q) || /^h[1-6]\d{3}/.test(q)) && !q.includes('区')) q = normal(known.name)
    return keywords
        .filter(({ p }) => kind === '全部' || p.kind === kind)
        .map(({ p, keys }) => {
            const score = !q
                ? 1
                : keys.includes(q)
                  ? 0
                  : keys.some((s) => s.startsWith(q))
                    ? 1
                    : keys.some((s) => s.includes(q))
                      ? 2
                      : normal(p.zone + p.kind + p.name).includes(q)
                        ? 3
                        : 9
            return { p, score }
        })
        .filter((e) => e.score < 9)
        .sort(
            (a, b) =>
                a.score - b.score ||
                priority(a.p) - priority(b.p) ||
                a.p.name.localeCompare(b.p.name, 'zh-CN', { numeric: true })
        )
        .map((e) => e.p)
}
export function campusOf(location: string) {
    return (
        campuses.find((c) => location.includes(c.name.slice(0, 2)))?.id ??
        (building(location) ? 'handan' : null)
    )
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
    return links.find((link) => link.route === key)?.route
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
