// Offline orthographic map renderer. Input is survey geometry in local north-up
// coordinates, output is a plan and a south-facing oblique projection. The
// client takes care of foreshortening the north/south axis, not label glyphs.
const { join, resolve } = require('node:path')
const host = process.env.FDUNAV_ROOT || resolve(__dirname, '../../FduNav-Desktop')
const { createCanvas, Path2D } = require(require.resolve('@napi-rs/canvas', { paths: [host, __dirname] }))
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const root = resolve(__dirname, '..'),
    output = join(root, 'public', 'atlas')
const [campus, view] = process.argv.slice(2)
if (!view) {
    for (const c of campus ? [campus] : ['handan', 'jiangwan', 'fenglin', 'zhangjiang'])
        for (const v of ['plan', 'air'])
            execFileSync(process.execPath, [__filename, c, v], { stdio: 'inherit' })
    process.exit(0)
}
const g = require(join(root, 'artifacts/geodata', campus, 'plate.json')),
    data = require(join(root, 'src/atlas', campus + '.json'))
const air = view === 'air',
    W = 3072,
    H = 2816,
    S = 2,
    Z = air ? 0.72 : 0
const surface = createCanvas(W * S, H * S),
    ctx = surface.getContext('2d')
let seed = 91871
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
ctx.scale(S, S)
ctx.translate(750, 710)
ctx.lineJoin = 'round'
ctx.lineCap = 'round'
const fill = (p, color, even = false) => {
    ctx.fillStyle = color
    ctx.fill(p, even ? 'evenodd' : 'nonzero')
}
const edge = (p, c, w) => {
    ctx.strokeStyle = c
    ctx.lineWidth = w
    ctx.stroke(p)
}
const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
}
const path = (sets, close = true) => {
    const fp = new Path2D()
    for (const a of sets || []) {
        if (!a || a.length < 4) continue
        fp.moveTo(a[0], a[1])
        for (let i = 2; i < a.length; i += 2) fp.lineTo(a[i], a[i + 1])
        if (close) fp.closePath()
    }
    return fp
}
const dot = (x, y, r, c) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = c
    ctx.fill()
}
const line = (x, y, r, b, c, w) => edge(path([[x, y, r, b]], false), c, w)
function ext(a) {
    let x = Infinity,
        y = x,
        r = -x,
        b = r
    for (let i = 0; i < a.length; i += 2) {
        x = Math.min(x, a[i])
        y = Math.min(y, a[i + 1])
        r = Math.max(r, a[i])
        b = Math.max(b, a[i + 1])
    }
    return { x, y, r, b, cx: (x + r) / 2, cy: (y + b) / 2, w: r - x, h: b - y }
}
function hit(a, x, y) {
    let inside = false
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2)
        if (
            a[i + 1] > y !== a[j + 1] > y &&
            x < ((a[j] - a[i]) * (y - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]
        )
            inside = !inside
    return inside
}
const isCampus = (x, y) => g.academy.some((a) => hit(a, x, y))
const contour = path(g.academy)
rect(-750, -710, W, H, '#222f40')
fill(path(g.blocks), '#313c50')
fill(contour, '#46555b')
const palette = ['#3d5769', '#464d69', '#4e4964', '#435962', '#544f58', '#455567']
ctx.save()
ctx.clip(contour)
Object.values(data.regions).forEach((shapes, id) => {
    const p = path(shapes.map((v) => v.trim().split(/[ ,]+/).map(Number)))
    fill(p, palette[id % palette.length])
})
ctx.restore()
edge(contour, '#0c222c', 5)
edge(contour, '#89baba', 1.4)
const jiangwan =
    campus === 'jiangwan'
        ? require('./jiangwan_render.cjs')({ ctx, g, path, fill, edge, ext, dot, line, rect, rnd, hit })
        : null
