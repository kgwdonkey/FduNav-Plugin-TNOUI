import { normalizeTable } from './schedule.ts'
import type { Timetable } from '@host/shared/timetable'
import type { Result } from '@host/shared/accounts'
import type { PluginServices } from '@host/shared/plugins'

function shareReading<T>(read: (refresh?: boolean) => Promise<T>) {
    let pending: Promise<T> | undefined
    return (refresh?: boolean) => {
        if (refresh) return read(refresh)
        pending ??= read(refresh).finally(() => { pending = undefined })
        return pending
    }
}

function normalized<A extends unknown[], T extends Timetable | null>(read: (...args: A) => Promise<Result<T>>) {
    return async (...args: A): Promise<Result<T>> => {
        const result = await read(...args)
        if (!result.ok || !result.data) return result
        return { ok: true, data: normalizeTable(result.data) as T }
    }
}

export let host: PluginServices

export function installServices(services: PluginServices, version: number) {
    const { timetable, library, weather } = services
    timetable.cached = normalized(timetable.cached)
    timetable.get = normalized(timetable.get)
    timetable.setStartDate = normalized(timetable.setStartDate)
    library.crowding = shareReading(library.crowding)
    weather.forecast = shareReading(weather.forecast)
    host = services
    if (version === 1) Object.assign(window, services)
    else Object.defineProperty(window, 'fdunav', { value: { host } })
    return services
}
