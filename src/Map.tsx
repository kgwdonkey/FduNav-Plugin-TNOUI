import { Panel } from './Window'
import { Streets, NearRoad } from './Streets'
import { roadByName, roadAt } from './roads'
import { PlaceInfo, placeBadge } from './PlaceInfo'
import { halls } from './campus'
import { useRef, useState, useEffect, useLayoutEffect, useMemo, type PointerEvent } from 'react'
import {
    building,
    campusOf,
    campuses,
    locations,
    districts,
    grounds,
    byName,
    priority,
    findPlaces,
    type Place
} from './model'
import { edgeSpeed } from './edge'
import { roomsOf } from './schedule'
import { atlas, base, bounds, initial, pan, zoomAt, wheelPixels, clamp, type Camera, type XY } from './camera'
import { Icon, Key, type BoardProps } from './ui'
import { when } from './data'
import { WeatherWidget } from '@host/renderer/src/WeatherWidget'

export type Cameras = { local: Camera; city: Camera }
interface MapProps extends BoardProps {
    detail: boolean
    onDetail: (value: boolean) => void
    selected: string
    select: (s: string) => void
    allow: boolean
    open: boolean
    covered: boolean
    showPlace: boolean
    showTools: boolean
    focusId: number
    cameras: Cameras
    save: (mode: keyof Cameras, c: Camera) => void
    labels: boolean
    toggleLabels: () => void
    searchOpen: boolean
    search: (v: boolean) => void
}
const categories = [
    '全部',
    '教学科研',
    '生活服务',
    '场馆文化',
    '运动园景',
    '出入口',
    '宿舍',
    '校内道路',
    '校区'
]
function PlaceSearch({ nav, search }: { nav: BoardProps['nav']; search: (v: boolean) => void }) {
    const [q, input] = useState(''),
        [kind, filter] = useState('全部'),
        [idx, index] = useState(0)
    const list = useMemo(() => findPlaces(q, kind), [q, kind])
    const ref = useRef<HTMLDivElement>(null)
    const choose = (p: Place) => {
        search(false)
        nav.locate(p.name, !p.id)
    }
    useLayoutEffect(() => {
        if (ref.current) ref.current.scrollTop = 0
    }, [q, kind])
    useLayoutEffect(() => {
        ref.current?.children[idx]?.scrollIntoView({ block: 'nearest' })
    }, [idx])
    return (
        <Panel
            kind="tn-lookup"
            title="地点检索"
            role="search"
            size="column"
            id="search"
            closeName="关闭检索"
            close={() => search(false)}
            extra={<small>{list.length} 项</small>}
        >
            <input
                autoFocus
                type="search"
                placeholder="搜楼名、教室号、光华大道…"
                aria-label="检索校园地点"
                value={q}
                onChange={(e) => {
                    input(e.target.value)
                    index(0)
                }}
                onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return
                    if (e.key === 'Escape') {
                        e.preventDefault()
                        search(false)
                    }
                    if (!list.length) return
                    if (e.key === 'Enter') {
                        e.preventDefault()
                        choose(list[idx])
                    }
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault()
                        index(clamp(idx + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1))
                    }
                }}
            />
            <div className="tn-filters">
                {categories.map((c) => (
                    <button
                        key={c}
                        aria-pressed={kind === c}
                        onClick={() => {
                            filter(c)
                            index(0)
                        }}
                    >
                        {c}
                    </button>
                ))}
            </div>
            <div ref={ref} className="tn-results">
                {list.map((p, i) => (
                    <button key={p.name} data-current={i === idx} onClick={() => choose(p)}>
                        <small>{p.zone}</small>
                        <b>{p.name}</b>
                        <span>{p.kind}</span>
                    </button>
                ))}
                {!list.length && <p>没有匹配地点。试试楼名、道路或校区名称。</p>}
            </div>
        </Panel>
    )
}
export function CampusMap(props: MapProps) {
    const {
        data,
        nav,
        detail,
        onDetail,
        selected,
        select,
        allow,
        open,
        focusId,
        cameras,
        save,
        labels,
        toggleLabels,
        searchOpen,
        search
    } = props
    const mode = detail ? 'local' : 'city'
    const ref = useRef<HTMLDivElement>(null)
    const [size, resize] = useState({ width: innerWidth, height: innerHeight })
    const [camera, setCamera] = useState(() => bounds(cameras[mode], size, detail))
    const [under, setUnder] = useState<Place>()
    const [hint, hover] = useState<{ p: Place; pos: XY } | null>(null)
    const drag = useRef<{ id: number; start: XY; last: XY; moved: boolean } | null>(null)
    const blocked = useRef(false)
    const live = useRef(camera),
        goal = useRef(camera.zoom),
        frame = useRef(0)
    const active = useRef(mode),
        previousFocus = useRef(focusId)
    const k = base(size) * camera.zoom,
        a = atlas(detail)
    const pins = detail ? locations : campuses
    const x = size.width / 2 - camera.x * k,
        y = size.height / 2 - camera.y * k
    const target =
        selected ||
        (detail
            ? (building(data.next?.location ?? '')?.name ?? '光华楼')
            : (campuses.find((p) => p.id === campusOf(data.next?.location ?? ''))?.name ?? '邯郸校区'))
    const picked = byName.get(selected)
    const edge = useRef({ frame: 0, start: 0, last: 0, speed: { x: 0, y: 0 }, changed: false })
    function haltEdge() {
        const run = edge.current
        cancelAnimationFrame(run.frame)
        run.frame = 0
        if (run.changed) persist()
        run.changed = false
    }
    function trackEdge(e: PointerEvent<HTMLDivElement>) {
        if (
            !open ||
            !allow ||
            searchOpen ||
            frame.current ||
            e.pointerType !== 'mouse' ||
            (drag.current && !drag.current.moved)
        ) {
            haltEdge()
            return
        }
        const shelf = document.querySelector<HTMLElement>('.tn-floating')
        const bounds = shelf?.getBoundingClientRect()
        const left =
            bounds && bounds.left < 30 && e.clientY >= bounds.top && e.clientY < bounds.bottom
                ? bounds.right
                : 0
        const top = document.querySelector('.tn-top')?.getBoundingClientRect().bottom ?? 0
        const speed = edgeSpeed(e.clientX, e.clientY, { left, top, right: size.width, bottom: size.height })
        if (!speed.x && !speed.y) {
            haltEdge()
            return
        }
        const run = edge.current
        run.speed = speed
        if (run.frame) return
        run.start = performance.now() + (drag.current ? 65 : 160)
        run.last = run.start
        function tick(now: number) {
            if (document.hidden || !ref.current || ref.current.inert) {
                haltEdge()
                return
            }
            if (now > run.start) {
                const dt = (Math.min(40, now - run.last) * Math.min(1, (now - run.start) / 180)) / 1000
                run.last = now
                const prev = live.current
                const next = pan(prev, { x: run.speed.x * dt, y: run.speed.y * dt }, size, detail)
                if (next.x === prev.x && next.y === prev.y) {
                    haltEdge()
                    return
                }
                if (!run.changed) {
                    hover(null)
                    setUnder(undefined)
                }
                run.changed = true
                commit(next)
            }
            run.frame = requestAnimationFrame(tick)
        }
        run.frame = requestAnimationFrame(tick)
    }
    useEffect(() => {
        haltEdge()
        const end = () => haltEdge()
        document.addEventListener('visibilitychange', end)
        return () => {
            document.removeEventListener('visibilitychange', end)
            cancelAnimationFrame(edge.current.frame)
            edge.current.frame = 0
        }
    }, [open, allow, searchOpen, mode, size, props.showTools])
    function stop() {
        haltEdge()
        cancelAnimationFrame(frame.current)
        frame.current = 0
        goal.current = live.current.zoom
    }
    function commit(c: Camera) {
        live.current = c
        setCamera(c)
    }
    function persist() {
        save(mode, live.current)
    }
    useLayoutEffect(() => {
        const measure = () => {
            const r = ref.current?.getBoundingClientRect()
            if (r?.width && r.height) resize({ width: r.width, height: r.height })
        }
        const observer = new ResizeObserver(measure)
        observer.observe(ref.current!)
        measure()
        return () => observer.disconnect()
    }, [])
    useLayoutEffect(() => {
        stop()
        drag.current = null
        hover(null)
        setUnder(undefined)
        let c = active.current !== mode ? cameras[mode] : live.current
        active.current = mode
        if (previousFocus.current !== focusId && picked) {
            const road = detail && roadByName.get(picked.name)
            const inset = size.width > 720 ? Math.min(215, size.width * 0.18) : 0
            const [l, t, r, b] = road ? road.bounds : [picked.x, picked.y, picked.x, picked.y]
            const zoom = road
                ? Math.min(
                      2.6,
                      (size.width - 2 * inset - 58) / Math.max(1, r - l) / base(size),
                      (size.height * 0.62) / Math.max(1, b - t) / base(size)
                  )
                : detail
                  ? 2
                  : 1.62
            c = {
                x: (l + r) / 2 - inset / (base(size) * zoom),
                y: (t + b) / 2 + (size.width <= 720 ? (size.height * 0.13) / (base(size) * zoom) : 0),
                zoom
            }
        }
        previousFocus.current = focusId
        commit(bounds(c, size, detail))
        goal.current = live.current.zoom
        return () => {
            stop()
            drag.current = null
        }
    }, [mode, focusId, size])
    useEffect(() => {
        if (!open) {
            stop()
            hover(null)
            drag.current = null
        }
        persist()
    }, [open, mode, focusId, size])
    function zoom(z: number, anchor: XY) {
        haltEdge()
        hover(null)
        goal.current = clamp(z, a.min, a.max)
        cancelAnimationFrame(frame.current)
        let last = performance.now()
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
        function tick(time: number) {
            const c = live.current,
                delta = goal.current - c.zoom
            const end = reduced || Math.abs(delta) < 0.001
            const next = end ? goal.current : c.zoom + delta * (1 - Math.exp(-Math.max(8, time - last) / 48))
            last = time
            commit(zoomAt(c, next, anchor, size, detail))
            if (!end) frame.current = requestAnimationFrame(tick)
            else {
                frame.current = 0
                persist()
            }
        }
        frame.current = requestAnimationFrame(tick)
    }
    const center = { x: size.width / 2, y: size.height / 2 }
    function reset() {
        stop()
        commit(bounds(initial(detail), size, detail))
        goal.current = live.current.zoom
        persist()
        hover(null)
    }
    useEffect(() => {
        const node = ref.current!
        const wheel = (e: WheelEvent) => {
            if (!open || node.inert || !allow || !e.deltaY) return
            e.preventDefault()
            if (drag.current) return
            const rect = node.getBoundingClientRect()
            zoom(goal.current * Math.exp(-wheelPixels(e.deltaY, e.deltaMode, size.height) * 0.00185), {
                x: e.clientX - rect.x,
                y: e.clientY - rect.y
            })
        }
        node.addEventListener('wheel', wheel, { passive: false })
        const blur = () => {
            drag.current = null
            stop()
            persist()
            hover(null)
        }
        window.addEventListener('blur', blur)
        return () => {
            node.removeEventListener('wheel', wheel)
            window.removeEventListener('blur', blur)
        }
    }, [open, allow, mode, size, save])
    function start(e: PointerEvent<HTMLDivElement>) {
        if (!allow || !open || drag.current || !(e.button === 0 || e.button === 1) || !e.isPrimary) return
        if (e.button === 1) e.preventDefault()
        stop()
        hover(null)
        blocked.current = false
        const start = { x: e.clientX, y: e.clientY }
        drag.current = { id: e.pointerId, start, last: start, moved: false }
        ;((e.target as Element).closest('button') ?? e.currentTarget).setPointerCapture(e.pointerId)
    }
    function slide(e: PointerEvent<HTMLDivElement>) {
        const d = drag.current
        const pt = { x: e.clientX, y: e.clientY }
        if (!d || d.id !== e.pointerId) return
        if (!d.moved && Math.hypot(pt.x - d.start.x, pt.y - d.start.y) < 4) return
        if (!d.moved && e.type === 'pointermove') e.currentTarget.setPointerCapture(e.pointerId)
        d.moved = true
        blocked.current = true
        commit(pan(live.current, { x: pt.x - d.last.x, y: pt.y - d.last.y }, size, detail))
        d.last = pt
    }
    function finish(e: PointerEvent<HTMLDivElement>) {
        if (drag.current?.id !== e.pointerId) return
        if (e.type === 'lostpointercapture' && e.currentTarget.hasPointerCapture(e.pointerId)) return
        haltEdge()
        if (e.type === 'pointerup') slide(e)
        drag.current = null
        persist()
    }
    const schedule = useMemo(() => {
        const groups = new Map<string, typeof data.items>()
        for (const item of data.items) {
            const keys = roomsOf(item.location).map((room) =>
                detail ? building(room)?.name : campuses.find((p) => p.id === campusOf(room))?.name
            )
            for (const key of new Set(keys)) if (key) groups.set(key, [...(groups.get(key) ?? []), item])
        }
        return groups
    }, [detail, data.items])
    // Rank labels in world space. Moving the camera never changes which of two
    // adjacent labels wins. Reserve extra vertical space for class counters.
    const names = useMemo(() => {
        const taken: { x: number; y: number; w: number; h: number }[] = []
        const sorted: Place[] = pins.slice().sort((a, b) => rank(a) - rank(b))
        function rank(p: Place) {
            return p.name === target
                ? -3
                : ['理科图书馆', '文科图书馆', ...halls].includes(p.name)
                  ? -2
                  : schedule.has(p.name)
                    ? -1
                    : priority(p)
        }
        const result: Place[] = []
        for (const p of sorted) {
            const r = rank(p)
            if (!labels && p.name !== target) continue
            if (
                detail &&
                r >= 0 &&
                ((r >= 100 && k < 1.45) || (r >= 50 && k < 1.06) || (r >= 15 && k < 0.68))
            )
                continue
            const x = p.x * k,
                y = p.y * k,
                w = 22 + Math.min(p.name.length, 10) * 14,
                h = schedule.has(p.name) || r === -2 || !detail ? 48 : 25
            if (
                detail &&
                p.name !== target &&
                taken.some((b) => x < b.x + b.w && b.x < x + w && y < b.y + b.h && b.y < y + h)
            )
                continue
            taken.push({ x, y, w, h })
            result.push(p)
        }
        return result
    }, [pins, detail, k, target, schedule, labels])
    const plan = picked ? (schedule.get(picked.name) ?? []) : []
    const underPoint = (clientX: number, clientY: number) => {
        if (!detail || frame.current || drag.current) return
        const px = (clientX - x) / k,
            py = (clientY - y) / k
        return (
            locations.find((p) => {
                const outline = p.outline
                if (!outline || Math.abs(px - p.x) > 220 || Math.abs(py - p.y) > 160) return false
                let hit = false
                for (let j = outline.length - 2, i = 0; i < outline.length; j = i, i += 2) {
                    const ax = outline[i],
                        ay = outline[i + 1],
                        bx = outline[j],
                        by = outline[j + 1]
                    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) hit = !hit
                }
                return hit
            }) ?? roadAt(px, py, k)
        )
    }
    // Only rasterise the outline around a small footprint, never a full zoomed map.
    function outline(p: Place | undefined, preview = false) {
        const points = p?.outline
        if (!points || !detail) return null
        const xx = points.filter((_, i) => i % 2 === 0),
            yy = points.filter((_, i) => i % 2 === 1)
        const l = Math.min(...xx) - 4,
            t = Math.min(...yy) - 4,
            w = Math.max(...xx) - l + 4,
            h = Math.max(...yy) - t + 4
        return (
            <svg
                className={'tn-outline' + (preview ? ' preview' : '')}
                style={{ left: (l - a.x) * k, top: (t - a.y) * k, width: w * k, height: h * k }}
                viewBox={[l, t, w, h].join(' ')}
                aria-hidden
            >
                <polygon vectorEffect="non-scaling-stroke" points={points.join(' ')} />
            </svg>
        )
    }
    const at = (p: Place) => ({ left: (p.x - a.x) * k, top: (p.y - a.y) * k })
    const visible = open && allow
    return (
        <>
            <div
                className="tn-geography"
                data-background={!props.showTools}
                ref={ref}
                aria-label={detail ? '邯郸校区示意图' : '四校区示意图'}
                inert={!visible || props.covered}
                data-zoom={camera.zoom}
                data-center={camera.x + ',' + camera.y}
                onPointerDown={start}
                onPointerMove={(e) => {
                    slide(e)
                    trackEdge(e)
                    if (
                        !props.showTools ||
                        !detail ||
                        drag.current ||
                        e.pointerType === 'touch' ||
                        frame.current
                    )
                        return
                    const button = (e.target as Element).closest('button')
                    const p = button
                        ? byName.get(button.getAttribute('aria-label') ?? '')
                        : underPoint(e.clientX, e.clientY)
                    if (p !== under) {
                        setUnder(p)
                        hover(p ? { p, pos: { x: e.clientX, y: e.clientY } } : null)
                    }
                }}
                onPointerUp={finish}
                onPointerCancel={finish}
                onLostPointerCapture={finish}
                onPointerLeave={() => {
                    haltEdge()
                    hover(null)
                    setUnder(undefined)
                }}
                onClickCapture={(e) => {
                    if (!props.showTools || (blocked.current && e.detail)) {
                        e.preventDefault()
                        e.stopPropagation()
                    }
                }}
                onClick={(e) => {
                    if (!(e.target as Element).closest('button')) {
                        if (searchOpen) search(false)
                        else {
                            const name = underPoint(e.clientX, e.clientY)?.name ?? ''
                            select(name === selected ? '' : name)
                        }
                    }
                }}
                onDoubleClick={(e) => {
                    if (!(e.target as Element).closest('button'))
                        zoom(live.current.zoom * 1.42, { x: e.clientX, y: e.clientY })
                }}
            >
                <div
                    className={'tn-world ' + mode}
                    style={{
                        width: a.w * k,
                        height: a.h * k,
                        transform: 'translate3d(' + (x + a.x * k) + 'px,' + (y + a.y * k) + 'px,0)'
                    }}
                >
                    <div
                        className="tn-terrain"
                        style={{ width: a.w, height: a.h, transform: 'scale(' + k + ')' }}
                    />
                    {detail && (
                        <Streets
                            atlas={a}
                            k={k}
                            pins={names}
                            labels={labels}
                            selected={selected}
                            hover={under?.name}
                            enabled={props.showTools}
                            select={(name) => {
                                hover(null)
                                select(name)
                                search(false)
                            }}
                        />
                    )}
                    {outline(picked)}
                    {under !== picked && hint && outline(under, true)}
                    {labels &&
                        (!detail || k < 1.6) &&
                        (detail ? grounds : districts).map(([x, y, text, font, deg]) => (
                            <span
                                key={text}
                                className="tn-name"
                                style={{
                                    left: (x - a.x) * k,
                                    top: (y - a.y) * k,
                                    fontSize: font * clamp(k, 0.66, 1.36),
                                    transform: 'translate(-50%,-50%) rotate(' + deg + 'deg)'
                                }}
                            >
                                {text}
                            </span>
                        ))}
                    {names.map((p) => {
                        const sx = p.x * k + x,
                            sy = p.y * k + y
                        if (sx < -190 || sy < -55 || sx > size.width + 30 || sy > size.height + 30)
                            return null
                        const group = schedule.get(p.name) ?? []
                        const course =
                            group.find((i) => i.key === data.next?.key) ??
                            group.find((i) => i.endMinute > data.minute) ??
                            group[0]
                        const info = placeBadge(p.name, data)
                        const marked = p.name === target
                        return (
                            <button
                                key={p.name}
                                type="button"
                                className="tn-pin"
                                tabIndex={props.showTools ? undefined : -1}
                                style={at(p)}
                                data-mark={marked}
                                data-kind={p.kind}
                                aria-label={p.name}
                                aria-pressed={selected === p.name}
                                onPointerEnter={(e) => {
                                    if (!drag.current && !frame.current && e.pointerType !== 'touch')
                                        hover({ p, pos: { x: e.clientX, y: e.clientY } })
                                }}
                                onPointerLeave={() => hover(null)}
                                onClick={() => {
                                    hover(null)
                                    select(p.name === selected ? '' : p.name)
                                    search(false)
                                }}
                            >
                                <i>{marked ? '★' : priority(p) < 30 ? '◆' : '▪'}</i>
                                <b>{p.name}</b>
                                {(course || info) && (
                                    <span>
                                        <Icon name={info?.icon ?? 'calendar'} />
                                        {info?.label ?? (course ? when(course) : '')}
                                    </span>
                                )}
                            </button>
                        )
                    })}
                </div>
            </div>
            {visible && !props.covered && props.showTools && hint && !searchOpen && (
                <div
                    className="tn-map-tip"
                    role="tooltip"
                    style={{
                        left: clamp(hint.pos.x + 17, 4, Math.max(4, size.width - 252)),
                        top: hint.pos.y > size.height - 134 ? hint.pos.y - 112 : hint.pos.y + 18
                    }}
                >
                    <b>{hint.p.name}</b>
                    <p>
                        {hint.p.zone}　·　{hint.p.kind}
                    </p>
                    <em>点击</em>
                    {hint.p.kind === '校内道路' ? '查看沿路地标' : '查看地点'}　<em>拖动</em>平移地图
                </div>
            )}
            {visible && !props.covered && props.showTools && (
                <div className="tn-tools">
                    <button className="tn-map-toggle" aria-label="切换地图" onClick={() => onDetail(!detail)}>
                        <Icon name="compass" />
                        {detail ? '四校区' : '邯郸近景'}
                    </button>
                    <Key title="检索地点" icon="search" act={() => search(!searchOpen)} active={searchOpen} />
                    <Key
                        title="切换地名"
                        icon={labels ? 'eye' : 'eye-off'}
                        active={labels}
                        act={toggleLabels}
                    />
                    <Key title="放大地图" icon="plus" act={() => zoom(goal.current * 1.28, center)} />
                    <Key title="缩小地图" icon="minimize" act={() => zoom(goal.current / 1.28, center)} />
                    <button className="tn-scale" title="地图复位" aria-label="地图复位" onClick={reset}>
                        <Icon name="reset" />
                        {Math.round(camera.zoom * 100)}%
                    </button>
                    <Key title="校区与楼宇" icon="map-pin" act={() => nav.go('area')} />
                    <Key title="仪表盘组件" icon="panel" act={() => nav.go('desk')} />
                    <small>© OSM · DataV</small>
                </div>
            )}
            {visible && props.showTools && searchOpen && <PlaceSearch nav={nav} search={search} />}
            {visible && props.showPlace && picked && !searchOpen && (
                <Panel
                    kind="tn-place"
                    title={picked.name}
                    label="地点详情"
                    id="place"
                    size="short"
                    closeName="关闭地点"
                    close={() => select('')}
                >
                    <div className="tn-place-body">
                        <div className="tn-place-kind">
                            <b>{picked.zone}</b>　{picked.kind}
                            <small>{picked.approx ? '近似位置' : (picked.address ?? '邯郸校区')}</small>
                        </div>
                        <PlaceInfo name={picked.name} data={data} />
                        <NearRoad name={picked.name} nav={nav} />
                        {picked.kind === '校内道路' ? null : plan.length ? (
                            plan.map((c) => (
                                <button className="tn-action" key={c.key} onClick={() => nav.go('calendar')}>
                                    <time>{when(c)}</time>
                                    <span>{c.title}</span>
                                    <Icon name="chevron" />
                                </button>
                            ))
                        ) : (
                            <p>
                                {data.errors.table || data.errors.events
                                    ? '今日日程暂未完整载入'
                                    : '该地点暂无匹配的今日安排'}
                            </p>
                        )}
                        <div className="tn-switches">
                            <button onClick={() => nav.locate(picked.name, !picked.id)}>居中定位</button>
                            {picked.id === 'handan' && (
                                <button onClick={() => onDetail(true)}>进入校区</button>
                            )}
                            <button onClick={() => nav.go('area')}>地点资料</button>
                        </div>
                    </div>
                </Panel>
            )}
        </>
    )
}

