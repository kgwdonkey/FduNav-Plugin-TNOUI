import type { Place, Street } from './atlas'

export const groups = [
    [
        '建筑与生活',
        [
            ['academic', '教学与科研'],
            ['library', '图书馆'],
            ['student', '学生宿舍'],
            ['faculty', '教职工住宅'],
            ['culture', '文化场馆'],
            ['sports', '体育设施'],
            ['food', '食堂与餐饮'],
            ['service', '办事与生活'],
            ['shops', '咖啡与商店'],
            ['delivery', '快递与物流'],
            ['health', '医疗服务'],
            ['project', '建设项目']
        ]
    ],
    [
        '出行与地名',
        [
            ['gates', '校园门'],
            ['shuttle', '校车站'],
            ['transit', '公交与地铁'],
            ['parking', '停车与地道'],
            ['internal', '校内路名'],
            ['external', '周边路名'],
            ['nicknames', '道路俗称'],
            ['traces', '道路描线'],
            ['water', '水系与桥梁'],
            ['landscape', '绿地与广场'],
            ['zones', '区域大字'],
            ['campuses', '校区总图标记']
        ]
    ],
    [
        '实时信息与辅助',
        [
            ['agenda', '今日安排时间'],
            ['readings', '图书馆与就餐读数'],
            ['departures', '校车发车时间'],
            ['scale', '指北针与比例尺']
        ]
    ]
] as const
export type Layer = (typeof groups)[number][1][number][0]
export const keys: Layer[] = groups.flatMap(([, items]) => items.map(([k]) => k))
export const labelsByLayer = new Map<Layer, string>(
    groups.flatMap(([, items]) => items.map(([key, title]) => [key, title] as [Layer, string]))
)
export type Layers = { flags: Record<Layer, boolean>; individual: Record<string, boolean> }
export const defaults = (): Layers => ({
    flags: Object.fromEntries(keys.map((k) => [k, true])) as Record<Layer, boolean>,
    individual: {}
})
export function readLayers(value: unknown, known: Map<string, Place>): Layers {
    const next = defaults()
    if (!value || typeof value !== 'object') return next
    const v = value as Partial<Layers>
    for (const k of keys) if (v.flags?.[k] === false) next.flags[k] = false
    if (v.individual && typeof v.individual === 'object')
        for (const [n, on] of Object.entries(v.individual))
            if (known.has(n) && typeof on === 'boolean') next.individual[n] = on
    return next
}
export function layerOf(p: Place): Layer {
    if (p.layer && keys.includes(p.layer)) return p.layer
    if (p.id) return 'campuses'
    if (p.gate) return 'gates'
    if (p.kind === '校车站') return 'shuttle'
    if (p.kind === '周边道路') return 'external'
    if (p.kind === '校内道路') return 'internal'
    const text = p.name
    if (
        /^(?:[一二三四五六七八九十]+舍|国定路教师公寓|国福路教师公寓)$|教师公寓|教工宿舍|教职工宿舍/.test(
            text
        )
    )
        return 'faculty'
    if (/在建|二期地块|筹建|施工|规划地块/.test(text)) return 'project'
    if (p.kind === '宿舍') return 'student'
    if (/停车|车库|地道|地下通道/.test(text)) return 'parking'
    if (p.kind === '出入口' || /公交|地铁|经停点/.test(text)) return 'transit'
    if (/图书馆|江湾馆/.test(text) && !text.includes('庭院')) return 'library'
    if (/咖啡|便利店|面包房|书局|书店|商店|超市/.test(text)) return 'shops'
    if (/餐厅|餐车|食堂|旦苑/.test(text) && !text.endsWith('池')) return 'food'
    if (/快递|驿站|邮局|快件/.test(text)) return 'delivery'
    if (/校医院|医疗点|保健站|门诊部/.test(text)) return 'health'
    if (/球场|体育馆|运动场|体育活动中心|田径|操场|看台|游泳|健身|射击馆|跑道|水上码头/.test(text))
        return 'sports'
    if (p.kind === '运动园景') return /湖$|河$|池$|桥$|水池|荷花池|水榭/.test(text) ? 'water' : 'landscape'
    if (p.kind === '场馆文化') return 'culture'
    return p.kind === '教学科研' ? 'academic' : 'service'
}
export function labelOn(p: Place, config: Layers) {
    return config.individual[p.name] ?? config.flags[layerOf(p)]
}
export function toggleLayer(config: Layers, key: Layer, known: Map<string, Place>) {
    const individual = { ...config.individual }
    for (const name of Object.keys(individual)) {
        const place = known.get(name)
        if (!place || layerOf(place) === key) delete individual[name]
    }
    return { flags: { ...config.flags, [key]: !config.flags[key] }, individual }
}
export function togglePoint(config: Layers, p: Place) {
    const individual = { ...config.individual }
    if (Object.hasOwn(individual, p.name)) delete individual[p.name]
    else individual[p.name] = !config.flags[layerOf(p)]
    return { flags: config.flags, individual }
}
export function layerPreset(key: 'all' | 'study' | 'travel' | 'minimal' | 'none') {
    const config = defaults()
    if (key === 'all') return config
    const keep: Layer[] =
        key === 'study'
            ? [
                  'academic',
                  'library',
                  'shuttle',
                  'agenda',
                  'readings',
                  'departures',
                  'internal',
                  'scale',
                  'campuses'
              ]
            : key === 'travel'
              ? [
                    'gates',
                    'transit',
                    'shuttle',
                    'parking',
                    'external',
                    'internal',
                    'traces',
                    'nicknames',
                    'departures',
                    'scale',
                    'campuses'
                ]
              : key === 'none'
                ? []
                : ['campuses', 'scale']
    keys.forEach((k) => (config.flags[k] = keep.includes(k)))
    return config
}
export function roadTitle(road: Street, showNickname: boolean) {
    const nickname =
        road.nickname ?? (road.name === '本部北区通道' ? '本北高速' : road.name === '政肃路' ? '小吃街' : '')
    const name = road.name === '本部北区通道' ? road.name : road.label || road.name
    return showNickname && nickname
        ? road.name === '本部北区通道'
            ? nickname
            : name + ' · ' + nickname
        : name
}
