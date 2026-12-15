import type { Place, Site } from './atlas.ts'

export type Stop = Place & { site: Site; destinations: Site[]; short: string; label: string; address: string }
function stop(
    site: Site,
    name: string,
    label: string,
    short: string,
    zone: string,
    x: number,
    y: number,
    address: string,
    destinations: Site[],
    keys: string
): Stop {
    return {
        site,
        name,
        label,
        short,
        zone,
        x,
        y,
        address,
        destinations,
        kind: '校车站',
        approx: true,
        aliases: '校车 校车站 班车 校巴 上车点 校车时刻表 乘车点 ' + keys
    }
}
// The service guide names landmarks and sides of buildings, not GPS positions.
export const stops: Stop[] = [
    stop(
        'handan',
        '邯郸理图校车站',
        '理图校车',
        '理图',
        '本部',
        778,
        578,
        '日月西路，理科图书馆旁',
        ['jiangwan', 'zhangjiang'],
        '理图站 理科图书馆校车站 日月西路校车站 日月西路站'
    ),
    stop(
        'handan',
        '邯郸老化学楼校车站',
        '老化学校车',
        '老化学楼',
        '本部',
        739,
        463,
        '老化学楼东侧',
        ['fenglin'],
        '老化学楼站 化学楼校车站 老化学楼东侧站'
    ),
    stop(
        'jiangwan',
        '江湾教学楼校车站',
        '宣传栏校车',
        '宣传栏',
        '教学中心',
        613,
        487,
        '教学楼附近，校内宣传栏旁',
        ['handan', 'fenglin', 'zhangjiang'],
        '教学楼班车 宣传栏校车站 宣传栏站 校车乘车点'
    ),
    stop(
        'fenglin',
        '枫林西8号楼东南校车站',
        '东南校车',
        '西8东南',
        '西苑',
        329,
        324,
        '西苑8号楼东南侧，同生西路旁',
        ['handan'],
        '西苑8号楼东南侧 西八东南 西8东南 8号楼校车站'
    ),
    stop(
        'fenglin',
        '枫林西8号楼西南校车站',
        '西南校车',
        '西8西南',
        '西苑',
        245,
        356,
        '西苑8号楼西南侧，同生西路旁',
        ['zhangjiang', 'jiangwan'],
        '西苑8号楼西南侧 西八西南 西8西南 8号楼校车站'
    ),
    stop(
        'zhangjiang',
        '张江一期校车站',
        '一期校车',
        '一期',
        '一期创新区',
        893,
        310,
        '一期，微电子楼南侧',
        ['handan', 'jiangwan'],
        '张江班车站 一期站 微电子楼校车站 微电子楼南侧'
    ),
    stop(
        'zhangjiang',
        '张江二期校车站',
        '二期校车',
        '二期',
        '二期东区',
        906,
        562,
        '二期，化学南楼南侧',
        ['fenglin'],
        '张江药学院校车站 二期站 化学南楼校车站 化学南楼南侧'
    )
]
export const stopByName = new Map(stops.map((s) => [s.name, s]))
export function departureStop(from: Site, to: Site) {
    return stops.find((s) => s.site === from && s.destinations.includes(to))
}
export function withStops(site: Site, points: Place[]): Place[] {
    const base = points
        .filter((p) => !stopByName.has(p.name))
        .map((p) =>
            p.name === '江湾五号门经停点'
                ? {
                      ...p,
                      label: '五号门经停点',
                      address: '历史经停点，常规发车请到教学楼宣传栏。临时经停以校方通知为准。',
                      aliases: '五号门经停点 5号门停靠点'
                  }
                : p
        )
    return [...base, ...stops.filter((s) => s.site === site)]
}
