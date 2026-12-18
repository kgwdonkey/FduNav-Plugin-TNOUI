import { mobile } from './mobile'
import { BusIcon } from './ShuttlePanel'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Size } from './camera'
import { mapScale, maps, siteIds, siteTitles, type Site } from './atlas'
import type { Nav } from './ui'

// Move labels without relayout or overriding their rotation and anchor transforms.
// Older WebViews without individual transforms can still position them via left/top.
const translateLabels = mobile && CSS.supports('translate', '0px')
export function labelPosition(left: number, top: number): CSSProperties {
    return translateLabels ? { translate: `${left}px ${top}px` } : { left, top }
}

// The mobile host serves local images with no-store. Browsers can still
// retain their decoded pixels for many campus changes. Own the visible
// bitmaps directly and release them when their layer leaves the map.
function MapImage({ src, style, className }: { src: string; style?: CSSProperties; className?: string }) {
    const ref = useRef<HTMLCanvasElement>(null)
    const [fallback, setFallback] = useState(false)
    useLayoutEffect(() => {
        const renderer = ref.current?.getContext('bitmaprenderer')
        return () => renderer?.transferFromImageBitmap(null)
    }, [fallback])
    useEffect(() => {
        const node = ref.current
        if (!node) return
        const renderer = node.getContext('bitmaprenderer')
        if (!renderer || typeof createImageBitmap !== 'function') {
            setFallback(true)
            return
        }
        // Preserve the old plate while crossing a resolution threshold.
        delete node.dataset.ready
        const controller = new AbortController()
        const { signal } = controller
        const draw = async () => {
            const response = await fetch(src, { signal })
            if (!response.ok) throw Error('Missing map image')
            const image = await createImageBitmap(await response.blob())
            try {
                if (signal.aborted) return
                node.width = image.width
                node.height = image.height
                renderer.transferFromImageBitmap(image)
                node.dataset.ready = 'true'
            } finally {
                image.close()
            }
        }
        void draw().catch(() => {
            if (!signal.aborted) setFallback(true)
        })
        return () => controller.abort()
    }, [src])
    return fallback ? (
        <img className={className} alt="" style={style} draggable={false} decoding="async" src={src} />
    ) : (
        <canvas className={className} ref={ref} style={style} data-src={src} />
    )
}

// Decode just the detail tiles intersecting the viewport, with bleed on each
// edge and a continuous low-resolution plate while a neighbouring tile loads.
export function SurveyLayer({
    site,
    air,
    k,
    tilt,
    x,
    y,
    size
}: {
    site: Site
    air: boolean
    k: number
    tilt: number
    x: number
    y: number
    size: Size
}) {
    const stem = './atlas/' + site + '-' + (air ? 'air' : 'plan')
    const tiles = []
    const density = k * window.devicePixelRatio
    // The normal plate already has one source pixel per map unit. Only
    // decode 2x tiles when the display actually needs more resolution.
    const detailed = density > 1.2
    const preview = detailed || density <= 0.4
    const marginX = mobile ? 40 : 110
    // On mobile the opaque header and tab bar already cover the vertical edges.
    const marginY = mobile ? 0 : 110
    if (detailed) {
        for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++) {
                const left = x + (i * 768 - 750) * k,
                    top = y + (j * 704 - 710) * k * tilt
                if (
                    left > size.width + marginX ||
                    left + 768 * k < -marginX ||
                    top > size.height + marginY ||
                    top + 704 * k * tilt < -marginY
                )
                    continue
                const src = stem + '-' + i + j + '.webp'
                const style = { left: 768 * i - 0.5, top: 704 * j - 0.5, width: 769, height: 705 }
                tiles.push(<MapImage key={src} src={src} style={style} />)
            }
    }
    return (
        <div
            className="tn-survey"
            style={{ width: 3072, height: 2816, transform: 'scale(' + k + ',' + k * tilt + ')' }}
            aria-hidden
        >
            <MapImage key={stem} src={stem + (preview ? '-preview.webp' : '.webp')} className="tn-plate" />
            {tiles}
        </div>
    )
}
const officialMaps: Record<Site, string> = {
    handan: '_t315/ef/9d/c6542a782237',
    jiangwan: 'c9/cb/c43607a641483',
    fenglin: 'c9/cc/c43607a641484',
    zhangjiang: 'c9/ca/c43607a641482'
}
export function MapLinks({ id }: { id: Site }) {
    const [error, show] = useState('')
    async function open(url: string) {
        show('')
        try {
            const response = await window.plugins!.openLink(url)
            if (response.ok) return
        } catch {}
        show('未能在浏览器打开，请检查网络。')
    }
    return (
        <div className="tn-atlas-links">
            <button
                type="button"
                title="复旦大学四校区航拍图集"
                onClick={() => open('https://m.thepaper.cn/baijiahao_7152818')}
            >
                校园航拍 ↗
            </button>
            <button
                type="button"
                title={'复旦基建处 · ' + siteTitles[id] + '校区地图'}
                onClick={() => open('https://jijian.fudan.edu.cn/' + officialMaps[id] + '/page.htm')}
            >
                校方地图 ↗
            </button>
            {error && <small role="alert">{error}</small>}
        </div>
    )
}
export function CampusTabs({ nav, detail }: { nav: Nav; detail: boolean }) {
    return (
        <div className="tn-sites-row" role="group" aria-label="校区近景">
            {siteIds.map((id) => (
                <button
                    key={id}
                    data-site={id}
                    title={siteTitles[id] + '校区 · ' + maps[id].places.length + ' 处地点'}
                    aria-label={'进入' + siteTitles[id] + '校区'}
                    aria-pressed={detail && id === nav.site}
                    onClick={() => nav.enter(id)}
                >
                    {siteTitles[id]}
                </button>
            ))}
        </div>
    )
}

