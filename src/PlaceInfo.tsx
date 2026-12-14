import { useState } from 'react'
import { halls, libraryInfo, portal, mealTime } from './campus'
import type { CampusData } from './data'
import { Icon } from './ui'
const clock = (t: string | number) =>
    new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
export function placeBadge(name: string, d: CampusData) {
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
export function PlaceInfo({ name, data: d }: { name: string; data: CampusData }) {
    const lib = libraryInfo(name, d.library)
    const [issue, error] = useState('')
    const meal = d.dining
    const rows = meal.rows.filter((r) => r.hall === name)
    const fresh = meal.stamp > 0 && Date.now() - meal.stamp < 300000
    return (
        <>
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
            {halls.includes(name) && (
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
                        <button
                            onClick={async () => {
                                error('')
                                const r = await window.plugins!.openLink(portal)
                                if (!r.ok) error('打开失败，请在复旦信息门户查看就餐指数。')
                            }}
                        >
                            打开校方就餐页面 ↗
                        </button>
                    </div>
                </div>
            )}
        </>
    )
}
