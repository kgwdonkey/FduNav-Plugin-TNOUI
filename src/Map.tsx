import {
    maps,
    siteTitles,
    siteIds,
    roofY,
    footprint,
    containsPoint,
    surveyBounds,
    type Site,
    type View
} from './atlas'
import { LayerPanel, type useMapLayers } from './MapLayers'
import { labelOn, layerOf, togglePoint } from './layers'
import { BusIcon } from './ShuttlePanel'
import { stopByName } from './stops'
import { nearestDeparture, routeQuery } from './shuttle'
import { GateIcon, MapKey, MapLinks, SurveyLayer, CampusTabs, SiteStrip, labelPosition } from './MapSurface'
import { Panel } from './Window'
import { Streets, NearRoad } from './Streets'
import { gateLabels, roadByName, roadAt, type MapPin } from './roads'
import { PlaceInfo, placeBadge } from './PlaceInfo'
import { halls } from './campus'
import { useRef, useState, useEffect, useLayoutEffect, useMemo, type PointerEvent } from 'react'
import {
    building,
    campusOf,
    campuses,
    districts,
    grounds,
    byName,
    priority,
    findPlaces,
    type Place
} from './model'
import { edgeSpeed } from './edge'
import { agendaSize, indexMapAgenda } from './mapAgenda'
import { DailyLocationList, PinTimes } from './MapAgendaView'
import { mobile } from './mobile'
import {
    atlas,
    base,
    bounds,
    fitMobileMap,
    initial,
    needsPlacement,
    panBuffer,
    pan,
    pinch,
    zoomAt,
    wheelPixels,
    clamp,
    type Camera,
    type XY
} from './camera'
import { Icon, Key, type BoardProps } from './ui'
import { when } from './data'
import { WeatherWidget } from '@host/renderer/src/WeatherWidget'

const services = new Set(['理科图书馆', '文科图书馆', '江湾图书馆', '枫林康泉图书馆', '张江图书馆', ...halls])
const campusX = campuses.map((p) => p.x)
const campusY = campuses.map((p) => p.y)
const cityBounds = [
    Math.min(...campusX),
    Math.min(...campusY),
    Math.max(...campusX) - Math.min(...campusX),
    Math.max(...campusY) - Math.min(...campusY)
]

