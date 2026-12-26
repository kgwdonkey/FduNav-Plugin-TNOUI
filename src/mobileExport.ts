type Outcome = { ok: true; data: 'shared' | 'copied' }
    | { ok: false; cancelled: true; data: 'cancelled' | 'manual' }

const cancel = (manual = false): Outcome => ({ ok: false, cancelled: true, data: manual ? 'manual' : 'cancelled' })

export async function exportJson({ filename, value }: { filename: string; value: unknown }): Promise<Outcome> {
    const json = JSON.stringify(value, null, 2)
    if (typeof json !== 'string' || !filename.endsWith('.json')) throw Error('无法导出 JSON。')
    try {
        const files = [new File([json], filename, { type: 'application/json' })]
        if (navigator.canShare?.({ files })) {
            await navigator.share({ files })
            return { ok: true, data: 'shared' }
        }
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return cancel()
    }
    if (document.hidden) return cancel()
    const dialog = document.createElement('dialog')
    dialog.className = 'tn-export'
    dialog.setAttribute('aria-label', filename)
    const field = document.createElement('textarea')
    field.readOnly = true
    field.value = json
    field.setAttribute('aria-label', 'JSON 内容')
    const button = document.createElement('button')
    button.textContent = '复制 JSON'
    let outcome = cancel()
    button.onclick = () => {
        field.focus({ preventScroll: true })
        field.select()
        field.setSelectionRange(0, field.value.length)
        let copied = false
        try { copied = document.execCommand('copy') } catch {}
        outcome = copied ? { ok: true, data: 'copied' } : cancel(true)
        button.textContent = copied ? '已复制' : '请长按复制'
    }
    const close = document.createElement('button')
    close.textContent = '关闭'
    close.onclick = () => dialog.close()
    dialog.append(filename, field, button, close)
    document.body.append(dialog)
    const hide = () => { if (document.hidden) dialog.close() }
    document.addEventListener('visibilitychange', hide)
    try {
        const closed = new Promise<void>(resolve => dialog.addEventListener('close', () => resolve(), { once: true }))
        dialog.showModal()
        await closed
        return outcome
    } finally {
        document.removeEventListener('visibilitychange', hide)
        field.value = ''
        dialog.remove()
    }
}
