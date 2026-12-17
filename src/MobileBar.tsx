import { SummaryQueuePanel } from '@host/renderer/src/SummaryQueuePanel'
import { siteTitles } from './atlas'
import { Brand, Icon, Key, type BoardProps, type Page } from './ui'
import { GlyphIcon } from './Glyphs'

type Props = BoardProps & {
    user: string | null
    route: Page
    sidebarOpen: boolean
    slot: boolean
    map: () => void
    openManager: () => void
}

export function MobileBar({ data, nav, user, route, sidebarOpen, slot, map, openManager }: Props) {
    const unread = data.notices.filter((n) => !n.read).length
    const tabs = [
        { id: 'dashboard', name: '首页', action: () => nav.go('dashboard') },
        { id: 'campus', name: '地图', action: map },
        { id: 'week', name: '课表', action: () => nav.go('week') },
        { id: 'notices', name: '通知', action: () => nav.go('notices') },
        { id: 'apps', name: '应用', action: () => nav.go('apps') }
    ]
    const current = route === 'dashboard' && !sidebarOpen ? 'campus' : route
    return (
        <>
            <header className="tn-top tn-mobile-top">
                <button
                    className="tn-identity"
                    aria-label={user ? '校园总览' : '账号设置'}
                    onClick={() => (user ? nav.go('profile') : nav.go('settings'))}
                >
                    <Brand />
                    <span>
                        FduNav<small>{siteTitles[nav.site]}校区</small>
                    </span>
                </button>
                {user && (
                    <button
                        className="tn-mobile-date"
                        onClick={() => nav.toggle('calendar')}
                        aria-label="日历"
                    >
                        {data.today.slice(5).replace('-', '.')}
                        {data.week && <small>第 {data.week} 周</small>}
                    </button>
                )}
                <div className="tn-mobile-actions">
                    {user && !slot && (
                        <SummaryQueuePanel
                            username={user}
                            onOpenNotice={async (ref) => {
                                const r = await window.notices!.getNotice(ref)
                                if (!r.ok) throw Error(r.error)
                                nav.notice(r.data)
                            }}
                        />
                    )}
                    {!user && <Key title="应用目录" icon="menu" act={() => nav.go('apps')} />}
                    {user && (
                        <Key title="刷新校园数据" icon="refresh" act={data.refresh} disabled={data.loading} />
                    )}
                    <Key title="插件管理" icon="puzzle" act={openManager} />
                    <Key
                        title="设置"
                        icon="settings"
                        act={() => nav.toggle('settings')}
                        active={route === 'settings'}
                    />
                </div>
            </header>
            {user && (
                <nav className="tn-tabs" aria-label="应用导航">
                    {tabs.map(({ id, name, action }) => (
                        <button
                            type="button"
                            key={id}
                            data-route={id}
                            aria-current={current === id ? 'page' : undefined}
                            aria-label={id === 'apps' ? '应用目录' : name}
                            onClick={action}
                        >
                            {id === 'apps' ? <Icon name="menu" /> : <GlyphIcon name={id} />}
                            {name}
                            {id === 'notices' && unread > 0 && <sup>{Math.min(99, unread)}</sup>}
                        </button>
                    ))}
                </nav>
            )}
        </>
    )
}
