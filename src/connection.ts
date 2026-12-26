import { connectPlugin, type PluginClient as V1 } from '@host/plugin-sdk'
import { pluginApiVersion, type PluginServices } from '@host/shared/plugins'
import manifest from '../plugin.json'
import type { PluginClient } from './sdk'

type Operation = Parameters<V1['call']>[0]
type Event = Parameters<V1['on']>[0]
type Arguments = Parameters<V1['call']> extends [Operation, ...infer T] ? T : never

function service(client: V1, namespace: string) {
    return new Proxy(Object.create(null), {
        get(target, key) {
            if (typeof key !== 'string' || key === 'then') return undefined
            if (Object.hasOwn(target, key)) return target[key]
            const operation = `${namespace}.${key}`
            if (key.startsWith('on')) {
                target[key] = (callback: (...args: never[]) => void) => {
                    let active = true
                    const unsubscribe = client.on(operation as Event, (...args: never[]) => {
                        if (active) callback(...args)
                    })
                    void unsubscribe.catch((error) => console.error(error))
                    return () => {
                        active = false
                        void unsubscribe.then((dispose) => dispose(), () => undefined)
                    }
                }
            } else {
                target[key] = async (...args: Arguments) => {
                    try {
                        return await client.call(operation as Operation, ...args)
                    } catch (error) {
                        return { ok: false, error: error instanceof Error ? error.message : '无法连接 FduNav 服务。' }
                    }
                }
            }
            return target[key]
        }
    })
}

export function legacyClient(client: V1): PluginClient {
    const host = Object.fromEntries(manifest.permissions.map((name) => [
        name === 'appInfo' && Number(pluginApiVersion) === 2 ? 'app' : name, service(client, name)
    ])) as PluginServices
    return Object.assign(client, { host })
}

export const connection = connectPlugin().then(legacyClient)