export function AreaPanel({ data, nav, selected, detail }: MapProps) {
    const [version, set] = useState(0)
    const [name, pick] = useState(selected || (detail ? '光华楼' : '邯郸校区'))
    const [query, search] = useState('')
    const visible = useMemo(() => findPlaces(query), [query])
    const p: Place = byName.get(name) ?? campuses[0]
    const list = data.items.filter((x) =>
        roomsOf(x.location).some((room) => (p.id ? campusOf(room) === p.id : building(room)?.name === p.name))
    )
    return (
        <div className="tn-area">
            <div className="tn-area-toolbar">
                <input
                    type="search"
                    aria-label="筛选地点"
                    placeholder="楼名、简称或楼号"
                    value={query}
                    onChange={(e) => {
                        search(e.target.value)
                        const first = findPlaces(e.target.value)[0]
                        if (first) pick(first.name)
                    }}
                />
                <select aria-label="定位" value={name} onChange={(e) => pick(e.target.value)}>
                    {visible.map((o) => (
                        <option key={o.name} value={o.name}>
                            {o.zone} · {o.name}
                        </option>
                    ))}
                </select>
                <button
                    className="secondary-button"
                    disabled={!visible.length}
                    onClick={() => nav.locate(name, !p.id)}
                >
                    在地图上查看
                </button>
                <button
                    className="secondary-button"
                    onClick={() => {
                        set((v) => v + 1)
                        data.refreshLibrary()
                    }}
                >
                    刷新服务
                </button>
            </div>
            {visible.length ? (
                <section>
                    <h2>
                        {p.name}　
                        <small>
                            {p.zone} · {p.kind}
                        </small>
                    </h2>
                    {p.name === '光华楼' && (
                        <img
                            className="tn-area-photo"
                            alt="复旦大学光华楼"
                            src="./media/Guanghua-Roalood.jpg"
                        />
                    )}
                    <p>
                        {p.address ?? '邯郸校区 · ' + p.zone}
                        {p.approx ? '　按校图标示大致位置' : ''}
                    </p>
                    {p.aliases && (
                        <p>
                            常用名称　
                            <span className="tn-accent">{p.aliases.split(' ').slice(0, 4).join(' · ')}</span>
                        </p>
                    )}
                    <PlaceInfo name={p.name} data={data} />
                    <NearRoad name={p.name} nav={nav} />
                    {list.map((a) => (
                        <button key={a.key} className="tn-action" onClick={() => nav.go('calendar')}>
                            {when(a)}　{a.title}　{a.location}
                        </button>
                    ))}
                    {!list.length && p.kind !== '校内道路' && <p>没有匹配该地点的日程。</p>}
                </section>
            ) : (
                <p>没有匹配地点。</p>
            )}
            <section>
                <WeatherWidget refreshVersion={version} />
            </section>
            <section>
                <div className="tn-library-list">
                    <h2>各馆在馆人数</h2>
                    {data.library.map((item) => (
                        <p key={item.id}>
                            {item.name}　<b>{item.count == null ? '—' : item.count + ' 人'}</b>
                        </p>
                    ))}
                    <button
                        disabled={data.libBusy}
                        className="secondary-button"
                        onClick={data.refreshLibrary}
                    >
                        刷新人数
                    </button>
                </div>
            </section>
            <button className="secondary-button" onClick={() => nav.go('card')}>
                校园卡服务
            </button>
            <p>示意图仅供查看。© OpenStreetMap contributors · DataV</p>
        </div>
    )
}
