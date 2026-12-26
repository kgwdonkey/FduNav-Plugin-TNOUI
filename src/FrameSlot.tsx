import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { usePluginAppearance } from './pluginAppearance'
import type { PluginRoute } from '@host/shared/plugins'
import type { PluginClient, PluginSettingRoute, PluginDragRegion } from './sdk'

export function visibleRegion(
    rect: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>,
    w: number,
    h: number
): PluginDragRegion | null {
    const x = Math.max(0, Math.ceil(rect.left)),
        y = Math.max(0, Math.ceil(rect.top))
    const width = Math.floor(Math.min(rect.right, w) - x),
        height = Math.floor(Math.min(rect.bottom, h) - y)
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null
    return { x, y, width, height }
}

// Host layers are siblings of this frame. The SDK owns their identities, permissions and storage.
export function FrameSlot({
    client,
    route,
    kind,
    reopen,
    isCurrent,
    onHost
}: {
    client: PluginClient
    route: PluginRoute
    kind: 'page' | 'settings'
    reopen?: RefObject<(() => void) | null>
    isCurrent?: () => boolean
    onHost: () => void
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [error, setError] = useState('')
    const [waiting, setWaiting] = useState(false)
    const [retry, setRetry] = useState(0)
    const links = kind === 'settings' ? client.state.settings : client.state.pages
    usePluginAppearance(error ? undefined : links?.find((link) => link.route === route)?.pluginId, 14)
    useLayoutEffect(() => {
        const node = ref.current!
        let failed = false, closed = false, mounted = false, reopenPage = false
        let opening: Promise<void> | undefined
        let latest: Promise<void> | undefined
        let attempts = 0, timer = 0, frame = 0, previous = ''
        const actions = kind === 'page' ? client.pages : client.settings
        function close() {
            if (mounted || opening) void actions.close().catch(() => {})
            mounted = false
            opening = latest = undefined
            previous = ''
        }
        function fail(error: unknown) {
            failed = true
            close()
            setWaiting(false)
            setError(error instanceof Error ? error.message : '无法加载扩展页面')
        }
        function resume() {
            window.clearTimeout(timer)
            timer = 0
            cancelAnimationFrame(frame)
            update()
        }
        function waitForSetup(error: unknown) {
            const delay = kind === 'settings' && isCurrent
                ? client.settings.retryDelay?.(attempts, error) : undefined
            if (delay === undefined) return fail(error)
            attempts++
            setWaiting(true)
            timer = window.setTimeout(resume, delay)
        }
        function update() {
            frame = 0
            if (closed || failed || timer || opening) return
            if (document.hidden || !document.documentElement.getClientRects().length || !document.body.clientWidth) return
            // The sibling frame must never cover a title, action row or clipped
            // section when its owner shrinks or scrolls.
            const rect = node.getBoundingClientRect()
            const clip = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
            for (let el = node.parentElement; el; el = el.parentElement) {
                const style = getComputedStyle(el)
                if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
                const box = el.getBoundingClientRect()
                if (style.overflowX !== 'visible') {
                    clip.left = Math.max(clip.left, box.left + el.clientLeft)
                    clip.right = Math.min(clip.right, box.left + el.clientLeft + el.clientWidth)
                }
                if (style.overflowY !== 'visible') {
                    clip.top = Math.max(clip.top, box.top + el.clientTop)
                    clip.bottom = Math.min(clip.bottom, box.top + el.clientTop + el.clientHeight)
                }
            }
            const region = visibleRegion(clip, innerWidth, innerHeight)
            if (!region) {
                close()
                return
            }
            const key = JSON.stringify(region)
            if (!reopenPage && key === previous) return
            if (!mounted && attempts && (!isCurrent?.() || client.state.setup)) {
                waitForSetup(Error('请先完成账号与消息偏好设置。'))
                return
            }
            previous = key
            if (mounted && !reopenPage) {
                const rpc = actions.setRegion(region)
                latest = rpc
                void rpc.catch(error => {
                    if (rpc === latest) fail(error)
                })
                return
            }
            reopenPage = false
            latest = undefined
            const rpc = kind === 'page'
                ? client.pages.open(route, region)
                : client.settings.mount(route as PluginSettingRoute, region)
            opening = rpc
            void rpc.then(() => {
                if (opening !== rpc) return
                opening = undefined
                mounted = true
                attempts = 0
                setWaiting(false)
                schedule()
            }, error => {
                if (opening !== rpc) return
                opening = undefined
                previous = ''
                waitForSetup(error)
            })
        }
        function schedule() {
            if (!closed && !failed && !timer && !frame) frame = requestAnimationFrame(update)
        }
        function revisit() {
            if (document.hidden || closed || failed) return
            if (!mounted && !opening && !timer) resume()
            else schedule()
        }
        const stopPreferences = kind === 'settings' && client.settings.onPreferencesChanged?.(() => {
            if (timer && !client.state.setup && isCurrent?.()) resume()
        })
        if (reopen) {
            reopen.current = () => {
                reopenPage = true
                schedule()
            }
        }
        // ResizeObserver does not see a position-only title-bar drag.
        // Coalesce into the next frame without closing the mounted provider.
        const panel = node.closest('.tn-floating')
        panel?.addEventListener('tn-panel-move', schedule)
        const observer = new ResizeObserver(schedule)
        observer.observe(node)
        observer.observe(document.documentElement)
        for (let parent = node.parentElement; parent; parent = parent.parentElement) observer.observe(parent)
        const intersections = new IntersectionObserver(schedule)
        intersections.observe(node)
        document.addEventListener('transitionend', schedule, true)
        window.visualViewport?.addEventListener('resize', schedule)
        void document.fonts.ready.then(() => {
            if (!closed) schedule()
        })
        document.addEventListener('visibilitychange', revisit)
        window.addEventListener('focus', revisit)
        window.addEventListener('resize', schedule)
        window.addEventListener('scroll', schedule, true)
        update()
        return () => {
            closed = true
            window.clearTimeout(timer)
            if (stopPreferences) stopPreferences()
            if (reopen) reopen.current = null
            panel?.removeEventListener('tn-panel-move', schedule)
            observer.disconnect()
            intersections.disconnect()
            document.removeEventListener('transitionend', schedule, true)
            window.visualViewport?.removeEventListener('resize', schedule)
            cancelAnimationFrame(frame)
            document.removeEventListener('visibilitychange', revisit)
            window.removeEventListener('focus', revisit)
            window.removeEventListener('resize', schedule)
            window.removeEventListener('scroll', schedule, true)
            close()
        }
    }, [client, kind, route, retry, reopen, isCurrent])
    return (
        <div className="frame-slot" ref={ref}>
            {error ? (
                <div role="alert">
                    {error}{' '}
                    <button
                        onClick={() => {
                            setError('')
                            setRetry((x) => x + 1)
                        }}
                    >
                        重试
                    </button>
                    <button onClick={onHost}>打开宿主</button>
                </div>
            ) : (
                <span role="status">{waiting ? '正在等待主窗口确认账号与消息偏好…' : '载入扩展页面…'}</span>
            )}
        </div>
    )
}
