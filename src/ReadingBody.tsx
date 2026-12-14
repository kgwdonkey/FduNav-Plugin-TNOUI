import { useMemo, useState } from 'react'
import { NoticeBody as NativeBody } from '@host/renderer/src/NoticeBody'
import type { Notice, NoticeDetail } from '@host/shared/notices'
import { readableNotice } from './notice'

export function NoticeBody({ detail, notice }: { detail: NoticeDetail; notice: Notice }) {
    const [original, showOriginal] = useState(false)
    const adjusted = useMemo(() => readableNotice(detail, notice.title), [detail, notice.title])
    return (
        <>
            {adjusted !== detail && (
                <div className="tn-paper-settings">
                    <button type="button" aria-pressed={original} onClick={() => showOriginal((v) => !v)}>
                        {original ? '自适应排版' : '原始换行'}
                    </button>
                </div>
            )}
            <NativeBody detail={original ? detail : adjusted} notice={notice} />
        </>
    )
}

const words = new Intl.Segmenter('zh-CN', { granularity: 'word' })
// Give the browser legal break points between words instead of splitting
// Chinese programme names or placing the suffix of a year on a new line.
export function NoticeTitle({ title }: { title: string }) {
    const runs: string[] = []
    for (const part of words.segment(title)) {
        const last = runs.at(-1) ?? ''
        if (
            (/^\d+$/.test(last) && /^[年月日届级]$/.test(part.segment)) ||
            (last.length < 10 && (/[“‘《（【]$/.test(last) || /^[”’》）】，、。；：]/.test(part.segment)))
        ) {
            runs[runs.length - 1] += part.segment
        } else runs.push(part.segment)
    }
    return (
        <>
            {runs.map((run, i) =>
                run.length > 12 || !run.trim() ? (
                    run
                ) : (
                    <span key={i} className="tn-title-word">
                        {run}
                    </span>
                )
            )}
        </>
    )
}