const park = path(g.trees)
fill(park, '#355949')
if (g.parcels) for (const rings of g.parcels) fill(path(rings), '#455d50', true)
if (g.hardscape) for (const rings of g.hardscape) fill(path(rings), '#7b7470', true)
jiangwan?.grass()
// Low grasses, gardens, and tree groups use separate paint and placement rules.
for (const a of g.trees || []) {
    const { x, y, w, h, cx, cy } = ext(a),
        p = path([a])
    if (w < 3 || h < 3) continue
    ctx.save()
    ctx.clip(p)
    const sparse = isCampus(cx, cy) && campus === 'handan'
    let n = Math.min(2600, Math.ceil((w * h) / (sparse ? 69 : 32)))
    for (let i = 0; i < n; i++) {
        const xx = x + rnd() * w,
            yy = y + rnd() * h
        if (sparse && Math.sin(xx * 0.15) + Math.sin(yy * 0.13) > 1.1) continue
        const r = 1.6 + rnd() * 3.4
        dot(xx + 1.4, yy + 2, r + 1, '#102026b5')
        dot(xx, yy, r, rnd() > 0.75 ? '#555e40' : '#294c3f')
        dot(xx - 0.6, yy - 0.8, r * 0.78, rnd() > 0.72 ? '#748057' : '#4b704f')
        dot(xx - r * 0.4, yy - r * 0.43, r * 0.36, '#95a87b70')
    }
    ctx.restore()
}
for (const a of g.lawn || []) {
    const p = path([a]),
        e = ext(a)
    ctx.save()
    ctx.clip(p)
    fill(p, campus === 'jiangwan' ? '#426449' : '#577954')
    for (let x = e.x - e.h; x < e.r + e.h; x += 13)
        line(x, e.y, x + e.h * 0.38, e.b, campus === 'jiangwan' ? '#88a37212' : '#88a37238', 6.5)
    if (campus === 'jiangwan' && e.w * e.h > 9000) {
        for (let i = 0; i < (e.w * e.h) / 95; i++) {
            const x = e.x + rnd() * e.w,
                y = e.y + rnd() * e.h
            const d = Math.min(x - e.x, e.r - x, y - e.y, e.b - y)
            if (d > 24 && Math.sin(x / 28) + Math.cos(y / 29) < 1.52) continue
            const r = 2.2 + 2.2 * rnd()
            dot(x + 2, y + 2, r, '#162b30b0')
            dot(x, y, r, '#234537')
            dot(x - r * 0.25, y - r * 0.33, r * 0.72, '#638457')
        }
    }
    ctx.restore()
    edge(p, '#9aab788e', 1.1)
}
edge(path(g.stream, false), '#142d40', 6)
edge(path(g.stream, false), '#366174', 3.5)
for (const a of g.water || []) {
    const p = path([a]),
        { x, y, w, h, r, b } = ext(a)
    edge(p, '#172e38', 4)
    edge(p, '#94aaa0', 2.3)
    fill(p, '#154258')
    ctx.save()
    ctx.clip(p)
    edge(p, '#408387', 4)
    edge(p, '#609e94', 1)
    for (let i = 0; i < Math.min(4200, (w * h) / 30); i++) {
        const ax = x + rnd() * w,
            ay = y + rnd() * h
        line(ax, ay, ax + rnd() * 8, ay - 0.2, '#86d1cc37', 0.6)
    }
    ctx.restore()
}
for (const [key, width, stem] of [
    ['boulevard', 13, '#888178'],
    ['road', 8, '#726f68'],
    ['minor', 5.5, '#807970'],
    ['path', 2, '#9d957f']
]) {
    const p = path(g[key], false)
    edge(p, '#222d36', width + 2.2)
    edge(p, stem, width)
    edge(p, '#c9b79b47', width * 0.63)
    if (width > 4) {
        ctx.setLineDash([4.5, 5.5])
        edge(p, '#423e40a1', 0.7)
        ctx.setLineDash([])
    }
}
ctx.setLineDash([7, 6])
edge(path(g.rail, false), '#6964839d', 1.3)
ctx.setLineDash([])
if (campus === 'jiangwan')
    for (const r of g.trees) {
        const { cx, cy, w, h } = ext(r)
        if (w < 42 && h < 42 && g.water.some((a) => hit(a, cx, cy))) {
            const q = path([r])
            edge(q, '#a9ae88', 1.7)
            fill(q, '#487352')
        }
    }
