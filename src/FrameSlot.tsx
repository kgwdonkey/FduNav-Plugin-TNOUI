import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { usePluginAppearance } from './pluginAppearance'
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
    onHost
}: {
    client: PluginClient
    route: string
    kind: 'page' | 'settings'
    reopen?: RefObject<(() => void) | null>
    onHost: () => void
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [error, setError] = useState('')
    const [retry, setRetry] = useState(0)
    const links = kind === 'settings' ? client.state.settings : client.state.pages
    usePluginAppearance(error ? undefined : links?.find((link) => link.route === route)?.pluginId, 14)
    useLayoutEffect(() => {
        const node = ref.current!
        let failed = false
        let mounted: Promise<void> | undefined
        let latest: Promise<void> | undefined
        let closed = false,
            frame = 0,
            previous = ''
        const actions = kind === 'page' ? client.pages : client.settings
        function close() {
            if (mounted) void actions.close().catch(() => {})
            mounted = latest = undefined
            previous = ''
        }
        function update(reopenPage = false) {
            frame = 0
            if (closed || failed) return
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
            previous = key
            const rpc = mounted && !reopenPage
                ? actions.setRegion(region)
                : kind === 'page'
                  ? client.pages.open(route, region)
                  : client.settings.mount(route as PluginSettingRoute, region)
            if (!mounted || reopenPage) mounted = rpc
            latest = rpc
            void rpc.catch((e) => {
                if (rpc !== mounted && rpc !== latest) return
                failed = true
                close()
                setError(e instanceof Error ? e.message : '无法加载扩展页面')
            })
        }
        function schedule() {
            if (!closed && !failed && !frame) frame = requestAnimationFrame(() => update())
        }
        if (reopen) {
            reopen.current = () => {
                cancelAnimationFrame(frame)
                update(true)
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
        window.addEventListener('resize', schedule)
        window.addEventListener('scroll', schedule, true)
        update()
        return () => {
            closed = true
            if (reopen) reopen.current = null
            panel?.removeEventListener('tn-panel-move', schedule)
            observer.disconnect()
            intersections.disconnect()
            document.removeEventListener('transitionend', schedule, true)
            window.visualViewport?.removeEventListener('resize', schedule)
            cancelAnimationFrame(frame)
            window.removeEventListener('resize', schedule)
            window.removeEventListener('scroll', schedule, true)
            close()
        }
    }, [client, kind, route, retry, reopen])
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
                <span role="status">载入扩展页面…</span>
            )}
        </div>
    )
}
