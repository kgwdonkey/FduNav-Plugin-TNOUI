// The stock mobile components import the main WebView's private preload.
// Plugin frames only have the SDK and browser APIs. Keep this list explicit.
import { connection } from './connection'

export const argv: string[] = []

function copy(text: string) {
    const active = document.activeElement
    const field = document.createElement('textarea')
    field.readOnly = true
    field.value = text
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    const parent = document.querySelector('dialog[open]') ?? document.body
    parent.append(field)
    try {
        field.focus({ preventScroll: true })
        field.select()
        field.setSelectionRange(0, text.length)
        return document.execCommand('copy')
    } finally {
        field.remove()
        if (active instanceof HTMLElement) active.focus({ preventScroll: true })
    }
}

async function exportJson({ filename, value }: { filename: string; value: unknown }) {
    const json = JSON.stringify(value, null, 2)
    const files = [new File([json], filename, { type: 'application/json' })]
    try {
        if (navigator.canShare?.({ files })) {
            await navigator.share({ files })
            return
        }
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
    }
    // WebViews may disable downloads and Web Share for sandboxed frames.
    const dialog = document.createElement('dialog')
    dialog.className = 'tn-export'
    dialog.setAttribute('aria-label', filename)
    const field = document.createElement('textarea')
    field.readOnly = true
    field.value = json
    field.setAttribute('aria-label', 'JSON 内容')
    const button = document.createElement('button')
    button.textContent = '复制 JSON'
    button.onclick = () => {
        if (copy(json)) button.textContent = '已复制'
        else {
            field.select()
            button.textContent = '请长按复制'
        }
    }
    const close = document.createElement('button')
    close.textContent = '关闭'
    close.onclick = () => dialog.close()
    dialog.onclose = () => dialog.remove()
    dialog.append(filename, field, button, close)
    document.body.append(dialog)
    dialog.showModal()
}

export const ipcRenderer = {
    async invoke(channel: string, input?: unknown) {
        switch (channel) {
            case 'mobile:dashboard':
                return { ok: true, data: await (await connection).storage.get('dashboard') }
            case 'mobile:save-dashboard':
                await (await connection).storage.set('dashboard', input)
                return { ok: true }
            case 'mobile:clipboard':
                return { ok: typeof input === 'string' && copy(input) }
            case 'mobile:export':
                await exportJson(input as Parameters<typeof exportJson>[0])
                return { ok: true }
            default:
                throw new Error('插件不支持此操作。')
        }
    }
}
