// Jiangwan-specific design details in world coordinates. All surfaces are
// procedural and remain inside the same silhouettes used by hit testing.
module.exports = function ({ ctx, g, path, fill, edge, ext, dot, line, rect, rnd, hit }) {
    function tree(x, y, r) {
        dot(x + r * 0.5, y + r * 0.64, r * 1.1, '#1a28309f')
        dot(x, y, r, '#193c38')
        dot(x - r * 0.1, y - r * 0.25, r * 0.84, rnd() > 0.8 ? '#797f44' : '#487252')
        dot(x - r * 0.3, y - r * 0.52, r * 0.48, rnd() > 0.75 ? '#abb2738c' : '#8daa759e')
    }
    function grass() {
        for (const v of g.parcels || []) {
            const bb = ext(v[0]),
                p = path(v)
            ctx.save()
            ctx.clip(p, 'evenodd')
            fill(p, ['#4b6d4c', '#476749', '#46665a', '#52735c', '#587450'][Math.floor(rnd() * 5)], true)
            edge(p, '#91a78099', 1)
            const n = Math.min(3700, Math.floor((bb.w * bb.h) / 37))
            for (let i = 0; i < n; i++) {
                const x = bb.x + bb.w * rnd(),
                    y = bb.y + bb.h * rnd()
                if (Math.hypot(x - 818.8, y - 668.4) < 42) continue
                const canopy = Math.sin(x / 17 + y / 12) + Math.cos(y / 13 - x / 20) + Math.cos(y / 18)
                // Open turf with clustered trees; preserve clearings in the south lawn.
                if (canopy < (x > 670 && y > 470 && y < 832 ? 1.34 : 0.65)) {
                    dot(x, y, 1.4, rnd() < 0.4 ? '#b6c88731' : '#244a422e')
                    continue
                }
                tree(x, y, rnd() * 3.1 + 2)
            }
            ctx.restore()
        }
    }
    function ring(x, y, r, color, width) {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.stroke()
    }
    function grounds() {
        // Teaching quadrangle, radiating paving and clipped double row of trees.
        dot(738, 409, 42, '#928e7a')
        for (let rad = 5; rad <= 42; rad += 4) ring(738, 409, rad, '#d9ceaea1', 0.6)
        for (let i = 0; i < 48; i++) {
            const a = (i * Math.PI) / 24,
                c = Math.cos(a),
                s = Math.sin(a)
            line(738 + c * 7, 409 + s * 7, 738 + c * 41, 409 + s * 41, '#d0b99b65', 0.6)
            if (i % 2 === 0 || Math.cos(a - 0.53) > 0.94 || Math.cos(a - 0.53) < -0.65) continue
            for (const radius of [35, 41]) tree(738 + c * radius, 409 + s * radius, 1.9)
        }
        dot(738, 409, 6.5, '#e0d2b1')
        dot(738, 409, 4.6, '#404e46')
        dot(738, 409, 3.1, '#778554')
        for (let i = 0; i < 9; i++) {
            const a = path([
                [
                    785 + i * 4,
                    407 - i * 1.4,
                    786 + i * 4,
                    406 - i * 1.4,
                    769 + i * 4,
                    374 - i * 1.4,
                    768 + i * 4,
                    375 - i * 1.4
                ]
            ])
            fill(a, i % 2 ? '#655e52' : '#c9b799')
        }
        // The two allées flank a pedestrian mall. Separate paving and tree islands.
        ctx.save()
        ctx.translate(738, 409)
        ctx.rotate(0.546)
        for (const sign of [-1, 1]) {
            for (let i = 51; i <= 256; i += 26) {
                rect(i, sign * 13 - 3, 19, 6, '#c6bda6')
                rect(i + 0.8, sign * 13 - 2.2, 17.4, 4.4, '#526348')
                for (let a = 4; a < 18; a += 6) tree(i + a, sign * 13, 2.15)
            }
            for (let i = 57; i <= 270; i += 10) tree(i, sign * 21, 3.55)
        }
        for (let i = 46; i < 271; i += 16) line(i, -8, i, 8, '#cdc5aaa1', 0.72)
        for (let side of [-1, 1])
            for (let t = 0; t < 6; t++) {
                const a = side * (0.21 + 0.14 * t)
                dot(296 + Math.cos(a) * 26, Math.sin(a) * 26, 2, '#17232f')
                dot(296 + Math.cos(a) * 26, Math.sin(a) * 26 - 1, 1.85, '#d6ca9b')
            }
        ctx.restore()
        // Circular meadow and its narrow walking loop.
        dot(819, 669, 39.5, '#54764b')
        ring(819, 669, 39.7, '#baa98b', 2.2)
        for (let i = -34; i <= 34; i += 7) {
            const l = Math.sqrt(37 * 37 - i * i)
            line(819 + i, 669 - l, 819 + i, 669 + l, '#83a76f45', 3.3)
        }
        for (const a of g.links) {
            const deck = path([a], false)
            edge(deck, '#0c242e', 12)
            edge(deck, '#b4a699', 10)
            edge(deck, '#675f56', 7.2)
            ctx.setLineDash([3, 2])
            edge(deck, '#d8ceb7', 0.7)
            ctx.setLineDash([])
        }
        const passage = path([g.passage], false)
        edge(passage, '#0d2233', 6)
        ctx.setLineDash([3, 2])
        edge(passage, '#8dd8dd', 2.2)
        ctx.setLineDash([])
        for (const [x, y] of [
            [82, 786],
            [138, 823]
        ]) {
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(0.49)
            rect(-6, -5, 12, 10, '#323c48')
            for (let k = -5; k <= 5; k += 2) line(k, -4, k, 4, '#a1d0c8', 1)
            ctx.restore()
        }
        for (const a of g.works) {
            const p = path([a]),
                e = ext(a)
            fill(p, '#806242')
            ctx.save()
            ctx.clip(p)
            for (let x = e.x - e.h; x < e.r; x += 9) line(x, e.y, x + e.h, e.b, '#b9915c59', 3.2)
            for (let i = 0; i < (e.w * e.h) / 55; i++) {
                const x = e.x + e.w * rnd(),
                    y = e.y + e.h * rnd()
                rect(x, y, 3.4, 0.8, '#d6aa7177')
            }
            ctx.restore()
            edge(p, '#281e20', 3.4)
            ctx.setLineDash([6, 3])
            edge(p, '#ffcd76', 1.75)
            ctx.setLineDash([])
        }
    }
    function roofs(b) {
        const { p, name, o, a } = b
        const library = name === '江湾图书馆',
            law = name === '江湾廖凯原法学楼'
        const research =
            /江湾.*(?:交叉学科楼|化学楼|生命科学学院|物理科研楼|先进材料楼|环境楼|上海数学中心|创新二号楼)/.test(
                name
            )
        const glass = name === '江湾温室' || name === '江湾教学楼连廊'
        const athletics = name === '江湾综合体育馆'
        const tower = name.startsWith('江湾新园区') && name.endsWith('号楼')
        if (!library && !law && !glass && !athletics && !tower && !research) return
        const bb = ext(a)
        ctx.save()
        ctx.clip(p, 'evenodd')
        if (law || library) {
            const x = 738,
                y = 409
            fill(p, '#646c74')
            for (let r = 36; r < 170; r += 3.4) ring(x, y, r, '#26394380', 0.74)
            ring(x, y, library ? 95 : 86, '#323e4a', 22)
            ring(x, y, library ? 95 : 86, '#7097a7', 19)
            for (let i = 0; i < 260; i++) {
                const theta = (i * Math.PI) / 130,
                    c = Math.cos(theta),
                    s = Math.sin(theta)
                line(x + 42 * c, y + 42 * s, x + 186 * c, y + 186 * s, '#c3dcda83', 0.53)
            }
            const r = library ? 95 : 86
            for (let j = -9; j < 10; j += 3) ring(x, y, r + j, '#b3d1cd9e', 0.48)
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(library ? -0.29 : Math.PI - 0.3)
            rect(60, -6, 58, 12, '#435360')
            for (let i = 60; i < 118; i += 5) rect(i, -4, 4, 8, '#c5b69b')
            ctx.restore()
            if (law) {
                dot(645, 351, 18, '#455666')
                dot(645, 350, 15, '#7592a2')
                ring(645, 350, 12, '#bccdbc', 0.75)
            }
        } else if (glass) {
            fill(p, '#85b3b5')
            for (let i = bb.x - bb.h; i < bb.r; i += 4) line(i, bb.y, i + bb.h, bb.b, '#3f5b6d', 0.8)
            for (let j = bb.y - bb.w; j < bb.b; j += 8) line(bb.x, j, bb.r, j + bb.w, '#dce1ce', 0.92)
        } else if (athletics) {
            fill(p, '#63798a')
            for (const [x, y, w, h] of [
                [400, 752, 48, 73],
                [449, 697, 73, 53]
            ]) {
                const sheen = ctx.createLinearGradient(x, y, x + w, y)
                sheen.addColorStop(0, '#48586b')
                sheen.addColorStop(0.43, '#aebec0')
                sheen.addColorStop(0.62, '#96adb7')
                sheen.addColorStop(1, '#53697a')
                rect(x, y, w, h, sheen)
                for (let d = 3; d < h; d += 3.4) line(x, y + d, x + w, y + d, '#223e4f9f', 0.7)
                for (let d = 7; d < w; d += 12) rect(x + d, y + 3, 2, h - 6, '#5a899f9c')
            }
        } else if (tower) {
            ctx.translate(o.x, o.y)
            ctx.rotate(o.theta)
            rect(-o.w / 2, -o.h / 2, o.w, o.h, '#a39482')
            for (let i = -o.w / 2 + 3; i < o.w / 2; i += 6) {
                rect(i, -o.h * 0.32, 4, o.h * 0.25, '#455765')
                rect(i, o.h * 0.1, 4, o.h * 0.22, '#536879')
            }
            rect(-o.w * 0.22, -3, o.w * 0.45, 8, '#2c3542')
            rect(-o.w * 0.22, -5, o.w * 0.43, 8, '#d2bda3')
            for (let i = -o.w * 0.15; i < o.w * 0.15; i += 5) dot(i, -1, 1.4, '#535966')
        } else if (research) {
            edge(p, '#1d324a', 6)
            edge(p, '#d3c6a2', 3.3)
            for (let i = bb.x; i < bb.r; i += 18) line(i, bb.y, i - 13, bb.b, '#91d1d044', 1.3)
        }
        ctx.restore()
        edge(p, '#1a2938', 1.2)
    }
    return { grass, grounds, roofs }
}
