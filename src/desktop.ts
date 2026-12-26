import { connect, type PageContext, type Result } from '@host/plugin-sdk'
import { type PluginClient, routeInbox } from './sdk'
import { mountRetryDelay } from './settingMount'

async function unwrap<T>(promise: Promise<Result<T>>) {
    const result = await promise
    if (!result.ok) throw new Error(result.error)
    return result.data
}

export function desktopClient(ctx: PageContext): PluginClient {
    const { ui, events, host, window, storage } = ctx
    const inbox = routeInbox()
    events.on('host:router.open', inbox.receive)
    const frames = {
        setRegion: (region: Parameters<typeof ui.setRegion>[0]) => unwrap(ui.setRegion(region)),
        close: () => unwrap(ui.unmount())
    }
    return {
        pluginId: ctx.plugin.id,
        host,
        capabilities: { settings: true },
        get state() { return ui.state },
        get theme() { return ui.theme },
        onState: listener => events.on('host:view.changed', listener),
        onAccountChanged: host.accounts.onChanged,
        onThemeChanged: host.accounts.onThemeChanged,
        settings: {
            ...frames,
            open: route => unwrap(ctx.router.open(route)),
            retryDelay: (attempt, error) => mountRetryDelay(attempt, error, ui.state.setup),
            onPreferencesChanged: host.messagePreferences.onChanged,
            mount: (route, region) => unwrap(ui.mount(route, region))
        },
        pages: {
            ...frames,
            open: (route, region) => unwrap(ui.mount(route, region)),
            onNavigate: inbox.subscribe
        },
        storage: {
            get: <T>(key: string) => unwrap(storage.get<T>(key)),
            set: (key, value) => unwrap(storage.set(key, value))
        },
        net: { fetch: input => unwrap(ctx.sessions.fetch(input)) },
        window: {
            openPluginManager: () => unwrap(host.plugins.openManager({ host: true })),
            minimize: () => unwrap(window.minimize()),
            toggleMaximize: () => unwrap(window.toggleMaximize()),
            close: () => unwrap(window.close()),
            isMaximized: () => unwrap(window.isMaximized()),
            onMaximizedChanged: async listener => events.on('host:window.maximized', listener),
            setDragRegions: regions => unwrap(window.setDragRegions(regions))
        }
    }
}

export const connection = connect().then(desktopClient)
