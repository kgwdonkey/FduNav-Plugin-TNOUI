import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
    asLayout,
    building,
    campusOf,
    orderTodos,
    circledCourse,
    pluginTarget,
    deadline
} from '../src/model.ts'
import { installServices } from '../src/services.ts'
const root = join(import.meta.dirname, '..')
test('both renderers share only in-flight reads and normalize timetable results', async () => {
    const course = { id: 'a', lessonId: '1', weekday: 1, startUnit: 1, endUnit: 2, name: '数学', teachers: [], weeks: [1] }
    const table = { courses: [{ ...course, room: 'A' }, { ...course, room: 'B' }] }
    const error = { ok: false, error: 'offline' }
    for (const version of [1, 2]) {
        const reads = []
        globalThis.window = {}
        try {
            const services = installServices({
                timetable: {
                    cached: async () => ({ ok: true, data: null }),
                    get: async () => ({ ok: true, data: table }),
                    setStartDate: async () => error
                },
                library: { crowding: async refresh => reads.push(refresh) },
                weather: { forecast: async () => error }
            }, version)
            assert.equal(version === 1 ? window.library : window.fdunav.host.library, services.library)
            assert.equal(window.fdunav?.request, undefined)
            assert.deepEqual(await services.timetable.cached(), { ok: true, data: null })
            const result = await services.timetable.get()
            assert.equal(result.data.courses[0].room, 'A / B')
            assert.equal(table.courses.length, 2)
            assert.equal(await services.timetable.setStartDate('2026-09-01'), error)
            const { crowding } = services.library
            const first = crowding()
            assert.equal(crowding(false), first)
            await crowding(true)
            await first
            await crowding(false)
            assert.deepEqual(reads, [undefined, true, false])
        } finally {
            delete globalThis.window
        }
    }
})
test('only declared app view, no page or service override ownership', () => {
    const p = JSON.parse(readFileSync(join(root, 'plugin.json')))
    assert.deepEqual(p.views, { app: 'index.html' })
    for (const prop of ['pages', 'widgets', 'operations']) assert.ok(!p[prop])
    assert.deepEqual(p.hostPermissions, ['https://my.fudan.edu.cn', 'https://www.xyfw.fudan.edu.cn'])
    assert.deepEqual(p.accessPermissions, ['net', 'fudan-uis'])
    assert.ok(!p.permissions.includes('llmGenerate'))
})
test('no specific installed provider ids or references in runtime code', () => {
    const code = readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => readFileSync(join(f.parentPath, f.name), 'utf8'))
        .join('\n')
    assert.doesNotMatch(code, /plugin\.[a-z][a-z0-9-]+\.[a-z][a-z0-9.-]*\//i)
    assert.doesNotMatch(
        code,
        /createElement\(['"]iframe|<iframe|\.contentDocument|\.contentWindow|dangerouslySetInnerHTML|\beval\(/
    )
})
test('same page id resolves to the sender, never a guessed provider', () => {
    const links = ['unit.hello', 'unit.world'].map((id) => ({
        pluginId: id,
        route: 'plugin.' + id + '/index'
    }))
    for (const x of links) assert.equal(pluginTarget('plugin.index', links, x.pluginId), x.route)
    assert.equal(pluginTarget('plugin.index', links), undefined)
    assert.equal(pluginTarget(links[1].route, links), links[1].route)
    assert.equal(pluginTarget(links[1].route + '/thread/1?view=full', links), links[1].route)
    assert.equal(pluginTarget(links[1].route + '?tab=recent', links), links[1].route)
    assert.equal(pluginTarget(links[1].route + '2', links), undefined)
    for (const x of ['page.index', 'plugin.fake/index', 'plugin.unknown', 'plugin.index/..'])
        assert.equal(pluginTarget(x, links, 'unit.world'), undefined)
})
test('map resolves the requested campus and keeps identical room names separate', () => {
    assert.equal(building('光华楼东辅楼 203').name, '光华楼东辅楼')
    assert.equal(building('邯郸 第三教学楼').name, '第三教学楼')
    assert.equal(building('枫林校区第二教学楼')?.name, '枫林第二教学楼')
    assert.equal(campusOf('江湾校区 1 号楼'), 'jiangwan')
    assert.equal(campusOf('张江二教'), 'zhangjiang')
    assert.equal(campusOf('临时地点'), null)
})
test('expired meetings and all-day events do not mask upcoming classes', () => {
    const next = { startMinute: 650, endMinute: 700 }
    const allDay = { allDay: true }
    assert.equal(circledCourse([allDay, { startMinute: 510, endMinute: 600 }, next], 600), next)
    assert.equal(circledCourse([allDay, next], 700), allDay)
    assert.equal(circledCourse([], 580), undefined)
})
test('tasks retain the underlying list and order by completion and due date', () => {
    const a = { id: 1, title: 'A', completed: true, dueDate: '2026-12-13', dueTime: '08:00' }
    const b = { ...a, id: 2, completed: false, dueDate: '' },
        c = { ...a, id: 3, completed: false, dueDate: '2026-12-14' }
    const items = [a, b, c]
    assert.deepEqual(orderTodos(items), [c, b, a])
    assert.deepEqual(items, [a, b, c])
    assert.equal(deadline(c, '2026-12-14'), '08:00')
    assert.equal(deadline(b, '2026-12-14'), '无期限')
})
test('invalid plugin storage does not become a route', () => {
    for (const x of ['constructor', '__proto__', 'unknown', {}, null]) assert.equal(asLayout(x), 'decisions')
    for (const x of ['week', 'overview', 'campus', 'decisions']) assert.equal(asLayout(x), x)
})

import { locations, allPlaces, findPlaces } from '../src/model.ts'
import {
    base, bounds, fitMobileMap, zoomAt, pan, pinch, initial, valid, wheelPixels, atlas,
    needsPlacement, mapResolution
} from '../src/camera.ts'

test('every indexed place is within the rendered atlas and can be found by name', () => {
    assert.ok(locations.length >= 290)
    assert.equal(new Set(allPlaces.map((p) => p.name)).size, allPlaces.length)
    for (const p of allPlaces) {
        const a = atlas(!p.id)
        assert.ok(p.x >= a.x && p.x < a.x + a.w && p.y >= a.y && p.y < a.y + a.h, p.name)
        assert.ok(
            findPlaces(p.name).some((x) => x.name === p.name),
            p.name
        )
        if (p.outline) assert.equal(p.outline.length % 2, 0)
    }
    for (const q of ['本部', '北区', '南区', '东区']) assert.ok(findPlaces(q).length > 8)
})
test('common room shorthand, areas, gates and building aliases do not collide', () => {
    for (const [q, name] of [
        ['H6301', '第六教学楼'],
        ['五教', '第五教学楼'],
        ['H2101', '第二教学楼'],
        ['光草', '光华楼前草坪'],
        ['北区 12#', '北区12号楼'],
        ['北区宿舍12号楼', '北区12号楼'],
        ['理图', '理科图书馆'],
        ['南区食堂', '南区食堂'],
        ['国定路校门', '本部东门'],
        ['东辅楼', '光华楼东辅楼'],
        ['医学院路138号', '枫林校区']
    ])
        assert.equal(findPlaces(q)[0]?.name, name, q)
    assert.equal(building('逸夫科技楼 203')?.name, '逸夫科技楼')
    assert.equal(building('邯郸校区 光华楼前草坪')?.name, '光华楼前草坪')
    assert.equal(building('江湾校区 H3203'), undefined)
    assert.equal(findPlaces('图书馆', '宿舍').length, 0)
    assert.equal(findPlaces('???').length, 0)
})
test('default drag follows two axes at multiple aspect ratios; reversal at a bound is immediate', () => {
    for (const local of [true, false])
        for (const s of [
            { width: 1440, height: 900 },
            { width: 980, height: 700 },
            { width: 360, height: 480 },
            { width: 2560, height: 1600 }
        ]) {
            const c = initial(local),
                k = base(s) * c.zoom
            const r = pan(c, { x: 36, y: -43 }, s, local)
            assert.ok(Math.abs((c.x - r.x) * k - 36) < 0.0001 && Math.abs((r.y - c.y) * k - 43) < 0.0001)
            const edge = pan(c, { x: 1e6, y: 1e6 }, s, local)
            const reverse = pan(edge, { x: -1, y: -1 }, s, local)
            assert.ok(
                Math.abs((reverse.x - edge.x) * k - 1) < 0.0001 &&
                    Math.abs((reverse.y - edge.y) * k - 1) < 0.0001
            )
        }
})
test('mobile panoramas fit the map between the toolbars without changing desktop zoom limits', () => {
    assert.equal(atlas(true).min, 0.3)
    assert.equal(atlas(false).min, 0.86)
    for (const [width, height] of [[320, 568], [390, 844], [430, 932], [568, 320], [844, 390], [768, 1024]]) {
        const size = { width, height, mobile: true }
        const sideways = width > height
        for (const [local, box, tilt] of [
            [false, [697, 141, 481, 552], 1],
            [true, [-220, -108, 1799, 1677], 1],
            [true, [-267, -274, 1668, 1380], 0.8]
        ]) {
            const c = fitMobileMap(box, size, local, tilt, true)
            const k = c.zoom * base(size)
            const [x, y, w, h] = box
            const left = width / 2 + (x - c.x) * k
            const top = height / 2 + (y - c.y) * k * tilt
            assert.ok(left >= (sideways ? 94 : 16))
            assert.ok(left + w * k <= width - (sideways ? 94 : 16))
            assert.ok(top >= (sideways ? 55 : 158))
            assert.ok(top + h * k * tilt <= height - (sideways ? 55 : 125))
        }
    }
})

test('touch label layout uses accumulated zoom and projected movement, including tilt', () => {
    const size = { width: 390, height: 900, mobile: true }
    const a = initial(true)
    const needs = (next, tilt = 1) => needsPlacement(a, { ...a, ...next }, size, tilt)
    assert.equal(needs({ zoom: 1.05, x: a.x + 14 }), false)
    assert.equal(needs({ zoom: 1.15 }), true)
    assert.equal(needs({ zoom: 0.85 }), true)
    assert.equal(needs({ x: a.x + 50 }), true)
    assert.equal(needs({ y: a.y + 50 }), true)
    assert.equal(needs({ y: a.y + 50 }, 0.8), false)
    assert.equal(needs({ y: a.y + 65 }, 0.8), true)
})

test('resolution stays stable when the gesture reverses near a tile or preview boundary', () => {
    assert.equal(mapResolution(1.21), 'tiles')
    assert.equal(mapResolution(1.19), 'plate')
    assert.equal(mapResolution(0.4), 'preview')
    let mode = mapResolution(1.17)
    for (const density of [1.22, 1.17, 1.32]) {
        mode = mapResolution(density, mode)
        assert.equal(mode, 'plate')
    }
    assert.equal(mapResolution(1.4, mode), 'tiles')
    assert.equal(mapResolution(1.17, 'tiles'), 'tiles')
    assert.equal(mapResolution(1.08, 'tiles'), 'plate')
    assert.equal(mapResolution(0.41, 'preview'), 'preview')
    assert.equal(mapResolution(0.39, 'plate'), 'plate')
    assert.equal(mapResolution(0.35, 'plate'), 'preview')
    assert.equal(mapResolution(0.46, 'preview'), 'plate')
})

test('pinch anchors a moving midpoint across portrait, landscape and tilted maps', () => {
    for (const [width, height] of [[390, 844], [844, 390], [768, 1024]]) {
        const size = { width, height }
        for (const [local, tilt] of [[true, 1], [true, 0.78], [false, 1]]) {
            const c = initial(local)
            const pair = (dx, dy, gap) => [-1, 1].map((side) => ({
                x: width / 2 + dx + side * gap,
                y: height / 2 + dy
            }))
            const from = pair(30, 28, 40), to = pair(12, -19, 80)
            const next = pinch(c, from, to, size, local, tilt)
            assert.equal(next.zoom, c.zoom * 2)
            const scale = c.zoom * base(size)
            assert.ok(Math.abs((next.x - c.x) * scale - (30 - 12 / 2)) < 1e-7)
            assert.ok(Math.abs((next.y - c.y) * scale * tilt - (28 + 19 / 2)) < 1e-7)
            const back = pinch(next, to, from, size, local, tilt)
            assert.ok(Math.hypot(back.x - c.x, back.y - c.y) < 1e-7)
            assert.equal(back.zoom, c.zoom)
            const together = pair(0, 0, 0)
            assert.equal(pinch(c, together, to, size, local, tilt).zoom, atlas(local).max)
            assert.equal(pinch(c, to, together, size, local, tilt).zoom, atlas(local).min)
            assert.ok(valid(pinch(c, together, together, size, local, tilt)))
        }
    }
})

test('zoom anchor does not drift and wheel unit normalization preserves small deltas', () => {
    const restored = { x: 912, y: 427, zoom: 1.34 }
    assert.deepEqual(bounds(restored, { width: 0, height: 0 }, true), restored)
    assert.deepEqual(bounds({ ...restored, x: NaN }, { width: 1440, height: 900 }, true), initial(true))
    const s = { width: 1560, height: 890 },
        p = { x: 1177, y: 325 }
    for (const local of [true, false]) {
        const c = initial(local)
        let r = c
        for (let i = 0; i < 80; i++) {
            const next = zoomAt(r, 1.84, p, s, local)
            assert.ok(
                Math.abs(next.x - c.x + ((p.x - s.width / 2) / base(s)) * (1 / next.zoom - 1 / c.zoom)) < 1e-7
            )
            r = zoomAt(next, c.zoom, p, s, local)
        }
        assert.ok(Math.hypot(r.x - c.x, r.y - c.y) < 1e-7)
        assert.equal(bounds({ ...r, zoom: 999 }, s, local).zoom, atlas(local).max)
    }
    assert.equal(wheelPixels(0.25, 0, 800), 0.25)
    assert.equal(wheelPixels(-3, 1, 800), -54)
    assert.equal(wheelPixels(1, 2, 800), 240)
    for (const v of [null, {}, 'test', { x: NaN, y: 0, zoom: 1 }, { x: 0, y: 0, zoom: 0 }])
        assert.equal(valid(v), false)
})

import { normalizeTable, packDay, roomsOf, courseTone } from '../src/schedule.ts'
import { libraryInfo, mealTime, readDining } from '../src/campus.ts'
import { edgeSpeed } from '../src/edge.ts'

test('same teaching group and time merge only the weeks with matching rooms', () => {
    const a = {
        id: 'a',
        lessonId: '101',
        name: '大学物理B(上)',
        teachers: ['甲', '乙'],
        weekday: 1,
        startUnit: 8,
        endUnit: 9,
        weeks: [1, 2, 2, 3],
        room: 'H4106'
    }
    const b = { ...a, id: 'b', teachers: ['乙', '甲'], room: 'H2110', weeks: [2, 3, 4] }
    const c = { ...a, id: 'c', teachers: ['丙'], room: 'H6302', weeks: [2] }
    const source = { courses: [a, b, c] }
    const copy = structuredClone(source)
    const out = normalizeTable(source)
    assert.deepEqual(
        out.courses.map((row) => [row.id, row.room, row.weeks]),
        [
            ['a', 'H4106', [1]],
            ['a', 'H4106 / H2110', [2, 3]],
            ['b', 'H2110', [4]],
            ['c', 'H6302', [2]]
        ]
    )
    assert.deepEqual(source, copy)
    assert.deepEqual(out, normalizeTable(out))
    assert.deepEqual(
        roomsOf(out.courses[1].room).map((v) => building(v).name),
        ['第四教学楼', '第二教学楼']
    )
    assert.equal(building('H4505（机房）').name, '第四教学楼')
    assert.deepEqual(normalizeTable({ courses: [] }).courses, [])
})
test('unrelated courses and slots stay separate even with equal titles', () => {
    const a = {
        id: 'a',
        name: '物理',
        teachers: [],
        weekday: 1,
        startUnit: 1,
        endUnit: 2,
        weeks: [1, 2],
        room: 'H2110'
    }
    const out = normalizeTable({
        courses: [a, { ...a, id: 'b' }, { ...a, id: 'c', weekday: 2 }, { ...a, id: 'd', lessonId: '2' }]
    })
    assert.equal(out.courses.length, 4)
    assert.equal(courseTone(out.courses[0].name), courseTone(out.courses[3].name))
})
test('multi-period and overlapping classes render exactly once with independent lanes', () => {
    const periods = [
        [8, 9],
        [8, 8],
        [9, 10],
        [9, 9],
        [11, 13],
        [14, 14]
    ]
    const day = periods.map(([startUnit, endUnit]) => ({ course: { startUnit, endUnit } }))
    const blocks = packDay([...day, { event: {} }])
    assert.equal(blocks.length, day.length)
    assert.deepEqual(
        blocks.map((x) => x.lanes),
        [3, 3, 3, 3, 1, 1]
    )
    for (const a of blocks)
        for (const b of blocks)
            if (a !== b && a.to >= b.from && a.from <= b.to) assert.notEqual(a.lane, b.lane)
    assert.deepEqual(packDay([]), [])
})
test('edge motion ramps inward, has no drift at rest, and caps diagonal speed', () => {
    const box = { left: 325, top: 64, right: 1440, bottom: 900 }
    assert.deepEqual(edgeSpeed(800, 550, box), { x: 0, y: 0 })
    assert.ok(edgeSpeed(325, 500, box).x > edgeSpeed(339, 500, box).x)
    assert.ok(edgeSpeed(1439, 500, box).x < 0)
    assert.ok(edgeSpeed(800, 64, box).y > 0)
    const v = edgeSpeed(1439, 899, box)
    assert.ok(v.y < 0 && v.x < 0 && Math.hypot(v.x, v.y) <= 840)
    assert.deepEqual(edgeSpeed(300, 200, { ...box, right: 350 }), { x: 0, y: 0 })
})
test('library names resolve per hall, unknown counts stay unknown and zero is meaningful', () => {
    const items = [
        { name: '理科馆', count: 316 },
        { name: '文科馆', count: 0 },
        { name: '医科馆B1', count: 120 },
        { name: '医科馆1-6层', count: 369 }
    ]
    assert.equal(libraryInfo('邯郸校区', items).count, 316)
    assert.equal(libraryInfo('理科图书馆', items).count, 316)
    assert.equal(libraryInfo('文科图书馆', items).count, 0)
    assert.equal(libraryInfo('枫林校区', items).count, 489)
    assert.equal(libraryInfo('江湾校区', items).count, null)
    assert.equal(libraryInfo('理科图书馆', [{ name: '邯郸校区', count: 36 }]).count, null)
    assert.equal(
        libraryInfo('邯郸校区', [
            { name: '理图', count: null },
            { name: '文图', count: 36 }
        ]).count,
        null
    )
    assert.equal(libraryInfo('光华楼', items), null)
})
test('dining data keeps current swipes and peaks separate, with no script execution', () => {
    const meals = readDining(
        '<script>throw 0; names=["旦苑一楼","北区二楼","南区一楼","旦苑咖啡厅"];current=[30,"50",0,10];peak=[70,82,64,53]</script>'
    )
    assert.deepEqual(
        meals.map((x) => [x.hall, x.current, x.peak]),
        [
            ['旦苑', 30, 70],
            ['北区食堂', 50, 82],
            ['南区食堂', 0, 64]
        ]
    )
    for (const invalid of [
        '<script>["旦苑"],[fn()],[20]</script>',
        '<script>["旦苑"],[0,2],[20]</script>',
        '<input id="password">',
        '<p>非就餐时段</p>',
        ''
    ])
        assert.throws(() => readDining(invalid))
    assert.equal(mealTime(390), '早餐时段')
    assert.equal(mealTime(660), '午餐时段')
    assert.equal(mealTime(1100), '晚餐时段')
    assert.equal(mealTime(1170), '常规餐期外')
})

import { readableNotice } from '../src/notice.ts'
import { titleIcon } from '../src/model.ts'
const elem = (tag, children = []) => ({ type: 'element', tag, children })
const txt = (text) => ({ type: 'text', text })
test('reflow PDF-style Chinese lines once without altering the source or losing paragraphs', () => {
    const title = '复旦大学2027年项目报名办法'
    const content = [
        '复旦大学 2027 年项目',
        '报名办法',
        '本次测试旨在检查原始文稿在多个窄行之间换行的段落能否',
        '在调整窗口宽度时连续排版。',
        '一、申请条件',
        '（1）第一条的说明应当完整显示，需要保证中文排版不折',
        '断段落，也不改动正文的内容。',
        '（2）第二条不能与上一条的正文段落连接。'
    ].join('\n')
    const sample = {
        content,
        body: [elem('p', [txt('　')]), elem('div'), txt('\n'), elem('p'), elem('pre', [txt(content)])]
    }
    const initial = structuredClone(sample)
    const res = readableNotice(sample, title)
    assert.equal(res.body[0].tag, 'p')
    assert.equal(res.body[1].tag, 'h3')
    assert.equal(res.body.length, 4)
    assert.equal(
        (title + res.body.map((n) => n.children[0].text).join('')).replace(/\s/g, ''),
        content.replace(/\s/g, '')
    )
    assert.deepEqual(sample, initial)
})
test('notice formatting respects tables, rich images, code, and non-identical headings', () => {
    const table = elem('table', [elem('tr', [elem('td', [txt('A')])])])
    const img = { type: 'image', url: 'https://example.invalid/1.png' }
    const title = '学术活动报名须知'
    const rich = { body: [elem('h2', [txt(title)]), elem('p'), table, img], content: title }
    assert.deepEqual(readableNotice(rich, title).body, [table, img])
    assert.equal(readableNotice(rich, title + '公示'), rich)
    for (const t of ['name\tcolumn\tvalue\n1\t2\t3', 'const a = () => {}', '春夜\n细雨\n灯光']) {
        const code = { body: [elem('pre', [txt(t)])], content: t }
        assert.equal(readableNotice(code, title), code)
    }
})
test('wide edge activation supports common desktop sizes and does not drift in the middle', () => {
    const bounds = { left: 330, top: 65, right: 1440, bottom: 900 }
    assert.ok(edgeSpeed(1380, 340, bounds).x < -150)
    assert.ok(edgeSpeed(390, 300, bounds).x > 150)
    assert.ok(edgeSpeed(800, 125, bounds).y > 150)
    assert.ok(edgeSpeed(800, 840, bounds).y < -150)
    assert.deepEqual(edgeSpeed(500, 600, bounds), { x: 0, y: 0 })
    assert.deepEqual(edgeSpeed(300, 200, { left: 250, top: 65, right: 350, bottom: 420 }), { x: 0, y: 0 })
})
test('common course and activity symbols are distinct and meaningful', () => {
    const names = [
        '高等数学',
        '大学物理',
        '分析化学',
        '物理实验',
        '程序设计',
        '排球（一）',
        '大学英语',
        '生物学',
        '现代文学',
        '历史',
        '道德与法治',
        '音乐欣赏',
        '小组例会',
        '学术讲座',
        '线代考试',
        '提醒'
    ]
    assert.equal(new Set(names.map(titleIcon)).size, names.length)
    assert.equal(titleIcon('未知课程'), 'course')
})

import { panelSize, placePanel, panelAnchor, workArea } from '../src/floating.ts'
import { roadByName, roadLabels, streets, paths, roadAt } from '../src/roads.ts'

test('moving and shrinking the application cannot strand a panel or its controls', () => {
    for (const [w, h] of [
        [360, 480],
        [395, 620],
        [1000, 700],
        [1440, 900],
        [2560, 1440]
    ]) {
        const area = workArea(w, h, 65)
        for (const mode of ['regular', 'column', 'short']) {
            const s = panelSize(area, mode)
            assert.ok(s.width > 0 && s.width < w && s.height > 0 && s.height < h - 65)
            for (const [x, y] of [
                [0, 0],
                [0, 9999],
                [10000, 10000],
                [-300, -200],
                [178, 236]
            ]) {
                const pos = panelAnchor(area, s.width, s.height, x, y)
                const dest = placePanel(area, s.width, s.height, pos)
                assert.equal(dest.left, Math.min(Math.max(0, x), w - s.width))
                assert.equal(dest.top, Math.min(Math.max(65, y), h - s.height))
                const next = workArea(360, 480, 65),
                    small = panelSize(next, mode)
                const resized = placePanel(next, small.width, small.height, pos)
                assert.ok(
                    resized.left >= 0 &&
                        resized.top >= 65 &&
                        resized.left + small.width <= 360 &&
                        resized.top + small.height <= 480
                )
                assert.deepEqual(placePanel(area, s.width, s.height, pos), dest)
            }
        }
    }
})
test('campus road queries are independent of course-building matches', () => {
    assert.equal(streets.length, 30)
    assert.equal(findPlaces('', '周边道路', 'handan').length, 18)
    assert.equal(findPlaces('', '道路').length, 67)
    assert.equal(findPlaces('', '校内道路', 'handan').length, 12)
    assert.equal(findPlaces('', '校内道路').length, 36)
    assert.ok(paths.split('M').length > 100)
    assert.equal(findPlaces('光华大道')[0].name, '光华大道')
    assert.equal(findPlaces('本北高速')[0].name, '本部北区通道')
    assert.equal(building('光华大道 第三教学楼').name, '第三教学楼')
    for (const road of streets) {
        assert.equal(findPlaces(road.name, road.kind)[0].name, road.name)
        assert.ok(road.near.length >= 1 && road.near.every((name) => locations.some((p) => p.name === name)))
        assert.match(road.line, /^M/)
        assert.ok(!/NaN|Infinity/.test(road.line))
        const [left, top, right, bottom] = road.bounds
        assert.ok(road.placements.every(([x, y]) => x >= left && x <= right && y >= top && y <= bottom))
    }
})
test('road labels gain detail at larger scales and avoid pins, with a selected-road fallback', () => {
    const low = roadLabels(0.5, [], '')
    const full = roadLabels(2.5, [], '')
    assert.equal(low.length, 0)
    assert.equal(full.length, streets.length)
    assert.ok(full.every((l) => roadByName.has(l.name)))
    const mid = roadLabels(
        1,
        locations.filter((p) => p.name === '光华楼'),
        ''
    )
    assert.ok(mid.length > 0 && mid.length < full.length)
    assert.ok(roadLabels(0.5, locations, '日月路').some((l) => l.name === '日月路'))
})

test('clicking the course of a named street follows its polyline, not the nearest parallel road', () => {
    for (const r of streets) {
        assert.ok(
            r.placements.some(([x, y]) => roadAt(x, y, 2)?.name === r.name),
            r.name
        )
        assert.equal(roadAt(r.x, r.y, 0.4), undefined)
    }
    assert.equal(roadAt(-300, -250, 1), undefined)
})

import {
    maps,
    siteIds,
    siteTitles,
    surveyBounds,
    mapScale,
    footprint,
    containsPoint,
    roofY
} from '../src/atlas.ts'
import { byName, destinations } from '../src/model.ts'
test('all four campuses have complete plan and oblique tiles, region targets and local streets', () => {
    const images = new Set(readdirSync(join(root, 'public', 'atlas')))
    for (const site of siteIds) {
        const data = maps[site]
        const districts = Object.keys(data.regions)
        assert.equal(districts.length, data.anchors.length)
        assert.ok(surveyBounds[site].every(Number.isFinite))
        assert.equal(findPlaces(siteTitles[site])[0].id, site)
        for (const [i, name] of data.anchors.entries()) {
            const p = byName.get(name)
            assert.equal(p.site, site)
            assert.equal(p.zone, districts[i])
        }
        for (const name of data.major) assert.equal(byName.get(name).site, site, name)
        for (const road of data.streets) {
            assert.ok(road.near.length)
            for (const n of road.near) assert.equal(byName.get(n).site, site, n)
            assert.ok(
                road.placements.some(([x, y]) => roadAt(x, y, 2, site)?.name === road.name),
                road.name
            )
        }
        for (const projection of ['plan', 'air']) {
            const stem = site + '-' + projection
            assert.ok(images.has(stem + '.webp'))
            for (let i = 0; i < 4; i++)
                for (let j = 0; j < 4; j++) assert.ok(images.has(stem + '-' + i + j + '.webp'))
        }
        for (const p of data.places) {
            for (const air of [true, false]) {
                for (const r of footprint(p, air)) {
                    assert.ok(r.length >= 6 && r.length % 2 === 0 && r.every(Number.isFinite), p.name)
                }
            }
        }
    }
})
test('ambiguous search prefers the visible campus while room codes and explicit campuses win', () => {
    for (const [q, n] of [
        ['JA201', '江湾A教学楼'],
        ['JB204', '江湾智华楼'],
        ['F2101', '枫林第二教学楼'],
        ['Z2104', '张江第二教学楼'],
        ['HGDZ301', '光华楼东主楼'],
        ['HGXF202', '光华楼西辅楼'],
        ['HGDF203', '光华楼东辅楼']
    ]) {
        assert.equal(building(q)?.name, n, q)
        assert.equal(destinations(q)[0]?.name, n, q)
        assert.equal(findPlaces(q)[0]?.name, n, q)
    }
    assert.equal(building('枫林校区 H2101'), undefined)
    assert.equal(findPlaces('二教', '全部', undefined, 'zhangjiang')[0].name, '张江第二教学楼')
    assert.equal(findPlaces('二教', '全部', undefined, 'fenglin')[0].name, '枫林第二教学楼')
    assert.equal(findPlaces('张江二教', '全部', 'handan')[0].name, '张江第二教学楼')
    assert.equal(findPlaces('校友馆')[0].name, '奕住堂')
    assert.equal(findPlaces('相辉堂草坪')[0].name, '相辉堂草坪')
    assert.equal(findPlaces('博物馆200号')[0].name, '简公堂')
    assert.ok(findPlaces('', '全部', 'jiangwan').every((p) => (p.id ?? p.site) === 'jiangwan'))
})
test('projected facades, both Guanghua towers, courtyards and rooftop track have matching geometry', () => {
    const hub = byName.get('光华楼')
    for (const name of ['光华楼东主楼', '光华楼西主楼', '光华楼西辅楼', '光华楼东辅楼']) {
        const p = byName.get(name)
        for (const ratio of [0.2, 0.5, 0.95]) {
            const y = p.y - roofY(p, true) * ratio
            assert.ok(containsPoint(footprint(hub, true), p.x, y), name)
            assert.ok(containsPoint(footprint(p, true), p.x, y), name)
        }
        if (name.endsWith('主楼')) assert.ok(!containsPoint(footprint(p, false), p.x, p.y - 90))
    }
    assert.equal(containsPoint(footprint(hub, true), 981, 184), false)
    assert.equal(containsPoint(footprint(byName.get('理科图书馆'), false), 700, 592), false)
    assert.equal(
        containsPoint(
            [
                [0, 0, 4, 0, 4, 4, 0, 4],
                [1, 1, 3, 1, 3, 3, 1, 3]
            ],
            2,
            2
        ),
        false
    )
    assert.ok(roofY(byName.get('枫林屋顶田径场'), true) > 0)
    assert.equal(roofY(byName.get('枫林屋顶田径场'), true), roofY(byName.get('枫林综合体育馆'), true))
})
test('campus scales adapt to zoom and low-resolution satellite imagery is excluded', () => {
    assert.ok(!readdirSync(join(root, 'public', 'atlas')).some((file) => file.includes('satellite')))
    for (const id of siteIds) {
        for (const k of [0.3, 0.49, 0.99, 1.5, 3.8, 5.5]) {
            const { width, metres } = mapScale(id, k)
            assert.ok(width > 36 && width <= 105 && metres > 0)
        }
    }
    assert.equal(
        libraryInfo('枫林康泉图书馆', [
            { name: '医科馆B1', count: 2 },
            { name: '康泉图书馆主楼', count: 3 }
        ]).count,
        5
    )
    assert.equal(
        libraryInfo('张江图书馆', [
            { name: '江湾馆', count: 40 },
            { name: '张江馆', count: 0 }
        ]).count,
        0
    )
})
test('oblique drag and scroll preserve the world point under the cursor', () => {
    const size = { width: 1440, height: 900 },
        cam = { x: 720, y: 450, zoom: 1 },
        p = { x: 1070, y: 256 }
    const at = (c) => [c.x + (p.x - 720) / c.zoom, c.y + (p.y - 450) / c.zoom / 0.8]
    assert.deepEqual(at(zoomAt(cam, 2, p, size, true, 0.8)), at(cam))
    assert.equal(pan(cam, { x: 30, y: -80 }, size, true, 0.8).y, 550)
})

import { stops, departureStop, stopByName } from '../src/stops.ts'
import { shanghai, trips, bundled, parsePages, parseSourceLink, nextAt, dayFor } from '../src/shuttle.ts'
test('seven stops cover every outgoing direction exactly once, without mapping city buses as shuttles', () => {
    assert.equal(stops.length, 7)
    for (const a of siteIds)
        for (const b of siteIds) {
            if (a === b) continue
            assert.equal(stops.filter((p) => p.site === a && p.destinations.includes(b)).length, 1)
            const p = departureStop(a, b)
            assert.equal(findPlaces(siteTitles[a] + '到' + siteTitles[b])[0]?.name, p.name)
            assert.ok(byName.get(p.name).site === a)
            assert.equal(building(siteTitles[a] + '到' + siteTitles[b]), undefined)
        }
    assert.equal(findPlaces('校车').length, 7)
    assert.ok(!stopByName.has('江湾五号门经停点'))
    assert.equal(departureStop('fenglin', 'handan').name, '枫林西8号楼东南校车站')
    assert.equal(departureStop('zhangjiang', 'fenglin').name, '张江二期校车站')
})
test('official timetable distinguishes direction, weekends, exclusions and Shanghai midnight', () => {
    assert.equal(Object.values(bundled.weekday).join(' ').split(' ').length, 183)
    assert.equal(Object.values(bundled.weekend).join(' ').split(' ').length, 43)
    const t = { date: '2026-12-15', minute: 19 * 60 + 30 }
    assert.equal(trips(bundled, t, 'today', 'handan', 'fenglin').wait, 0)
    assert.equal(trips(bundled, t, 'today', 'fenglin', 'handan').next, '20:20')
    assert.equal(trips(bundled, { ...t, minute: t.minute + 1 }, 'today', 'handan', 'fenglin').next, '20:20')
    assert.equal(trips(bundled, { ...t, minute: 1439 }, 'today', 'handan', 'jiangwan').next, undefined)
    assert.equal(trips(bundled, t, 'tomorrow', 'handan', 'jiangwan').next, '07:20')
    assert.equal(nextAt(departureStop('handan', 'jiangwan'), bundled, t).next, '20:00')
    assert.deepEqual(trips(bundled, t, 'weekend', 'fenglin', 'zhangjiang').times, ['18:00', '19:00', '21:20'])
    assert.deepEqual(trips(bundled, t, 'weekend', 'zhangjiang', 'fenglin').times, ['09:00', '11:00'])
    assert.deepEqual(trips(bundled, t, 'weekend', 'jiangwan', 'zhangjiang').times, [])
    assert.deepEqual(shanghai(new Date('2026-12-18T16:01:00Z')), { date: '2026-12-19', minute: 1 })
    assert.equal(dayFor({ date: '2026-12-18', minute: 0 }, 'tomorrow').kind, 'weekend')
    assert.equal(dayFor({ date: '2026-09-20', minute: 0 }, 'today').kind, 'weekday')
    assert.ok(dayFor({ date: '2027-01-01', minute: 0 }, 'today').warning)
    assert.ok(dayFor({ date: '2027-02-01', minute: 0 }, 'today').warning)
    assert.equal(
        trips(bundled, { date: '2026-11-21', minute: 1 }, 'today', 'handan', 'jiangwan').times[0],
        '12:20'
    )
})
test('only the public timetable attachment can be refreshed and partial schedules are rejected', () => {
    const valid = '校车时刻表 <div pdfsrc="/_upload/article/files/aa/b3/100e-20.pdf">'
    assert.equal(
        parseSourceLink(valid),
        'https://www.xyfw.fudan.edu.cn/_upload/article/files/aa/b3/100e-20.pdf'
    )
    for (const s of [
        '<form>login</form>',
        valid + valid,
        valid.replace('/_upload', 'https://example.org/_upload'),
        valid.replace('article', '../etc')
    ])
        assert.throws(() => parseSourceLink(s))
    assert.throws(() => parsePages([]))
    assert.throws(() =>
        parsePages([[{ str: '2026 年秋季学期校车运行时刻表', transform: [0, 0, 0, 0, 5, 5] }]])
    )
})
test('campus gates, physical landmarks and all registered selectable building anchors', () => {
    assert.deepEqual(
        siteIds.map((id) => maps[id].places.filter((p) => p.gate).length),
        [26, 8, 7, 5]
    )
    assert.equal(findPlaces('校门').length, 46)
    assert.equal(findPlaces('小吃街')[0].name, '政肃路')
    assert.equal(findPlaces('政肃路门')[0].name, '南区正门')
    assert.equal(findPlaces('东1门')[0].name, '本部东门')
    for (const [name, count] of [
        ['五舍', 11],
        ['十舍', 10],
        ['复旦源', 6],
        ['玖园', 3],
        ['国定路教师公寓', 5]
    ]) {
        const p = byName.get(name)
        assert.equal(p.members.length, count)
        assert.equal(footprint(p, false).length, count)
    }
    assert.notDeepEqual(footprint(byName.get('复旦源'), false), footprint(byName.get('相辉堂草坪'), false))
    for (const n of [
        '正大体育馆',
        '南区游泳馆',
        '北区体育馆',
        '南区田径场看台',
        '江湾综合体育馆',
        '枫林综合体育馆'
    ]) {
        const p = byName.get(n)
        assert.ok(roofY(p, true) > 0 && p.outline, n)
        assert.notDeepEqual(footprint(p, false), footprint(p, true), n)
    }
    for (const p of allPlaces) {
        if (!p.outline || p.ground || (!roofY(p, true) && p.kind === '运动园景')) continue
        for (const air of [false, true])
            assert.ok(containsPoint(footprint(p, air), p.x, p.y - roofY(p, air)), p.name)
    }
})

import { indexMapAgenda, eventPhase, agendaSize } from '../src/mapAgenda.ts'
test('Wednesday classroom labels keep the afternoon and evening times after either class ends', () => {
    const a = {
        key: 'a',
        title: '数智化实用英文写作',
        location: 'H6302',
        allDay: false,
        startMinute: 925,
        endMinute: 1025
    }
    const b = {
        key: 'b',
        title: '数学分析B I',
        location: 'H6312',
        allDay: false,
        startMinute: 1110,
        endMinute: 1210
    }
    const items = [b, a]
    const list = indexMapAgenda(items, true).get('第六教学楼')
    assert.deepEqual(
        list.map((i) => i.startMinute),
        [925, 1110]
    )
    assert.deepEqual(
        list.map((i) => i.rooms),
        [['H6302'], ['H6312']]
    )
    assert.deepEqual(
        list.map((i) => eventPhase(i, 1060, 'b')),
        ['past', 'next']
    )
    assert.deepEqual(
        list.map((i) => eventPhase(i, 1110, 'b')),
        ['past', 'now']
    )
    assert.deepEqual(
        list.map((i) => eventPhase(i, 1330)),
        ['past', 'past']
    )
    assert.deepEqual(
        items.map((i) => i.key),
        ['b', 'a']
    )
})
test('two rooms in one building count once and distinct simultaneous events survive', () => {
    const first = {
        title: '研讨',
        location: 'H6302 / H6312 / H6302 / H4106 / JA201',
        startMinute: 925,
        endMinute: 1025,
        allDay: false,
        key: 'lesson'
    }
    const items = [
        first,
        { ...first, key: 'seminar', location: 'H6312' },
        { ...first, key: 'all', allDay: true, startMinute: 0, location: 'H6312' }
    ]
    const group = indexMapAgenda(items, true)
    assert.deepEqual(
        group.get('第六教学楼').map((e) => e.key),
        ['all', 'lesson', 'seminar']
    )
    assert.deepEqual(group.get('第六教学楼')[1].rooms, ['H6302', 'H6312'])
    assert.deepEqual(group.get('第四教学楼')[0].rooms, ['H4106'])
    assert.deepEqual(group.get('江湾A教学楼')[0].rooms, ['JA201'])
    assert.equal(indexMapAgenda(items, false).get('邯郸校区').length, 3)
    assert.equal(indexMapAgenda(items, false).get('江湾校区').length, 1)
    assert.equal(indexMapAgenda([{ ...first, location: '' }], true).size, 0)
    assert.ok(agendaSize(2, false).width > agendaSize(1, false).width)
    assert.ok(agendaSize(3, false).height > agendaSize(2, false).height)
    assert.ok(agendaSize(3, true).height > agendaSize(3, false).height)
})

import {
    defaults as defaultLayers,
    keys as mapKeys,
    labelOn,
    layerOf,
    layerPreset,
    readLayers,
    roadTitle,
    toggleLayer,
    togglePoint
} from '../src/layers.ts'
test('layer settings distinguish residents, map overlays, transit and individually hidden buildings', () => {
    const catalog = defaultLayers(),
        off = toggleLayer(catalog, 'faculty', byName)
    assert.equal(mapKeys.length, 28)
    assert.equal(new Set(mapKeys).size, mapKeys.length)
    for (const n of ['五舍', '十舍', '国福路教师公寓', '江湾教师公寓6号楼', '张江青年教师公寓']) {
        assert.equal(layerOf(byName.get(n)), 'faculty', n)
        assert.ok(!labelOn(byName.get(n), off))
    }
    for (const n of ['北区1号楼', '江湾新园区2号楼', '江湾生活园区19号楼']) {
        assert.equal(layerOf(byName.get(n)), 'student')
        assert.ok(labelOn(byName.get(n), off))
    }
    const onlyOne = togglePoint(off, byName.get('五舍'))
    assert.ok(labelOn(byName.get('五舍'), onlyOne))
    assert.ok(!labelOn(byName.get('十舍'), onlyOne))
    assert.equal(labelOn(byName.get('五舍'), togglePoint(onlyOne, byName.get('五舍'))), false)
    assert.deepEqual(toggleLayer(onlyOne, 'faculty', byName), catalog)
    assert.deepEqual(readLayers(JSON.parse(JSON.stringify(onlyOne)), byName), onlyOne)
    assert.deepEqual(
        readLayers(
            { flags: { invalid: false, scale: 2 }, individual: { unknown: true, 五舍: 'bad' } },
            byName
        ),
        catalog
    )
    assert.ok(!mapKeys.some((k) => layerPreset('none').flags[k]))
    assert.ok(layerPreset('study').flags.agenda && !layerPreset('study').flags.student)
    assert.ok(layerPreset('travel').flags.gates && layerPreset('travel').flags.shuttle)
    assert.equal(roadTitle(byName.get('本部北区通道'), false), '本部北区通道')
    assert.equal(roadTitle(byName.get('本部北区通道'), true), '本北高速')
    assert.ok(roadTitle(byName.get('政肃路'), true).includes('小吃街'))
    assert.equal(roadLabels(2, [], '', 'jiangwan', 1, layerPreset('none')).length, 0)
    const cleared = togglePoint(layerPreset('none'), byName.get('江湾国帆路'))
    assert.equal(roadLabels(2, [], '', 'jiangwan', 1, cleared)[0].name, '江湾国帆路')
})
test('Jiangwan campus perimeter, facilities, courtyard and compound registrations', () => {
    const m = maps.jiangwan
    assert.equal(m.places.length, 131)
    assert.equal(m.places.filter((p) => p.outline).length, 84)
    assert.equal(m.streets.filter((p) => p.kind === '周边道路').length, 13)
    assert.ok(m.places.filter((p) => p.phase).every((p) => layerOf(p) === 'project' && p.approx))
    assert.equal(m.places.filter((p) => layerOf(p) === 'delivery').length, 3)
    assert.equal(findPlaces('江湾北食堂')[0].name, '江湾第二食堂')
    assert.equal(findPlaces('江湾医疗服务点')[0].hostName, '江湾综合保障楼')
    assert.equal(findPlaces('江湾教学楼连廊')[0].site, 'jiangwan')
    assert.equal(findPlaces('江湾国权北路')[0].kind, '周边道路')
    for (const p of m.places.filter((p) => p.shared)) {
        const parent = byName.get(p.hostName)
        assert.ok(parent && parent.site === p.site, p.name)
        assert.deepEqual(footprint(p, false), footprint(parent, false), p.name)
        assert.deepEqual(footprint(p, true), footprint(parent, true), p.name)
    }
    for (const [name, x, y] of [
        ['江湾化学楼', 1193, 11],
        ['江湾智华楼', 496, 411],
        ['江湾一号交叉学科楼', 1077, 220],
        ['江湾物理科研楼', 892, 160],
        ['江湾荷花池', 722, 586]
    ]) {
        assert.equal(containsPoint(footprint(byName.get(name), false), x, y), false, name)
    }
    assert.equal(containsPoint(footprint(byName.get('江湾荷花池小岛'), false), 722, 586), true)
    for (const id of siteIds) {
        for (const p of maps[id].places) {
            assert.ok(mapKeys.includes(layerOf(p)), p.name)
            if (p.layer) assert.ok(mapKeys.includes(p.layer), p.layer)
        }
    }
})