export function SiteStrip({
    nav,
    detail,
    air,
    toggleAir,
    bus,
    isBus,
    gates,
    toggleGates,
    layerOpen,
    onLayers,
    fit
}: {
    nav: Nav
    detail: boolean
    air: boolean
    toggleAir: () => void
    bus: () => void
    isBus: boolean
    gates: boolean
    toggleGates: () => void
    layerOpen: boolean
    onLayers: () => void
    fit: () => void
}) {
    return (
        <div className="tn-sites">
            <button
                className="tn-layer-tool"
                aria-label="地图图层"
                title="地图图层 (L)"
                aria-pressed={layerOpen}
                onClick={onLayers}
            >
                <svg
                    width="15"
                    height="15"
                    viewBox="0 0 18 18"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    fill="none"
                    aria-hidden
                >
                    <path d="M1 4h4m3 0h9M1 9h9m3 0h4M1 14h4m3 0h9" />
                    <path d="M5 2h3v4H5zM10 7h3v4h-3zM5 12h3v4H5z" />
                </svg>
                图层
            </button>
            {!mobile && <CampusTabs nav={nav} detail={detail} />}
            {detail && (
                <button
                    className="tn-air-switch"
                    title={air ? '还原正上方平面视图' : '立体建筑为示意模型'}
                    aria-label="切换俯视角度"
                    aria-pressed={air}
                    onClick={toggleAir}
                >
                    <svg
                        viewBox="0 0 20 20"
                        width="15"
                        height="15"
                        stroke="currentColor"
                        fill="none"
                        strokeWidth="1.5"
                        aria-hidden
                    >
                        <path d="M2 6l8-4 8 4-8 4zM2 10l8 4 8-4M2 14l8 4 8-4" />
                    </svg>
                    {air ? '平面图' : '斜俯视'}
                </button>
            )}
            {detail && (
                <button className="tn-fit-campus" aria-label="校区全景" title="缩放至整座校区" onClick={fit}>
                    校区全景
                </button>
            )}

            {detail && (
                <button
                    className="tn-gate-tool"
                    title="只看校园出入口，再次点击还原"
                    aria-pressed={gates}
                    aria-label="仅看校门"
                    onClick={toggleGates}
                >
                    <GateIcon />
                    校门
                </button>
            )}
            <button
                className="tn-bus-tool"
                aria-label="查询校车班次"
                title="查看本校区的下一班校车"
                aria-pressed={isBus}
                onClick={bus}
            >
                <BusIcon />
                校车
            </button>
        </div>
    )
}

export function MapKey({ site, air, k }: { site: Site; air: boolean; k: number }) {
    const { metres, width } = mapScale(site, k)
    return (
        <div className="tn-map-key">
            <svg viewBox="0 0 24 32" width="22" height="30" aria-label="上北" role="img">
                <path d="M12 1L22 26 12 21 2 26Z" fill="#f0e6ca" />
                <path d="M12 1L22 26 12 21Z" fill="#4ba5a0" />
                <path d="M1 17H23 M12 21V31" stroke="#91ded9" />
            </svg>
            <span>
                <b>{siteTitles[site]}校区</b>
                <small>{air ? '斜俯视示意' : '平面示意'}</small>
            </span>
            <span className="tn-map-scale">
                ≈ {metres} m<i style={{ width }} />
            </span>
        </div>
    )
}

export function GateIcon() {
    return (
        <svg
            aria-hidden
            width="16"
            height="16"
            viewBox="0 0 20 20"
            stroke="currentColor"
            strokeWidth="1.7"
            fill="none"
            strokeLinecap="square"
            strokeLinejoin="round"
        >
            <path d="M2 17h16M4 16V7h12v9M2 7l8-4 8 4M7 16v-6h6v6M9 5h2" />
        </svg>
    )
}
