import { GlyphIcon, tint } from './Glyphs'
import { libraryInfo } from './campus'
import { siteTitles } from './atlas'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PluginClient } from './sdk'
import type { IconName } from '@host/shared/plugins'
import type { SidebarItemKey } from '@host/shared/general-settings'
import { SummaryQueuePanel } from '@host/renderer/src/SummaryQueuePanel'
import { Brand, Icon, Key, type BoardProps, type Page } from './ui'
import { timeLabel } from '@host/shared/calendar'
import { when } from './data'
import { Badge } from './ui'
import { useCard } from './Card'
import { titleIcon } from './model'
export type NavLink = { id: SidebarItemKey; name: string; icon: IconName; provider?: string }
export function Topbar({
    data: d,
    nav,
    client,
    user,
    links,
    route,
    openManager,
    sidebarOpen,
    managerActive,
    slot,
    problem
}: BoardProps & {
    client: PluginClient
    user: string | null
    links: NavLink[]
    route: Page
    openManager: () => void
    managerActive: boolean
    sidebarOpen: boolean
    slot: boolean
    problem: (s: string) => void
}) {
    const bar = useRef<HTMLDivElement>(null)
    const strip = useRef<HTMLDivElement>(null)
    const [max, setMax] = useState(false)
    const win = client.window
    useEffect(() => {
        let live = true
        void win
            .isMaximized()
            .then((v) => {
                if (live) setMax(v)
            })
            .catch(() => {})
        const sub = win.onMaximizedChanged((v) => {
            if (live) setMax(v)
        })
        return () => {
            live = false
            void sub.then(
                (stop) => stop(),
                () => {}
            )
        }
    }, [win])
    useLayoutEffect(() => {
        const node = bar.current!
        const sync = () => {
            const { x, y, width, height } = node.getBoundingClientRect()
            void win
                .setDragRegions(
                    width > 0 && height > 0 ? [{ x: Math.max(0, x), y: Math.max(0, y), width, height }] : []
                )
                .catch(() => {})
        }
        const obs = new ResizeObserver(sync)
        obs.observe(node)
        obs.observe(node.parentElement!)
        window.addEventListener('resize', sync)
        sync()
        return () => {
            obs.disconnect()
            window.removeEventListener('resize', sync)
            void win.setDragRegions([]).catch(() => {})
        }
    }, [win, links.length, slot, user])
    useEffect(() => {
        strip.current
            ?.querySelector('[aria-current=page]')
            ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }, [route, links])
    const act = (cb: () => Promise<void>) => void cb().catch((e) => problem(String(e)))
    const card = useCard()
    const day = d.weather.find((c) => c.id === nav.site)?.days[0]
    const lib = libraryInfo(siteTitles[nav.site] + '校区', d.library)?.count
    const unread = d.notices.filter((i) => !i.read).length
    const digits: [IconName, string, string, Page][] = [
        ['calendar', d.today.slice(5).replace('-', '.'), '日历', 'calendar'],
        ['book', d.items.filter((x) => x.course).length + ' 门', '周课表', 'week'],
        ['todo', d.done + '/' + d.todos.length, '任务树', 'tree'],
        [
            'mail',
            d.mail?.configured ? String(d.mail.items.filter((m) => !m.read).length) : '—',
            '速览未读邮件',
            'mail'
        ],
        ['notices', d.errors.notices ? '—' : String(unread), '未读通知', 'notices'],
        ['card', card.value?.balance || '—', '校园卡', 'card'],
        ['user', lib == null ? '—' : lib + ' 人', siteTitles[nav.site] + '图书馆', 'area'],
        ['sun', day ? day.condition + ' ' + day.low + '~' + day.high + '°' : '—', '天气', 'area']
    ]
    return (
        <header className="tn-top">
            <button
                type="button"
                className="tn-mark"
                aria-label="校园总览"
                aria-expanded={route === 'profile'}
                data-hint="校园总览"
                onClick={() => (user ? nav.go('profile') : nav.toggle('settings'))}
                onContextMenu={(e) => {
                    e.preventDefault()
                    nav.toggle('apps')
                }}
            >
                <Brand />
            </button>
            <div className="tn-topline">
                <div className="tn-readouts">
                    <button aria-label="校园地图首页" title="返回地图" onClick={() => nav.go('dashboard')}>
                        FduNav
                    </button>
                    {user &&
                        digits.map(([icon, value, name, r]) => (
                            <button
                                title={name + ' · ' + value}
                                aria-label={name + ' · ' + value}
                                key={name}
                                onClick={() => nav.toggle(r)}
                            >
                                <Icon name={icon} />
                                <span>{value}</span>
                            </button>
                        ))}
                </div>
                <div className="tn-drag" ref={bar} aria-hidden="true" />
                <div className="tn-clock">
                    {timeLabel(d.minute)}
                    <span>　{d.today.replaceAll('-', '.')}</span>
                </div>
                <div className="tn-window">
                    <Key icon="minimize" title="最小化" act={() => act(win.minimize)} />
                    <Key
                        icon={max ? 'restore' : 'maximize'}
                        title={max ? '还原窗口' : '最大化'}
                        act={() => act(win.toggleMaximize)}
                    />
                    <Key icon="close" title="关闭窗口" act={() => act(win.close)} />
                </div>
            </div>
            <div className="tn-topline lower">
                <nav
                    ref={strip}
                    className="tn-nav"
                    aria-label="应用导航"
                    onWheel={(e) => {
                        if (e.deltaY && strip.current) strip.current.scrollLeft += e.deltaY
                    }}
                >
                    {links.map((l) => (
                        <button
                            className="tn-key"
                            type="button"
                            key={l.id}
                            aria-current={
                                route === l.id && (l.id !== 'dashboard' || sidebarOpen) ? 'page' : undefined
                            }
                            data-route={l.id}
                            data-hint={l.provider ? l.name + ' · ' + l.provider : l.name}
                            aria-label={l.name}
                            disabled={!user && !l.provider}
                            onClick={() => nav.toggle(l.id)}
                        >
                            <span className="tn-module-icon" style={{ color: tint(l.id) }}>
                                <GlyphIcon name={l.id} fallback={l.icon} />
                            </span>
                            {l.id === 'notices' && unread > 0 && <sup>{Math.min(99, unread)}</sup>}
                        </button>
                    ))}
                </nav>
                <div className="tn-fixed">
                    <Key
                        title="应用目录"
                        icon="menu"
                        act={() => nav.toggle('apps')}
                        active={route === 'apps'}
                    />
                    <Key title="插件管理" icon="puzzle" act={openManager} active={managerActive} />
                    <Key
                        title="设置"
                        icon="settings"
                        act={() => nav.toggle('settings')}
                        active={route === 'settings' && !managerActive}
                    />
                </div>
                <div className="tn-flexspace" />
                <div className="tn-right">
                    {user && !slot && (
                        <SummaryQueuePanel
                            username={user}
                            onOpenNotice={async (r) => {
                                const result = await window.notices!.getNotice(r)
                                if (!result.ok) throw Error(result.error)
                                nav.notice(result.data)
                            }}
                        />
                    )}
                    {user && (
                        <>
                            <Key icon="refresh" title="刷新校园数据" act={d.refresh} disabled={d.loading} />
                            <button className="tn-weekno" onClick={() => nav.toggle('week')} title="教学周报">
                                {d.week ? '第 ' + d.week + ' 周' : '周报'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </header>
    )
}
export function FieldControls({ data: d, nav, wide }: { wide: boolean } & BoardProps) {
    const [folded, fold] = useState(false)
    return (
        <>
            {wide && (
                <aside className="tn-outliner">
                    <button aria-expanded={!folded} onClick={() => fold((v) => !v)}>
                        <Icon name="calendar" />
                        <b>今日安排</b>
                        <span>{d.items.length}</span>
                        {folded ? '◀' : '▼'}
                    </button>
                    {!folded &&
                        d.items
                            .filter((i) => i.endMinute > d.minute || i.allDay)
                            .slice(0, 4)
                            .map((a) => (
                                <button className="tn-item" key={a.key} onClick={() => nav.go('calendar')}>
                                    <Icon name="book" />
                                    <b>{a.title}</b>
                                    <time>{when(a)}</time>
                                </button>
                            ))}
                    <button onClick={() => nav.go('tree')}>
                        <Icon name="todo" />
                        <b>待办事项</b>
                        <span>{d.pending.length}</span>▶
                    </button>
                </aside>
            )}
            <div className="tn-dock" aria-label="今日课程与日程">
                {d.items
                    .slice(
                        Math.min(
                            Math.max(0, d.items.length - 5),
                            Math.max(0, d.items.findIndex((i) => i.key === d.next?.key) - 1)
                        )
                    )
                    .slice(0, 5)
                    .map((a) => (
                        <button
                            key={a.key}
                            title={a.title + ' · ' + a.location}
                            className={d.next === a ? 'current' : ''}
                            onClick={() => nav.go('calendar')}
                        >
                            <time>{when(a)}</time>
                            <Badge index={titleIcon(a.title)} size={41} />
                            <span>{a.title}</span>
                        </button>
                    ))}
                <Key title="查看日历" icon="calendar" act={() => nav.go('calendar')} />
            </div>
        </>
    )
}