for (const a of g.plaza || []) {
    const w = ext(a),
        p = path([a])
    fill(p, '#938d80')
    ctx.save()
    ctx.clip(p)
    for (let x = w.x - w.h; x < w.r + w.h; x += 4) line(x, w.y, x + w.h * 0.35, w.b, '#cfc6ac91', 0.45)
    for (let y = w.y; y < w.b + w.w; y += 5) line(w.x, y, w.r, y - 0.35 * w.w, '#393e3b7a', 0.42)
    ctx.restore()
    edge(p, '#c1ad95', 0.65)
}
jiangwan?.grounds()
for (const a of g.sport || []) {
    const q = path([a])
    edge(q, '#263d37', 2)
    fill(q, '#466c56')
    edge(q, '#81aa90', 0.9)
}
function oriented(a) {
    let d = -1,
        theta = 0
    for (let i = 0; i < a.length - 2; i += 2) {
        const x = a[i + 2] - a[i],
            y = a[i + 3] - a[i + 1],
            r = x * x + y * y
        if (r > d) {
            d = r
            theta = Math.atan2(y, x)
        }
    }
    if (theta > Math.PI / 2) theta -= Math.PI
    if (theta < -Math.PI / 2) theta += Math.PI
    const cos = Math.cos(theta),
        sin = Math.sin(theta),
        q = []
    for (let i = 0; i < a.length; i += 2) q.push(cos * a[i] + sin * a[i + 1], cos * a[i + 1] - sin * a[i])
    const bb = ext(q)
    return { x: bb.cx * cos - bb.cy * sin, y: bb.cx * sin + bb.cy * cos, theta, w: bb.w, h: bb.h }
}
function field({ outline: a, kind, nx = 1, ny = 1 }) {
    const o = oriented(a)
    if (o.h > o.w) {
        ;[o.h, o.w] = [o.w, o.h]
        o.theta += Math.PI / 2
    }
    ctx.save()
    ctx.translate(o.x, o.y)
    ctx.rotate(o.theta)
    const chalk = '#eae3cbbb'
    if (kind === 'track' || kind === 'trackwalk') {
        let w = o.w * 0.97,
            h = Math.min(w * 0.97, o.h * 0.96)
        const ring = (d) => {
            const p = new Path2D()
            p.roundRect(-w / 2 + d, -h / 2 + d, w - 2 * d, h - 2 * d, Math.max(0.3, h / 2 - d))
            return p
        }
        const lanes = kind === 'trackwalk' ? 2 : Math.min(8, Math.max(3, Math.floor(h * 0.1))),
            lw = kind === 'trackwalk' ? 0.85 : 1.24
        fill(ring(0), kind === 'trackwalk' ? '#9a7c64' : '#a9594d')
        if (h / 2 > lw * lanes) {
            fill(ring(lw * lanes), '#507f51')
            for (let n = 0; n <= lanes; n++) edge(ring(n * lw), chalk, 0.36)
        }
        if (kind === 'trackwalk') {
            ctx.restore()
            return
        }
        o.w = Math.min(w * 0.68, w - h * 0.57)
        o.h = Math.min(h * 0.63, h - 2 * lanes * lw - 2)
        kind = 'football'
    }
    const cols = o.w * Math.cos(o.theta) ** 2 > o.h * Math.sin(o.theta) ** 2 ? nx : ny
    const rows = cols === nx ? ny : nx
    const ww = o.w / cols,
        hh = o.h / rows
    for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
            ctx.save()
            ctx.translate(-o.w / 2 + (i + 0.5) * ww, -o.h / 2 + (j + 0.5) * hh)
            if (ww < hh) ctx.rotate(Math.PI / 2)
            const w = Math.max(ww, hh) * 0.91,
                h = Math.min(ww, hh) * 0.9
            if (w <= 1 || h <= 1) {
                ctx.restore()
                continue
            }
            const ball = kind === 'basketball',
                foot = kind === 'football',
                pool = kind === 'pool'
            rect(-w / 2, -h / 2, w, h, foot ? '#507a4e' : ball ? '#955449' : pool ? '#428699' : '#447369')
            if (foot || pool)
                for (let n = 0; n < 10; n += 2) rect(-w / 2 + (n * w) / 10, -h / 2, w / 10, h, '#afcca343')
            const pen = foot ? 0.75 : 0.5
            ctx.lineWidth = pen
            ctx.strokeStyle = chalk
            ctx.strokeRect(-w / 2, -h / 2, w, h)
            line(0, -h / 2, 0, h / 2, chalk, pen)
            if (foot || ball) {
                ctx.beginPath()
                ctx.arc(0, 0, h * (foot ? 0.143 : 0.119), 0, 2 * Math.PI)
                ctx.stroke()
                for (let sign of [-1, 1]) {
                    ctx.save()
                    ctx.scale(sign, 1)
                    if (ball) {
                        rect(-w / 2, -h * 0.145, w * 0.19, h * 0.29, '#42605b')
                    }
                    ctx.strokeRect(
                        -w / 2,
                        -h * (foot ? 0.304 : 0.145),
                        w * (foot ? 0.15 : 0.19),
                        h * (foot ? 0.608 : 0.29)
                    )
                    if (foot) ctx.strokeRect(-w / 2, -h * 0.149, w * 0.055, h * 0.298)
                    ctx.beginPath()
                    ctx.arc(-w * 0.49, 0, h * (ball ? 0.38 : 0.173), -1.54, 1.54)
                    ctx.stroke()
                    ctx.restore()
                }
            } else if (!pool) {
                ctx.strokeRect(-w * 0.28, -h * 0.38, w * 0.56, h * 0.76)
                line(-w * 0.28, 0, w * 0.28, 0, chalk, pen)
            }
            ctx.restore()
        }
    ctx.restore()
}
for (const p of g.pitches || []) if (!p.roof) field(p)
const key = (a) => a?.slice(0, 8).join(',')
let levels = new Map(),
    elevations = {},
    solids = []
