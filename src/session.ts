import type { Page } from './ui'
import { asLayout, byName } from './model'
import type { Cameras } from './Map'
import { valid, type Camera } from './camera'
import { isSite, initialViews, siteIds, type Site } from './atlas'
import { settingsTabs, type SettingsTab } from './Settings'
import { builtins, extra } from './ui'

// Session-scoped UI only. Do not store balances, account names, message bodies,
// search inputs or third-party plugin data. A host reload can recreate this frame.
const key = 'tn-workspace-v2'
export function ownerKey(username: string, login: string | null) {
    let h = 2166136261
    for (const ch of username + '|' + login) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    return String(h >>> 0)
}
type Entry = { route: Page; tab: SettingsTab }
export function readDesk(pages: readonly { route: string }[]) {
    let raw: Partial<
        Entry & {
            owner: string
            layout: unknown
            detail: boolean
            site: Site
            air: boolean

            selected: string
            hidden: boolean
            labels: boolean
            cameras: Cameras & { local?: Camera }
            scroll: number
            folds: number[]
            manager: 'local' | 'market'
        }
    > = {}
    try {
        raw = JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? {}
    } catch {}
    const isPage = (v: unknown): v is Page =>
        typeof v === 'string' &&
        (Object.hasOwn(builtins, v) || Object.hasOwn(extra, v) || pages.some((p) => p.route === v))
    const tabOK = (v: unknown): v is SettingsTab => settingsTabs.some((t) => t.id === v)
    const cameras = initialViews()
    for (const key of [...siteIds, 'city'] as const) {
        const entry = raw.cameras?.[key] ?? (key === 'handan' ? raw.cameras?.local : undefined)
        if (valid(entry)) cameras[key] = entry
    }
    const selected = byName.get(raw.selected || '')
    const site = isSite(raw.site) ? raw.site : 'handan'
    return {
        site,
        air: raw.air === true,

        owner: raw.owner,
        route: isPage(raw.route) ? raw.route : ('dashboard' as Page),
        tab: tabOK(raw.tab) ? raw.tab : ('general' as SettingsTab),
        layout: asLayout(raw.layout),
        detail: raw.detail !== false,
        selected:
            selected && (raw.detail === false ? selected.id : selected.site === site) ? selected.name : '',
        hidden: raw.hidden === true,
        labels: raw.labels !== false,
        manager: raw.manager === 'market' ? ('market' as const) : ('local' as const),
        cameras,
        scroll: Number.isFinite(raw.scroll) ? (raw.scroll ?? 0) : 0,
        folds: Array.isArray(raw.folds) ? raw.folds.filter(Number.isInteger) : []
    }
}
export function saveDesk(value: ReturnType<typeof readDesk> | null) {
    try {
        if (value) sessionStorage.setItem(key, JSON.stringify(value))
        else sessionStorage.removeItem(key)
    } catch {
        /* Navigation in memory still works on hosts that block session storage. */
    }
}
