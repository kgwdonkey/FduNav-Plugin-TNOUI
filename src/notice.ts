import type { NoticeBodyNode as Node, NoticeDetail } from '@host/shared/notices'

const normalize = (s: string) =>
    s
        .normalize('NFKC')
        .replace(/[\s\u200b\ufeff]/gu, '')
        .replace(/[—–−－]/g, '-')
function empty(n: Node): boolean {
    if (n.type === 'text') return !normalize(n.text)
    return n.type === 'element' && /^(p|span|div|br|strong|b|em|i|u)$/.test(n.tag) && n.children.every(empty)
}
function textOf(n: Node): string {
    if (n.type === 'text') return n.text
    if (n.type !== 'element' || !/^(p|span|div|br|strong|b|em|i|u|h[2-4])$/.test(n.tag)) return '\uFFFC'
    return n.children.map(textOf).join('')
}
function withoutHeading(lines: string[], title: string) {
    const expected = normalize(title)
    if (expected.length < 6) return lines
    let found = ''
    for (let i = 0; i < Math.min(lines.length, 8); i++) {
        found += normalize(lines[i])
        if (!expected.startsWith(found)) break
        if (expected === found && lines.slice(i + 1).some((x) => normalize(x))) return lines.slice(i + 1)
    }
    return lines
}
const section =
    /^(?:第[一二三四五六七八九十百\d]+[章节部分]|[一二三四五六七八九十百]+[、.．]|[（(][一二三四五六七八九十]+[）)])/u
const list = /^(?:[①-⑳]|[-•●◆☆※]|[（(]\d+[）)]|\d{1,2}[、.．](?!\d)|附件[：:\d一二三])/u
const numbered = /^\d{1,2}[.．](?!\d)/
const heading = (s: string) =>
    s.length <= 30 && (section.test(s) || numbered.test(s)) && !/[，。；！？]/.test(s)
function flow(raw: string, title: string): Node[] | null {
    // Only reflow Chinese prose with repeated short hard wraps. Leave source
    // code, aligned columns, and intentional short lines untouched.
    if (raw.length > 200000 || /[\t]| {3,}\S|[{}]|=>|^\s*#include/m.test(raw)) return null
    const source = raw.trim().split(/\r\n?|\n/)
    const lines = withoutHeading(source, title)
    const wrapped = lines.filter(
        (line) => /[\u3400-\u9fff]/.test(line) && line.length >= 17 && line.length <= 75
    )
    if (wrapped.length < 3 || !/[。；，：]/.test(raw)) return null
    const blocks: string[] = []
    let previous = ''
    for (const line of lines) {
        const s = line.trim()
        if (!s) {
            previous = ''
            continue
        }
        if (
            previous.length < 14 ||
            heading(previous) ||
            /[。；：！？!?:][”’》」）)]?$/.test(previous) ||
            section.test(s) ||
            list.test(s) ||
            /^(?:\s{2,}|　)/.test(line)
        ) {
            blocks.push(s)
        } else {
            const space = /[A-Za-z]$/.test(previous) && /^[A-Za-z]/.test(s) && !/[/:@]/.test(previous)
            blocks[blocks.length - 1] += (space ? ' ' : '') + s
        }
        previous = s
    }
    return blocks.map((text) => ({
        type: 'element',
        tag: heading(text) ? 'h3' : 'p',
        children: [{ type: 'text', text }]
    }))
}

export function readableNotice(detail: NoticeDetail, title: string): NoticeDetail {
    const original = detail.body
    let body = original.slice()
    if (!body.length && detail.content.trim()) {
        const adjusted = flow(detail.content, title)
        return adjusted ? { ...detail, body: adjusted } : detail
    }
    const start = body.findIndex((n) => !empty(n))
    const end = body.findLastIndex((n) => !empty(n))
    if (start < 0) return detail
    body = body.slice(start, end + 1)
    const first = body[0]
    if (!first) return detail
    let adjusted = false
    if (
        first.type === 'text' ||
        (first.type === 'element' && first.tag === 'pre' && first.children.every((n) => n.type === 'text'))
    ) {
        const parts = flow(first.type === 'text' ? first.text : first.children.map(textOf).join(''), title)
        if (parts?.length) {
            body = [...parts, ...body.slice(1)]
            adjusted = true
        }
    }
    if (
        !adjusted &&
        body.length > 1 &&
        normalize(title).length >= 6 &&
        normalize(textOf(first)) === normalize(title)
    ) {
        const next = body.findIndex((n, i) => i > 0 && !empty(n))
        if (next >= 0) body = body.slice(next)
    }
    if (!body.length || (!adjusted && body.length === original.length)) return detail
    return { ...detail, body }
}
