import { host } from './services'
import { stopByName } from './stops'
import { stopStatus } from './shuttle'
import { byName } from './model'
import { ShuttlePanel } from './ShuttlePanel'
import type { Nav } from './ui'
import { useState } from 'react'
import { halls, libraryInfo, portal, mealTime } from './campus'
import type { CampusData } from './data'
import { Icon } from './ui'
const clock = (t: string | number) =>
    new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
export function placeBadge(name: string, d: CampusData) {
    const stop = stopByName.get(name)
    if (stop) return { icon: 'calendar' as const, label: stopStatus(stop, d.shuttle.table, d.shuttle.clock) }
    const lib = libraryInfo(name, d.library)
    if (lib?.count != null)
        return { icon: 'book' as const, label: (name.endsWith('校区') ? '馆内 ' : '') + lib.count + ' 人' }
    if (halls.includes(name)) {
        const meal = d.dining,
            rows = meal.rows.filter((v) => v.hall === name)
        const fresh = Date.now() - meal.stamp < 300000 && rows.length > 0
        return {
            icon: 'cup' as const,
            label: fresh ? '刷卡 ' + rows.reduce((a, b) => a + b.current, 0) + ' 次' : mealTime(d.minute)
        }
    }
    return null
}
export function PlaceInfo({ name, data: d, nav }: { name: string; data: CampusData; nav: Nav }) {
    const stop = stopByName.get(name)
    const lib = libraryInfo(name, d.library)
    const [issue, error] = useState('')
    const meal = d.dining
    const rows = meal.rows.filter((r) => r.hall === name)
    const tracked = halls.includes(name)
    const diningPage = async () => {
        error('')
        const r = await host.plugins.openLink(portal).catch(() => null)
        if (!r?.ok) error('打开失败，请在复旦信息门户查看就餐指数。')
    }
    const point = byName.get(name)
    const related: Record<string, string[]> = {
        复旦源: [
            '相辉堂草坪',
            '校史馆',
            '科技成果馆',
            '艺术馆',
            '特藏档案馆',
            '奕住堂',
            '相伯堂',
            '简公堂',
            '景莱堂'
        ],
        玖园: ['陈望道旧居', '苏步青旧居', '谈家桢旧居', '九舍'],
        九舍: ['玖园'],
        南区正门: ['政肃路', '国权路', '南区大道'],
        南区松花江路门: ['松花江路'],
        政修路停车场南门: ['政修路'],
        国顺路门: ['邯郸路', '国顺路'],
        本部东门: ['国定路', '政通路'],
        江湾1号门: ['江湾韶华大道', '江湾校门公交站', '江湾图书馆'],
        江湾2号门: ['江湾国帆路站3号口', '江湾校区快递服务中心', '江湾经三路'],
        江湾3号门: ['江湾综合保障楼', '江湾医疗服务点', '江湾学德路'],
        江湾4号门: ['江湾第二食堂', '江湾新园区物业服务点', '江湾国帆路'],
        江湾5号门: ['江湾教学楼校车站', '江湾纬七路', '江湾国学路'],
        江湾6号门: ['江湾生活园区地道', '江湾光华餐厅', '江湾生活园区国权北路门'],
        江湾生活园区国权北路门: ['江湾生活园区地道', '江湾6号门', '江湾生活园区4号楼'],
        江湾生活园区国政路门: ['江湾国政路', '江湾生活园区快递中心', '江湾光华餐厅']
    }
    if (name === '政肃路')
        return (
            <div className="tn-building-info">南区门外常称“小吃街”。从国权路过南区正门，校内接南区大道。</div>
        )
    if (point?.gate || point?.members)
        return (
            <div className="tn-building-info">
                {point.gate ? (
                    <span>校门位置示意，开放时间及通行条件请以校方当日通知为准。</span>
                ) : (
                    <span>已标出 {point.members?.length} 处楼体轮廓，楼间通道留空。</span>
                )}
                {related[name] && (
                    <div>
                        {related[name].map((n) => (
                            <button key={n} onClick={() => nav.locate(n, true)}>
                                {byName.get(n)?.label || n}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        )
    if (stop)
        return (
            <ShuttlePanel
                key={name + '-' + (nav.trip?.to ?? '') + '-' + (nav.trip?.day ?? '')}
                stop={stop}
                data={d}
                nav={nav}
            />
        )
    if (name === '江湾五号门经停点')
        return (
            <div className="tn-info">
                <button onClick={() => nav.locate('江湾教学楼校车站', true)}>查看宣传栏校车班次</button>
            </div>
        )
    const links = point?.site === 'jiangwan' ? [...byName.values()].filter((p) => p.hostName === name) : []
    const fresh = meal.stamp > 0 && Date.now() - meal.stamp < 300000
    return (
        <>
            {point?.phase && <div className="tn-phase">{point.phase} · 位置示意，暂不作为开放设施</div>}
            {!!links.length && (
                <div className="tn-building-info">
                    <span>楼内地点</span>
                    <div>
                        {links.map((p) => (
                            <button key={p.name} onClick={() => nav.locate(p.name, true)}>
                                {p.label || p.name}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {point?.hostName && (
                <div className="tn-building-info">
                    <div>
                        <button onClick={() => nav.locate(point.hostName!, true)}>
                            查看{point.hostName}
                        </button>
                    </div>
                </div>
            )}
            {point?.shared && (
                <div className="tn-building-info">
                    <span>
                        {point.hostName
                            ? '选区显示所在建筑或组团 · ' + point.hostName
                            : '此处与其他地点共用建筑，选区显示整座楼体。'}
                    </span>
                </div>
            )}
            {lib && (
                <div className="tn-info">
                    <header>
                        <Icon name="book" />
                        图书馆在馆人数
                        <button onClick={d.refreshLibrary} disabled={d.libBusy}>
                            {d.libBusy ? '更新中…' : '刷新人数'}
                        </button>
                    </header>
                    {lib.rows.map((row) => (
                        <p key={row.id}>
                            <span>{row.name}</span>{' '}
                            <b>{row.count == null ? '暂无数据' : row.count + ' 人'}</b>
                        </p>
                    ))}
                    {!lib.rows.length && <small>暂无该馆独立统计</small>}
                    {d.libraryUpdated && <small>数据更新　{clock(d.libraryUpdated)}</small>}
                    {d.errors.library && <small className="tn-negative">更新失败，请稍后重试。</small>}
                </div>
            )}
            {!tracked && /(?:食堂|餐厅)$/.test(name) && (
                <div className="tn-info">
                    <header>
                        <Icon name="cup" />
                        就餐服务
                    </header>
                    <small>此处没有独立的刷卡统计，供应情况请查看校方页面。</small>
                    {issue && <small className="tn-negative">{issue}</small>}
                    <div className="tn-meal-actions">
                        <button onClick={diningPage}>打开校方就餐页面 ↗</button>
                    </div>
                </div>
            )}
            {tracked && (
                <div className="tn-info">
                    <header>
                        <Icon name="cup" />
                        就餐指数 <span>{mealTime(d.minute)}</span>
                    </header>
                    <small>常规供餐　06:30–09:30　10:30–13:30　16:30–19:30</small>
                    <small>校方按近 5 分钟刷卡次数统计，实际排队人数未知。</small>
                    {fresh &&
                        rows.map((row) => (
                            <div key={row.name} className="tn-meal">
                                <p>
                                    <span>{row.name}</span>
                                    <b>{row.current} 次</b>
                                </p>
                                {!!row.peak && (
                                    <>
                                        <progress value={Math.min(row.current, row.peak)} max={row.peak} />
                                        <small>
                                            学期峰值 {row.peak} 次　·　
                                            {Math.round((row.current / row.peak) * 100)}%
                                        </small>
                                    </>
                                )}
                            </div>
                        ))}
                    {fresh && !rows.length && <small>校方未返回该餐厅数据。</small>}
                    {meal.stamp > 0 && (
                        <small>{fresh ? '查询于 ' + clock(meal.stamp) : '数据已过期，请重新查询。'}</small>
                    )}
                    {meal.error && (
                        <small className="tn-negative" role="alert">
                            {meal.error}
                        </small>
                    )}
                    {issue && <small className="tn-negative">{issue}</small>}
                    <div className="tn-meal-actions">
                        {d.canReadMeals && (
                            <button disabled={meal.busy} onClick={() => void d.checkMeal()}>
                                {meal.busy ? '查询中…' : '查询就餐指数'}
                            </button>
                        )}
                        <button onClick={diningPage}>打开校方就餐页面 ↗</button>
                    </div>
                </div>
            )}
        </>
    )
}
