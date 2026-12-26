import type { PluginServices, PluginDragRegion, PluginRoute, PluginSettingRoute, PluginViewState } from '@host/shared/plugins'
import type { ExternalRequest } from '@host/shared/plugin-access'
import type { AccountState, Theme } from '@host/shared/accounts'

export type { PluginViewState, PluginSettingRoute, PluginDragRegion }

type Stop = () => void
type Navigation = (route: PluginRoute) => void
type Region = { setRegion(region: PluginDragRegion): Promise<void>; close(): Promise<void> }

export interface PluginClient {
    readonly pluginId: string
    readonly state: PluginViewState
    readonly capabilities: { settings?: boolean }
    host: PluginServices
    storage: {
        get<T = unknown>(key: string): Promise<T | null>
        set(key: string, value: unknown): Promise<void>
    }
    net: { fetch(request: ExternalRequest): Promise<{ ok: boolean; body: unknown }> }
    window: {
        minimize(): Promise<void>
        toggleMaximize(): Promise<void>
        close(): Promise<void>
        openPluginManager(): Promise<void>
        isMaximized(): Promise<boolean>
        onMaximizedChanged(listener: (maximized: boolean) => void): Promise<Stop>
        setDragRegions(regions: PluginDragRegion[]): Promise<void>
    }
    settings: Region & {
        mount(route: PluginSettingRoute, region: PluginDragRegion): Promise<void>
        retryDelay?(attempt: number, error: unknown): number | undefined
        onPreferencesChanged?(listener: () => void): Stop
        open(route: PluginSettingRoute): Promise<void>
    }
    pages: Region & {
        open(route: PluginRoute, region: PluginDragRegion): Promise<void>
        onNavigate(listener: Navigation): Promise<Stop>
    }
    onState(listener: (state: PluginViewState) => void): Stop
    ready?(): void
    onAccountChanged?(listener: (account: AccountState) => void): Stop
    onThemeChanged?(listener: (theme: Theme) => void): Stop
    readonly theme?: Theme
}

export function routeInbox() {
    let pending: PluginRoute | undefined
    let receiver: Navigation | undefined
    return {
        receive(route: PluginRoute) {
            if (receiver) receiver(route)
            else pending = route
        },
        async subscribe(listener: Navigation) {
            receiver = listener
            const route = pending
            pending = undefined
            if (route) listener(route)
            return () => {
                if (receiver === listener) receiver = undefined
            }
        }
    }
}