export type Cameras = Record<View, Camera>
interface MapProps extends BoardProps {
    air: boolean
    toggleAir: () => void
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
    layerOpen: boolean
    showMapLayers: (open: boolean) => void
    layerControls: ReturnType<typeof useMapLayers>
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
    '校车站',
    '校门',
    '道路',
    '校区'
]
function PlaceSearch({ nav, search }: { nav: BoardProps['nav']; search: (v: boolean) => void }) {
    const [q, input] = useState(''),
        [kind, filter] = useState('全部'),
        [idx, index] = useState(0)
    const [filterSite, filterCampus] = useState<Site>()
    const list = useMemo(() => findPlaces(q, kind, filterSite, nav.site), [q, kind, filterSite, nav.site])
    const current = Math.min(idx, Math.max(0, list.length - 1))
    const ref = useRef<HTMLDivElement>(null)
    const choose = (p: Place) => {
        search(false)
        const query = routeQuery(q)
        nav.locate(
            p.name,
            !p.id,
            query && stopByName.has(p.name) ? { to: query.to, day: 'today' } : undefined
        )
    }
    useLayoutEffect(() => {
        if (ref.current) ref.current.scrollTop = 0
    }, [q, kind, filterSite])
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
                placeholder="搜楼名、教室号、校车或邯郸到江湾…"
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
                        choose(list[current])
                    }
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault()
                        index(clamp(idx + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1))
                    }
                }}
            />
            <div className="tn-site-tabs" aria-label="筛选校区" role="group">
                <button
                    aria-pressed={!filterSite}
                    onClick={() => {
                        filterCampus(undefined)
                        index(0)
                    }}
                >
                    全部
                </button>
                {siteIds.map((id) => (
                    <button
                        key={id}
                        aria-pressed={filterSite === id}
                        onClick={() => {
                            filterCampus(id)
                            index(0)
                        }}
                    >
                        {siteTitles[id]}
                    </button>
                ))}
            </div>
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
                    <button key={p.name} data-current={i === current} onClick={() => choose(p)}>
                        <small>{p.site ? siteTitles[p.site] : '上海'}</small>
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
    const {
        layerOpen,
        showMapLayers,
        layerControls: { layers, change }
    } = props
    const flags = layers.flags
    const site = nav.site,
        survey = maps[site],
        air = props.air && detail
    const mode: View = detail ? site : 'city'
    const tilt = air ? 0.8 : 1
    const agenda = mobile && flags.agenda && !!data.next
    const fitOnResize = useRef(
        new Set<View>(
            mobile && cameras.city.x === initial(false).x && cameras.city.zoom === initial(false).zoom
                ? ['city']
                : []
        )
    )
    const ref = useRef<HTMLDivElement>(null)
    const worldRef = useRef<HTMLDivElement>(null)
    const surfaceRef = useRef<HTMLDivElement>(null)
    const streetsRef = useRef<SVGSVGElement>(null)
    const [size, resize] = useState({ width: innerWidth, height: innerHeight, mobile })
    const [camera, setCamera] = useState(() => bounds(cameras[mode], size, detail, tilt))
    // A release commits the exact camera without choosing a new set of labels.
    const [placement, setPlacement] = useState(camera)
    const scaleBar = useRef<HTMLElement>(null)
    const touchFrame = useRef(0)
    const [under, setUnder] = useState<Place>()
    const [hint, hover] = useState<{ p: Place; pos: XY } | null>(null)
    const drag = useRef<{
        id: number
        start: XY
        last: XY
        moved: boolean
        touch: boolean
        second?: { id: number; last: XY; from: [XY, XY]; camera: Camera }
    } | null>(null)
    const [more, setMore] = useState(false)
    useEffect(() => {
        if (props.covered || !props.showTools || selected || !open) setMore(false)
    }, [props.covered, props.showTools, selected, open])
    const blocked = useRef(false)
    const live = useRef(camera),
        goal = useRef(camera.zoom),
        frame = useRef(0)
    const active = useRef(mode),
        previousFocus = useRef(focusId)
    // Geometry follows the live camera. Text and touch targets stay in CSS pixels.
    const k = base(size) * camera.zoom,
        a = atlas(detail, size)
    const ky = k * tilt
    const pins = detail ? survey.places : campuses
    const x = size.width / 2 - camera.x * k,
        y = size.height / 2 - camera.y * ky
    const upcoming = useMemo(() => building(data.next?.location ?? ''), [data.next?.location])
    const target =
        selected ||
        (detail
            ? upcoming?.site === site
                ? upcoming.name
                : survey.major[0]
            : (campuses.find((p) => p.id === campusOf(data.next?.location ?? ''))?.name ??
              siteTitles[site] + '校区'))
    const picked = byName.get(selected)
    const activeStop = stopByName.get(selected)
    const [gateMode, setGateMode] = useState(false)
    const beforeGates = useRef<{ site: Site; camera: Camera } | null>(null)
    const gates = gateMode && detail
    useEffect(() => {
        if (!detail || (selected && !byName.get(selected)?.gate) || !labels || layerOpen) setGateMode(false)
    }, [detail, selected, labels, layerOpen])
    function toggleGates() {
        if (gates) {
            setGateMode(false)
            select('')
            if (beforeGates.current?.site === site) {
                stop()
                commit(bounds(beforeGates.current.camera, size, true, tilt))
                goal.current = live.current.zoom
                persist()
            }
        } else {
            if (!labels) toggleLabels()
            beforeGates.current = { site, camera: live.current }
            nav.enter(site)
            setGateMode(true)
            reset(true)
        }
    }
    function showBus() {
        if (activeStop) {
            select('')
            return
        }
        const stop = nearestDeparture(site, data.shuttle.table, data.shuttle.clock)
        nav.locate(stop.name, true)
    }
    const edge = useRef({ frame: 0, start: 0, last: 0, speed: { x: 0, y: 0 }, changed: false })
    function haltEdge() {
        const run = edge.current
        if (run.frame) cancelAnimationFrame(run.frame)
        run.frame = 0
        if (run.changed) persist()
        run.changed = false
    }
    function trackEdge(e: PointerEvent<HTMLDivElement>) {
        if (mobile) return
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
                const next = pan(prev, { x: run.speed.x * dt, y: run.speed.y * dt }, size, detail, tilt)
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
        if (mobile) return
        haltEdge()
        const end = () => haltEdge()
        document.addEventListener('visibilitychange', end)
        return () => {
            document.removeEventListener('visibilitychange', end)
            cancelAnimationFrame(edge.current.frame)
            edge.current.frame = 0
        }
    }, [open, allow, searchOpen, mode, size, tilt, props.showTools])
    function flushTouch() {
        if (touchFrame.current) {
            cancelAnimationFrame(touchFrame.current)
            projectTouch()
        }
        if (live.current !== camera) setCamera(live.current)
    }
    function stop() {
        flushTouch()
        haltEdge()
        cancelAnimationFrame(frame.current)
        frame.current = 0
        goal.current = live.current.zoom
    }
    function commit(c: Camera) {
        live.current = c
        setPlacement(c)
        setCamera(c)
    }
    // Between layout passes, move only the map bounds and the image layers.
    // Labels and outlines are anchored in percentages of the same bounds.
    function projectTouch() {
        touchFrame.current = 0
        const c = live.current
        const node = ref.current
        const world = worldRef.current
        if (!mobile || !node || !world || needsPlacement(placement, c, size, tilt)) {
            commit(c)
            return
        }

        const scale = base(size) * c.zoom
        const sy = scale * tilt
        const tx = size.width / 2 + (a.x - c.x) * scale
        const ty = size.height / 2 + (a.y - c.y) * sy
        node.dataset.center = c.x + ',' + c.y
        world.style.transform = `translate3d(${tx}px,${ty}px,0)`
        if (node.dataset.zoom === String(c.zoom)) return
        node.dataset.zoom = String(c.zoom)
        world.style.width = a.w * scale + 'px'
        world.style.height = a.h * sy + 'px'
        const transform = `scale(${scale},${sy})`
        if (surfaceRef.current) surfaceRef.current.style.transform = transform
        if (streetsRef.current) streetsRef.current.style.transform = transform
        if (scaleBar.current) scaleBar.current.style.transform = `scaleX(${c.zoom / placement.zoom})`
    }
    function moveTouch(c: Camera) {
        const previous = live.current
        if (previous.x === c.x && previous.y === c.y && previous.zoom === c.zoom) return
        live.current = c
        if (!touchFrame.current) touchFrame.current = requestAnimationFrame(projectTouch)
    }
    function persist() {
        save(mode, live.current)
    }
    useLayoutEffect(() => {
        const measure = () => {
            const r = ref.current?.getBoundingClientRect()
            if (r?.width && r.height) {
                resize((size) =>
                    size.width === r.width && size.height === r.height
                        ? size
                        : { width: r.width, height: r.height, mobile }
                )
            }
        }
        const observer = new ResizeObserver(measure)
        observer.observe(ref.current!)
        measure()
        return () => observer.disconnect()
    }, [])
    useLayoutEffect(() => {
        if (mobile && scaleBar.current)
            scaleBar.current.style.transform = `scaleX(${live.current.zoom / placement.zoom})`
    })
    const mobileSelection = mobile && props.showPlace && !props.covered ? selected : ''
    function fitMobile() {
        return fitMobileMap(detail ? surveyBounds[site] : cityBounds, size, detail, tilt, agenda)
    }
    useLayoutEffect(() => {
        stop()
        drag.current = null
        hover(null)
        setUnder(undefined)
        let c = active.current !== mode ? cameras[mode] : live.current
        active.current = mode
        const refocus = previousFocus.current !== focusId
        if (mobile && !picked && fitOnResize.current.has(mode)) c = fitMobile()
        if ((refocus || mobileSelection) && picked) {
            fitOnResize.current.delete(mode)
            const road = detail && roadByName.get(picked.name)
            // A portrait sheet covers the bottom. In landscape it docks on the left.
            const sheet =
                mobile && document.querySelector('.tn-place[data-full="false"]')?.getBoundingClientRect()
            const side = sheet && sheet.width < size.width - 1
            const inset = mobile
                ? side
                    ? sheet.width / 2
                    : 0
                : size.width > 720
                  ? Math.min(215, size.width * 0.18)
                  : 0
            const lift =
                sheet && !side
                    ? (size.height - sheet.top - 48) / 2
                    : !mobile && size.width <= 720
                      ? size.height * 0.13
                      : 0
            const [l, t, r, b] = road ? road.bounds : [picked.x, picked.y, picked.x, picked.y]
            const zoom = !refocus
                ? c.zoom
                : road
                  ? Math.min(
                        2.6,
                        (size.width - 2 * inset - 58) / Math.max(1, r - l) / base(size),
                        (size.height * 0.62) / Math.max(1, b - t) / base(size) / tilt
                    )
                  : detail
                    ? 2
                    : 1.62
            const scale = base(size) * clamp(zoom, a.min, a.max)
            c = {
                x: (l + r) / 2 - inset / scale,
                y: (t + b) / 2 - roofY(picked, air) + lift / (scale * tilt),
                zoom
            }
        }
        previousFocus.current = focusId
        commit(bounds(c, size, detail, tilt))
        goal.current = live.current.zoom
        return () => {
            stop()
            drag.current = null
        }
    }, [mode, focusId, size, tilt, mobileSelection, agenda])
    useEffect(() => {
        if (!open || props.covered) {
            stop()
            hover(null)
            drag.current = null
        }
        persist()
    }, [open, mode, focusId, size, tilt, mobileSelection, props.covered])
    function zoom(z: number, anchor: XY) {
        fitOnResize.current.delete(mode)
        haltEdge()
        hover(null)
        goal.current = clamp(z, a.min, a.max)
        cancelAnimationFrame(frame.current)
        let last = performance.now()
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
        function tick(time: number) {
            const c = live.current,
                delta = goal.current - c.zoom
            const remaining = delta * Math.exp(-Math.max(8, time - last) / 48)
            const end = reduced || Math.abs(remaining) < 0.001
            const next = end ? goal.current : goal.current - remaining
            last = time
            commit(zoomAt(c, next, anchor, size, detail, tilt))
            if (!end) frame.current = requestAnimationFrame(tick)
            else {
                frame.current = 0
                persist()
            }
        }
        frame.current = requestAnimationFrame(tick)
    }
    const center = { x: size.width / 2, y: size.height / 2 }
    function reset(panorama = false) {
        stop()
        let view = detail ? survey.focus : initial(false)
        if (mobile && (!detail || panorama)) {
            fitOnResize.current.add(mode)
            view = fitMobile()
        } else if (detail && panorama) {
            const [left, top, width, height] = surveyBounds[site]
            const zoom = clamp(
                Math.min((size.width - 130) / width, (size.height - 164) / (height * tilt)) / base(size),
                a.min,
                a.max
            )
            view = { x: left + width / 2 + 38 / (zoom * base(size)), y: top + height / 2, zoom }
            select('')
            if (searchOpen) search(false)
        } else fitOnResize.current.delete(mode)
        commit(bounds(view, size, detail, tilt))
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
    }, [open, allow, mode, size, tilt, save])
    function start(e: PointerEvent<HTMLDivElement>) {
        if (!allow || !open || !(e.button === 0 || e.button === 1)) return
        const start = { x: e.clientX, y: e.clientY }
        const d = drag.current
        if (d) {
            if (!d.touch || d.second || e.pointerType !== 'touch' || e.pointerId === d.id) return
            d.second = { id: e.pointerId, last: start, from: [d.last, start], camera: live.current }
            d.moved = blocked.current = true
            e.currentTarget.setPointerCapture(d.id)
            e.currentTarget.setPointerCapture(e.pointerId)
            return
        }
        if (!e.isPrimary) return
        if (e.button === 1) e.preventDefault()
        stop()
        hover(null)
        setMore(false)
        blocked.current = false
        drag.current = { id: e.pointerId, start, last: start, moved: false, touch: e.pointerType === 'touch' }
        ;((e.target as Element).closest('button') ?? e.currentTarget).setPointerCapture(e.pointerId)
    }
    function slide(e: PointerEvent<HTMLDivElement>) {
        const d = drag.current
        const pt = { x: e.clientX, y: e.clientY }
        if (!d || (d.id !== e.pointerId && d.second?.id !== e.pointerId)) return
        const last = d.id === e.pointerId ? d.last : d.second?.last
        if (last && last.x === pt.x && last.y === pt.y) return
        if (d.second) {
            fitOnResize.current.delete(mode)
            if (d.id === e.pointerId) d.last = pt
            else d.second.last = pt
            moveTouch(pinch(d.second.camera, d.second.from, [d.last, d.second.last], size, detail, tilt))
            goal.current = live.current.zoom
            return
        }
        if (!d.moved && Math.hypot(pt.x - d.start.x, pt.y - d.start.y) < (d.touch ? 8 : 4)) return
        if (!d.moved && e.type === 'pointermove') e.currentTarget.setPointerCapture(e.pointerId)
        fitOnResize.current.delete(mode)
        d.moved = true
        blocked.current = true
        const next = pan(live.current, { x: pt.x - d.last.x, y: pt.y - d.last.y }, size, detail, tilt)
        if (d.touch) moveTouch(next)
        else commit(next)
        d.last = pt
    }
    function finish(e: PointerEvent<HTMLDivElement>) {
        const d = drag.current
        if (!d || (d.id !== e.pointerId && d.second?.id !== e.pointerId)) return
        if (e.type === 'lostpointercapture' && e.currentTarget.hasPointerCapture(e.pointerId)) return
        haltEdge()
        if (e.type === 'pointerup') slide(e)
        flushTouch()
        // Keep panning with the remaining finger without jumping or selecting a pin.
        if (d.second) {
            if (e.pointerId === d.id) {
                d.id = d.second.id
                d.last = d.second.last
            }
            d.second = undefined
        } else {
            drag.current = null
            persist()
        }
    }
    const schedule = useMemo(() => indexMapAgenda(data.items, detail), [detail, data.items])
    const pinsInfo = useMemo(() => {
        const badges = new Map<string, NonNullable<ReturnType<typeof placeBadge>>>()
        for (const p of pins) {
            if (p.kind === '校车站' ? !flags.departures : !flags.readings) continue
            const badge = placeBadge(p.name, data)
            if (badge) badges.set(p.name, badge)
        }
        return badges
    }, [pins, flags, data.library, data.dining, data.minute, data.shuttle.table])
    // Read fixed controls only when layout changes, never on each drag frame.
    const [obstacles, setObstacles] = useState<DOMRect[]>([])
    useLayoutEffect(() => {
        if (!open || !detail || !labels || gates || !schedule.size) {
            setObstacles([])
            return
        }
        const selector = mobile
            ? '.tn-top,.tn-tabs,.tn-tools,.tn-place,.tn-map-strip,.tn-map-key,.tn-map-next'
            : '.tn-top,.tn-dock,.tn-tools' + (size.width <= 720 ? ',.tn-place' : '')
        const blocks = Array.from(document.querySelectorAll<HTMLElement>(selector))
        const measure = () =>
            setObstacles(blocks.map((el) => el.getBoundingClientRect()).filter((b) => b.width && b.height))
        const observer = new ResizeObserver(measure)
        blocks.forEach((el) => observer.observe(el))
        measure()
        return () => observer.disconnect()
    }, [
        open,
        detail,
        labels,
        gates,
        size,
        schedule,
        selected,
        props.covered,
        props.showTools,
        searchOpen,
        more,
        agenda
    ])
    // Declutter in world space, moving an agenda only when its label is obstructed.
    const labelK = base(size) * placement.zoom
    const originX = size.width / 2 - placement.x * labelK,
        originY = size.height / 2 - placement.y * labelK * tilt

    // Priority is independent of the camera. Rank each location once, not
    // inside every comparison of every drag or zoom frame.
    const ranked = useMemo(() => {
        function rank(p: Place) {
            if (p.name === target) return -3
            if (layers.individual[p.name] === true) return -2.6
            if (flags.agenda && schedule.has(p.name)) return -2.5
            if (p.kind === '校车站') return -1.5
            if (p.gate) return gates ? -1.4 : 8
            return services.has(p.name) ? -2 : priority(p)
        }
        return pins.map((p) => ({ p, r: rank(p) })).sort((a, b) => a.r - b.r)
    }, [pins, target, layers.individual, flags.agenda, schedule, gates])
    const names = useMemo(() => {
        const k = labelK,
            ky = k * tilt
        const taken: { x: number; y: number; w: number; h: number }[] = []
        const result: MapPin[] = []
        // Do not place labels from buildings behind the high-rise on its facade.
        const tower = air && site === 'handan' ? footprint(byName.get('光华楼')!, true) : null
        for (const { p, r } of ranked) {
            if (gates ? !p.gate : p.name !== selected && (!labelOn(p, layers) || (!labels && detail)))
                continue
            if (
                detail &&
                r >= 0 &&
                ((p.gate && !gates && k < 0.86 && priority(p) > 28) ||
                    (r >= 100 && k < 1.45) ||
                    (r >= 50 && k < 1.06) ||
                    (r >= 15 && k < 0.68))
            )
                continue
            const count = detail && !gates && flags.agenda ? (schedule.get(p.name)?.length ?? 0) : 0
            const badgeSize = count ? agendaSize(count, pinsInfo.has(p.name)) : null
            const x = p.x * k,
                y = (p.y - roofY(p, air)) * ky,
                w = Math.max(
                    p.kind === '校车站' ? 86 : 22 + Math.min((p.label || p.name).length, 10) * 14,
                    badgeSize?.width ?? 0
                ),
                h = badgeSize?.height ?? (r === -2 || p.kind === '校车站' || !detail ? 48 : 25)
            if (
                tower &&
                r >= 0 &&
                !p.name.startsWith('光华楼') &&
                p.y < 262 &&
                [0, 0.45, 1].some((t) => containsPoint(tower, (x + w * t) / k, y / ky))
            )
                continue
            const room = (l: number, width: number, height: number, top = y) =>
                !taken.some((b) => l < b.x + b.w && b.x < l + width && top < b.y + b.h && b.y < top + height)
            const west =
                (mobile && !detail && p.id === 'zhangjiang') ||
                p.name === '理科图书馆' ||
                p.name === '枫林西8号楼西南校车站' ||
                p.name === '江湾智华楼' ||
                (p.site === 'jiangwan' &&
                    p.name.includes('教师公寓') &&
                    Number(p.label?.match(/\d+/)?.[0]) % 2 === 0)
            let left = west ? x - w + 20 : x
            let align: Place['align'] = west ? 'left' : 'right'
            const forced = layers.individual[p.name] === true
            if (badgeSize || forced || (p.kind === '校车站' && !room(left, w, h))) {
                // Keep the times and nearby boarding information readable on either side.
                // A leader ties tightly spaced buildings to their labels at low zoom.
                const anchorX = x + originX,
                    anchorY = y + originY
                const onScreen =
                    anchorX >= 0 && anchorX <= size.width && anchorY >= 0 && anchorY <= size.height
                const fits = (l: number, dy: number) => {
                    if (!room(l, w, h, y + dy)) return false
                    if (!onScreen) return true
                    const x0 = l + originX - 9,
                        y0 = anchorY + dy - 12
                    return (
                        x0 >= 0 &&
                        x0 + w <= size.width &&
                        y0 >= 0 &&
                        y0 + h <= size.height &&
                        !obstacles.some(
                            (b) =>
                                x0 < b.right + 4 &&
                                x0 + w > b.left - 4 &&
                                y0 < b.bottom + 4 &&
                                y0 + h > b.top - 4
                        )
                    )
                }
                const moves = [0]
                for (const b of taken)
                    if (b.x < x + w && b.x + b.w > x - w) moves.push(b.y + b.h + 4 - y, b.y - h - 4 - y)
                if (onScreen) {
                    moves.push(15 - anchorY, size.height - h + 9 - anchorY)
                    for (const b of obstacles) moves.push(b.top - h + 6 - anchorY, b.bottom + 18 - anchorY)
                }
                for (let i = 1; i <= Math.min(4, taken.length + 1); i++) moves.push(-i * (h + 3), i * (h + 3))
                const candidates = moves
                    .filter((d) => Math.abs(d) <= Math.max(165, 2 * h))
                    .sort((a, b) => Math.abs(a) - Math.abs(b))
                let offsetY = 0
                for (const dy of candidates) {
                    if (fits(left, dy)) {
                        offsetY = dy
                        break
                    }
                    const other = west ? x : x - w + 20
                    if (fits(other, dy)) {
                        left = other
                        align = west ? 'right' : 'left'
                        offsetY = dy
                        break
                    }
                }
                taken.push({ x: left, y: y + offsetY, w, h })
                result.push({
                    ...p,
                    align,
                    offsetY,
                    agendaBox: { x: left - 12, y: y + offsetY - 14, w: w + 6, h: h + 5 }
                })
                continue
            }
            if (detail && p.name !== target && !room(left, w, h)) {
                if (
                    (p.gate || p.kind === '校车站' || (p.site === 'jiangwan' && p.kind === '宿舍')) &&
                    room(west ? x : x - w + 20, w, h)
                ) {
                    left = west ? x : x - w + 20
                    align = west ? 'right' : 'left'
                } else if ((gates && p.gate) || p.kind === '校车站') {
                    align = 'compact'
                    left = x
                } else continue
            }
            taken.push({ x: left, y, w: align === 'compact' ? 20 : w, h: align === 'compact' ? 22 : h })
            result.push(align === 'right' ? p : { ...p, align })
        }
        return result
    }, [
        ranked,
        detail,
        labelK,
        tilt,
        air,
        site,
        target,
        schedule,
        labels,
        selected,
        gates,
        layers,
        flags,
        pinsInfo,
        originX,
        originY,
        size,
        obstacles
    ])
    const doorLabels = useMemo(
        () => (gates ? gateLabels(names, labelK, labelK * tilt) : null),
        [gates, names, labelK, tilt]
    )
    const plan = picked ? (schedule.get(picked.name) ?? []) : []
    const shapes = useMemo(
        () =>
            survey.places
                .filter((p) => p.outline)
                .map((p) => {
                    const rings = footprint(p, air)
                    const pts = rings.flat()
                    const xx = pts.filter((_, i) => i % 2 === 0),
                        yy = pts.filter((_, i) => i % 2 === 1)
                    // Overlapping facades follow the foreground building. Prefer a named
                    // tower over the whole Guanghua complex.
                    const rank =
                        (roofY(p, air) > 0 ? 2000 : 0) +
                        p.y -
                        priority(p) * 0.04 -
                        (p.name === '光华楼' || p.members || p.hostName ? 300 : 0) +
                        (p.onRoof ? 350 : 0)
                    return {
                        p,
                        rings,
                        l: Math.min(...xx),
                        r: Math.max(...xx),
                        t: Math.min(...yy),
                        b: Math.max(...yy),
                        rank
                    }
                })
                .sort((a, b) => b.rank - a.rank),
        [survey, air]
    )
    const underPoint = (clientX: number, clientY: number) => {
        if (!detail || frame.current || drag.current) return
        const px = (clientX - x) / k,
            py = (clientY - y) / ky
        for (const { p, rings, l, t, r, b } of shapes) {
            if (px < l || px > r || py < t || py > b) continue
            if (containsPoint(rings, px, py)) return p
        }
        return roadAt(px, py, k, site)
    }
    // Only rasterise the outline around a small footprint, never a full zoomed map.
    function outline(p: Place | undefined, preview = false) {
        if (!p?.outline || !detail) return null
        const rings = footprint(p, air)
        const points = rings.flat()
        const xx = points.filter((_, i) => i % 2 === 0),
            yy = points.filter((_, i) => i % 2 === 1)
        const l = Math.min(...xx) - 4,
            t = Math.min(...yy) - 4,
            w = Math.max(...xx) - l + 4,
            h = Math.max(...yy) - t + 4
        return (
            <svg
                className={'tn-outline' + (preview ? ' preview' : '')}
                style={{
                    ...labelPosition(l - a.x, t - a.y, a, k, tilt),
                    width: mobile ? (w / a.w) * 100 + '%' : w * k,
                    height: mobile ? (h / a.h) * 100 + '%' : h * ky
                }}
                preserveAspectRatio="none"
                viewBox={[l, t, w, h].join(' ')}
                aria-hidden
            >
                <path
                    vectorEffect="non-scaling-stroke"
                    d={rings.map((r) => 'M' + r.join(' ') + 'Z').join('')}
                    fillRule="evenodd"
                />
            </svg>
        )
    }
    function at(p: MapPin) {
        return labelPosition(p.x - a.x, p.y - a.y - roofY(p, air), a, k, tilt, p.offsetY)
    }
    // The mobile header and bottom tabs already mask the top and bottom edges.
    const bleed = mobile ? panBuffer : 0
    const visible = open && allow
    const tools = visible && !props.covered && props.showTools && !(mobile && picked)
    return (
        <>
            <div
                className="tn-geography"
                data-gates={gates}
                data-background={!props.showTools}
                ref={ref}
                aria-label={detail ? siteTitles[site] + '校区示意图' : '四校区示意图'}
                data-map={mode}
                data-projection={air ? 'air' : 'plan'}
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
                    ref={worldRef}
                    className={'tn-world ' + (detail ? 'local' : 'city')}
                    style={{
                        width: a.w * k,
                        height: a.h * ky,
                        transform: `translate3d(${x + a.x * k}px,${y + a.y * ky}px,0)`
                    }}
                >
                    {detail ? (
                        (!mobile || allow) && (
                            <SurveyLayer layerRef={surfaceRef} site={site} k={k} tilt={tilt} x={x} y={y} air={air} size={size} />
                        )
                    ) : (
                        <div
                            ref={surfaceRef}
                            className="tn-terrain"
                            style={{ width: a.w, height: a.h, transform: 'scale(' + k + ')' }}
                        />
                    )}
                    {detail && (
                        <Streets
                            layerRef={streetsRef}
                            site={site}
                            tilt={tilt}
                            atlas={a}
                            k={k}
                            labelK={labelK}
                            pins={names}
                            labels={labels}
                            layers={layers}
                            selected={selected}
                            hover={under?.name}
                            viewport={mobile ? { x: originX, y: originY, ...size } : undefined}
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
                        flags.zones &&
                        !gates &&
                        (!detail || labelK < 1.6) &&
                        (detail ? (site === 'handan' ? grounds : []) : districts).map(
                            ([x, y, text, font, deg]) => (
                                <span
                                    key={text}
                                    className="tn-name"
                                    style={{
                                        ...labelPosition(x - a.x, y - a.y, a, k, tilt),
                                        fontSize: font * clamp(labelK, 0.66, 1.36),
                                        transform: 'translate(-50%,-50%) rotate(' + deg + 'deg)'
                                    }}
                                >
                                    {text}
                                </span>
                            )
                        )}
                    {names.map((p) => {
                        const sx = p.x * labelK + originX,
                            sy = (p.y - roofY(p, air)) * labelK * tilt + originY + (p.offsetY ?? 0)
                        if (
                            sx < -190 - bleed ||
                            sy < -(p.agendaBox?.h ?? 55) ||
                            sx > size.width + (p.align === 'left' ? 190 : 30) + bleed ||
                            sy > size.height + 30
                        )
                            return null
                        const group = schedule.get(p.name) ?? []
                        const info = pinsInfo.get(p.name)
                        const times = flags.agenda && !gates && group.length > 0 && (detail || !info)
                        const marked = p.name === target
                        const isBus = p.kind === '校车站'
                        const tag = doorLabels?.get(p.name)
                        return (
                            <button
                                key={p.name}
                                type="button"
                                className="tn-pin"
                                tabIndex={props.showTools ? undefined : -1}
                                style={at(p)}
                                data-mark={marked}
                                data-kind={p.kind}
                                data-gate={p.gate || undefined}
                                data-category={layerOf(p)}
                                data-project={p.phase ? true : undefined}
                                data-align={gates ? (tag ? 'right' : 'compact') : p.align}
                                title={p.gate || isBus ? p.name + ' · ' + p.address : undefined}
                                aria-label={p.name}
                                aria-description={
                                    times
                                        ? group
                                              .map((c) => when(c) + ' ' + c.title + ' ' + c.rooms.join(' / '))
                                              .join('，')
                                        : undefined
                                }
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
                                {!!p.offsetY && (
                                    <svg aria-hidden className="tn-pin-leader" width="1" height="1">
                                        <line x1="0" y1="0" x2="0" y2={-p.offsetY} />
                                        <circle cx="0" cy={-p.offsetY} r="2.5" />
                                    </svg>
                                )}
                                <i>
                                    {p.phase ? (
                                        '◇'
                                    ) : p.gate ? (
                                        <GateIcon />
                                    ) : isBus ? (
                                        <BusIcon />
                                    ) : marked ? (
                                        '★'
                                    ) : priority(p) < 30 ? (
                                        '◆'
                                    ) : (
                                        '▪'
                                    )}
                                </i>
                                {tag && tag.dy !== 0 && (
                                    <svg className="tn-door-leader" width="1" height="1" aria-hidden>
                                        <line x1="0" y1="0" x2={tag.right ? 22 : -22} y2={tag.dy} />
                                    </svg>
                                )}
                                <b style={tag ? { left: 9 + tag.dx, top: tag.dy - 1 } : undefined}>
                                    {p.label || p.name}
                                </b>
                                {info && (
                                    <span>
                                        {!isBus && <Icon name={info.icon} />}
                                        {info.label}
                                    </span>
                                )}
                                {times && (
                                    <PinTimes
                                        items={group}
                                        minute={data.minute}
                                        nextKey={data.next?.key}
                                        withService={!!info}
                                    />
                                )}
                            </button>
                        )
                    })}
                </div>
            </div>
            {visible &&
                !props.covered &&
                detail &&
                props.showTools &&
                !searchOpen &&
                !picked &&
                flags.scale &&
                !layerOpen && <MapKey site={site} air={air} k={labelK} bar={scaleBar} />}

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
                    {hint.p.phase && <p className="tn-phase">{hint.p.phase}</p>}
                    <p>
                        {hint.p.zone}　·　{hint.p.kind}
                    </p>
                    <em>点击</em>
                    {hint.p.kind.endsWith('道路') ? '查看沿路地标' : '查看地点'}　<em>拖动</em>平移地图
                </div>
            )}
            {mobile && tools && (
                <div className="tn-map-strip">
                    <CampusTabs nav={nav} detail={detail} />
                    <Key title="检索地点" icon="search" act={() => search(true)} />
                </div>
            )}
            {agenda && tools && data.next && !more && (
                <button
                    className="tn-map-next"
                    onClick={() => (upcoming ? nav.locate(upcoming.name, true) : nav.go('calendar'))}
                >
                    <time>{when(data.next)}</time>
                    <b>{data.next.title}</b>
                    <Icon name={upcoming ? 'map-pin' : 'calendar'} />
                </button>
            )}
            {tools && (
                <div
                    className="tn-tools"
                    data-more={more}
                    onClick={(e) => {
                        if (more && !(e.target as Element).closest('.tn-more, .tn-key, .tn-scale'))
                            setMore(false)
                    }}
                >
                    <SiteStrip
                        nav={nav}
                        detail={detail}
                        air={air}
                        toggleAir={props.toggleAir}
                        bus={showBus}
                        isBus={!!activeStop}
                        gates={gates}
                        toggleGates={toggleGates}
                        layerOpen={layerOpen}
                        onLayers={() => showMapLayers(!layerOpen)}
                        fit={() => reset(true)}
                    />
                    <button className="tn-map-toggle" aria-label="切换地图" onClick={() => onDetail(!detail)}>
                        <Icon name="compass" />
                        {detail ? '四校区' : siteTitles[site] + '近景'}
                    </button>
                    {mobile ? (
                        <button
                            className="tn-more"
                            aria-label="地图工具"
                            aria-expanded={more}
                            onClick={() => setMore(!more)}
                        >
                            <Icon name="menu" />
                            {more ? '收起' : '工具'}
                        </button>
                    ) : (
                        <Key
                            title="检索地点"
                            icon="search"
                            act={() => search(!searchOpen)}
                            active={searchOpen}
                        />
                    )}
                    <Key
                        title="切换地名"
                        icon={labels ? 'eye' : 'eye-off'}
                        active={labels}
                        act={toggleLabels}
                    >
                        {mobile && '地名'}
                    </Key>
                    <Key title="放大地图" icon="plus" act={() => zoom(goal.current * 1.28, center)}>
                        {mobile && '放大'}
                    </Key>
                    <Key title="缩小地图" icon="minimize" act={() => zoom(goal.current / 1.28, center)}>
                        {mobile && '缩小'}
                    </Key>
                    <button
                        className="tn-scale"
                        title="地图复位"
                        aria-label="地图复位"
                        onClick={() => reset()}
                    >
                        <Icon name="reset" />
                        {Math.round(camera.zoom * 100)}%
                    </button>
                    <Key title="校区与楼宇" icon="map-pin" act={() => nav.go('area')}>
                        {mobile && '楼宇'}
                    </Key>
                    <Key title="仪表盘组件" icon="panel" act={() => nav.go('desk')}>
                        {mobile && '组件'}
                    </Key>
                    <small>© OSM · DataV</small>
                </div>
            )}
            {visible && props.showTools && layerOpen && (
                <LayerPanel site={site} value={layers} change={change} close={() => showMapLayers(false)} />
            )}
            {visible && props.showTools && searchOpen && <PlaceSearch nav={nav} search={search} />}
            {visible && props.showPlace && picked && !searchOpen && (
                <Panel
                    key={picked.name}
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
                            <small>
                                {picked.id
                                    ? picked.address
                                    : siteTitles[site] + '校区' + (picked.approx ? ' · 近似位置' : '')}
                            </small>
                        </div>
                        {!picked.id && picked.address && <p className="tn-site-address">{picked.address}</p>}
                        <PlaceInfo name={picked.name} data={data} nav={nav} />
                        <NearRoad name={picked.name} nav={nav} />
                        {plan.length ? (
                            <DailyLocationList items={plan} data={data} nav={nav} />
                        ) : picked.kind.endsWith('道路') ||
                          activeStop ||
                          picked.gate ||
                          picked.members ? null : (
                            <p>
                                {data.errors.table || data.errors.events
                                    ? '今日日程暂未完整载入'
                                    : '该地点暂无匹配的今日安排'}
                            </p>
                        )}
                        <div className="tn-switches">
                            <button onClick={() => nav.locate(picked.name, !picked.id)}>居中定位</button>
                            {picked.id && <button onClick={() => nav.enter(picked.id!)}>进入校区</button>}
                            <button
                                onClick={() => {
                                    const hiding = labelOn(picked, layers)
                                    change(togglePoint(layers, picked))
                                    if (hiding) {
                                        setGateMode(false)
                                        select('')
                                    } else if (!labels) toggleLabels()
                                }}
                            >
                                {labelOn(picked, layers) ? '隐藏标签' : '显示标签'}
                            </button>
                            <button onClick={() => nav.go('area')}>地点资料</button>
                        </div>
                        <MapLinks id={picked.id ?? site} />
                    </div>
                </Panel>
            )}
        </>
    )
}

