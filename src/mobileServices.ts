// The stock mobile components import the main WebView's private preload.
// Plugin frames only have the SDK and browser APIs. Keep this list explicit.
import { connection } from '@theme/connection'
import { exportJson } from './mobileExport'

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
                return exportJson(input as Parameters<typeof exportJson>[0])
            default:
                throw new Error('插件不支持此操作。')
        }
    }
}
