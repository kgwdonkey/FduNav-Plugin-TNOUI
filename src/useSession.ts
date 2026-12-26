import { useCallback, useEffect, useRef, useState } from 'react'
import type { AccountState } from '@host/shared/accounts'
import { type MessagePreferences, validateRequiredMessagePreferences } from '@host/shared/message-preferences'
import type { PluginClient } from './sdk'
import type { SettingsRequirement } from './Settings'

export function useSession(client: PluginClient) {
    const api = client.host
    const [account, change] = useState<AccountState | null>()
    const [profileState, storeProfile] = useState<{ owner: AccountState; value: MessagePreferences | null }>()
    const [failure, fail] = useState('')
    const [retry, again] = useState(0)
    const [suspended, suspend] = useState(document.hidden)
    const request = useRef(0)
    const active = useRef<AccountState | null>(null)
    const verified = useRef(false)
    const isCurrent = useCallback(() => !!account && active.current === account && verified.current && !document.hidden, [account])
    const preferences = profileState?.owner === account ? profileState?.value : undefined
    const profile = useCallback((value: MessagePreferences) => {
        if (account && active.current === account) storeProfile({ owner: account, value })
    }, [account])

    const accept = useCallback((next: AccountState | null, error = '') => {
        request.current++
        verified.current = !!next
        suspend(document.hidden)
        fail(error)
        const prev = active.current
        if (next && prev?.username === next.username && prev.status === next.status && prev.lastLogin === next.lastLogin)
            return
        active.current = next
        storeProfile(undefined)
        change(next)
        document.querySelectorAll<HTMLDialogElement>('dialog.tn-export[open]').forEach(dialog => dialog.close())
    }, [])

    const invalidate = useCallback(() => {
        if (active.current === account) accept(null, '账号状态已变化，请重试。')
    }, [accept, account])

    useEffect(() => {
        async function read() {
            if (document.hidden) return
            const token = ++request.current
            verified.current = false
            try {
                const result = await api.accounts.getState()
                if (token !== request.current) return
                if (result.ok) accept(result.data)
                else accept(null, result.error || '暂时无法确认账号，请重试。')
            } catch {
                if (token === request.current) accept(null, '暂时无法确认账号，请重试。')
            }
        }
        function visible() {
            if (document.hidden) {
                request.current++
                verified.current = false
                suspend(true)
            } else void read()
        }
        const stop = client.onAccountChanged?.(accept)
        let setup = client.state.setup
        const off = client.onState(next => {
            if (next.setup === setup) return
            setup = next.setup
            void read()
        })
        void read()
        window.addEventListener('focus', read)
        document.addEventListener('visibilitychange', visible)
        return () => {
            request.current++
            verified.current = false
            off()
            stop?.()
            window.removeEventListener('focus', read)
            document.removeEventListener('visibilitychange', visible)
        }
    }, [api, retry, client, accept])

    useEffect(() => {
        if (account?.status !== 'signed-in') return
        let live = true, changed = false
        storeProfile(undefined)
        const off = api.messagePreferences.onChanged(value => {
            if (!live || active.current !== account) return
            changed = true
            profile(value)
        })
        void api.messagePreferences.get().then(result => {
            if (!live || changed || active.current !== account) return
            storeProfile({ owner: account, value: result.ok ? result.data : null })
            if (!result.ok) fail(result.error)
        })
        return () => {
            live = false
            off()
        }
    }, [account, api, retry, profile])

    const loading = account === undefined || (account?.status === 'signed-in' && preferences === undefined)
    const need: SettingsRequirement = account?.status !== 'signed-in' ? 'account'
        : !validateRequiredMessagePreferences(preferences ?? null).ok ? 'messages' : null
    return {
        failure, suspended, isCurrent, invalidate, again: () => again(n => n + 1), account, loading, need,
        user: need ? null : (account?.username ?? null), setAccount: accept, profile
    }
}
