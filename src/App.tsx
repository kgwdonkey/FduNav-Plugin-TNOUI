import { mobile } from './mobile'
import { MobileBar } from './MobileBar'
import { useMapLayers } from './MapLayers'
import { Launch, firstLaunch } from './Launch'
import { CardSession, CampusCardWidget } from './Card'
import { readDesk, saveDesk, ownerKey } from './session'
import type { Camera } from './camera'
import { initialViews, type Site } from './atlas'
import { byName } from './model'
import type { Cameras } from './Map'
import { HintLayer } from './Hint'
import { useLayoutEffect, useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from 'react'
import type { PluginClient, PluginViewState } from './sdk'
import type { PluginServices, PluginRoute, PluginSettingLink } from '@host/shared/plugins'
import { useSession } from './useSession'
import { emptyPluginState, PluginRuntime } from '@host/renderer/src/plugins/runtime'
import type { Notice } from '@host/shared/notices'
import type { MailItem } from '@host/shared/mail'
import type { CalendarView } from '@host/shared/calendar'
import { type MessagePreferences, validateRequiredMessagePreferences } from '@host/shared/message-preferences'
import { normalizeSidebarItems, isSidebarItemId } from '@host/shared/general-settings'
import {
    loadSidebarItems,
    onSidebarItemsChange,
    applySidebarItems,
    readSidebarItems
} from '@host/renderer/src/sidebar'
import { DashboardPage } from '@host/renderer/src/DashboardPage'
import { DailyReportPage } from '@host/renderer/src/DailyReportPage'
import { ChatPage } from '@host/renderer/src/ChatPage'
import { NoticesPage } from '@host/renderer/src/NoticesPage'
import { MailboxPage } from '@host/renderer/src/MailboxPage'
import { CalendarPage } from '@host/renderer/src/CalendarPage'
import { TodosPage } from '@host/renderer/src/TodosPage'
import { Settings, hostModelSettings, settingsTabs, tabAllowed, type SettingsTab } from './Settings'
import { Topbar, FieldControls, type NavLink } from './Topbar'
import { CampusMap, AreaPanel } from './Map'
import { useCampusData, useClock } from './data'
import { builtins, extra, type Page, type Nav } from './ui'
import { Directory } from './Directory'
import { asLayout, layoutItems, pluginTarget, type Layout } from './model'
import { Decisions, Compact, Overview } from './Board'
import { Panel, Windows } from './Window'
import type { Anchor } from './floating'
import { TaskTree, Weekly } from './Plans'
import { FrameSlot } from './FrameSlot'

export function App({ client, services: api }: { client: PluginClient; services: PluginServices }) {
    const [state, setState] = useState<PluginViewState>(() => client.state)
    const [saved] = useState(() => readDesk(client.state.pages ?? []))
    const [boot, setBoot] = useState(() => !client.state.openPlugins && firstLaunch())
    const dismissBoot = useCallback(() => setBoot(false), [])
    const [route, page] = useState<Page>(saved.route),
        [tab, toTab] = useState<SettingsTab>(saved.tab)
    const [managerTab, setManagerTab] = useState<'local' | 'market'>(client.state.pluginTab ?? saved.manager)
    const positions = useRef(new Map<string, Anchor>())
    const leaving = useRef<Animation | null>(null)
    const [sidebar, items] = useState(readSidebarItems)
    const [layout, setLayout] = useState<Layout>(saved.layout)
    const [detail, setDetail] = useState(saved.detail)
    const [site, setSite] = useState<Site>(saved.site)
    const [air, setAir] = useState(saved.air)
    const [trip, setTrip] = useState<Nav['trip']>()
    const [selected, select] = useState(saved.selected)
    const [focusId, focusMap] = useState(0)
    const [hidden, hide] = useState(saved.hidden || (mobile && !saved.owner))
    const [labels, setLabels] = useState(saved.labels)
    const [searchOpen, setSearch] = useState(false)
    const [cameras, setCameras] = useState<Cameras>(saved.cameras)
    const saveCamera = useCallback((mode: keyof Cameras, c: Camera) => {
        setCameras((old) => {
            const before = old[mode]
            return before.x === c.x && before.y === c.y && before.zoom === c.zoom ? old : { ...old, [mode]: c }
        })
    }, [])
    const [roomy, expand] = useState(false)
    const deskScroll = useRef({ scroll: saved.scroll, folds: saved.folds })
    const [problem, report] = useState('')
    const [layerOpen, showLayers] = useState(false)
    const [toolsOpen, setToolsOpen] = useState(false)
    const [originalSetting, setOriginalSetting] = useState<PluginSettingLink>()
    const restoreControl = useRef('')
    const navigation = useRef(0)
    const layerControls = useMapLayers(client, report)
    const [initialNotice, setNotice] = useState<Notice | null>(null)
    const [initialMail, setMail] = useState<MailItem | null>(null)
    const [task, setTask] = useState<string>()
    const reopenPage = useRef<(() => void) | null>(null)
    const [calendarView, calendar] = useState<CalendarView>('week')
    const [runtime, setRuntime] = useState(() => new PluginRuntime(emptyPluginState))
    const { manifest, enabledViews, overrides } = useMemo(() => {
        const installed = runtime.state.installed
        const enabledViews = new Map<string, string>()
        for (const [route, spec] of runtime.views) {
            if (spec.manifest.id !== client.pluginId) enabledViews.set(route, spec.manifest.name)
        }
        const overrides = installed.flatMap(p =>
            p.enabled && !('error' in p && p.error) && p.manifest.id !== client.pluginId && p.manifest.apiVersion === 1
                ? p.manifest.operations?.overrides ?? [] : [])
        return { manifest: installed.find(p => p.manifest.id === client.pluginId)?.manifest, enabledViews, overrides }
    }, [client, runtime])
    const session = useSession(client)
    const { user, need } = session
    const now = useClock(),
        data = useCampusData(session, now, client, manifest)
    const onProfile = useCallback(
        (p: MessagePreferences) => {
            session.profile(p)
            if (need === 'messages' && validateRequiredMessagePreferences(p).ok) page('dashboard')
        },
        [session.profile, need]
    )
    const lastPage = useRef<Page>('dashboard')
    useEffect(
        () => () => {
            leaving.current?.cancel()
            leaving.current = null
        },
        [route]
    )
    const navRef = useRef<(p: PluginRoute) => void>(() => {})
    const pending = useRef<PluginRoute | null>(null)
    const touched = useRef(!!saved.owner)
    const owner = user ? ownerKey(user, session.account?.lastLogin ?? null) : ''
    const before = useRef(saved.owner)
    const hasAccess = !session.loading && !!owner && (!before.current || before.current === owner)
    const home = route === 'dashboard'
    const pages = state.pages ?? []
    const links = useMemo(
        () =>
            normalizeSidebarItems(
                sidebar,
                (state.pages ?? []).map((l) => l.route)
            )
                .filter((e) => e.enabled)
                .flatMap(({ id }): NavLink[] => {
                    if (isSidebarItemId(id)) return [{ id, name: builtins[id][0], icon: builtins[id][1] }]
                    const link = state.pages?.find((p) => p.route === id)
                    return link
                        ? [{ id, name: link.title, icon: link.icon ?? 'puzzle', provider: link.pluginName }]
                        : []
                }),
        [sidebar, state.pages]
    )
    const activePlugin =
        !session.loading && (!before.current || before.current === owner)
            ? pages.find((l) => l.route === route)
            : undefined
    const settings = route === 'settings' || (!activePlugin && route !== 'apps' && !session.loading && !!need)
    const setting = tabAllowed(tab, need) ? tab : (need ?? 'general')
    const settingLink = settings && client.capabilities.settings
        ? state.settings?.find(link => link.route === 'settings.' + setting)
        : undefined
    const usingOriginal = originalSetting && originalSetting.route === settingLink?.route &&
        originalSetting.pluginId === settingLink.pluginId
    const settingsSlot = !!(settings && client.capabilities.settings &&
        (hostModelSettings(setting) || (settingLink && !usingOriginal)))
    const slot = !!activePlugin || settingsSlot
    const withSidebar = hasAccess && home && !settings && !searchOpen && !selected && !hidden

    useEffect(() => {
        // Refresh cached schedule when leaving editors that have no timetable change event.
        if (route !== lastPage.current && ['calendar', 'desk', 'chat', 'mail'].includes(lastPage.current))
            data.readCache()
        lastPage.current = route
    }, [route])
    const saveCurrent = useRef(() => {})
    saveCurrent.current = () => {
        if (!hasAccess) return
        const body = document.querySelector<HTMLElement>(
            '.tn-side :is(.tn-desk-body,.tn-policies,.tn-week,.tn-compact)'
        )
        if (body && body.clientHeight > 0)
            deskScroll.current = {
                scroll: body.scrollTop,
                folds: Array.from(body.querySelectorAll('details.tn-group')).flatMap((item, i) =>
                    item.hasAttribute('open') ? [] : [i]
                )
            }
        saveDesk({
            owner,
            route,
            tab,
            layout,
            detail,
            site,
            air,
            selected,
            hidden,
            labels,
            manager: managerTab,
            cameras,
            ...deskScroll.current
        })
    }
    useLayoutEffect(() => {
        if (!hasAccess) return
        const body = document.querySelector<HTMLElement>(
            '.tn-side :is(.tn-desk-body,.tn-policies,.tn-week,.tn-compact)'
        )
        if (!body) return
        const pos = deskScroll.current
        body.querySelectorAll<HTMLDetailsElement>('details.tn-group').forEach((e, i) => {
            e.open = !pos.folds.includes(i)
        })
        let saveTimer = 0
        const save = () => {
            clearTimeout(saveTimer)
            saveCurrent.current()
        }
        const saveScroll = () => {
            clearTimeout(saveTimer)
            saveTimer = window.setTimeout(save, 100)
        }
        body.addEventListener('toggle', save, true)
        body.addEventListener('scroll', saveScroll)
        let timer = 0
        const cancel = () => {
            watch.disconnect()
            clearTimeout(timer)
            body.removeEventListener('wheel', cancel)
            body.removeEventListener('touchstart', cancel)
        }
        const restore = () => {
            body.scrollTop = pos.scroll
            if (Math.abs(body.scrollTop - pos.scroll) < 1) cancel()
        }
        const watch = new MutationObserver(restore)
        if (pos.scroll > 0) {
            watch.observe(body, { childList: true, subtree: true })
            body.addEventListener('wheel', cancel, { passive: true })
            body.addEventListener('touchstart', cancel, { passive: true })
            timer = window.setTimeout(cancel, 3000)
            restore()
        }
        return () => {
            cancel()
            clearTimeout(saveTimer)
            body.removeEventListener('toggle', save, true)
            body.removeEventListener('scroll', saveScroll)
        }
    }, [hasAccess, layout, withSidebar])
    useEffect(() => {
        const save = () => saveCurrent.current()
        window.addEventListener('pagehide', save)
        return () => window.removeEventListener('pagehide', save)
    }, [])
    useEffect(() => {
        saveCurrent.current()
    }, [
        owner,
        route,
        tab,
        layout,
        detail,
        site,
        air,
        selected,
        hidden,
        labels,
        cameras,
        managerTab,
        hasAccess
    ])
    const openHost = useCallback(() => {
        saveCurrent.current()
        void client.window.openPluginManager().catch((e) => report(String(e)))
    }, [client])
    function cancelDismiss() {
        leaving.current?.cancel()
        leaving.current = null
    }
    // The workspace has one visible surface. Route changes replace it. A
    // close always clears that surface, never unwinds an earlier route.
    function prepare(next: Page) {
        navigation.current++
        restoreControl.current = ''
        setToolsOpen(false)
        if (next !== 'settings') setOriginalSetting(undefined)
        cancelDismiss()
        saveCurrent.current()
        setSearch(false)
        showLayers(false)
        report('')
        if (next !== route || home) expand(false)
        if (next !== 'area') {
            select('')
            setTrip(undefined)
        }
        if (next !== 'dashboard') hide(true)
        setNotice(null)
        setMail(null)
        setTask(undefined)
    }
    function clearWindow() {
        prepare('dashboard')
        expand(false)
        hide(true)
        page('dashboard')
    }
    function dismiss() {
        if (leaving.current) return
        const panel = document.querySelector<HTMLElement>('.tn-floating')
        if (mobile || !panel || slot || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            clearWindow()
            return
        }
        const anim = panel.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 195,
            easing: 'ease-in',
            fill: 'forwards'
        })
        leaving.current = anim
        anim.onfinish = () => {
            if (leaving.current !== anim) return
            leaving.current = null
            if (panel.isConnected) clearWindow()
        }
    }
    useLayoutEffect(() => {
        if (searchOpen || layerOpen || !restoreControl.current) return
        const control = document.querySelector<HTMLElement>(restoreControl.current)
        restoreControl.current = ''
        control?.focus({ preventScroll: true })
    }, [searchOpen, layerOpen])
    function showMapLayers(active: boolean) {
        if (active) {
            clearWindow()
            setLabels(true)
        } else if (layerOpen) {
            restoreControl.current = '.tn-layer-tool'
            expand(false)
        }
        showLayers(active)
    }
    function search(value: boolean) {
        if (value) {
            clearWindow()
            setSearch(true)
        } else {
            setSearch(false)
            if (searchOpen) {
                restoreControl.current = 'button[aria-label="检索地点"]'
                expand(false)
            }
        }
    }
    function toggle(next: Page) {
        if (next === 'settings' && route === 'settings' && tab === 'plugins' && !need) {
            openSettings('general')
            return
        }
        if (
            !need &&
            ((next === route && (!home || withSidebar)) ||
                (withSidebar && next === 'week' && layout === 'week'))
        ) {
            dismiss()
            return
        }
        go(next)
    }
    function go(next: Page, external = false) {
        if (next === 'settings' && need) return openSettings(need)
        if (next === 'profile' && (route === 'profile' || (withSidebar && layout === 'overview'))) {
            dismiss()
            return
        }
        if (next === route && !home) {
            cancelDismiss()
            if (external && next.startsWith('plugin.')) reopenPage.current?.()
            return
        }
        prepare(next)
        if (next === 'settings') toTab(need ?? 'general')
        page(next)
        if (next === 'dashboard') {
            hide(false)
            select('')
        }
    }
    function openSettings(id: SettingsTab) {
        prepare('settings')
        if (id !== setting) setOriginalSetting(undefined)
        report('')
        toTab(tabAllowed(id, need) ? id : (need ?? 'account'))
        page('settings')
    }
    function homeLayout(next: Layout) {
        touched.current = true
        go('dashboard')
        if (layout !== next) deskScroll.current = { scroll: 0, folds: [] }
        setLayout(next)
        if (next === 'campus') setDetail(false)
        if (next === 'decisions') setDetail(true)
        void client.storage.set('layout', next).catch(() => report('布局偏好未能保存。'))
    }
    function enter(id: Site, keepInset = false) {
        prepare('dashboard')
        page('dashboard')
        hide(!keepInset)
        setSite(id)
        setDetail(true)
    }
    const nav: Nav = {
        site,
        trip,
        enter,
        go,
        toggle,
        layout: homeLayout,
        locate,
        openSummary: async (ref) => {
            const token = ++navigation.current
            const queue = document.getElementById('summary-queue-panel')
            const result = await api.notices.getNotice(ref)
            if (token !== navigation.current || !queue?.isConnected || !session.isCurrent()) return
            if (!result.ok) throw Error(result.error)
            nav.notice(result.data)
        },
        notice: (n) => {
            if (!session.isCurrent()) return
            go('notices')
            setNotice(n)
        },
        mail: (m) => {
            if (!session.isCurrent()) return
            go('mail')
            setMail(m)
        },
        task: (id) => {
            go('tree')
            setTask(id)
        }
    }
    navRef.current = (target: PluginRoute) => {
        setBoot(false)
        if (session.loading) {
            pending.current = target
            return
        }
        if (target.startsWith('settings.')) {
            const t = settingsTabs.find((x) => 'settings.' + x.id === target)
            if (t) openSettings(t.id)
        } else if (target.startsWith('page.') && isSidebarItemId(target.slice(5))) {
            go(target.slice(5) as keyof typeof builtins)
        } else {
            const src =
                activePlugin?.pluginId ??
                state.settings?.find((s) => s.route === 'settings.' + setting)?.pluginId
            const next = pluginTarget(target, pages, src)
            if (next) go(next, true)
            else {
                go('apps')
                report('该插件页面现已不可用。')
            }
        }
    }
    useEffect(() => {
        const off = client.onState((next) =>
            setState((previous) => ({
                ...next,
                pages: next.pages ?? previous.pages,
                settings: next.settings ?? previous.settings
            }))
        )
        setState(client.state)
        let live = true
        // A widget's relative route is delivered both as a global event with its
        // owner and as a route-only message. Correlate the two, prefer the owner.
        let pendingRoute: { route: PluginRoute; target: PluginRoute; widget: boolean } | undefined
        let reset = 0
        function navigate(route: PluginRoute, pluginId?: string) {
            if (!live) return
            clearTimeout(reset)
            const previous = pendingRoute
            pendingRoute = undefined
            if (!route.startsWith('plugin.')) {
                navRef.current(route)
                return
            }
            const widget = pluginId !== undefined
            const target: PluginRoute = widget ? `plugin.${pluginId}/${route.slice(7)}` : route
            if (
                previous &&
                previous.widget !== widget &&
                (previous.route === route || previous.target === target)
            ) {
                if (previous.widget) navRef.current(previous.target)
                else if (!previous.route.includes('/')) navRef.current(target)
                return
            }
            const complete = route.includes('/')
            if (complete) navRef.current(target)
            pendingRoute = { route, target, widget }
            reset = window.setTimeout(() => {
                pendingRoute = undefined
                if (!complete) navRef.current(target)
            }, widget || complete ? 250 : 32)
        }
        const offWidget = api.plugins.onNavigateMain(({ route, pluginId }) => {
            if (route.startsWith('plugin.') && !route.includes('/')) navigate(route, pluginId)
        })
        const unsub = client.pages.onNavigate((route) => navigate(route))
        client.ready?.()
        void client.storage
            .get('layout')
            .then((v) => {
                if (!live || touched.current) return
                const l = asLayout(v)
                setLayout(l)
                setDetail(l !== 'campus')
            })
            .catch(() => {})
        const stop = onSidebarItemsChange(items)
        const detach = api.generalSettings.onSidebarChanged(applySidebarItems)
        void loadSidebarItems()
        void api.plugins.get().then((r) => {
            if (!live || !r.ok) return
            setRuntime(new PluginRuntime(r.data))
        })
        return () => {
            live = false
            off()
            offWidget()
            clearTimeout(reset)
            detach()
            stop()
            void unsub.then(
                (f) => f(),
                () => {}
            )
        }
    }, [client, api])
    useEffect(() => {
        if (state.openPlugins) {
            setBoot(false)
            setManagerTab(state.pluginTab ?? 'local')
            openSettings('plugins')
        }
    }, [state.openPlugins, state.managerSequence, state.pluginTab])
    useEffect(() => {
        if (session.loading) return
        if (pending.current) {
            const next = pending.current
            pending.current = null
            navRef.current(next)
        }
    }, [session.loading])
    useLayoutEffect(() => {
        if (session.loading) return
        const changed = before.current && before.current !== owner
        before.current = owner
        if (!owner) saveDesk(null)
        if (changed) {
            positions.current.clear()
            deskScroll.current = { scroll: 0, folds: [] }
            setCameras(initialViews())
            setSite('handan')
            setAir(false)
            setTrip(undefined)
            setDetail(true)
            setLabels(true)
            toTab(need ?? 'general')
            go('dashboard')
        }
    }, [owner, session.loading])
    useEffect(() => {
        if (!session.loading && route.startsWith('plugin.') && !activePlugin) {
            page('apps')
            report('此扩展已不可用，请从目录选择其他页面。')
        }
    }, [session.loading, route, activePlugin])
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (
                e.defaultPrevented ||
                e.isComposing ||
                e.repeat ||
                e.ctrlKey ||
                e.altKey ||
                e.metaKey ||
                document.querySelector(
                    'dialog[open],[role="dialog"],.summary-queue-panel,.plugins-install-menu'
                )
            )
                return
            const editing =
                e.target instanceof Element &&
                e.target.closest('input,textarea,select,[contenteditable=true],[role=textbox]')
            if (e.key === 'Escape') {
                if (editing && e.target instanceof HTMLElement) {
                    e.preventDefault()
                    e.target.blur()
                } else if (toolsOpen) setToolsOpen(false)
                else if (layerOpen) showMapLayers(false)
                else if (searchOpen) search(false)
                else if (need && settings && setting !== need) openSettings(need)
                else if (!need || !settings) dismiss()
                return
            }
            if (!user || editing || e.shiftKey || slot) return
            if (e.code === 'KeyQ') {
                e.preventDefault()
                go('profile')
            }
            if (e.code === 'KeyL' && (home || route === 'profile') && !e.repeat) {
                e.preventDefault()
                showMapLayers(!layerOpen)
            }
            if (e.code === 'KeyF' && (home || route === 'profile')) {
                e.preventDefault()
                search(!searchOpen)
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    })
    function locate(place: string, isLocal: boolean, intent?: Nav['trip']) {
        prepare('dashboard')
        page('dashboard')
        hide(true)
        const target = byName.get(place)
        if (target?.site) setSite(target.site)
        else if (target?.id) setSite(target.id)
        setDetail(target ? !target.id : isLocal)
        select(place)
        setTrip(intent)
        focusMap((n) => n + 1)
    }
    const mapProps = {
        air,
        toggleAir: () => setAir((v) => !v),
        data,
        nav,
        detail,
        selected,
        select: (name: string) => {
            if (name) {
                const target = byName.get(name)
                if (target?.id) setSite(target.id)
                clearWindow()
            } else if (selected) {
                hide(true)
                expand(false)
            }
            select(name)
        },
        focusId,
        onDetail: (v: boolean) => {
            expand(false)
            if (selected) hide(true)
            setDetail(v)
            select('')
        },
        allow: !!user,
        cameras,
        save: saveCamera,
        labels,
        toggleLabels: () => {
            if (layerOpen) showMapLayers(false)
            setLabels((v) => !v)
        },
        layerControls,
        layerOpen,
        showMapLayers,
        toolsOpen,
        setToolsOpen,
        searchOpen,
        search,
        // Allow wheel and pan on any uncovered part of the map. The panels
        // themselves retain their scrolling, and embedded pages keep their slots.
        open: hasAccess && !boot,
        covered: roomy || (mobile && (!home || withSidebar || searchOpen || layerOpen)),
        showTools: mobile ? home && !withSidebar : home || route === 'profile',
        showPlace: home
    }
    function openManager() {
        if (settings && setting === 'plugins') {
            if (need) openSettings(need)
            else dismiss()
        } else openSettings('plugins')
    }
    const returnHome = () => go('dashboard')
    const active = activePlugin ? route : settings ? 'settings' : route
    const banner = enabledViews.get('page.' + route)
    const display =
        activePlugin?.title ??
        (isSidebarItemId(route) ? builtins[route][0] : extra[route as keyof typeof extra])
    const close = need && settings ? undefined : dismiss
    const taskPanel = <TaskTree key={task} initial={task} data={data} nav={nav} />
    function content(): ReactNode {
        if (activePlugin)
            return (
                <FrameSlot
                    key={activePlugin.route}
                    reopen={reopenPage}
                    client={client}
                    route={activePlugin.route}
                    kind="page"
                    onHost={openHost}
                />
            )
        if (settings)
            return (
                <Settings
                    client={client}
                    state={state}
                    runtime={runtime}
                    link={settingLink}
                    mounted={settingsSlot}
                    isCurrent={user ? session.isCurrent : undefined}
                    onOriginal={() => setOriginalSetting(settingsSlot ? settingLink : undefined)}
                    tab={setting}
                    onTab={openSettings}
                    account={session.account ?? null}
                    onAccount={(a) => {
                        session.setAccount(a)
                        if (a.status === 'signed-in') toTab('general')
                        returnHome()
                    }}
                    requiredTab={need}
                    onProfile={onProfile}
                    enabledViews={enabledViews}
                    managerTab={managerTab}
                    onManagerTab={setManagerTab}
                    openManager={openHost}
                />
            )
        if (route === 'apps')
            return (
                <Directory
                    links={links}
                    user={!!user}
                    choose={go}
                    layout={homeLayout}
                    replay={() => setBoot(true)}
                    openHost={openHost}
                    views={[...enabledViews].map(([id, name]) => ({ id, name }))}
                    overrides={overrides}
                />
            )
        if (!user) return null
        switch (route) {
            case 'card':
                return <CampusCardWidget />
            case 'profile':
                return <Overview data={data} nav={nav} />
            case 'desk':
                return (
                    <DashboardPage
                        onNavigate={(p, v) => {
                            go(p)
                            if (v) calendar(v)
                        }}
                        onOpenNotice={nav.notice}
                        onOpenMail={nav.mail}
                    />
                )
            case 'notices':
                return (
                    <NoticesPage
                        onLogin={() => openSettings('account')}
                        noticeToOpen={initialNotice}
                        onNoticeOpened={() => setNotice(null)}
                    />
                )
            case 'chat':
                return (
                    <ChatPage
                        username={user}
                        onOpenNotice={nav.notice}
                        onSettings={() => openSettings('llm')}
                    />
                )
            case 'calendar':
                return <CalendarPage initialView={calendarView} />
            case 'mail':
                return (
                    <MailboxPage
                        initialMail={initialMail}
                        onInitialMailOpened={() => setMail(null)}
                        onSettings={() => openSettings('mail')}
                    />
                )
            case 'todos':
                return <TodosPage />
            case 'daily':
                return <DailyReportPage onMail={nav.mail} />
            case 'tree':
                return taskPanel
            case 'area':
                return <AreaPanel {...mapProps} />
            case 'week':
                return <Weekly data={data} nav={nav} />
        }
    }
    return (
        <>
            {boot && <Launch ready={!session.loading} close={dismissBoot} client={client} />}
            <Windows.Provider value={{ full: roomy, change: expand, positions: positions.current }}>
                <CardSession key={owner}>
                    <div
                        className={'tn-app' + (slot ? ' with-slot' : '') + (roomy ? ' tn-expanded' : '')}
                        data-layout={layout}
                        inert={boot || session.suspended}
                        style={session.suspended ? { visibility: 'hidden' } : undefined}
                    >
                        <CampusMap {...mapProps} />
                        {!slot && !mobile && <HintLayer />}
                        {mobile ? (
                            <MobileBar
                                nav={nav}
                                data={data}
                                route={active}
                                slot={slot}
                                sidebarOpen={withSidebar}
                                user={user}
                                map={clearWindow}
                                openManager={openManager}
                            />
                        ) : (
                            <Topbar
                                nav={nav}
                                client={client}
                                data={data}
                                slot={slot}
                                user={user}
                                managerActive={settings && setting === 'plugins'}
                                sidebarOpen={!!withSidebar}
                                openManager={openManager}
                                problem={report}
                                route={active}
                                links={links}
                            />
                        )}
                        {!mobile && hasAccess && home && !selected && !searchOpen && !layerOpen && !roomy && (
                            <FieldControls data={data} nav={nav} wide={!hidden && !searchOpen} />
                        )}
                        {withSidebar && (
                            <Panel
                                id={layout}
                                size={
                                    layout === 'week' ? 'regular' : layout === 'campus' ? 'short' : 'column'
                                }
                                kind={'tn-side side-' + layout}
                                title={layoutItems[layout]}
                                close={dismiss}
                                extra={
                                    <select
                                        aria-label="切换布局"
                                        className="tn-layout"
                                        value={layout}
                                        onChange={(e) => homeLayout(e.target.value as Layout)}
                                    >
                                        {(Object.keys(layoutItems) as Layout[]).map((l) => (
                                            <option key={l} value={l}>
                                                {layoutItems[l]}
                                            </option>
                                        ))}
                                    </select>
                                }
                            >
                                {layout === 'decisions' ? (
                                    <Decisions data={data} nav={nav} />
                                ) : layout === 'overview' ? (
                                    <Overview data={data} nav={nav} />
                                ) : layout === 'week' ? (
                                    <Weekly data={data} nav={nav} />
                                ) : (
                                    <Compact data={data} nav={nav} />
                                )}
                            </Panel>
                        )}
                        {!mobile && home && user && hidden && !searchOpen && !layerOpen && !selected && (
                            <button className="tn-reveal" onClick={returnHome}>
                                ▶　{layoutItems[layout]}
                            </button>
                        )}
                        {!activePlugin && session.loading ? (
                            <div className="tn-loading">正在读取校园信息…</div>
                        ) : (
                            (settings || !home) && (
                                <Panel
                                    key={activePlugin ? 'third' : active}
                                    id={active}
                                    size={
                                        active === 'card'
                                            ? 'short'
                                            : active === 'profile'
                                              ? 'column'
                                              : 'regular'
                                    }
                                    kind={'tn-work route-' + (activePlugin ? 'third' : active)}
                                    title={settings ? '设置' : (display ?? '扩展页面')}
                                    close={close}
                                    extra={
                                        <>
                                            {active === 'calendar' && (
                                                <button onClick={() => homeLayout('week')}>周报</button>
                                            )}
                                            {active === 'todos' && (
                                                <button onClick={() => go('tree')}>任务树</button>
                                            )}
                                            {active === 'tree' && (
                                                <button onClick={() => go('todos')}>待办列表</button>
                                            )}
                                            {active === 'settings' && (
                                                <button onClick={openHost} className="tn-host-manager">
                                                    原生插件管理
                                                </button>
                                            )}
                                        </>
                                    }
                                >
                                    {banner && !settings && !activePlugin && (
                                        <div className="extension-hint">
                                            {banner} 提供了此页的替换界面。
                                            <button onClick={openHost}>进入原生窗口</button>
                                        </div>
                                    )}
                                    <main
                                        key={(user ?? 'setup') + ':' + active}
                                        className={'main-content tn-content' + (slot ? ' is-slot' : '')}
                                    >
                                        {content()}
                                    </main>
                                </Panel>
                            )
                        )}
                        {(problem || session.failure) && (
                            <div className="tn-toast" role="alert">
                                {problem || session.failure}
                                <button
                                    onClick={() => {
                                        report('')
                                        if (session.failure) session.again()
                                    }}
                                >
                                    {session.failure ? '重试' : '关闭'}
                                </button>
                            </div>
                        )}
                    </div>
                </CardSession>
            </Windows.Provider>
        </>
    )
}
