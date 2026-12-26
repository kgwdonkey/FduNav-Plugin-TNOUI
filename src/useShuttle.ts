import { useEffect, useMemo, useRef, useState } from 'react'
import { bundled, parsePages, parseSourceLink, schedulePage, schedulePeriod, shanghai, type Timetable } from './shuttle'
import type { PluginClient } from './sdk'

async function readPublished(client: PluginClient): Promise<Timetable> {
    // Fixed public source. Never send a session, location or identity to the timetable server.
    const html = await client.net.fetch({
        url: schedulePage,
        method: 'GET',
        responseType: 'text',
        timeoutMs: 10000
    })
    if (!html.ok || typeof html.body !== 'string') throw Error('page unavailable')
    const url = parseSourceLink(html.body)
    const period = schedulePeriod(html.body)
    const pdf = await client.net.fetch({ url, method: 'GET', responseType: 'base64', timeoutMs: 15000 })
    if (
        !pdf.ok ||
        typeof pdf.body !== 'string' ||
        pdf.body.length > 3500000 ||
        !pdf.body.startsWith('JVBERi0')
    )
        throw Error('no PDF')
    const raw = Uint8Array.from(atob(pdf.body), (c) => c.charCodeAt(0))
    const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const task = pdfjs.getDocument({
        data: raw,
        useSystemFonts: true,
        disableFontFace: true,
        useWorkerFetch: false,
        enableXfa: false,
        stopAtErrors: true
    })
    task.onPassword = () => {
        void task.destroy()
    }
    try {
        const doc = await task.promise
        if (doc.numPages < 1 || doc.numPages > 20) throw Error('invalid size')
        const pages = []
        for (let n = 1; n <= doc.numPages; n++) {
            const page = await doc.getPage(n)
            const data = await page.getTextContent()
            if (data.items.length > 2000) throw Error('invalid layout')
            pages.push(
                data.items.flatMap((t) => ('str' in t ? [{ str: t.str, transform: t.transform }] : []))
            )
            page.cleanup()
        }
        return parsePages(pages, period)
    } finally {
        await task.destroy()
    }
}
const original = { table: bundled, stamp: 0, busy: false, error: false }
export function useShuttle(client: PluginClient, user: string | null, now: Date, canRefresh: boolean) {
    const [state, set] = useState(original)
    const request = useRef(0),
        pending = useRef(false)
    const clock = useMemo(() => shanghai(now), [now])
    useEffect(() => {
        set(original)
        pending.current = false
        return () => {
            request.current++
        }
    }, [user])
    async function refresh() {
        if (!user || !canRefresh || pending.current) return
        const id = ++request.current
        pending.current = true
        set((s) => ({ ...s, busy: true, error: false }))
        try {
            const table = await readPublished(client)
            if (id === request.current) set({ table, stamp: Date.now(), busy: false, error: false })
        } catch {
            if (id === request.current) set((s) => ({ ...s, busy: false, error: true }))
        } finally {
            if (id === request.current) pending.current = false
        }
    }
    return { ...state, canRefresh, clock, refresh }
}