const atFoot = new Map()
for (const q of data.places)
    if (
        q.outline &&
        !q.members &&
        !q.ground &&
        !q.hostName &&
        (q.structure || !['运动园景', '出入口'].includes(q.kind))
    )
        atFoot.set(key(q.outline), q)
for (const q of data.places)
    if (q.members && q.kind === '宿舍') for (const a of q.members) atFoot.set(key(a), q)
const buildings = g.building
    .map((a, i) => {
        const e = ext(a),
            camp = isCampus(e.cx, e.cy) || atFoot.has(key(a))
        const point =
            atFoot.get(key(a)) ??
            (camp
                ? data.places.find((p) => p.kind !== '运动园景' && p.kind !== '出入口' && hit(a, p.x, p.y))
                : null)
        const name = point?.name || '',
            kind = point?.kind || ''
        let count =
            g.buildingLevels?.[i] ??
            (kind === '宿舍'
                ? 6
                : kind === '教学科研'
                  ? 5
                  : kind === '场馆文化'
                    ? 3
                    : /食堂|餐厅/.test(name)
                      ? 2
                      : e.w * e.h < 400
                        ? 2
                        : 4)
        if (name === '光华楼') count = 7
        const height = camp ? Math.min(110, count * 3.65) : Math.min(9, Math.max(3, count * 1.4))
        levels.set(key(a), height)
        return {
            a,
            i,
            e,
            camp,
            point,
            name,
            kind,
            height,
            count,
            o: oriented(a),
            p: path([a, ...(g.buildingHoles?.[i] || [])])
        }
    })
    .filter((b) => b.e.w > 1 && b.e.h > 1)
    .sort((a, b) => a.e.b - b.e.b)