export function AreaPanel({ data, nav, selected, detail }: MapProps) {
    const [version, set] = useState(0)
    const [name, pick] = useState(
        selected || (detail ? maps[nav.site].major[0] : siteTitles[nav.site] + '校区')
    )
    const [query, search] = useState('')
    const visible = useMemo(() => findPlaces(query, '全部', undefined, nav.site), [query, nav.site])
    const p: Place = byName.get(name) ?? campuses[0]
    const indexed = useMemo(() => indexMapAgenda(data.items, !p.id), [data.items, p.id])
    const list = indexed.get(p.name) ?? []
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
                        const first = findPlaces(e.target.value, '全部', undefined, nav.site)[0]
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
                        {p.address ?? siteTitles[p.site ?? nav.site] + '校区 · ' + p.zone}
                        {p.approx ? '　按校图标示大致位置' : ''}
                    </p>
                    {p.aliases && (
                        <p>
                            常用名称　
                            <span className="tn-accent">{p.aliases.split(' ').slice(0, 4).join(' · ')}</span>
                        </p>
                    )}
                    <MapLinks id={p.site ?? p.id ?? nav.site} />
                    <PlaceInfo name={p.name} data={data} nav={nav} />
                    <NearRoad name={p.name} nav={nav} />
                    <DailyLocationList data={data} nav={nav} items={list} />
                    {!list.length &&
                        !p.kind.endsWith('道路') &&
                        p.kind !== '校车站' &&
                        !p.gate &&
                        !p.members && <p>没有匹配该地点的日程。</p>}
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
