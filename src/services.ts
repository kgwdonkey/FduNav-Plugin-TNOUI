// Service facade adapted from RhineLabUI/BlueArchive (AGPL-3.0).
import { normalizeTable } from './schedule'
import type { Timetable } from '@host/shared/timetable'
import type { Result } from '@host/shared/accounts'
import manifest from '../plugin.json'
import type { PluginClient } from './sdk'
import {
    type PluginArguments,
    type PluginEvent,
    type PluginOperation,
    type PluginServices
} from '@host/shared/plugins'

function service(client: PluginClient, namespace: keyof PluginServices) {
    return new Proxy(Object.create(null), {
        get(target, key) {
            if (typeof key !== 'string' || key === 'then') return undefined
            if (Object.hasOwn(target, key)) return target[key]
            const operation = `${namespace}.${key}`
            if (key.startsWith('on')) {
                target[key] = (callback: (...args: never[]) => void) => {
                    let subscribed = true
                    const unsubscribe = client.on(operation as PluginEvent, (...args: never[]) => {
                        if (subscribed) callback(...args)
                    })
                    void unsubscribe.catch((error) => console.error(error))
                    return () => {
                        subscribed = false
                        void unsubscribe.then(
                            (dispose) => dispose(),
                            () => undefined
                        )
                    }
                }
            } else {
                target[key] = async (...args: PluginArguments<PluginOperation>) => {
                    try {
                        const result = await client.call(operation as PluginOperation, ...args)
                        if (namespace === 'timetable' && ['cached', 'get', 'setStartDate'].includes(key)) {
                            const schedule = result as Result<Timetable | null>
                            if (schedule.ok && schedule.data)
                                return { ...schedule, data: normalizeTable(schedule.data) }
                        }
                        return result
                    } catch (error) {
                        return {
                            ok: false,
                            error: error instanceof Error ? error.message : '无法连接 FduNav 服务。'
                        }
                    }
                }
            }
            return target[key]
        }
    })
}

function shareReading<T>(read: (refresh?: boolean) => Promise<T>) {
    let pending: Promise<T> | undefined
    return (refresh?: boolean) => {
        if (refresh) return read(refresh)
        pending ??= read(refresh).finally(() => {
            pending = undefined
        })
        return pending
    }
}

export function installServices(client: PluginClient) {
    const namespaces = manifest.permissions as (keyof PluginServices)[]
    const services = Object.fromEntries(
        namespaces.map((namespace) => [namespace, service(client, namespace)])
    ) as unknown as PluginServices
    services.library.crowding = shareReading(services.library.crowding)
    services.weather.forecast = shareReading(services.weather.forecast)
    Object.assign(window, services)
    return services
}