for (const p of data.places) {
    const h =
        (p.outline && levels.get(key(p.outline))) ||
        buildings.find((b) => b.camp && hit(b.a, p.x, p.y))?.height ||
        0
    if (h && !p.ground && (p.kind !== '运动园景' || p.structure))
        elevations[p.name] = Math.round(h * 0.72 * 10) / 10
}
function shadow(p, h) {
    ctx.save()
    const dx = h * 0.52,
        dy = h * 0.43
    ctx.translate(dx, dy)
    fill(p, '#06121d7d', true)
    ctx.translate(-dx * 0.43, -dy * 0.43)
    fill(p, '#06121d31', true)
    ctx.restore()
}
for (const b of buildings) shadow(b.p, Math.min(b.height, 65))
function walls(a, base, top, levels, glass = false) {
    if (top - base < 0.5) return
    for (let i = 0; i < a.length - 2; i += 2) {
        let x = a[i],
            y = a[i + 1],
            X = a[i + 2],
            Y = a[i + 3]
        const dx = X - x,
            dy = Y - y,
            len = Math.hypot(dx, dy)
        if (len < 0.5 || Math.abs(dx) < 0.4) continue
        const face = path([[x, y - base, X, Y - base, X, Y - top, x, y - top]])
        fill(face, glass ? '#2e4a61' : dx * dy > 0 ? '#354050' : '#625e60')
        edge(face, '#15212e', 0.6)
        if (len > 5 && top - base > 4) {
            const n = Math.min(32, Math.max(1, levels))
            for (let j = 0; j < n; j++) {
                const t = base + ((top - base) * (j + 0.45)) / n
                line(x, y - t, X, Y - t, glass ? '#83aec382' : '#192a37c9', glass ? 0.58 : 1.12)
            }
            const m = Math.ceil(len / (glass ? 3.5 : 4.2))
            for (let k = 1; k < m; k++) {
                const u = k / m
                line(
                    x + dx * u,
                    y + dy * u - base,
                    x + dx * u,
                    y + dy * u - top,
                    glass ? '#d6c39a' : '#ac997e99',
                    glass ? 1 : 0.66
                )
            }
        }
    }
}
function roof(b) {
    const { a, p, o, name, camp, kind, height, count } = b
    const z = height * Z
    const style = g.heritage?.[b.i]
    const old =
        /档案馆|马锦明楼|相辉堂|子彬院|旧居|奕住堂|第一教学楼|综合楼|日本研究|特藏|景莱堂|简公堂|相伯堂/.test(
            name
        )
    const sports = /体育馆|游泳/.test(name) || !!g.sportsHall?.[b.i]
    const tone =
        style === 'garden'
            ? '#8a8b68'
            : style === 'historic'
              ? '#747883'
              : style === 'hall'
                ? '#927f71'
                : !camp
                  ? '#485365'
                  : old
                    ? '#b46b50'
                    : sports
                      ? '#799193'
                      : /食堂|餐厅/.test(name)
                        ? '#b6835e'
                        : /图书馆/.test(name)
                          ? '#b8a380'
                          : kind === '宿舍'
                            ? '#938289'
                            : kind === '教学科研'
                              ? '#8799a1'
                              : name
                                ? '#958689'
                                : rnd() > 0.5
                                  ? '#787a82'
                                  : '#756d76'
    if (air) {
        walls(a, 0, z, count, !!jiangwan && /图书馆|法学楼|交叉学科楼|新园区|创新二号楼/.test(name))
        for (const ring of g.buildingHoles?.[b.i] || []) walls(ring, 0, z, count)
    }
    ctx.save()
    ctx.translate(0, -z)
    fill(p, tone, true)
    edge(p, camp ? '#172430' : '#152235', camp ? 1.42 : 1)
    ctx.save()
    ctx.clip(p, 'evenodd')
    ctx.translate(1.2, 1.5)
    edge(p, camp ? '#efe6c58f' : '#b5b6bf61', 2.1)
    ctx.translate(-2.8, -3.3)
    edge(p, '#081723b0', 3.1)
    ctx.restore()
    if (camp) {
        ctx.save()
        ctx.clip(p, 'evenodd')
        ctx.translate(o.x, o.y)
        ctx.rotate(o.theta)
        const w = o.w,
            h = o.h
        const sun = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
        sun.addColorStop(0, '#ffefc730')
        sun.addColorStop(1, '#1219326e')
        rect(-w / 2, -h / 2, w, h, sun)
        if (g.sportsHall?.[b.i]) {
            const l = Math.max(w, h),
                d = Math.min(w, h)
            if (w < h) ctx.rotate(Math.PI / 2)
            const metallic = ctx.createLinearGradient(0, -d / 2, 0, d / 2)
            for (const [v, c] of [
                [0, '#475361'],
                [0.16, '#8496a4'],
                [0.4, '#b6c8cc'],
                [0.62, '#8f9fa7'],
                [1, '#526070']
            ])
                metallic.addColorStop(v, c)
            rect(-l / 2, -d / 2, l, d, metallic)
            for (let u = -l / 2; u < l / 2; u += 3.25) line(u, -d / 2, u, d / 2, '#44575b9a', 0.54)
            if (name === '正大体育馆' || name === '南区游泳馆') {
                for (const sign of [-1, 1]) {
                    const v = d * sign * 0.31
                    rect(-l * 0.34, v - 2, l * 0.68, 4, '#405869')
                    rect(-l * 0.33, v - 1.5, l * 0.66, 2, '#8ab3c2')
                    for (let x = -l * 0.33; x < l * 0.33; x += 4.5) line(x, v - 2, x, v + 2, '#d6d3bc', 0.62)
                }
                for (const sign of [-1, 1])
                    line(-l * 0.35, d * sign * 0.46, l * 0.35, d * sign * 0.46, '#ede0c2', 1.1)
            }
        } else if (style === 'garden') {
            // Green roofs of the two modern wings. Use their actual stepped plans.
            for (let i = 0; i < (w * h) / 3; i++) {
                const x = rnd() * w - w / 2,
                    y = rnd() * h - h / 2
                dot(x, y, 0.5 + rnd() * 1.2, rnd() < 0.4 ? '#b89d5a6e' : '#5e824459')
            }
            for (let x = -w * 0.36; x < w * 0.44; x += 18) {
                rect(x - 1, -3, 8, 7, '#e1d4bb')
                rect(x, -2, 6, 5, '#4c6875')
                for (let i = 0; i <= 5; i += 1.5) line(x + i, -2, x + i, 3, '#a3bbc1', 0.4)
            }
            ctx.restore()
            ctx.save()
            ctx.clip(p, 'evenodd')
            edge(p, '#55504d', 4.3)
            edge(p, '#d0c5a8', 2.75)
            edge(p, '#ebe7dc', 0.75)
        } else if (style === 'historic' || style === 'hall') {
            // The museum halls are low, cool-grey tiled hipped roofs.
            const l = Math.max(w, h),
                d = Math.min(w, h)
            if (w < h) ctx.rotate(Math.PI / 2)
            const a = l / 2,
                b = d / 2,
                q = Math.max(a - b * 0.7, a * 0.4)
            fill(path([[-a, -b, a, -b, q, 0, -q, 0]]), '#a6a5a3')
            fill(path([[-a, -b, -q, 0, -a, b]]), '#777677')
            fill(path([[a, -b, q, 0, a, b]]), '#505963')
            fill(path([[-a, b, a, b, q, 0, -q, 0]]), style === 'hall' ? '#8b756a' : '#6c7582')
            for (let i = -a; i <= a; i += 1.1) line(i, -b, i, b, '#24292f7c', 0.34)
            for (const sign of [-1, 1])
                for (const side of [-1, 1]) {
                    line(q * sign, 0, a * sign, b * side, '#27323d', 1.4)
                    line(q * sign, 0, a * sign, b * side, '#c6cfca', 0.63)
                }
            line(-q - 1, 0, q + 1, 0, '#313d4c', 2)
            line(-q - 1, -0.3, q + 1, -0.3, '#c4c1b7', 0.85)
            if (style === 'historic' && l > 30)
                for (const x of [-q * 0.45, q * 0.45]) {
                    rect(x - 1, b - 1, 2, 1, '#c27150')
                }
        } else if (g.housing?.includes(b.i)) {
            const l = Math.max(w, h),
                d = Math.min(w, h)
            if (w < h) ctx.rotate(Math.PI / 2)
            for (let x = -l / 2; x < l / 2; x += 2.1) line(x, -d / 2, x, d / 2, '#49414861', 0.5)
            fill(path([[-l / 2, -d / 2, l / 2, -d / 2, l / 2 - 3, 0, -l / 2 + 3, 0]]), '#e2b2926a')
            line(-l / 2 + 3, 0, l / 2 - 3, 0, '#d7c0a1', 0.8)
            for (let x = -l / 2 + 4; x < l / 2 - 3; x += 8) rect(x, -3, 2, 1.7, '#776458')
        } else if (old) {
            fill(path([[-w / 2, -h / 2, w / 2, -h / 2, w * 0.31, 0, -w * 0.31, 0]]), '#efb2809a')
            fill(path([[-w / 2, -h / 2, -w * 0.31, 0, -w / 2, h / 2]]), '#bc6a4b')
            fill(path([[w / 2, -h / 2, w * 0.31, 0, w / 2, h / 2]]), '#73362ea8')
            line(-w * 0.31, 0, w * 0.31, 0, '#ffce9b', 0.85)
            for (let i = -w / 2; i <= w / 2; i += 1.65) line(i, -h / 2, i, h / 2, '#69392882', 0.44)
        } else {
            for (let k = -w / 2; k < w / 2; k += sports ? 3 : 6) line(k, -h / 2, k, h / 2, '#2d344950', 0.57)
            if (!sports) {
                for (let i = 0; i < Math.min(36, Math.floor((w * h) / 58)); i++) {
                    const x = rnd() * w - w / 2,
                        y = rnd() * h - h / 2
                    rect(x + 0.8, y + 0.8, 3.7, 2.45, '#192d3e84')
                    rect(x, y, 3.6, 2.4, '#d6d5bdc9')
                    rect(x + 0.4, y + 0.4, 2.8, 1.3, '#44566b94')
                }
                if (w > 33 && h > 10)
                    for (let x = -w * 0.33; x < w * 0.27; x += 7.8) {
                        rect(x, -3, 6.8, 5.7, '#303d50a8')
                        rect(x, -3, 6.8, 1, '#ccb990')
                    }
            } else {
                const sheen = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
                sheen.addColorStop(0, '#0e314955')
                sheen.addColorStop(0.42, '#def4db9f')
                sheen.addColorStop(0.9, '#0b243368')
                rect(-w / 2, -h / 2, w, h, sheen)
            }
        }
        ctx.restore()
    }
    jiangwan?.roofs(b)
    ctx.restore()
}

