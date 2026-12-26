import { host } from './services'
import { useState } from 'react'
import { siteIds, siteTitles, type Site } from './atlas'
import { departureStop, type Stop } from './stops'
import { dayNames, asMinute, nextAt, trips, noticePage, schedulePage, term, type Choice } from './shuttle'
import type { BoardProps } from './ui'

export function BusIcon() {
    return (
        <svg
            className="tn-bus-icon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
            aria-hidden
        >
            <rect x="4" y="3" width="16" height="16" rx="3" />
            <path d="M4 7h16M4 13h16M12 7v6M7 19v2m10-2v2M2 8v3M22 8v3" />
            <path d="M7.5 16h1M15.5 16h1M10 5h4" />
        </svg>
    )
}
export function ShuttlePanel({ stop, data, nav }: { stop: Stop } & BoardProps) {
    const { table, clock, busy, error, refresh, stamp, canRefresh } = data.shuttle
    const [choice, setChoice] = useState<Choice>(nav.trip?.day ?? 'today')
    const [dest, setDest] = useState<Site>(() =>
        nav.trip && stop.destinations.includes(nav.trip.to)
            ? nav.trip.to
            : nextAt(stop, table, clock, choice).to
    )
    const [linkError, failed] = useState(false)
    const from = stop.site
    const route = trips(table, clock, choice, from, dest)
    const back = departureStop(dest, from)!
    const go = (to: Site) => {
        const next = departureStop(from, to)!
        if (next === stop) setDest(to)
        else nav.locate(next.name, true, { to, day: choice })
    }
    const link = async (url: string) => {
        try {
            failed(!(await host.plugins.openLink(url)).ok)
        } catch {
            failed(true)
        }
    }
    const summary = route.warning
        ? '待确认'
        : !route.times.length
          ? '无常规班次'
          : route.manual
            ? '首班'
            : route.next
              ? choice === 'today'
                  ? '下一班'
                  : '首班'
              : '已收班'
    const clockLabel = route.manual ? route.times[0] : route.next
    const note =
        route.wait === 0
            ? '本分钟计划发车'
            : route.wait !== null
              ? '约 ' + route.wait + ' 分钟后'
              : route.warning
                ? '核对公告'
                : route.times.length
                  ? '共 ' + route.times.length + ' 班'
                  : '请切换日期'
    return (
        <section className="tn-shuttle" aria-label="校车班次" data-stop={stop.name}>
            <div className="tn-bus-heading">
                <BusIcon />
                <strong>校车班次</strong>
                <span>从{siteTitles[from]}出发</span>
                <button
                    type="button"
                    title={'查看从' + siteTitles[dest] + '返回的班次'}
                    onClick={() => nav.locate(back.name, true, { to: from, day: choice })}
                >
                    ⇄ 返程
                </button>
            </div>
            <div className="tn-bus-routes" role="group" aria-label="目的校区">
                {siteIds
                    .filter((id) => id !== from)
                    .map((to) => {
                        const station = departureStop(from, to)!
                        return (
                            <button
                                key={to}
                                aria-label={'前往' + siteTitles[to] + '校区'}
                                aria-pressed={dest === to}
                                title={station.address}
                                onClick={() => go(to)}
                            >
                                <strong>往{siteTitles[to]}</strong>
                                <small>{station === stop ? '本站' : station.short + '站 ↗'}</small>
                            </button>
                        )
                    })}
            </div>
            <div className="tn-bus-days" role="group" aria-label="选取班表">
                {(Object.keys(dayNames) as Choice[]).map((c) => (
                    <button key={c} aria-pressed={choice === c} onClick={() => setChoice(c)}>
                        {dayNames[c]}
                    </button>
                ))}
            </div>
            <div className="tn-bus-next" aria-live="polite">
                <div>
                    <small>
                        {route.manual ? '常规班表' : route.iso.slice(5).replace('-', '月') + '日'}　
                        {!route.warning && dayNames[route.kind]}
                    </small>
                    <strong>{summary}</strong>
                </div>
                <time>{clockLabel ?? '—'}</time>
                <span>{note}</span>
            </div>
            {route.warning && <div className="tn-bus-warning">{route.warning}</div>}
            {route.manual && route.outside && <div className="tn-bus-warning">{term.label}常规班表，仅供参考。</div>}
            {route.suspended && <div className="tn-bus-warning">乐跑赛期间暂停 12 点前班次。</div>}
            {route.times.length > 0 && (
                <details
                    key={choice + dest}
                    className="tn-bus-list"
                    open={route.manual || route.times.length <= 10}
                >
                    <summary>
                        全部发车时间 <span>{route.times.length} 班</span>
                    </summary>
                    <div>
                        {route.times.map((t) => (
                            <time
                                key={t}
                                data-state={
                                    route.next === t
                                        ? 'next'
                                        : choice === 'today' && asMinute(t) < clock.minute
                                          ? 'past'
                                          : 'later'
                                }
                            >
                                {t}
                            </time>
                        ))}
                    </div>
                </details>
            )}
            <div className="tn-bus-source">
                <span>
                    {route.outside ? term.label + ' · 超出有效期' : stamp
                        ? '已核对 ' +
                          new Date(stamp).toLocaleTimeString('zh-CN', {
                              timeZone: 'Asia/Shanghai',
                              hour12: false,
                              hour: '2-digit',
                              minute: '2-digit'
                          })
                        : '内置 · ' + term.label}
                </span>
                {canRefresh && (
                    <button disabled={busy} onClick={() => void refresh()}>
                        {busy ? '更新中…' : '更新班表'}
                    </button>
                )}
                <button onClick={() => void link(schedulePage)}>总务处 ↗</button>
                <button onClick={() => void link(noticePage)}>公告 ↗</button>
            </div>
            {error && (
                <div className="tn-bus-warning" role="alert">
                    更新未成功，保留{stamp ? '上次核对的' : '内置'}班表。请查看校方公告。
                </div>
            )}
            {linkError && <div className="tn-bus-warning">未能打开校方页面。</div>}
            <small className="tn-bus-note">上海时间 · 计划班次，临时调整以校方公告为准。</small>
        </section>
    )
}
