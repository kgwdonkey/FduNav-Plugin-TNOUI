// Draw a georeferenced offline campus plate from the OSM geometries in artifacts/geodata.
const fs = require('node:fs')
const { createCanvas, Path2D } = require('../../FduNav-Desktop/node_modules/@napi-rs/canvas')
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let seed = 4242
const S = 1.5,
    W = 3072,
    H = 2816
function lines(arr, close = true) {
    let path = new Path2D()
    for (let a of arr || []) {
        path.moveTo(a[0], a[1])
        for (let i = 2; i < a.length; i += 2) path.lineTo(a[i], a[i + 1])
        if (close) path.closePath()
    }
    return path
}
function sizePlate(g) {
    let c = createCanvas(W * S, H * S),
        t = c.getContext('2d')
    t.scale(S, S)
    t.lineJoin = 'round'
    t.lineCap = 'round'
    let fill = (p, f) => {
            t.fillStyle = f
            t.fill(p)
        },
        edge = (p, f, w) => {
            t.strokeStyle = f
            t.lineWidth = w
            t.stroke(p)
        }
    function mark(x, y, r, f) {
        t.fillStyle = f
        t.beginPath()
        t.arc(x, y, r, 0, Math.PI * 2)
        t.fill()
    }
    t.fillStyle = '#222b40'
    t.fillRect(0, 0, W, H)
    t.translate(750, 710)
    const vintage = false
    const campus = lines([g.academy[4]])
    for (const [index, path] of g.academy.entries()) {
        if (index < 4) continue
        const shape = lines([path])
        fill(shape, index === 5 ? '#4c4666' : index === 15 ? '#3c5762' : '#3f4a63')
        edge(shape, '#0e1929', 6)
        edge(shape, '#749cae', 1.6)
    }
    const tints = [
        [[-38, -20, 444, -24, 554, 246, 644, 499, 809, 750, 30, 880], '#485468'],
        [[482, -26, 964, -26, 908, 139, 938, 312, 780, 400, 580, 405], '#44537a'],
        [[832, 5, 1265, 0, 1310, 384, 989, 599, 905, 482, 827, 286], '#68455b'],
        [[564, 397, 922, 362, 990, 555, 704, 832, 632, 526], '#404e6d']
    ]
    t.save()
    t.clip(campus)
    for (const [poly, ink] of tints) {
        fill(lines([poly]), ink)
    }
    t.restore()
    const park = lines([...g.trees, ...(g.lawn || [])])
    fill(park, '#2d4d3fba')
    fill(lines(g.blocks), '#3630467a')
    const playing = lines(g.sport)
    fill(playing, '#455343')
    edge(playing, '#c2d6b36b', 1)
    for (let s of g.sport) {
        let a = lines([s])
        t.save()
        t.clip(a)
        t.translate(2.5, 2)
        edge(a, '#a69f857f', 1.4)
        t.restore()
    }
    edge(lines(g.stream, false), '#293c55', 3)
    fill(lines(g.water), '#0c263c')
    t.save()
    t.clip(park)
    for (let i = 0; i < 148000; i++) {
        let x = rand() * W - 750,
            y = rand() * H - 710,
            r = rand() * 3.3 + 1
        mark(x + 1.3, y + 1.6, r, '#0b171ba8')
        mark(x, y, r, '#3c5647')
        mark(x - 0.5, y - 0.6, r * 0.72, '#72836398')
    }
    t.restore()
    for (let [n, w, b, a] of [
        ['boulevard', 11, '#17171c', '#777168'],
        ['road', 7, '#1e2125', '#736c66'],
        ['minor', 5, '#232329', '#797271'],
        ['path', 2.25, '#1d211e', '#93907f']
    ]) {
        let p = lines(g[n], false)
        edge(p, b, w + 2.6)
        edge(p, a, w)
        if (w > 3) {
            edge(p, '#bbbca155', w * 0.55)
            t.setLineDash([5, 6])
            edge(p, '#23212368', 1)
            t.setLineDash([])
        }
    }
    for (const s of g.building) {
        let p = lines([s]),
            wide =
                Math.abs(
                    Math.max(...s.filter((_, i) => !(i % 2))) - Math.min(...s.filter((_, i) => !(i % 2)))
                ) > 78
        let height = wide ? 10 : rand() * 4 + 2
        t.save()
        t.shadowColor = '#030612cc'
        t.shadowOffsetX = height * 1.6
        t.shadowOffsetY = height * 2
        t.shadowBlur = height * 1.3
        fill(p, '#121721')
        t.restore()
        for (let i = height; i > 0; i -= 1) {
            t.save()
            t.translate(i * 0.45, i * 0.68)
            fill(p, '#252733')
            edge(p, '#191a23', 0.7)
            t.restore()
        }
        let isGH = Math.abs(s[0] - 981) < 115 && Math.abs(s[1] - 262) < 57 && wide
        fill(p, isGH ? '#b1926d' : rand() > 0.5 ? '#746c73' : '#5f667b')
        edge(p, '#1a1e2c', 1.6)
        t.save()
        t.clip(p)
        t.translate(1.4, 1.4)
        edge(p, '#d2c4aa9e', 2.5)
        t.translate(-3.5, -4)
        edge(p, '#221d219c', 3.6)
        let x = s[0],
            y = s[1]
        t.translate(x, y)
        t.rotate(-0.31)
        for (let i = -155; i <= 155; i += 10) {
            t.fillStyle = '#2f343e66'
            t.fillRect(i, -140, 0.5, 300)
            t.fillRect(-140, i, 305, 0.7)
        }
        for (let j = 0; j < 37; j++) {
            let i = rand() * 140 - 70,
                k = rand() * 100 - 50
            t.fillStyle = '#25252c88'
            t.fillRect(i, k, 3, 3)
            t.fillStyle = '#d7cdb2a9'
            t.fillRect(i, k, 2, 2)
        }
        t.restore()
    }
    edge(campus, '#080e18bc', 4)
    edge(campus, '#89d5d1c7', 1.6)
    // Fractal paper and terrain height fields, generated from scratch.
    const W2 = Math.round(W * S),
        H2 = Math.round(H * S),
        count = W2 * H2
    const v = new Float32Array(count)
    for (const [period, amp] of [
        [510, 20],
        [234, 17],
        [137, 11],
        [58, 12],
        [25, 9],
        [12, 7],
        [6, 7],
        [3, 5],
        [1, 4]
    ]) {
        const stride = Math.ceil(W2 / period) + 3,
            b = new Float32Array(stride * (Math.ceil(H2 / period) + 3))
        for (let i = 0; i < b.length; i++) b[i] = (rand() - 0.5) * amp
        for (let y = 0, off = 0; y < H2; y++) {
            const iy = Math.floor(y / period),
                c0 = iy * stride
            let dy = y / period - iy
            dy = dy * dy * (3 - 2 * dy)
            for (let x = 0; x < W2; x++, off++) {
                let xx = x / period,
                    i = xx | 0,
                    dx = xx - i
                dx = dx * dx * (3 - 2 * dx)
                let q = c0 + i,
                    e = b[q] * (1 - dx) + b[q + 1] * dx,
                    f = b[q + stride] * (1 - dx) + b[q + stride + 1] * dx
                v[off] += e + (f - e) * dy
            }
        }
    }
    let pixels = t.getImageData(0, 0, W2, H2),
        pix = pixels.data
    for (let y = 0, i = 0; y < H2; y++)
        for (let x = 0; x < W2; x++, i++) {
            let relief = v[i] - (v[i + W2 + 1] || v[i]),
                k = i * 4,
                grain = (rand() - 0.5) * 12
            let f = 1.08 - 0.28 * ((x / W2 - 0.54) ** 2 + (y / H2 - 0.47) ** 2) * 2
            let shade =
                (v[i] * 0.91 + relief * (vintage ? 2.7 : 1.52) + grain) *
                Math.min(1, 0.28 + (pix[k] + pix[k + 1]) / 95)
            pix[k] = pix[k] * f + shade
            pix[k + 1] = pix[k + 1] * f + shade
            pix[k + 2] = pix[k + 2] * f + shade * 0.92
        }
    t.putImageData(pixels, 0, 0)

    fs.writeFileSync('public/media/detail.jpg', c.toBuffer('image/jpeg', 89))
}
sizePlate(require('../artifacts/geodata/plate.json'))