// Guanghua is not a single slab: model podium, recessed bridge, two
// independent office towers, setbacks, service roofs and crown colonnades.
function guanghua() {
    const phi = (-19.25 * Math.PI) / 180,
        C = Math.cos(phi),
        D = Math.sin(phi)
    const xy = (x, y, z = 0) => [981.3 + x * C - y * D, 262.1 + x * D + y * C - z * Z]
    const box = (x, y, w, h) => [
        ...xy(x, y),
        ...xy(x + w, y),
        ...xy(x + w, y + h),
        ...xy(x, y + h),
        ...xy(x, y)
    ]
    const tier = (x, y, w, h, base, roof, n, color) => {
        const p = box(x, y, w, h)
        if (air) solids.push({ a: p, z: roof * Z, from: base * Z, hub: true })
        walls(p, base * Z, roof * Z, n, true)
        ctx.save()
        ctx.translate(0, -roof * Z)
        const q = path([p])
        fill(q, color)
        edge(q, '#141c2c', 1.35)
        edge(path([box(x + 1, y + 1, w - 2, h - 2)]), '#f7e6c2', 0.9)
        ctx.restore()
    }
    const stroke3 = (x, y, z, x2, y2, z2, color, width) =>
        line(...xy(x, y, z), ...xy(x2, y2, z2), color, width)
    // South-facing staircase and portico
    for (let i = 0; i < 9; i++)
        stroke3(
            -37 - i * 0.31,
            25 + i * 0.9,
            0,
            35 + i * 0.31,
            25 + i * 0.9,
            0,
            i % 2 ? '#665a51' : '#d4bf9b',
            1
        )
    for (const x of [-101, 61]) {
        tier(x, -22, 28, 45, 18, 33, 3, '#b79f7c')
        tier(x + 6, -15, 15, 24, 33, 37, 1, '#85919b')
        stroke3(x + 13, -15, 37, x + 13, 9, 37, '#d4e4e5', 1)
    }
    tier(-35, -14, 70, 36, 23, 63, 9, '#b49e80')
    if (air) for (let k = -12; k < 14; k += 5) stroke3(k, 22, 45, k, 22, 62, '#dfceac', 1.2)
    for (const x of [13, -36]) {
        tier(x, -23, 22, 47, 23, 122, 25, '#aaa48f')
        tier(x + 0.5, -22, 21, 45, 122, 132, 2, '#bea882')
        for (let i = 0; i < 7; i++)
            stroke3(x + 0.6 + i * 3.42, 23, 25, x + 0.6 + i * 3.42, 23, 132, '#dcd3ac', 1.12)
        for (let i = 0; i < 10; i++)
            stroke3(x + 22, -21 + i * 4.8, 27, x + 22, -21 + i * 4.8, 132, '#968879', 0.8)
        tier(x + 2, -18, 18, 35, 132, 137, 1, '#6c8190')
        for (let i = -14; i <= 12; i += 4) stroke3(x + 4, i, 137, x + 18, i, 137, '#b8beb2', 0.92)
        tier(x + 6, -7, 9, 13, 137, 139, 1, '#aaa891')
        stroke3(x + 11, 0, 139, x + 11, 0, 148, '#dac39c', 0.8)
        dot(...xy(x + 11, 0, 148), 1.05, '#f0cc8c')
    }
}
// Lined walkways and street trees follow measured road edges. Skip open
// squares, the city background and any overlap with the roofs themselves.
for (const a of [...g.minor, ...g.path]) {
    for (let i = 2; i < a.length; i += 2) {
        const dx = a[i] - a[i - 2],
            dy = a[i + 1] - a[i - 1],
            len = Math.hypot(dx, dy)
        if (len < 26) continue
        for (let t = 7; t < len - 4; t += 8 + rnd() * 5) {
            for (const sign of [-1, 1]) {
                const x = a[i - 2] + (t * dx - 6 * sign * dy) / len,
                    y = a[i - 1] + (t * dy + 6 * sign * dx) / len
                if (!isCampus(x, y) || rnd() > 0.68) continue
                if (
                    g.plaza?.some((r) => hit(r, x, y)) ||
                    g.water?.some((r) => hit(r, x, y)) ||
                    g.lawn?.some((r) => hit(r, x, y))
                )
                    continue
                const r = 1.8 + rnd() * 2.3
                dot(x + 1.5, y + 2, r, '#19272e9a')
                dot(x, y, r, '#1e403b')
                dot(x - 0.45, y - 0.6, r * 0.86, rnd() > 0.83 ? '#737d4b' : '#4b7453')
                dot(x - r * 0.4, y - r * 0.4, r * 0.42, '#a2b48c7a')
            }
        }
    }
}
if (g.quad) {
    const grass = path([g.quad])
    fill(grass, '#668450')
    ctx.save()
    ctx.clip(grass)
    for (let n = 0; n < 1650; n++)
        dot(365 + rnd() * 115, 570 + rnd() * 135, 0.38, rnd() < 0.5 ? '#dec68173' : '#244e305b')
    ctx.restore()
    for (const a of g.walks) edge(path([a], false), '#a59880', 2.45)
    for (const [x, y, X, Y] of g.avenue) {
        const n = Math.ceil(Math.hypot(X - x, Y - y) / 5.2)
        for (let i = 0; i < n; i++) {
            const u = x + ((X - x) * i) / n,
                v = y + ((Y - y) * i) / n,
                r = 2.6 + rnd() * 0.8
            dot(u + 2, v + 2.7, r + 1, '#102b36a8')
            dot(u, v, r, '#294936')
            dot(u - 0.55, v - 0.6, r * 0.88, '#58804c')
            dot(u - 1.4, v - 1.4, r * 0.56, '#98ab64')
        }
    }
}
for (const b of buildings) {
    roof(b)
    if (air && b.camp) solids.push({ a: b.a, z: b.height * Z, from: 0, holes: g.buildingHoles?.[b.i] })
    if (campus === 'handan' && b.name === '光华楼') guanghua()
    for (const p of g.pitches || [])
        if (p.roof && key(p.building) === key(b.a)) {
            ctx.save()
            ctx.translate(0, -b.height * Z)
            field(p)
            ctx.restore()
            for (const q of data.places)
                if (q.kind === '运动园景' && hit(p.outline, q.x, q.y))
                    elevations[q.name] = Math.round(b.height * 0.72 * 10) / 10
        }
}
if (campus === 'handan')
    Object.assign(elevations, {
        光华楼: 45.4,
        光华楼西主楼: 98.64,
        光华楼东主楼: 98.64,
        光华楼西辅楼: 26.64,
        光华楼东辅楼: 26.64
    })
