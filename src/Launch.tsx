import { mobile } from './mobile'
import { useEffect, useState } from 'react'
import type { PluginClient } from './sdk'
import { Brand } from './ui'

const plates = [
    [
        'Guanghua-Dusk',
        '光华楼的灯，一盏接一盏亮了。',
        '暮色沿着草坪，漫过最后一排单车。',
        '下课铃响，晚霞还在窗上。'
    ],
    [
        'Jiangwan-FirstLight',
        '晨光掠过水面，照亮了第一排书架。',
        '翻过扉页，新的一天开始了。',
        '图书馆前，水面映着清晨的钟。'
    ],
    [
        'Zibin-Rain',
        '梧桐叶上的雨，落在晚归的伞面。',
        '草坪那一头，子彬院还亮着灯。',
        '雨声渐轻，窗内传来翻书声。'
    ]
] as const
let next = 0
export function firstLaunch() {
    try {
        if (sessionStorage.getItem('tn-launch-130')) return false
        sessionStorage.setItem('tn-launch-130', 'shown')
        return true
    } catch {
        return true
    }
}
export function Launch({
    ready,
    close,
    client
}: {
    ready: boolean
    close: () => void
    client: PluginClient
}) {
    const [number, choose] = useState<number>()
    const [art, loaded] = useState(false)
    const [linger, elapsed] = useState(false)
    const [out, leave] = useState(false)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    useEffect(() => {
        let live = true
        const key = 'artwork-index'
        const show = (v: unknown) => {
            if (!live) return
            live = false
            const count = plates.length * (plates[0].length - 1)
            const index = typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v % count : next
            next = (index + 1) % count
            choose(index)
            void client.storage.set(key, next).catch(() => {})
        }
        const fallback = setTimeout(() => show(next), 300)
        void client.storage.get(key).then(show, () => show(next))
        return () => {
            live = false
            clearTimeout(fallback)
        }
    }, [client])
    useEffect(() => {
        const id = setTimeout(() => elapsed(true), reduced ? 450 : 3200)
        const max = setTimeout(() => leave(true), 5500)
        const key = (e: KeyboardEvent) => {
            if (['Escape', 'Enter', ' '].includes(e.key)) {
                e.preventDefault()
                e.stopImmediatePropagation()
                leave(true)
            }
        }
        window.addEventListener('keydown', key, true)
        return () => {
            clearTimeout(id)
            clearTimeout(max)
            window.removeEventListener('keydown', key, true)
        }
    }, [reduced])
    useEffect(() => {
        if (art && ready && linger) leave(true)
    }, [art, ready, linger])
    useEffect(() => {
        if (!out) return
        const id = setTimeout(close, reduced ? 0 : 560)
        return () => clearTimeout(id)
    }, [out, close, reduced])
    const scene = plates[(number ?? 0) % plates.length]
    const motto = scene[1 + Math.floor((number ?? 0) / plates.length)]
    return (
        <section
            className={'tn-launch' + (out ? ' leaving' : '')}
            data-scene={scene[0]}
            role="dialog"
            aria-label="FduNav 开屏"
        >
            {number !== undefined && (
                <img
                    className="tn-launch-art"
                    src={'./media/' + scene[0] + '.png'}
                    alt=""
                    onLoad={() => loaded(true)}
                    onError={(e) => {
                        if (!e.currentTarget.src.endsWith('/Guanghua-Dusk.png'))
                            e.currentTarget.src = './media/Guanghua-Dusk.png'
                        else loaded(true)
                    }}
                />
            )}
            <div className="tn-launch-bezel" />
            <div className="tn-boot-status">
                <span role="status">{number === undefined ? '正在载入校园图景…' : motto}</span>
                <div className="tn-boot-meter" aria-hidden>
                    <i style={{ width: out ? '100%' : ready && art ? '96%' : art ? '64%' : '32%' }} />
                </div>
            </div>
            <div className="tn-boot-brand">
                <div className="tn-boot-label">
                    <Brand /> FUDAN UNIVERSITY
                </div>
                <h1>
                    Fdu<span>Nav</span>
                </h1>
                <div className="tn-boot-cn">
                    新秩序 <span>·</span> 复旦校园
                </div>
            </div>
            <div className="tn-boot-quote">
                <b>博学而笃志，切问而近思。</b>
                <small>复旦大学校训</small>
            </div>
            <button type="button" aria-label="跳过开屏" onClick={() => leave(true)}>
                跳过{!mobile && <kbd>Esc</kbd>}
            </button>
        </section>
    )
}