edge(contour, '#8bd3cb94', 0.92)
// The atmospheric gradient darkens the city context, leaving the survey
// area legible. Shade only texture, no geographic jitter.
ctx.save()
ctx.beginPath()
const out = path([[-750, -710, 2322, -710, 2322, 2106, -750, 2106], ...g.academy])
fill(out, '#0a102d50', true)
ctx.restore()
const pix = ctx.getImageData(0, 0, W * S, H * S),
    px = pix.data
let offset = 0
for (let y = 0; y < H * S; y++) {
    const sy = (y / (H * S) - 0.42) ** 2
    for (let x = 0; x < W * S; x++) {
        const shade = 1.06 - (sy + (x / (W * S) - 0.5) ** 2) * 0.48
        const grain =
            (rnd() - 0.5) * 7 + Math.sin(x * 0.053 + y * 0.081) * 1.65 + Math.sin(x * 0.013 - y * 0.019) * 1.5
        px[offset] = px[offset] * shade + grain
        px[offset + 1] = px[offset + 1] * shade + grain
        px[offset + 2] = px[offset + 2] * shade + grain + 3
        offset += 4
    }
}
ctx.putImageData(pix, 0, 0)
mkdirSync(output, { recursive: true })
// A low resolution plate stays behind the independently decoded detail tiles.
function exportPlate() {
    const small = createCanvas(W, H),
        c = small.getContext('2d')
    c.imageSmoothingQuality = 'high'
    c.drawImage(surface, 0, 0, W, H)
    const name = campus + '-' + view
    writeFileSync(join(output, name + '.webp'), small.toBuffer('image/webp', 79))
    const tw = W / 4,
        th = H / 4
    for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
            const tile = createCanvas(tw * S + 2, th * S + 2),
                t = tile.getContext('2d')
            t.drawImage(surface, 1 - x * tw * S, 1 - y * th * S)
            writeFileSync(join(output, name + '-' + x + y + '.webp'), tile.toBuffer('image/webp', 87))
        }
    if (air) {
        writeFileSync(join(root, 'src', 'atlas', campus + '-heights.json'), JSON.stringify(elevations))
        writeFileSync(join(root, 'artifacts/geodata', campus, 'solids.json'), JSON.stringify(solids))
    }
    console.log(name, 'buildings', buildings.length, 'elevation records', Object.keys(elevations).length)
}
exportPlate()
