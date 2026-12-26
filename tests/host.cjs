const assert = require('node:assert/strict')
const fs = require('node:fs'),
    path = require('node:path')
const { once } = require('node:events')
const { setTimeout: delay } = require('node:timers/promises')
const { app, dialog, session, ipcMain, BrowserWindow } = require('electron')
const installed = []
const interaction = process.env.FDU_INTERACTION_QA === 'yes' ? require('./interaction.cjs') : null
const profile = process.env.FDUNAV_USER_DATA_DIR
const host = process.env.FDU_TEST_HOST,
    folder = process.env.FDU_TEST_ARTIFACTS,
    workspace = path.dirname(profile)
const project = path.resolve(__dirname, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(project, 'plugin.json'), 'utf8'))
assert.ok(
    path.basename(workspace).startsWith('tnoui-test-') && fs.existsSync(path.join(workspace, 'guest.js'))
)
assert.equal(app.commandLine.getSwitchValue('user-data-dir'), profile)
const filepath = path.join(folder, 'results.txt')
fs.writeFileSync(filepath, '')
const log = (...s) => fs.appendFileSync(filepath, s.join(' ') + '\n')
let win,
    choice,
    guest,
    signed = false,
    configured = false,
    chatCalls = 0,
    saved = 0,
    cardQueries = 0,
    meals = [],
    busReads = [],
    opened = [],
    errors = [],
    dataOff = false,
    prefReads = 0,
    rejectIdentity = false,
    startupTarget
const js = (source) => win.webContents.executeJavaScript(source)
const manager = '(window.fdunav?.host.plugins ?? window.plugins)'
const manage = (action) => ok(manager + '.' + action)
const mocksByChannel = new Map()
const register = ipcMain.handle.bind(ipcMain)
ipcMain.handle = (channel, handler) => {
    if (channel === 'plugins:get') return register(channel, async (event, input) => {
        const result = await handler(event, input)
        if (input !== true || !startupTarget || !result.ok) return result
        const navigateMain = startupTarget
        startupTarget = undefined
        return { ...result, data: { ...result.data, navigateMain } }
    })
    if (channel !== 'plugins:request') return register(channel, handler)
    return register(channel, async (event, request) => {
        const [name, input] = request.args
        if (request.method === 'host' && rejectIdentity && name === 'account:state')
            return { ok: false, error: '暂时无法确认账号' }
        if (request.method === 'host' && mocksByChannel.has(name))
            return { ok: true, data: await mocksByChannel.get(name)(input) }
        if (request.method === 'session' && mocksByChannel.has('plugins:access')) {
            const value = mocksByChannel.get('plugins:access')({ pluginId: request.pluginId, action: name, input })
            return { ok: true, data: value }
        }
        return handler(event, request)
    })
}
function broadcast(channel, value) {
    win.webContents.send(channel, value)
    win.webContents.send('plugins:event', { topic: 'host:' + channel.replace(':', '.'), value })
}
const findByUrl = (id) =>
    win.webContents.mainFrame.frames.find((f) => f.url.startsWith('fdunav-plugin://' + id + '/'))
async function wait(fn, name, limit = 8500) {
    const start = Date.now()
    while (Date.now() - start < limit) {
        // A navigation replaces the guest, so a probe on the previous frame may never settle.
        const res = await Promise.race([Promise.resolve().then(fn), delay(800).then(() => false)])
        if (res) return res
        await delay(70)
    }
    throw Error('timeout: ' + name)
}
const view = (code) => guest.executeJavaScript(code)
const show = (selector) =>
    wait(() => view(`!!document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`), selector)
async function click(selector) {
    await show(selector)
    await view(`document.querySelector(${JSON.stringify(selector)}).click()`)
    await delay(105)
}
const go = (id) => click('[data-route="' + id + '"]')
const nav = (name) => click('button[aria-label="' + name + '"]')
const layout = async (name) => {
    await nav('校园地图首页')
    await show('.tn-layout')
    await view(
        `{const el=document.querySelector('.tn-layout');el.value=${JSON.stringify(name)};el.dispatchEvent(new Event('change',{bubbles:true}));}`
    )
    await show('.side-' + name)
}
async function capture(label, attempt = 0) {
    if (win.isMinimized()) {
        win.restore()
        win.showInactive()
    }
    await delay(680)
    win.webContents.invalidate()
    const [width, height] = win.getContentSize()
    let result
    try {
        result = await Promise.race([
            win.webContents.capturePage({ x: 0, y: 0, width, height }, { stayHidden: true }),
            delay(4000).then(() => {
                throw Error('capture timeout ' + label)
            })
        ])
    } catch (error) {
        if (attempt >= 2 || !/UnknownVizError|capture timeout/.test(String(error))) throw error
        log('Retry capture', label, win.getContentSize(), win.isMinimized())
        win.showInactive()
        return capture(label, attempt + 1)
    }
    if (result.isEmpty()) throw Error('empty capture')
    fs.writeFileSync(path.join(folder, label + '.png'), result.toPNG())
}
async function ok(source) {
    const r = await js(source)
    if (!r?.ok) throw Error('failed ' + source + ': ' + r?.error)
    return r.data
}
async function loadTheme() {
    guest = await wait(
        async () => {
            const child = findByUrl(manifest.id)
            if (!child) return false
            try {
                return (await child.executeJavaScript("!!document.querySelector('.tn-top')")) ? child : false
            } catch {
                return false
            }
        },
        'ready app frame',
        12000
    )
    await delay(260)
    for (let j = 0; j < 6; j++) {
        const yes = await js("!!document.querySelector('dialog[open] [aria-label=关闭文档]')")
        if (!yes) break
        await js("document.querySelector('dialog[open] [aria-label=关闭文档]').click()")
        await delay(100)
    }
}
async function reload() {
    const p = once(win.webContents, 'did-finish-load')
    win.webContents.reload()
    await p
    if (win.isMinimized()) {
        win.restore()
        win.showInactive()
    }
    await loadTheme()
}
async function resize(w, h) {
    win.setContentSize(w, h)
    await wait(() => view(`Math.abs(innerWidth-${w})<3 && Math.abs(innerHeight-${h})<3`), 'resize ' + w)
    await delay(180)
}
async function install(source, id, zip = false) {
    choice = source
    await manage(zip ? 'installFromArchive()' : 'installFromDirectory()')
    await manage('setEnabled(' + JSON.stringify(id) + ',true)')
    choice = null
}
async function fixture(id, fields) {
    const dir = path.join(workspace, id)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
        path.join(dir, 'plugin.json'),
        JSON.stringify({ apiVersion: 1, id, name: '验证 · ' + id, version: '1', permissions: [], ...fields })
    )
    fs.writeFileSync(
        path.join(dir, 'index.html'),
        '<!doctype html><meta charset="utf-8"><body><script src="./guest.js"></script>'
    )
    fs.copyFileSync(path.join(workspace, 'guest.js'), path.join(dir, 'guest.js'))
    await install(dir, id)
}
function mock(ch, fn) {
    mocksByChannel.set(ch, fn)
    ipcMain.removeHandler(ch)
    ipcMain.handle(ch, (_e, ...args) => ({ ok: true, data: fn(...args) }))
}
function mocks() {
    const person = () => ({
        username: signed ? 'demo' : null,
        status: signed ? 'signed-in' : 'signed-out',
        lastLogin: null,
        message: ''
    })
    const preferences = {
        identity: 'student',
        gender: 'other',
        department: '数学科学学院',
        educationLevel: 'undergraduate',
        grade: 2025,
        major: '数学',
        campus: '邯郸校区'
    }
    const d = new Date(),
        start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay() - 98)
    const date = (v) =>
        [
            v.getFullYear(),
            String(v.getMonth() + 1).padStart(2, '0'),
            String(v.getDate()).padStart(2, '0')
        ].join('-')
    const today = date(d)
    const table = {
        kind: 'undergraduate',
        semesterId: '1',
        startDate: date(start),
        semesters: [{ id: '1', name: '秋季学期', startDate: date(start) }],
        courses: [
            '大学物理',
            '物理化学',
            '高等数学',
            '大学英语',
            '物理实验',
            '高等数学',
            '大学物理',
            '高等数学',
            '专业研讨'
        ].map((name, i) => ({
            name,
            id: 'cl' + i,
            room: ['第三教学楼 3102', '光华楼东辅楼 203', '第二教学楼 2208'][i % 3],
            teachers: ['任课教师'],
            weekday: i < 3 ? d.getDay() || 7 : ((d.getDay() + Math.floor((i - 3) / 2)) % 7) + 1,
            startUnit: [1, 6, 8, 3, 6, 1, 8, 3, 8][i],
            endUnit: [2, 7, 9, 4, 8, 2, 9, 4, 9][i],
            weeks: [14, 15, 16]
        })),
        updatedAt: d.toISOString()
    }
    const list = ['期末考试安排及考场查询', '期末周图书馆延长开放时间', '冬季校车时刻表更新'].map(
        (title, i) => ({
            sourceId: 'local',
            sourceName: i === 0 ? '教务处' : '校园公告',
            title,
            read: false,
            url: 'https://example.invalid/' + i,
            published: today
        })
    )
    const realArticle = process.env.FDU_NOTICE_SAMPLE ? JSON.parse(process.env.FDU_NOTICE_SAMPLE) : null
    if (realArticle) {
        Object.assign(list[0], {
            title: realArticle.title,
            sourceName: realArticle.sourceName,
            published: realArticle.published
        })
        for (const row of list.slice(1)) row.published = realArticle.published
    }
    const sampleText = [
        list[0].title,
        '本学期期末考试安排现已开放查询。请登录教务系统，',
        '核对考试科目、日期、时间和考场。',
        '一、考场安排',
        '请同学们在考试前核对所在教学楼和考场号，提前熟悉',
        '考场位置，以免影响正常入场。',
        '二、考前准备',
        '1.核对信息',
        '如遇考试时间重叠，请联系开课院系或教务办公室。',
        '2.出行安排',
        '请预留充足时间前往考场，提前安排当日的出行计划。',
        '三、查询方式',
        '具体科目与时间可在系统中查看。'
    ].join('\n')
    table.courses.push(
        ...[
            ['大学物理B(上)', 'H4106', 1, 8, 9, 'pair'],
            ['大学物理B(上)', 'H2110', 1, 8, 9, 'pair'],
            ['数智化实用英文写作', 'H6302', 3, 8, 9, 'long'],
            ['程序设计', 'H4505（机房）', 1, 11, 12, 'lab'],
            ['大学生国家安全教育', '国家安全教育在线教学', 1, 14, 14, 'single'],
            ['思想道德与法治课程研讨课', 'H2320', 4, 11, 13, 'third'],
            ['数学分析B I', 'H6312', 5, 3, 5, '3x']
        ].map(([name, room, weekday, startUnit, endUnit, lessonId], i) => ({
            name,
            room,
            weekday,
            startUnit,
            endUnit,
            lessonId,
            id: 'real-' + i,
            teachers: ['任课教师'],
            weeks: [14, 15, 16]
        }))
    )
    if (process.env.FDU_MAP_AGENDA_QA) {
        // Use current-day units 8 and 11 on any test date, even outside Wednesday.
        table.courses = [
            ['数学分析B I', 'H6312', 11, 12, 'evening'],
            ['数智化实用英文写作', 'H6302', 8, 9, 'afternoon'],
            ['大学物理', 'H4106', 1, 2, 'lecture'],
            ['大学物理', 'H4108', 1, 2, 'lecture'],
            ['计算机基础', 'H4206', 6, 7, 'lab'],
            ['专业研讨', 'H4109', 8, 9, 'seminar'],
            ['跨校区课程', 'JA201', 11, 12, 'cross'],
            ['阅读小组', '理科图书馆', 3, 4, 'library']
        ].map(([name, room, startUnit, endUnit, lessonId], i) => ({
            id: 'map-' + i,
            lessonId,
            name,
            room,
            teachers: ['任课教师'],
            weekday: d.getDay() || 7,
            startUnit,
            endUnit,
            weeks: [15]
        }))
    }
    if (process.env.FDU_JIANGWAN_QA) {
        table.courses = [
            ['基础物理', 'JB201', 1, 2],
            ['微积分', 'JA301', 3, 4],
            ['统计方法', 'JA204', 8, 9],
            ['学术写作', 'JB305', 11, 12]
        ].map(([name, room, startUnit, endUnit], i) => ({
            name,
            room,
            startUnit,
            endUnit,
            teachers: ['示例教师'],
            weekday: d.getDay() || 7,
            weeks: [15],
            id: 'demo-map-' + i,
            lessonId: 'demo-map-' + i
        }))
        const otherDays = [1, 2, 3, 4, 5, 6].filter((day) => day !== (d.getDay() || 7))
        const weekly = [
            '高等数学',
            '通识写作',
            '学术英语',
            '数据科学',
            '地球科学',
            '程序设计',
            '天体物理',
            '环境科学',
            '研讨课',
            '学科导论'
        ]
        weekly.forEach((name, i) => {
            const unit = [1, 6, 3, 8, 1, 11, 3, 6, 1, 8][i]
            table.courses.push({
                id: 'other-' + i,
                lessonId: 'other-' + i,
                name,
                room: i % 2 ? 'JA206' : 'JB202',
                teachers: ['示例教师'],
                weekday: otherDays[Math.floor(i / 2)],
                startUnit: unit,
                endUnit: unit + 1,
                weeks: [15]
            })
        })
    }
    const todos = ['提交物理实验报告', '完成高数习题第七章', '预约研讨室', '归还借阅图书'].map(
        (title, i) => ({
            id: 'item' + i,
            title,
            notes: '整理测量数据，检查单位与误差分析。',
            dueDate: i === 2 ? '' : today,
            dueTime: i === 2 ? '' : ['18:00', '22:00', '', '09:00'][i],
            reminderMinutes: 30,
            completed: i === 3,
            createdAt: '',
            updatedAt: ''
        })
    )
    const chat = {
        username: 'demo',
        sessionId: 'demo-session',
        sessions: [{ id: 'demo-session', title: '今天的安排' }],
        turns: [
            {
                id: '1',
                user: '今天下午有什么安排？',
                reply: '下午有物理化学和高等数学。实验报告需要在 18:00 前提交。',
                cards: [],
                sourceMode: 'auto'
            }
        ],
        busy: false,
        status: '',
        sources: [],
        research: { webReady: false, campus: { status: 'missing', loggedIn: false, email: null } }
    }
    mock('account:state', person)
    mock('account:login', () => {
        signed = true
        return person()
    })
    mock('account:logout', () => {
        signed = false
        return person()
    })
    mock('preferences:get-messages', () => {
        prefReads++
        return configured ? preferences : {}
    })
    mock('preferences:set-messages', () => {
        configured = true
        return preferences
    })
    mock('plugins:market', () => ({ entries: [] }))
    mock('plugins:open-link', (url) => {
        opened.push(url)
    })
    if (process.env.FDU_SHUTTLE_QA !== 'public')
        mock('plugins:access', (request) => {
            if (request.pluginId !== manifest.id || request.action !== 'net.fetch') return null
            if (request.input.url.startsWith('https://www.xyfw.fudan.edu.cn/')) {
                busReads.push(request.input)
                assert.equal(request.input.method, 'GET')
                assert.equal(request.input.auth, undefined)
                if (process.env.FDU_SHUTTLE_QA === 'recorded' && busReads.length <= 2) {
                    const source = path.join(project, 'artifacts/bus-151/sources')
                    return {
                        ok: true,
                        status: 200,
                        body:
                            request.input.responseType === 'text'
                                ? fs.readFileSync(path.join(source, 'page0.html'), 'utf8')
                                : fs.readFileSync(path.join(source, 'bus0.pdf')).toString('base64')
                    }
                }
                return { ok: false, status: 503, body: null }
            }
            meals.push(request.input)
            return {
                ok: true,
                status: 200,
                body: '<script>const halls=["旦苑一楼","旦苑二楼","南区一楼"],current=[31,72,15],peak=[97,136,68]</script>'
            }
        })
    mock('chat:get', () => chat)
    mock('chat:send', (input) => {
        chatCalls++
        chat.turns.push({ id: '2', user: input.text, reply: '已接收测试消息', cards: [], sourceMode: 'auto' })
        return chat
    })
    mock('library:crowding', () => ({
        items: [
            { id: '2', name: '理科馆', count: 316 },
            { id: '1', name: '文科馆', count: 170 },
            { id: 'j', name: '江湾校区', count: 231 },
            { id: 'f0', name: '医科馆B1', count: 37 },
            { id: 'f1', name: '医科馆1-6层', count: 169 },
            { id: 'z', name: '张江馆', count: 86 }
        ],
        updatedAt: today
    }))
    mock('campus-card:balance', () => {
        cardQueries++
        return { balance: '128.60', updatedAt: today }
    })
    mock('weather:forecast', () => ({
        campuses: [
            {
                name: '邯郸校区',
                id: 'handan',
                days: [
                    {
                        period: '今天',
                        condition: '多云',
                        high: 9,
                        low: 4,
                        humidity: '40%',
                        windDirection: '北风',
                        windLevel: '2级',
                        warnings: [],
                        description: '多云'
                    }
                ]
            }
        ],
        updatedAt: today
    }))
    mock('notices:list', () => ({ items: dataOff ? [] : list, updatedAt: today, sources: [] }))
    mock('notices:summary-queue', () => interaction ? [{ ...list[0], id: 'test-one', status: 'queued' }] : [])
    mock('notices:mark-read', () => null)
    mock('notices:unread-state', () => ({ username: 'demo', unread: true }))
    mock(
        'notices:detail',
        (ref) =>
            (ref.url === list[0].url ? realArticle?.detail : null) ?? {
                content: sampleText,
                body: [
                    { type: 'element', tag: 'p', children: [{ type: 'text', text: '　' }] },
                    { type: 'element', tag: 'div', children: [] },
                    { type: 'element', tag: 'p', children: [] },
                    { type: 'element', tag: 'pre', children: [{ type: 'text', text: sampleText }] }
                ],
                attachments: [],
                imageCount: 0,
                requiresLogin: false
            }
    )
    mock('todos:list', () => (dataOff ? [] : todos))
    mock('todos:save', (t) => {
        saved++
        todos.find((x) => x.id === t.id).completed = t.completed
        broadcast('agenda:changed')
        return t
    })
    mock('calendar:list', () =>
        dataOff
            ? []
            : [
                  {
                      id: 'meet',
                      startDate: today,
                      endDate: today,
                      title: '课题组例会',
                      location: '逸夫楼 405',
                      allDay: false,
                      startTime: '19:00',
                      endTime: '20:00',
                      notes: '',
                      reminderMinutes: 10
                  }
              ]
    )
    for (const ch of ['timetable:cached', 'timetable:get']) mock(ch, () => (dataOff ? null : table))
    mock('mail:accounts', () => [])
    mock('mail:overview', () => ({ configured: false, items: [], errors: [], updatedAt: today }))
}
global.fetch = async () => {
    throw Error('Offline test')
}
dialog.showOpenDialog = async () => ({ canceled: !choice, filePaths: choice ? [choice] : [] })
dialog.showMessageBox = async () => ({ response: 0 })
dialog.showErrorBox = (title, message) => log('ERROR BOX', title, message)
async function readyExtension(id, entry) {
    const src = 'fdunav-plugin://' + id + '/' + entry
    await wait(
        () => js(`!!document.querySelector('iframe[src="${src}"]:not([inert])')`),
        'unlocked frame ' + id
    )
    const child = await wait(() => findByUrl(id), 'open ' + id)
    await wait(
        () =>
            child.executeJavaScript(
                '!!document.body?.innerText?.trim().length || !!document.querySelector("canvas")'
            ),
        'nonempty page ' + id
    )
}
app.on('browser-window-created', (_e, w) => {
    // A transparent Ozone headless window paints once per second. Only
    // conceal windows on backends which actually show them on the desktop.
    if (app.commandLine.getSwitchValue('ozone-platform') !== 'headless') w.setOpacity(0)
    w.setSkipTaskbar(true)
})
app.once('browser-window-created', (_e, w) => {
    win = w
    w.setSkipTaskbar(true)
    w.showInactive()
    w.webContents.setBackgroundThrottling(false)
    w.webContents.on('console-message', (d) => {
        if (d.level === 'error') {
            log('console', d.message.slice(0, 270))
            errors.push(d.message)
        }
    })
    session.defaultSession.webRequest.onBeforeRequest(
        { urls: ['https://*/*', 'http://*/*', 'wss://*/*', 'ws://*/*'] },
        (_, cb) => cb({ cancel: true })
    )
    mocks()
    w.webContents.once('did-finish-load', () =>
        run().then(
            () => {
                fs.writeFileSync(path.join(workspace, 'passed'), 'ok')
                app.exit(0)
            },
            async (e) => {
                log('FAIL', e.stack)
                try {
                    log(
                        'geometry',
                        win.getContentSize(),
                        win.isMinimized(),
                        await view(
                            "JSON.stringify([innerWidth,innerHeight,document.visibilityState,document.querySelector('.tn-side')?.className,document.querySelector('.tn-desk-body')?.getBoundingClientRect()])"
                        )
                    )
                    log(
                        'pointer',
                        await view(
                            "JSON.stringify([window.events?.slice(-5),document.querySelector('.tn-geography')?.dataset.center,document.elementFromPoint(innerWidth-60,350)?.className])"
                        )
                    )
                    log('frames', win.webContents.mainFrame.frames.map((f) => f.url).join(','))
                    log('HOST', await js('document.body?.innerText.slice(0,480)'))
                    if (guest)
                        log(
                            'THEME',
                            await Promise.race([
                                view('document.body.innerText.slice(0,480)'),
                                delay(1500).then(() => 'Frame unresponsive')
                            ])
                        )
                    await Promise.race([capture('failed'), delay(2500)])
                } catch {}
                app.exit(1)
            }
        )
    )
})
require(path.join(host, 'out/main/index.js'))

async function onlyMap() {
    await show('.tn-reveal')
    assert.ok(
        await view("!document.querySelector('.tn-floating,.tn-work,.tn-place,.tn-lookup,.tn-side')"),
        'closed panels must not reappear'
    )
    assert.ok(await js("!document.querySelector('.plugin-page-layer,.plugin-settings-layer')"))
}
const rect = () => view("document.querySelector('.tn-floating').getBoundingClientRect().toJSON()")
async function checkSmall() {
    const s = await view(`(()=>{
      const nodes=document.querySelectorAll('.tn-floating')
      const el=nodes[0],r=el?.getBoundingClientRect()
      return {count:nodes.length,small:el?.dataset.full==='false',bounded:r?.x>=0&&r?.y>=document.querySelector('.tn-top').offsetHeight&&r?.right<=innerWidth+1&&r?.bottom<=innerHeight+1&&r?.width<innerWidth&&r?.height<innerHeight-document.querySelector('.tn-top').offsetHeight}
    })()`)
    assert.deepEqual(s, { count: 1, small: true, bounded: true })
}
async function checkFull() {
    await wait(
        () =>
            view(`(()=>{
      const el=document.querySelector('.tn-floating[data-full=true]')
      const rect=el?.getBoundingClientRect()
      return rect && rect.left===0&&rect.right===innerWidth && rect.top===document.querySelector('.tn-top').offsetHeight && rect.bottom===innerHeight
    })()`),
        'maximized panel fits map'
    )
}
async function movePanel(dx, dy, double = false, duringDrag) {
    const debug = win.webContents.debugger
    debug.attach('1.3')
    try {
        const [x, y] =
            await view(`(()=>{const el=document.querySelector('.tn-floating .tn-bar-space');const r=el.getBoundingClientRect()
            return [Math.round((r.left+r.right)/2),Math.round((r.top+r.bottom)/2)]
        })()`)
        const send = async (type, a, b, num = 1) => {
            await debug.sendCommand('Input.dispatchMouseEvent', {
                type,
                x: a,
                y: b,
                button: 'left',
                buttons: type === 'mouseReleased' ? 0 : 1,
                clickCount: num
            })
            await delay(45)
        }
        await send('mousePressed', x, y)
        if (double) {
            await send('mouseReleased', x, y)
            await send('mousePressed', x, y, 2)
            await send('mouseReleased', x, y, 2)
        } else {
            await send('mouseMoved', x + Math.floor(dx / 2), y + Math.floor(dy / 2))
            if (duringDrag) await duringDrag()
            await send('mouseMoved', x + dx, y + dy)
            await send('mouseReleased', x + dx, y + dy)
        }
    } finally {
        debug.detach()
    }
    await delay(110)
}
async function dragAndFit(dx, dy, shot, double = false) {
    await checkSmall()
    const orig = await rect()
    const camera = await view("document.querySelector('.tn-geography').dataset.center")
    await movePanel(dx, dy)
    const moved = await rect()
    assert.ok(
        Math.abs(moved.left - orig.left - dx) < 1.5 && Math.abs(moved.top - orig.top - dy) < 1.5,
        'drag ' + JSON.stringify({ orig, moved, dx, dy })
    )
    assert.equal(await view("document.querySelector('.tn-geography').dataset.center"), camera)
    const sibling =
        shot === 'guest-moved'
            ? '.plugin-page-layer'
            : shot === 'settings-moved'
              ? '.plugin-settings-layer'
              : ''
    async function aligned() {
        if (!sibling) return
        await wait(async () => {
            const layer = await js(
                'document.querySelector("' + sibling + '")?.getBoundingClientRect().toJSON()'
            )
            const slot = await view("document.querySelector('.frame-slot').getBoundingClientRect().toJSON()")
            return layer && ['x', 'y', 'width', 'height'].every((k) => Math.abs(slot[k] - layer[k]) < 2)
        }, 'provider follows ' + shot)
    }
    await aligned()
    if (shot) await capture(shot)
    if (double) await movePanel(0, 0, true)
    else await nav('最大化面板')
    await checkFull()
    await aligned()
    if (shot === 'dashboard-moved') await capture('dashboard-full')
    await nav('还原小窗')
    await checkSmall()
    await aligned()
    assert.deepEqual(await rect(), moved)
    assert.equal(await view("!!document.querySelector('[data-dragging=true]')"), false)
    log('PASS title drag, maximize and restore', shot ?? '')
}
async function jiangwanChecks() {
    await resize(1440, 900)
    await nav('进入江湾校区')
    await nav('地图复位')
    const publicShot = async (label) => {
        await wait(
            () =>
                view(
                    "!document.querySelector('.tn-survey canvas:not([data-ready])') && [...document.querySelectorAll('.tn-survey img')].every(el=>el.complete&&el.naturalWidth>0)"
                ),
            'survey tiles settled'
        )
        assert.ok(
            await view(
                "!document.querySelector('.tn-app').innerText.match(/@|[A-Za-z]:\\\\\\\\|1[3-9][0-9]{9}|[0-9]{10,}/)"
            ),
            'no account references in demonstration view'
        )
        await capture('demo-' + label)
    }
    const contains = async (name) => view("!!document.querySelector('.tn-pin[aria-label=" + name + "]')")
    const lookup = async (q, expected = q) => {
        await nav('检索地点')
        await show('.tn-lookup input')
        await view(
            `{const i=document.querySelector('.tn-lookup input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(q)});i.dispatchEvent(new Event('input',{bubbles:true}))}`
        )
        await wait(
            () =>
                view(
                    "document.querySelector('.tn-results button b')?.textContent===" +
                        JSON.stringify(expected)
                ),
            'lookup ' + q
        )
        await click('.tn-results button')
        await wait(
            () =>
                view("document.querySelector('.tn-place strong')?.textContent===" + JSON.stringify(expected)),
            'located ' + expected
        )
    }
    const layer = (key) => click('[data-layer="' + key + '"]')
    const count = (selector) => view('document.querySelectorAll(' + JSON.stringify(selector) + ').length')
    await publicShot('plan')
    await nav('切换俯视角度')
    await publicShot('air')
    assert.ok(
        await view(`(()=>{
        const bus=document.querySelector('.tn-pin[data-kind="校车站"] i').getBoundingClientRect()
        return [...document.querySelectorAll('.tn-pin-times time')].every(t=>{
          const v=t.getBoundingClientRect()
          return !(bus.left<v.right && bus.right>v.left && bus.top<v.bottom && bus.bottom>v.top)
        })
    })()`),
        'bus marker and teaching schedules must not overlap'
    )
    await nav('校区全景')
    await nav('切换地名')
    await publicShot('terrain')
    await nav('切换地名')
    await nav('地图复位')
    await nav('地图图层')
    await show('.tn-filter-window')
    await checkSmall()
    assert.equal(await count('[data-layer]'), 28)
    await layer('faculty')
    await layer('shuttle')
    await layer('external')
    await layer('project')
    assert.equal(await count('.tn-pin[data-kind=校车站]'), 0)
    assert.equal(await count('.tn-pin[data-project=true]'), 0)
    await publicShot('layers')
    await click('.tn-presets button:last-child')
    assert.equal(await count('.tn-pin,.tn-road-name,.tn-map-key,.tn-streets path'), 0)
    await click('.tn-presets button:nth-child(2)')
    assert.equal(await count('.tn-pin[data-category=student],.tn-pin[data-category=faculty]'), 0)
    await click('.tn-presets button:first-child')
    await layer('external')
    await layer('faculty')
    await layer('project')
    await layer('shuttle')
    await layer('agenda')
    assert.equal(await count('.tn-pin-times'), 0)
    await layer('agenda')
    await layer('shuttle')
    await layer('project')
    await layer('readings')
    assert.equal(await count('.tn-pin[aria-label=江湾图书馆] span'), 0)
    await layer('readings')
    await layer('gates')
    assert.equal(await count('.tn-pin[data-gate=true]'), 0)
    await layer('gates')
    await click('.tn-filter-tabs button:nth-child(2)')
    await show('.tn-filter-place')
    const library = '.tn-filter-place[aria-label=江湾图书馆]'
    await click(library)
    assert.equal(await contains('江湾图书馆'), false)
    await click('.tn-filter-place[aria-label=江湾教师公寓7号楼]')
    assert.equal(await contains('江湾教师公寓7号楼'), true)
    assert.equal(await contains('江湾教师公寓8号楼'), false)
    await publicShot('individual')
    await resize(395, 620)
    await checkSmall()
    await capture('layers-narrow')
    await resize(1440, 900)
    await nav('关闭地图图层')
    await onlyMap()
    await reload()
    await wait(
        () => view("document.querySelector('.tn-geography')?.dataset.map==='jiangwan'"),
        'campus reload'
    )
    await nav('地图图层')
    await wait(
        () => view("document.querySelector('[data-layer=faculty]')?.getAttribute('aria-checked')==='false'"),
        'persisted settings'
    )
    assert.equal(await contains('江湾图书馆'), false)
    await nav('地图图层')
    await onlyMap()
    await lookup('江湾图书馆')
    assert.equal(await contains('江湾图书馆'), true)
    await show('.tn-outline')
    await nav('关闭地点')
    assert.equal(await contains('江湾图书馆'), false)
    await nav('地图图层')
    await click('.tn-filter-foot button')
    assert.equal(await contains('江湾图书馆'), true)
    await nav('最大化面板')
    await checkFull()
    await nav('还原小窗')
    await nav('关闭地图图层')
    await onlyMap()
    log(
        'PASS map layers / categories and overrides / fallback search / preferences survive reload / mobile and full-size panels'
    )
    await lookup('江湾图书馆')
    await click('.tn-place .tn-switches button:nth-child(2)')
    await onlyMap()
    assert.equal(await contains('江湾图书馆'), false)
    await lookup('江湾图书馆')
    await click('.tn-place .tn-switches button:nth-child(2)')
    await nav('关闭地点')
    await nav('地图复位')
    assert.equal(await contains('江湾图书馆'), true)
    await nav('仅看校门')
    assert.equal(await count('.tn-pin[data-gate=true]'), 8)
    await publicShot('gates')
    await nav('仅看校门')
    for (const [name, label] of [
        ['江湾图书馆', 'library'],
        ['江湾新园区3号楼', 'north'],
        ['江湾生活园区4号楼', 'west'],
        ['江湾一号交叉学科楼', 'research'],
        ['江湾综合体育馆', 'gym'],
        ['江湾学生宿舍二期地块', 'project'],
        ['江湾A教学楼', 'classes'],
        ['江湾教学楼校车站', 'shuttle'],
        ['江湾国权北路', 'road']
    ]) {
        await lookup(name)
        if (label === 'shuttle') await click('.tn-bus-days button:nth-child(3)')
        if (label === 'project') await show('.tn-phase')
        if (label === 'road') await show('.tn-road-active')
        if (label === 'library') await show('.tn-info')
        if (label === 'classes') assert.equal(await count('.tn-location-agenda .tn-action'), 2)
        await publicShot(label)
        await nav('关闭地点')
        await onlyMap()
    }
    await nav('地图复位')
    await layout('decisions')
    await show('.tn-desk-body')
    await publicShot('workspace')
    await layout('week')
    await show('.tn-class')
    await publicShot('schedule')
    assert.equal(cardQueries, 0)
    assert.equal(busReads.length, 0)
    assert.equal(meals.length, 0)
    assert.equal(opened.length, 0)
    assert.ok(!errors.length, errors.join(' '))
    log('PASS Jiangwan screenshots use synthetic account / no personal account or school data calls')
}

async function checkMapAgenda() {
    await resize(1440, 900)
    await nav('进入邯郸校区')
    await nav('地图复位')
    const sixth = '.tn-pin[aria-label="第六教学楼"]'
    const fourth = '.tn-pin[aria-label="第四教学楼"]'
    const stamps = (sel) =>
        view(`Array.from(document.querySelectorAll('${sel} .tn-pin-times time'),t=>t.textContent).join(',')`)
    await show(sixth + ' .tn-pin-times')
    assert.equal(await stamps(sixth), '15:25,18:30')
    assert.equal(await stamps(fourth), '08:00,13:30,15:25')
    assert.equal(await stamps('.tn-pin[aria-label="理科图书馆"]'), '09:55')
    assert.ok(
        await view("document.querySelector('.tn-pin[aria-label=理科图书馆]').textContent.includes('316 人')")
    )
    const visibleTimes = async (sel) => {
        const state = await view(`(()=>{
           const badges=[...document.querySelectorAll('${sel} .tn-pin-times time')]
           return badges.map(t=>{
             const r=t.getBoundingClientRect()
             return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
                    document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===t.closest('button')
           })
        })()`)
        assert.ok(state.length && state.every(Boolean), 'Every time remains clickable ' + sel + ' ' + state)
    }
    await capture('agenda-campus')
    await visibleTimes(sixth)
    await visibleTimes(fourth)
    await nav('切换俯视角度')
    await click(sixth + ' .tn-pin-times time:last-child')
    await show('.tn-location-agenda')
    const checkLesson = async () => {
        assert.equal(await stamps(sixth), '15:25,18:30')
        assert.equal(await view("document.querySelectorAll('.tn-location-agenda .tn-action').length"), 2)
        const text = await view("document.querySelector('.tn-location-agenda').innerText")
        for (const word of [
            '15:25',
            '17:05',
            '18:30',
            '20:10',
            'H6302',
            'H6312',
            '数智化实用英文写作',
            '数学分析B I'
        ])
            assert.ok(text.includes(word), word)
        const a = await view(
            `(()=>{const b=document.querySelector('${sixth} .tn-pin-times'),t=Array.from(b.querySelectorAll('time'),el=>el.getBoundingClientRect());return {fit:b.scrollWidth<=b.clientWidth+1,apart:t[0].right<=t[1].left,aligned:t[0].top===t[1].top}})()`
        )
        assert.ok(a.fit && a.apart && a.aligned, JSON.stringify(a))
    }
    await checkLesson()
    await click('.tn-place .tn-switches button:first-child')
    await capture('agenda-sixth')
    await visibleTimes(sixth)
    await resize(395, 620)
    await checkSmall()
    await checkLesson()
    assert.ok(
        await view(
            "document.querySelector('.tn-location-agenda').scrollWidth<=document.querySelector('.tn-location-agenda').clientWidth+1"
        )
    )
    await capture('agenda-narrow')
    await visibleTimes(sixth)
    await resize(1440, 900)
    await click('.tn-place .tn-switches button:last-child')
    await show('.tn-area .tn-location-agenda')
    await checkLesson()
    await nav('关闭面板')
    await nav('地图复位')
    await nav('第四教学楼')
    await show('.tn-location-agenda')
    assert.equal(await view("document.querySelectorAll('.tn-location-agenda .tn-action').length"), 3)
    assert.ok(
        await view("document.querySelector('.tn-location-agenda').textContent.includes('H4106 / H4108')")
    )
    await capture('agenda-fourth')
    await visibleTimes(fourth)
    await nav('进入江湾校区')
    await nav('地图复位')
    await show('.tn-pin[aria-label="江湾A教学楼"] .tn-pin-times')
    assert.equal(await stamps('.tn-pin[aria-label="江湾A教学楼"]'), '18:30')
    log(
        'PASS multi-event map markers / times and rooms / array ordering / 3D / linked details / narrow window / other campus'
    )
}
async function inspectEveryOutline() {
    const load = (n) => JSON.parse(fs.readFileSync(path.join(project, 'src', 'atlas', n + '.json'), 'utf8'))
    const projections = load('projections')
    const output = []
    const { createHash } = require('node:crypto')
    const hash = (v) => createHash('sha256').update(v).digest('hex')
    for (const site of ['handan', 'jiangwan', 'fenglin', 'zhangjiang']) {
        const points = load(site)
            .places.map((p) => ({ ...p, ...projections.markers[p.name] }))
            .filter((p) => p.outline)
        for (const mode of ['plan', 'air']) {
            if ((await view("document.querySelector('.tn-geography').dataset.projection")) !== mode)
                await nav('切换俯视角度')
            for (let i = 0; i < points.length; i += 15) {
                const batch = points.slice(i, i + 15)
                const rows = await view(`(async()=>{
                  const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
                  const rows=[]
                  for(const name of ${JSON.stringify(batch.map((p) => p.name))}){
                      document.querySelector('button[aria-label="检索地点"]').click()
                      await tick()
                      const label=Array.from(document.querySelectorAll('.tn-results button b')).find(el=>el.textContent===name)
                      if(!label)throw Error('missing exact search result '+name)
                      label.parentElement.click()
                      await tick()
                      const svg=document.querySelector('.tn-outline:not(.preview)')
                      const body=svg?.querySelector('path')
                      const b=document.querySelector('.tn-world').getBoundingClientRect()
                      const w=document.querySelector('.tn-geography')
                      const t=document.querySelector('.tn-place .tn-heading strong')
                      if(!body||!t||t.textContent!==name)throw Error('wrong panel or outline '+name)
                      const coords=body.getAttribute('d')
                      const raw=coords.slice(1).split('Z')[0].split(' ').slice(0,2).map(Number)
                      const vertex=new DOMPoint(...raw).matrixTransform(body.getScreenCTM())
                      const offset=Math.hypot(vertex.x-b.x-(raw[0]+750)*b.width/3072,vertex.y-b.y-(raw[1]+710)*b.height/2816)
                      const pin=Array.from(w.querySelectorAll('button.tn-pin[aria-pressed=true]')).find(el=>el.getAttribute('aria-label')===name)
                      if(!pin)throw Error('selected pin missing: '+name)
                      pin.click()
                      await tick()
                      if(document.querySelector('.tn-outline:not(.preview)'))throw Error('pin toggle failed '+name)
                      rows.push({site:w.dataset.map,mode:w.dataset.projection,name,coords,offset})
                  }
                  return rows
                })()`)
                for (const [j, row] of rows.entries()) {
                    assert.equal(row.site, site, row.name)
                    assert.equal(row.mode, mode)
                    const rings = projections[mode][row.name] ?? [batch[j].outline]
                    assert.equal(row.coords, rings.map((r) => 'M' + r.join(' ') + 'Z').join(''), row.name)
                    assert.ok(row.offset < 0.35, 'pixel error ' + row.name + ' ' + row.offset)
                    output.push({
                        site,
                        mode,
                        name: row.name,
                        rings: rings.length,
                        offset: row.offset,
                        digest: hash(row.coords)
                    })
                }
            }
            log('PASS selected outlines and toggle', site, mode, points.length)
        }
    }
    fs.writeFileSync(path.join(folder, 'outlines.json'), JSON.stringify(output))
    log('PASS projected outlines', output.length, 'max offset', Math.max(...output.map((r) => r.offset)))
}
async function shuttleChecks() {
    const links = opened.length
    const cases = [
        ['handan', '邯郸'],
        ['jiangwan', '江湾'],
        ['fenglin', '枫林'],
        ['zhangjiang', '张江']
    ]
    const state = () => view("document.querySelector('.tn-geography').dataset.projection")
    const at = async (name) =>
        wait(
            () => view("document.querySelector('.tn-shuttle')?.dataset.stop===" + JSON.stringify(name)),
            name
        )
    for (const [site, name] of cases) {
        await nav('进入' + name + '校区')
        if ((await state()) === 'air') await nav('切换俯视角度')
        await nav('地图复位')
        assert.equal(await view("document.querySelector('.tn-tools').innerText.includes('卫星')"), false)
        await capture('map-' + site)
        const oldCenter = await view("document.querySelector('.tn-geography').dataset.center")
        await nav('仅看校门')
        await wait(
            () =>
                view(
                    "document.querySelectorAll('.tn-geography .tn-pin[data-gate=true]').length===" +
                        { handan: 26, jiangwan: 8, fenglin: 7, zhangjiang: 5 }[site]
                ),
            'all entrance markers ' + site
        )
        if (site === 'handan') await capture('gates')
        await nav('仅看校门')
        assert.equal(await view("document.querySelector('.tn-geography').dataset.center"), oldCenter)
        await nav('查询校车班次')
        await show('.tn-shuttle')
        assert.ok(await view("document.querySelector('.tn-shuttle').dataset.stop.startsWith('" + name + "')"))
        await nav('查询校车班次')
        await onlyMap()
    }
    assert.equal(links, opened.length)
    assert.equal(busReads.length, 0)
    await nav('进入邯郸校区')
    await nav('地图复位')
    await nav('切换俯视角度')
    for (const [q, key, count] of [
        ['复旦源', 'heritage', 6],
        ['五舍', 'wu', 11],
        ['十舍', 'shi', 10],
        ['南区正门', 'south', 0],
        ['正大体育馆', 'zhengda', -1],
        ['南区游泳馆', 'pool', -1],
        ['北区体育馆', 'north-gym', -1],
        ['南区田径场看台', 'stands', -1]
    ]) {
        await nav('检索地点')
        await view(
            `{const input=document.querySelector('.tn-lookup input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(q)});input.dispatchEvent(new Event('input',{bubbles:true}))}`
        )
        await wait(
            () => view("document.querySelector('.tn-results b')?.textContent===" + JSON.stringify(q)),
            q
        )
        await click('.tn-results button')
        if (count >= 0) await show('.tn-place .tn-building-info')
        else await show('.tn-outline:not(.preview)')
        if (count > 0) {
            await show('.tn-outline')
            assert.ok(
                await view(
                    "document.querySelector('.tn-place .tn-building-info').innerText.includes('" +
                        count +
                        " 处楼体')"
                )
            )
            if (key !== 'heritage')
                assert.equal(
                    await view(
                        "document.querySelector('.tn-outline path').getAttribute('d').split('M').length-1"
                    ),
                    count
                )
        }
        await capture('hd-' + key)
        await nav('关闭地点')
    }
    await nav('切换俯视角度')
    log(
        'PASS four campus entrance layers, restored camera, heritage buildings, faculty housing and south gate'
    )
    await nav('检索地点')
    await view(
        `{const input=document.querySelector('.tn-lookup input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'邯郸到枫林');input.dispatchEvent(new Event('input',{bubbles:true}))}`
    )
    await wait(
        () => view("document.querySelector('.tn-results b')?.textContent==='邯郸老化学楼校车站'"),
        'route search'
    )
    await click('.tn-results button')
    await at('邯郸老化学楼校车站')
    await nav('前往江湾校区')
    await at('邯郸理图校车站')
    await click('.tn-shuttle .tn-bus-days button:nth-child(3)')
    assert.equal(await view("document.querySelectorAll('.tn-shuttle .tn-bus-list time').length"), 40)
    await capture('shuttle-handan')
    await nav('前往张江校区')
    await click('.tn-bus-heading button')
    await at('张江一期校车站')
    assert.equal(
        await view("document.querySelector('.tn-bus-routes [aria-pressed=true] strong').textContent"),
        '往邯郸'
    )
    await nav('前往枫林校区')
    await at('张江二期校车站')
    await click('.tn-bus-days button:nth-child(4)')
    const times = () =>
        view("[...document.querySelectorAll('.tn-bus-list time')].map(t=>t.textContent).join(' ')")
    assert.equal(await times(), '09:00 11:00')
    await click('.tn-bus-heading button')
    await at('枫林西8号楼西南校车站')
    assert.equal(await times(), '18:00 19:00 21:20')
    await capture('shuttle-fenglin')
    assert.equal(busReads.length, 0)
    await click('.tn-shuttle .tn-bus-source button:first-of-type')
    await wait(
        () => view("!document.querySelector('.tn-shuttle .tn-bus-source button:disabled')"),
        'shuttle publication refresh',
        40000
    )
    await capture('shuttle-update')
    if (process.env.FDU_SHUTTLE_QA) {
        assert.ok(
            await view(
                "document.querySelector('.tn-shuttle .tn-bus-source span').textContent.includes('已核对')"
            ),
            'public timetable refresh'
        )
        log(
            'PASS timetable update',
            process.env.FDU_SHUTTLE_QA,
            'GET HTML + PDF / valid directional timetables'
        )
        if (process.env.FDU_SHUTTLE_QA === 'recorded') {
            await click('.tn-shuttle .tn-bus-source button:first-of-type')
            await show('.tn-shuttle [role=alert]')
        }
    } else {
        assert.equal(busReads.length, 1)
        await show('.tn-shuttle [role=alert]')
    }
    assert.equal(await times(), '18:00 19:00 21:20')
    await nav('前往邯郸校区')
    await at('枫林西8号楼东南校车站')
    await nav('前往江湾校区')
    await at('枫林西8号楼西南校车站')
    assert.equal(await times(), '')
    await click('.tn-bus-heading button')
    await at('江湾教学楼校车站')
    await click('.tn-bus-days button:first-child')
    await nav('前往邯郸校区')
    await capture('shuttle-jiangwan')
    await resize(395, 620)
    await checkSmall()
    await capture('shuttle-compact')
    assert.ok(
        await view(
            "Array.from(document.querySelectorAll('.tn-shuttle,.tn-shuttle button,.tn-place-body')).every(n=>n.scrollWidth<=n.clientWidth+2)"
        ),
        'no horizontal overflow in compact view'
    )
    await resize(1440, 900)
    await nav('关闭地点')
    await nav('进入邯郸校区')
    await nav('地图复位')
    assert.equal(links, opened.length)
    assert.ok(!errors.some((x) => /TypeError|ReferenceError|Content Security Policy|Uncaught/.test(x)))
    log('PASS 7 boarding points / station routing / return / weekday & weekend / compact card')
}
async function campusMapChecks() {
    async function plate(site, projection) {
        await wait(
            () =>
                view(`(()=>{
        const n=document.querySelector('.tn-geography')
        const images=[...n.querySelectorAll('.tn-survey img,.tn-survey canvas')]
        if(n.querySelector('.tn-survey canvas:not([data-ready])')) return false
        return n.dataset.map==='${site}'&&n.dataset.projection==='${projection}'&&images.length>0&&images.every(i=>
            i instanceof HTMLCanvasElement ? i.width>0&&i.dataset.src.includes('${site}-${projection}') :
            i.complete&&i.naturalWidth>0&&i.src.includes('${site}-${projection}'))
      })()`),
            'all visible tiles loaded ' + site + ' ' + projection,
            15000
        )
    }
    const ids = [
        ['handan', '邯郸', '光华楼', '光华大道'],
        ['jiangwan', '江湾', '江湾图书馆', '江湾经一路'],
        ['fenglin', '枫林', '枫林康泉图书馆', '枫林同生东路'],
        ['zhangjiang', '张江', '张江第二教学楼', '张江日月环路（北）']
    ]
    const center = () => view("document.querySelector('.tn-geography').dataset.center")
    const enterSearch = async (q) => {
        await nav('检索地点')
        await show('.tn-lookup input')
        await view(
            `{const el=document.querySelector('.tn-lookup input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(q)});el.dispatchEvent(new Event('input',{bubbles:true}))}`
        )
        await wait(
            () => view("document.querySelector('.tn-results b')?.textContent===" + JSON.stringify(q)),
            'search ' + q
        )
        await click('.tn-results button')
        await wait(
            () => view("document.querySelector('.tn-place strong')?.textContent===" + JSON.stringify(q)),
            'place ' + q
        )
    }
    const anchors = []
    for (const [id, name, landmark, street] of ids) {
        await nav('进入' + name + '校区')
        await nav('地图复位')
        await plate(id, 'plan')
        await capture('atlas-' + id)
        await nav('切换俯视角度')
        await plate(id, 'air')
        await capture('air-' + id)
        await nav('校区全景')
        await nav('切换地名')
        await plate(id, 'air')
        assert.equal(await view("document.querySelectorAll('.tn-geography .tn-pin,.tn-road-name').length"), 0)
        await capture('panorama-' + id)
        await nav('切换地名')
        await nav('地图复位')
        await nav('切换地图')
        await show('.tn-world.city')
        await nav(name + '校区')
        await view(
            "Array.from(document.querySelectorAll('.tn-place button')).find(el=>el.textContent.includes('进入校区')).click()"
        )
        await plate(id, 'air')
        await enterSearch(landmark)
        await plate(id, 'air')
        await show('.tn-outline')
        await capture('detail-' + id)
        await click('.tn-place .tn-atlas-links button:first-child')
        assert.equal(opened.at(-1), 'https://m.thepaper.cn/baijiahao_7152818')
        await click('.tn-place .tn-atlas-links button:nth-child(2)')
        assert.ok(opened.at(-1).startsWith('https://jijian.fudan.edu.cn/'))
        if (id === 'fenglin')
            assert.ok(await view("document.querySelector('.tn-place .tn-info').innerText.includes('169 人')"))
        await nav('关闭地点')
        if (id === 'handan') {
            await nav('切换地名')
            const point = await view(`(()=>{
                const box=document.querySelector('.tn-world').getBoundingClientRect()
                return [Math.round(box.left+(959.6+750)*box.width/3072),Math.round(box.top+(213+710)*box.height/2816)]
            })()`)
            const debug = win.webContents.debugger
            debug.attach('1.3')
            try {
                for (const type of ['mousePressed', 'mouseReleased']) {
                    await debug.sendCommand('Input.dispatchMouseEvent', {
                        type,
                        x: point[0],
                        y: point[1],
                        button: 'left',
                        buttons: type === 'mousePressed' ? 1 : 0,
                        clickCount: 1
                    })
                    await delay(100)
                }
            } finally {
                debug.detach()
            }
            await wait(
                () => view("document.querySelector('.tn-place strong')?.textContent==='光华楼西主楼'"),
                'unlabelled west tower facade hit'
            )
            await nav('关闭地点')
            await nav('切换地名')
            log('PASS unlabelled 3D west tower facade pointer hit')
            await enterSearch('复旦源')
            await plate(id, 'air')
            await capture('historical-core')
            await nav('关闭地点')
        }
        if (id === 'zhangjiang') {
            await enterSearch('张江图书馆')
            assert.ok(await view("document.querySelector('.tn-place .tn-info').innerText.includes('86 人')"))
            await nav('关闭地点')
        }
        await nav('切换俯视角度')
        await enterSearch(street)
        await show('.tn-road-active')
        await plate(id, 'plan')
        await capture('street-' + id)
        anchors.push(await center())
        await nav('关闭地点')
    }
    for (const [i, [id, name]] of ids.entries()) {
        await nav('进入' + name + '校区')
        await plate(id, 'plan')
        assert.equal(await center(), anchors[i])
    }
    await shuttleChecks()
    await enterSearch('江湾图书馆')
    await plate('jiangwan', 'plan')
    await nav('切换俯视角度')
    await delay(330)
    const prev = await center()
    await reload()
    await plate('jiangwan', 'air')
    assert.equal(await center(), prev)
    await show('.tn-place')
    await nav('关闭地点')
    await nav('切换俯视角度')
    await nav('进入邯郸校区')
    await nav('地图复位')
    await plate('handan', 'plan')
    log(
        'PASS four campus detail maps / city portal / terrain tiles / 3D / roads / cross-campus lookup / independent cameras and reload'
    )
}
async function testCamera() {
    const state = () =>
        view(
            "(()=>{const el=document.querySelector('.tn-geography');return [...el.dataset.center.split(',').map(Number),Number(el.dataset.zoom)]})()"
        )
    const wheel = (delta) =>
        view(
            `document.querySelector('.tn-geography').dispatchEvent(new WheelEvent('wheel',{deltaY:${delta},clientX:1133,clientY:608,cancelable:true,bubbles:true}))`
        )
    const debug = win.webContents.debugger
    debug.attach('1.3')
    const input = async (type, x, y, down = true) => {
        await debug.sendCommand('Input.dispatchMouseEvent', {
            type: { mouseDown: 'mousePressed', mouseUp: 'mouseReleased', mouseMove: 'mouseMoved' }[type],
            x,
            y,
            button: type === 'mouseMove' && !down ? 'none' : 'left',
            buttons: down ? 1 : 0,
            clickCount: type === 'mouseMove' ? 0 : 1
        })
        await delay(110)
    }
    await view(
        "window.events=[];for(const k of ['pointerdown','pointermove','pointerup','lostpointercapture','pointercancel'])document.addEventListener(k,e=>events.push([k,e.target.tagName,e.clientX,e.clientY,e.isPrimary]),true)"
    )
    const orig = await state()
    const pin = await view(
        "(()=>{const r=document.querySelector('[aria-label=光华楼]').getBoundingClientRect();return [Math.round(r.x+10),Math.round(r.y+10)]})()"
    )
    await input('mouseMove', ...pin, false)
    await input('mouseDown', ...pin)
    await input('mouseMove', pin[0] - 90, pin[1] + 70)
    const mid = await state()
    assert.ok(await view("window.events.some(e=>e[0]==='pointerdown')"))
    assert.ok(
        Math.abs(mid[0] - orig[0] - 90) < 2 && Math.abs(mid[1] - orig[1] + 70) < 2,
        'drag at default zoom ' + JSON.stringify({ orig, pin, mid })
    )
    await input('mouseMove', pin[0] - 165, pin[1] + 100)
    const later = await state()
    assert.ok(
        Math.abs(later[0] - orig[0] - 165) < 2 && Math.abs(later[1] - orig[1] + 100) < 2,
        'pointer capture survives a second event'
    )
    await input('mouseMove', pin[0] - 90, pin[1] + 70)
    await input('mouseUp', pin[0] - 90, pin[1] + 70, false)
    assert.ok(await view("!document.querySelector('.tn-place')"))
    await input('mouseMove', 1380, 350, false)
    await wait(async () => (await state())[0] > mid[0] + 35, 'edge hover scrolls 35 pixels', 1800)
    const drift = await state()
    log('Edge hover delta', Math.round(drift[0] - mid[0]))
    await input('mouseMove', 800, 350, false)
    const stopped = await state()
    await delay(260)
    assert.deepEqual(await state(), stopped, 'leaving edge stops')
    await input('mouseDown', 1280, 396)
    await input('mouseMove', 1380, 396)
    const dragged = await state()
    await wait(
        async () => (await state())[0] > dragged[0] + 25,
        'holding drag at edge scrolls 25 pixels',
        1800
    )
    await input('mouseUp', 1380, 396, false)
    await input('mouseMove', 820, 396, false)
    log('PASS hover and held drag 60px from right edge / automatic stop')
    debug.detach()
    const beforeWheel = await state()
    await wheel(-100)
    await wheel(-60)
    await delay(500)
    const z = await state()
    assert.ok(z[2] > 1.3)
    for (const [axis, diff] of [
        [0, 413],
        [1, 158]
    ])
        assert.ok(
            Math.abs(beforeWheel[axis] + diff / beforeWheel[2] - z[axis] - diff / z[2]) < 0.1,
            'cursor anchor'
        )
    await go('todos')
    await nav('设置')
    await show('#tab-general')
    await wait(
        () => js("!document.querySelector('.plugin-page-layer iframe[inert]')"),
        'settings guest ready before reload'
    )
    await delay(230)
    await reload()
    await show('#tab-general')
    await click('.tn-work .tn-heading button:last-child')
    await onlyMap()
    await reload()
    await onlyMap()
    assert.deepEqual(await state(), z)
    await nav('地图复位')
    log(
        'PASS native pointer drag on marker / suppressed click / wheel anchor / one close clears previous windows after reload'
    )
}
async function verifySessionAndData() {
    const previous = mocksByChannel.get('timetable:get')
    let release
    mocksByChannel.set('timetable:get', () => new Promise(resolve => {
        release = () => {
            const table = structuredClone(previous())
            table.courses[0].name = '已刷新课程'
            resolve(table)
        }
    }))
    await click('button[aria-label="刷新校园数据"]:enabled')
    await wait(() => release, 'forced timetable request')
    await view("window.dispatchEvent(new Event('focus'))")
    await delay(120)
    release()
    await show('button[aria-label="刷新校园数据"]:enabled')
    await layout('week')
    await wait(() => view("document.querySelector('.tn-week')?.innerText.includes('已刷新课程')"), 'forced timetable wins')
    mocksByChannel.set('timetable:get', previous)
    await layout('decisions')
    await click('.tn-progress')
    await show('.tn-taskdetail button')
    const list = mocksByChannel.get('todos:list')
    mocksByChannel.set('todos:list', () => list().map(item => ({ ...item, title: '另一窗口已修改' })))
    await click('.tn-taskdetail button')
    await wait(() => view("document.querySelector('.tn-taskdetail')?.innerText.includes('另一窗口已修改')"), 'task refreshed')
    assert.equal(saved, 0)
    mocksByChannel.set('todos:list', list)
    rejectIdentity = true
    await view("window.dispatchEvent(new Event('focus'))")
    await show('#account-username')
    assert.ok(await view("!document.querySelector('.tn-taskdetail,.tn-desk-body,.tn-bulletin')"))
    assert.ok(await view("!document.body.innerText.includes('另一窗口已修改')"))
    rejectIdentity = false
    await click('.tn-toast button')
    await show('.tn-desk-body')
    await wait(() => view("document.querySelectorAll('.tn-bulletin').length === 3"), 'confirmed account')
    await click('.tn-progress')
    await show('.tn-taskdetail button')
    rejectIdentity = true
    await click('.tn-taskdetail button')
    await show('#account-username')
    assert.equal(saved, 0)
    rejectIdentity = false
    await click('.tn-toast button')
    await show('.tn-desk-body')
    log('PASS forced refresh survives focus / stale task blocked / focus and write-time identity errors clear data and retry restores it')
}

async function verifyModelSettings(desktop) {
    const extension = await view("!!document.querySelector('.settings-panel.slot-panel .extension-hint')")
    if (!desktop && await js('!!window.fdunav')) {
        if (extension) {
            assert.equal(await view("document.querySelector('.extension-hint button').textContent"), '转到宿主设置')
            const slot = await wait(() => win.webContents.mainFrame.frames.find(f =>
                f.url.startsWith('fdunav-plugin://') && !f.url.startsWith('fdunav-plugin://' + manifest.id + '/')),
                'mounted model settings')
            await wait(() => slot.executeJavaScript('!!window.sdk'), 'settings sync')
            await slot.executeJavaScript('sdk.settings.showOriginal()')
        }
        await wait(() => js("!!document.querySelector('.plugin-settings-layer #llm-api-key')"), 'host LLM panel')
        await wait(() => js("!!document.querySelector('.plugin-settings-layer #llm-profile')"), 'host model profiles')
    } else {
        if (extension) await click('.extension-hint button')
        await show('#llm-api-key')
        if (desktop) await show('#llm-profile')
    }
}

async function run() {
    win.showInactive()
    const tag = 'p' + require('node:crypto').randomBytes(4).toString('hex')
    const a = tag + '.one',
        b = tag + '.two'
    await wait(() => js('!!' + manager), 'host start')
    await fixture(a, {
        pages: [
            { id: 'list', entry: 'index.html', title: '演示页面', icon: 'book' },
            { id: 'other', entry: 'index.html', title: '同插件第二页', icon: 'chat' }
        ],
        views: { 'settings.general': 'index.html' }
    })
    await fixture(b, {
        pages: [{ id: 'list', entry: 'index.html', title: '同名路由测试' }],
        views: { 'settings.about': 'index.html', ...(process.env.FDU_API_QA === 'yes' ? { 'settings.llm': 'index.html' } : {}) }
    })

    if (process.env.FDU_PUBLIC_PACKAGES) {
        const root = process.env.FDU_PUBLIC_PACKAGES
        for (const f of fs.readdirSync(root, { withFileTypes: true })) {
            if (!f.isDirectory() || f.isSymbolicLink()) continue
            const src = path.join(root, f.name)
            const spec = JSON.parse(fs.readFileSync(path.join(src, 'plugin.json'), 'utf8'))
            if (spec.views?.app || spec.operations || (!spec.pages && !spec.widgets && !spec.views)) continue
            await install(src, spec.id)
            installed.push(spec)
        }
        log('Local package copies', installed.map((s) => s.name + ' ' + s.version).join(', '))
    }
    const desktop = process.env.FDU_TEST_DESKTOP === 'yes'
    const source = !desktop ? 'package.zip' : process.env.FDU_TEST_DESKTOP_ARCHIVE === 'yes' ? 'package-api2.zip' : 'dist-desktop'
    await install(path.join(project, source), manifest.id, source.endsWith('.zip'))
    await manage('selectApplication(' + JSON.stringify(manifest.id) + ')')
    await reload()
    await show('.tn-launch')
    await wait(() => view("document.querySelector('.tn-launch-art')?.naturalWidth>0"), 'startup artwork')
    await capture('launch')
    await wait(() => view("!document.querySelector('.tn-launch')"), 'splash dismissed automatically')
    await show('#account-username')
    await capture('login')
    if (interaction) await interaction.beforeLogin({ click, nav, view, log })
    await view(
        `{for (const id of ['account-username','account-password']){const el=document.getElementById(id);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'test-only');el.dispatchEvent(new Event('input',{bubbles:true}))}}`
    )
    await click('.account-form button[type=submit]:enabled')
    await show('#tab-messages[aria-selected="true"]')
    assert.ok(await view("document.querySelector('#tab-llm').disabled"))
    configured = true
    await reload()
    await show('.tn-desk-body')
    await wait(() => view("document.querySelectorAll('.tn-bulletin').length===3"), 'data')
    assert.ok(await js("document.querySelector('.plugin-drag-region')?.getBoundingClientRect().width>0"))
    log('PASS', desktop ? source.endsWith('.zip') ? 'API 2 ZIP' : 'API 2 directory' : 'API 1 ZIP', 'handshake / login / setup / live services / drag region')
    if (interaction) {
        await interaction.exercise({
            click, view, log, nav, go, show, wait, delay, movePanel, rect, js, mocksByChannel, broadcast, resize
        })
        assert.deepEqual(errors, [])
        return
    }
    if (process.env.FDU_API_QA === 'yes') {
        assert.equal(await view("typeof window.fdunav.host.accounts.getState"), 'function')
        assert.equal(await view("typeof window.fdunav.request"), 'undefined')
        await verifySessionAndData()
        await go('plugin.' + a + '/list')
        await verifyGuest(a, 'plugin.list')
        await findByUrl(a).executeJavaScript("void setTimeout(() => sdk.navigate('plugin.other?filter=new'), 20)")
        await verifyGuest(a, 'plugin.other')
        await nav('设置')
        await verifyGuest(a, 'settings.general')
        await click('#tab-llm')
        await verifyModelSettings(desktop)
        await click('#tab-plugins')
        await show('.tn-manager .plugins-grid')
        await click('.tn-manager .plugins-tab:nth-child(2)')
        await show('.tn-manager .plugins-tab:nth-child(2)[aria-pressed=true]')
        if (desktop) {
            broadcast('theme:changed', 'light')
            await wait(() => view("document.documentElement.dataset.theme === 'light'"), 'theme event')
        }
        startupTarget = { pluginId: a, route: 'plugin.' + a + '/other?filter=cold' }
        await reload()
        await verifyGuest(a, 'plugin.other')
        assert.equal(startupTarget, undefined)
        assert.deepEqual(errors, [])
        log('PASS cold navigation / routed provider / settings / model configuration / manager / market')
        return
    }
    if (process.env.FDU_JIANGWAN_QA) {
        await jiangwanChecks()
        return
    }
    if (process.env.FDU_MAP_AGENDA_QA) {
        await checkMapAgenda()
        return
    }
    if (process.env.FDU_SHUTTLE_QA) {
        await resize(1440, 900)
        if (process.env.FDU_SHUTTLE_QA === 'outline') {
            await inspectEveryOutline()
            return
        }
        await shuttleChecks()
        log('PASS shuttle checks completed')
        return
    }
    await capture('decisions-1000')
    assert.ok(
        await view(`(()=>{
        const dock=document.querySelector('.tn-dock').getBoundingClientRect()
        const side=document.querySelector('.tn-side').getBoundingClientRect()
        return dock.x>=side.right && dock.right<=innerWidth-75
    })()`),
        'schedule dock stays between panels and controls'
    )
    await resize(1440, 900)
    await capture('decisions')
    await dragAndFit(95, 45, 'dashboard-moved', true)
    assert.equal(await view("!!document.querySelector('.tn-launch')"), false)
    assert.ok(await view("document.querySelector('.tn-mark img')?.naturalWidth===512"))
    await nav('应用目录')
    await show('.tn-launchers button')
    await capture('directory')
    await dragAndFit(-76, 46, 'directory-moved')
    await resize(395, 620)
    await checkSmall()
    await capture('directory-small')
    assert.ok(
        await view(
            "document.querySelector('.tn-hub').scrollWidth<=document.querySelector('.tn-hub').clientWidth+1"
        ),
        'narrow directory'
    )
    await resize(1440, 900)
    assert.ok(
        await view(`[...document.querySelectorAll('.tn-launchers button')].every(b=>{
      const i=b.querySelector('svg').getBoundingClientRect(),box=b.getBoundingClientRect()
      return Math.abs(i.y+i.height/2-box.y-box.height/2)<1 && b.scrollWidth<=b.clientWidth+1
    }) && !document.querySelector('.tn-hub h2').textContent.includes('应用目录')`)
    )
    const scenes = new Set(),
        texts = new Set()
    for (const shot of ['splash-library', 'splash-rain', 'splash']) {
        await view(
            'Array.from(document.querySelectorAll(".tn-hub button")).find(b=>b.textContent.includes("回看开屏")).click()'
        )
        await show('.tn-launch')
        await wait(() => view("document.querySelector('.tn-launch-art')?.naturalWidth>0"), 'plate loaded')
        await capture(shot)
        scenes.add(await view("document.querySelector('.tn-launch-art').src"))
        texts.add(await view("document.querySelector('.tn-boot-status span').textContent"))
        assert.ok(
            await view("document.querySelector('.tn-boot-label').textContent.trim()==='FUDAN UNIVERSITY'")
        )
        await nav('跳过开屏')
        await wait(() => view("!document.querySelector('.tn-launch')"), 'skip launch')
    }
    assert.equal(scenes.size, 3)
    assert.equal(texts.size, 3)
    log('PASS host app icon / launcher alignment / three different school scenes and mottos')
    await nav('应用目录')
    await wait(() => view("!document.querySelector('.tn-hub')"), 'repeat menu toggles')
    log('PASS splash / skip / no second splash on reload / repeat toolbar toggle')
    for (const btn of [
        '插件管理',
        '设置',
        '周课表 · ' +
            (await view('document.querySelector(".tn-readouts button:nth-child(3) span").textContent'))
    ]) {
        await nav(btn)
        await show('.tn-work')
        await nav(btn)
        await wait(() => view("!document.querySelector('.tn-work')"), 'toggle ' + btn)
    }
    await onlyMap()
    await go('dashboard')
    await show('.tn-side')
    await go('dashboard')
    await onlyMap()
    await go('dashboard')
    await show('.tn-side:not([inert])')
    await nav('理科图书馆')
    await wait(
        () => view("document.querySelector('.tn-place')?.innerText.includes('316 人')"),
        'real library names'
    )
    await capture('library')
    await dragAndFit(105, -72, 'place-moved')
    await nav('理科图书馆')
    await wait(() => view("!document.querySelector('.tn-place')"), 'same pin closes')
    await nav('旦苑')
    await show('.tn-meal-actions')
    await capture('canteen')
    assert.equal(meals.length, 0)
    await click('.tn-meal-actions button:last-child')
    await wait(() => opened.length === 1, 'official link routed via host')
    assert.deepEqual(opened, ['https://my.fudan.edu.cn/simple_list/stqk'])
    assert.equal(meals.length, 0)
    const diningAllowed = !!manifest.accessPermissions?.includes('fudan-uis')
    assert.ok(diningAllowed)
    assert.equal(
        await view("document.querySelectorAll('.tn-meal-actions button').length"),
        diningAllowed ? 2 : 1
    )
    if (diningAllowed) {
        await click('.tn-meal-actions button')
        await wait(
            () => view("document.querySelector('.tn-info')?.innerText.includes('72 次')"),
            'dining opt-in'
        )
        if (await js('!!window.fdunav')) assert.match(meals[0].requestId, /^[a-f0-9-]{36}$/)
        assert.deepEqual(meals, [
            {
                ...('requestId' in meals[0] ? { requestId: meals[0].requestId } : {}),
                url: 'https://my.fudan.edu.cn/simple_list/stqk',
                method: 'GET',
                auth: 'fudan-uis',
                responseType: 'text',
                timeoutMs: 12000
            }
        ])
        await capture('dining')
        log('PASS opt-in dining query / mock identity / two hall counters / no automatic request')
    }
    await nav('关闭地点')
    log('PASS individual libraries / dining entry / pin toggle / settings, plugins, home, timetable toggles')
    await onlyMap()
    await nav('校园地图首页')
    await click('.tn-desk-body details:first-of-type summary')
    await view("document.querySelector('.tn-desk-body').scrollTop=120")
    await delay(130)
    const remembered = await view("document.querySelector('.tn-desk-body').scrollTop")
    await nav('插件管理')
    await show('.tn-manager')
    await click('.tn-work .tn-heading button:last-child')
    await onlyMap()
    await nav('校园地图首页')
    assert.equal(await view("document.querySelector('.tn-desk-body details').open"), false)
    assert.equal(await view("document.querySelector('.tn-desk-body').scrollTop"), remembered)
    await click('.tn-desk-body details:first-of-type summary')
    await view("document.querySelector('.tn-desk-body').scrollTop=0")
    await nav('校园总览')
    await show('.route-profile .tn-profile')
    await capture('crest')
    await view(
        "document.querySelector('.tn-geography').dispatchEvent(new WheelEvent('wheel',{clientX:940,clientY:300,deltaY:-77,bubbles:true,cancelable:true}))"
    )
    await wait(
        () =>
            view(
                "Number(document.querySelector('.tn-geography').dataset.zoom)>1.03 && !!document.querySelector('.route-profile')"
            ),
        'zoom beside open overview'
    )
    await nav('地图复位')
    await nav('校园总览')
    await onlyMap()
    await view(
        'document.querySelector(".tn-mark").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}))'
    )
    await show('.tn-hub')
    await click('.tn-work .tn-heading button:last-child')
    await onlyMap()
    await view('window.dispatchEvent(new KeyboardEvent("keydown",{key:"q",code:"KeyQ",bubbles:true}))')
    await show('.route-profile')
    await view('window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))')
    await onlyMap()
    await nav('校园地图首页')
    log('PASS crest toggle, secondary action, Q and Esc')
    await click('.tn-bulletin')
    await show('.notice-detail')
    await show('.tn-paper-settings button')
    await show('.notice-detail h1 .tn-title-word')
    assert.ok(
        await view(`(()=>{
        const title=document.querySelector('.notice-detail h1').textContent.replace(/\\s/g,'')
        const body=document.querySelector('.notice-body').textContent.replace(/\\s/g,'')
        return title.length>4 && !body.startsWith(title)
    })()`),
        'the body must not repeat the selected title'
    )
    await capture('notice')
    await dragAndFit(-70, 34, 'notice-moved')
    assert.ok(
        await view(`(()=>{
        const el=document.querySelector('.notice-body')
        const meta=document.querySelector('.notice-meta')
        const gap=el.firstElementChild.getBoundingClientRect().top-meta.getBoundingClientRect().bottom
        return gap>=0&&gap<=26&&!el.querySelector('pre')&&el.querySelectorAll('h3').length>=2 && el.scrollWidth<=el.clientWidth+1
    })()`)
    )
    await click('.tn-paper-settings button')
    await show('.notice-detail .notice-body pre')
    await click('.tn-paper-settings button')
    await show('.notice-body h3')
    {
        const before = await view("Number(document.querySelector('.tn-geography').dataset.zoom)")
        const dbg = win.webContents.debugger
        dbg.attach('1.3')
        const wheelAt = (x, y, dy) =>
            dbg.sendCommand('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy })
        const uncovered = await view(
            "document.elementFromPoint(innerWidth-95,310)?.closest('.tn-geography')!==null"
        )
        assert.ok(uncovered)
        await wheelAt(1345, 310, -110)
        await wait(
            () =>
                view(
                    "Number(document.querySelector('.tn-geography').dataset.zoom)>" +
                        (before + 0.1) +
                        "&&!!document.querySelector('.notice-detail')"
                ),
            'background zoom with notice open'
        )
        await delay(520)
        const after = await view("document.querySelector('.tn-geography').dataset.zoom")
        await wheelAt(790, 420, 210)
        await delay(430)
        assert.equal(
            await view("document.querySelector('.tn-geography').dataset.zoom"),
            after,
            'paper must never zoom map'
        )
        await wait(
            () => view(
                "document.querySelector('.route-notices .tn-content').scrollTop>0 || document.querySelector('.route-notices .tn-content').scrollHeight===document.querySelector('.route-notices .tn-content').clientHeight"
            ),
            'scrolling the notice body'
        )
        dbg.detach()
        await view("document.querySelector('.route-notices .tn-content').scrollTop=0")
        await resize(1000, 700)
        await capture('notice-1000')
        await resize(395, 620)
        await capture('notice-small')
        assert.ok(
            await view(
                "document.querySelector('.notice-detail').scrollWidth<=document.querySelector('.notice-detail').clientWidth+1"
            )
        )
        await resize(1440, 900)
    }
    log('PASS letter reflow / original line breaks / 395 to 1440 px / real wheel over map and letter')
    await nav('校园地图首页')
    await nav('地图复位')
    await layout('overview')
    await capture('overview')
    await layout('campus')
    await click('.tn-map-toggle')
    await show('.tn-world.local')
    await nav('光华楼')
    await show('.tn-place')
    await capture('place')
    await click('.tn-place .tn-switches button:last-child')
    await show('.tn-area')
    await capture('area')
    await click('.tn-area-toolbar .secondary-button')
    await show('.tn-place')
    await wait(
        () => view("document.querySelector('.tn-world').clientWidth>innerWidth"),
        'center selected building'
    )
    await nav('检索地点')
    await show('.tn-lookup input')
    const enterSearch = async (q) =>
        view(
            `{const el=document.querySelector('.tn-lookup input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(q)});el.dispatchEvent(new Event('input',{bubbles:true}))}`
        )
    await enterSearch('H6301')
    await wait(
        () => view("document.querySelector('.tn-results button b')?.textContent==='第六教学楼'"),
        'course room lookup'
    )
    await enterSearch('南区')
    await wait(() => view("document.querySelectorAll('.tn-results button').length>=40"), 'South campus')
    await capture('finder')
    await dragAndFit(-137, 42, 'finder-moved')
    assert.equal(await view("document.querySelector('.tn-lookup input').value"), '南区')
    await enterSearch('南区食堂')
    await click('.tn-results button')
    await wait(
        () => view("document.querySelector('.tn-place strong')?.textContent==='南区食堂'"),
        'south point'
    )
    await capture('south')
    await nav('关闭地点')
    await onlyMap()
    await nav('检索地点')
    await enterSearch('光华大道')
    await wait(() => view("document.querySelector('.tn-results b')?.textContent==='光华大道'"), 'road match')
    await click('.tn-results button')
    await show('.tn-road-active')
    await show('.tn-place .tn-road-near button')
    await capture('road')
    assert.ok(
        await view("document.querySelector('.tn-road-name[aria-pressed=true]').textContent==='光华大道'")
    )
    await nav('最大化面板')
    await checkFull()
    await nav('还原小窗')
    await click('.tn-place .tn-road-near button')
    await wait(
        () => view("!document.querySelector('.tn-road-active')&&document.querySelector('.tn-place')!==null"),
        'only linked building remains'
    )
    await click('.tn-place .tn-switches button:last-child')
    await show('.tn-area')
    await go('chat')
    await go('todos')
    await nav('插件管理')
    await show('.tn-manager')
    await nav('最大化面板')
    await checkFull()
    await nav('关闭面板')
    await onlyMap()
    log('PASS road search, nearby place, area, chat, todos, settings and one close to map')
    await nav('地图复位')
    await capture('map-only')
    await go('todos')
    await nav('关闭面板')
    await go('calendar')
    await delay(300)
    await show('.route-calendar')
    await checkSmall()
    await nav('关闭面板')
    await onlyMap()
    log('PASS switching pages during close cancels the old callback')
    await testCamera()
    await campusMapChecks()
    await layout('campus')
    await capture('city')
    await click('.tn-inset-main button:nth-child(5)')
    await wait(
        () => view("document.querySelector('.tn-place strong')?.textContent==='正大体育馆'"),
        'minimap deep link'
    )
    await layout('week')
    await show('.tn-class')
    await wait(
        () => view("document.querySelector('.tn-class[aria-label*=H4106]')?.innerText.includes('H2110')"),
        'multiple rooms'
    )
    await capture('week')
    await checkSmall()
    assert.ok(
        await view(`(()=>{
         const detail=document.querySelector('.tn-selected').getBoundingClientRect()
         const table=document.querySelector('.tn-weekscroll')
         return detail.bottom<=document.querySelector('.tn-floating').getBoundingClientRect().bottom&&table.scrollWidth<=table.clientWidth+1
       })()`),
        'seven day grid and lesson summary fit the panel'
    )
    const grid = await view(`(()=>{
      const nodes=[...document.querySelectorAll('.tn-side .tn-class')]
      const days=[...document.querySelectorAll('.tn-side .tn-daybody')]
      const bad=nodes.filter(el=>{
        const A=el.getBoundingClientRect(),P=el.parentElement.getBoundingClientRect()
        return A.bottom>P.bottom+.1||A.top<P.top||el.scrollHeight>el.clientHeight+1||nodes.some(other=>{
            if(other===el)return false
            const B=other.getBoundingClientRect()
            return Math.min(A.right,B.right)>Math.max(A.left,B.left)+1&&Math.min(A.bottom,B.bottom)>Math.max(A.top,B.top)+1
        })
      }).map(el=>el.ariaLabel)
      const rows=[...document.querySelectorAll('.tn-side .tn-period')].slice(0,14)
      return {bad,equal:rows.every(el=>el.clientHeight===rows[0].clientHeight),physics:nodes.filter(el=>el.ariaLabel.includes('H4106')).length,lanes:days.length}
    })()`)
    assert.deepEqual(grid, { bad: [], equal: true, physics: 1, lanes: 7 })
    await view("document.querySelector('.tn-side .tn-weekscroll').scrollTop=9999")
    await capture('week-late')
    await resize(880, 640)
    await capture('week-compact')
    assert.ok(
        await view(
            "document.body.scrollWidth<=innerWidth && document.querySelector('.tn-side .tn-weekscroll').scrollWidth>=document.querySelector('.tn-side .tn-weekscroll').clientWidth"
        )
    )
    await resize(1440, 900)
    await nav('校园地图首页')
    await click('.tn-readouts button:nth-child(3)')
    await onlyMap()
    await click('.tn-readouts button:nth-child(3)')
    await show('.route-week .tn-class')
    await checkSmall()
    await nav('最大化面板')
    await checkFull()
    await capture('week-full')
    log('PASS weekly title and column total check follows')
    assert.ok(
        await view(`(()=>{
       const box=document.querySelector('.route-week .tn-week')
       const sum=[...box.querySelectorAll('.tn-bars b')].reduce((s,n)=>s+Number(n.textContent),0)
       return box.querySelector('.tn-week-total').textContent.includes('每周课时')&&box.querySelector('.tn-week-total b').textContent===sum+' 节'
    })()`)
    )
    await click('.tn-readouts button:nth-child(3)')
    await wait(() => view("!document.querySelector('.tn-work')"), 'full schedule dismissed')
    await onlyMap()
    await nav('校园地图首页')
    await click('.tn-side .tn-class[aria-label*=H4106]')
    assert.equal(await view("document.querySelectorAll('.tn-side .tn-selected button').length"), 2)
    log('PASS shared timetable / two rooms / overlapping courses / late units / exact row geometry')
    await click('.tn-week .tn-selected button')
    await show('.tn-place')
    await layout('week')
    await reload()
    await show('.side-week')
    await layout('decisions')
    await click('.tn-progress')
    await click('.tn-taskdetail button')
    await wait(() => saved === 1, 'todo saved')
    await capture('tasks')
    await go('chat')
    await show('.chat-composer textarea:enabled')
    await capture('chat')
    await checkSmall()
    await view(
        `{const el=document.querySelector('.chat-composer textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,'本地回显');el.dispatchEvent(new Event('input',{bubbles:true}))}`
    )
    await delay(140)
    await view(
        "document.querySelector('.chat-composer textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))"
    )
    await wait(() => chatCalls === 1, 'chat submit')
    log('PASS four layouts / persistence / notice detail / todo save / single chat submit')
    for (const [page, sel] of [
        ['todos', '.todos-page'],
        ['calendar', '.calendar-page'],
        ['mail', '.route-mail'],
        ['daily', '.route-daily']
    ]) {
        await go(page)
        await show(sel)
        await checkSmall()
        if (page === 'daily' || page === 'todos') await capture(page)
        if (page === 'calendar') {
            await show('.calendar-timed-event')
            await wait(
                () =>
                    view(
                        "document.querySelector('.calendar-timed-event[aria-label*=H4106]')?.ariaLabel.includes('H2110')"
                    ),
                'two rooms in calendar'
            )
            assert.equal(
                await view("document.querySelectorAll('.calendar-timed-event[aria-label*=H4106]').length"),
                1
            )
            await capture('calendar')
            log('PASS full calendar shares normalized timetable')
        }
    }
    await nav('校园地图首页')
    await nav('仪表盘组件')
    await show('.dashboard-page')
    await show('.tn-card-service')
    await nav('刷新校园数据')
    await delay(130)
    assert.equal(cardQueries, 0)
    await click('.tn-card-service .dashboard-card-refresh')
    await wait(() => cardQueries === 1, 'one explicit query')
    await nav('校园地图首页')
    await nav('刷新校园数据')
    await view("window.dispatchEvent(new Event('focus'))")
    assert.equal(cardQueries, 1)
    await click('.tn-readouts button[aria-label^="校园卡"]')
    await show('.tn-card-service')
    assert.equal(cardQueries, 1)
    assert.ok(await view("document.querySelector('.tn-card-service').innerText.includes('128.60')"))
    await capture('card')
    await checkSmall()
    await nav('最大化面板')
    await checkFull()
    await nav('还原小窗')
    await checkSmall()
    log('PASS built-in pages / no automatic balance requests / one explicit query')
    await nav('校园地图首页')
    await click('.tn-map-toggle')
    await show('.tn-world.city')
    const before = await view("document.querySelector('.tn-world').clientWidth")
    await view(
        "document.querySelector('.tn-geography').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true}))"
    )
    await wait(() => view("document.querySelector('.tn-world').clientWidth>" + before), 'zoom')
    await nav('地图复位')
    await wait(() => view("document.querySelector('.tn-world').clientWidth===" + before), 'reset zoom')
    await click('.tn-map-toggle')
    log('PASS zoom / reset / map toggle')
    const pageA = 'plugin.' + a + '/list',
        pageB = 'plugin.' + b + '/list'
    async function verifyGuest(id, surface) {
        await wait(
            async () =>
                findByUrl(id) &&
                (await findByUrl(id).executeJavaScript(
                    "document.body?.innerText?.startsWith('READY " + id + ' ' + surface + "')"
                )),
            'ready ' + surface
        )
    }
    await go(pageA)
    await verifyGuest(a, 'plugin.list')
    log('PASS first external page')
    await findByUrl(a).executeJavaScript("void setTimeout(() => sdk.navigate('plugin.other'), 30)")
    await delay(220)
    await verifyGuest(a, 'plugin.other')
    log('PASS relative navigation')
    await findByUrl(a).executeJavaScript(
        "document.querySelector('input').value='keep';document.querySelector('button').click();void 0"
    )
    await dragAndFit(-48, 29, 'guest-moved')
    await wait(async () => {
        const hostBox = await js(
            "document.querySelector('.plugin-page-layer').getBoundingClientRect().toJSON()"
        )
        const slotBox = await view("document.querySelector('.frame-slot').getBoundingClientRect().toJSON()")
        return ['x', 'y', 'width', 'height'].every((k) => Math.abs(hostBox[k] - slotBox[k]) < 2)
    }, 'sibling frame followed the dragged panel')
    await click('.tn-fit')
    await wait(
        async () =>
            Math.abs(
                (await js("document.querySelector('.plugin-page-layer').getBoundingClientRect().top")) -
                    (await view("document.querySelector('.frame-slot').getBoundingClientRect().top"))
            ) < 2,
        'expanded provider bounds'
    )
    await click('.tn-fit')
    await resize(720, 540)
    await wait(async () => {
        const out = await js("document.querySelector('.plugin-page-layer').getBoundingClientRect().toJSON()"),
            inn = await view("document.querySelector('.frame-slot').getBoundingClientRect().toJSON()")
        return ['x', 'y', 'width', 'height'].every((k) => Math.abs(out[k] - inn[k]) < 2) && out.bottom <= 540
    }, 'bounded page after compact resize')
    assert.ok(
        await findByUrl(a).executeJavaScript(
            "document.querySelector('input').value==='keep'&&document.querySelector('button').textContent==='1'"
        )
    )
    log('PASS guest actions / state survived expand and resize')
    await go('plugin.' + a + '/other')
    await wait(() => js("!document.querySelector('.plugin-page-layer')"), 'same extension button closes')
    await go('plugin.' + a + '/other')
    await verifyGuest(a, 'plugin.other')
    log('PASS identical toolbar button closes and reopens provider')
    await go(pageB)
    await verifyGuest(b, 'plugin.list')
    log('PASS second external provider')
    await resize(850, 620)
    await wait(async () => {
        const outer = await js("document.querySelector('.plugin-page-layer').getBoundingClientRect().width")
        const inner = await view("document.querySelector('.frame-slot').getBoundingClientRect().width")
        return Math.abs(outer - inner) < 2
    }, 'sync width')
    await findByUrl(b).executeJavaScript("void setTimeout(() => sdk.navigate('page.chat'), 30)")
    await delay(160)
    await show('.chat-page')
    await wait(() => js("!document.querySelector('.plugin-page-layer')"), 'no stale external page')
    log(
        'PASS two unrelated providers / repeated local id / sibling navigation / host back-link / resize / close'
    )

    await nav('校园地图首页')
    broadcast('plugins:navigate-main', { pluginId: a, route: 'plugin.list' })
    await verifyGuest(a, 'plugin.list')
    broadcast('plugins:navigate-main', { pluginId: b, route: 'plugin.list' })
    await verifyGuest(b, 'plugin.list')
    await nav('校园地图首页')
    log('PASS widget-originated relative routes with duplicate page ids')
    const ids = await view("Array.from(document.querySelectorAll('.tn-nav button'),e=>e.dataset.route)")
    broadcast(
        'settings:sidebar-changed',
        ids
            .slice()
            .reverse()
            .map((id) => ({ id, enabled: id !== pageA }))
    )
    await wait(() => view(`!document.querySelector('[data-route="${pageA}"]')`), 'hide extension')
    assert.equal(await view("document.querySelector('.tn-nav button').dataset.route"), ids.at(-1))
    broadcast(
        'settings:sidebar-changed',
        ids.map((id) => ({ id, enabled: true }))
    )
    await show('[data-route="' + pageA + '"]')
    log('PASS host ordering and visibility')
    await resize(1200, 780)
    for (const plugin of installed) {
        for (const link of plugin.pages ?? []) {
            await go('plugin.' + plugin.id + '/' + link.id)
            await readyExtension(plugin.id, link.entry)
            await capture('external-' + installed.indexOf(plugin))
            log('PASS public page', plugin.name, link.title)
            await nav('校园地图首页')
        }
    }
    await nav('设置')
    await show('#tab-general[aria-selected=true]')
    const modern = await view("!!document.querySelector('.settings-panel.slot-panel')")
    assert.equal(modern, process.env.FDU_EXPECT_SETTINGS === 'yes')
    if (modern) {
        await verifyGuest(a, 'settings.general')
        await dragAndFit(60, 22, 'settings-moved')
        await resize(360, 480)
        await wait(async () => {
            const out = await js(
                    "document.querySelector('.plugin-settings-layer')?.getBoundingClientRect().toJSON()"
                ),
                inn = await view("document.querySelector('.frame-slot').getBoundingClientRect().toJSON()")
            return (
                out &&
                out.width > 200 &&
                out.height >= 150 &&
                ['x', 'y', 'width', 'height'].every((k) => Math.abs(out[k] - inn[k]) < 2) &&
                out.bottom <= 480
            )
        }, 'settings on small viewport')
        await capture('small-slot')
        await resize(1200, 780)
        await click('#tab-about')
        await verifyGuest(b, 'settings.about')
        await findByUrl(b).executeJavaScript('sdk.settings.showOriginal()')
        await wait(() => js("!!document.querySelector('.plugin-return-settings')"), 'return to provider')
        await js("document.querySelector('.plugin-return-settings').click()")
        await verifyGuest(b, 'settings.about')
        await click('#tab-general')
        await verifyGuest(a, 'settings.general')
        await click('.extension-hint button')
        await wait(() => js("!document.querySelector('.plugin-page-layer')"), 'original')
        log('PASS SDK capability / two settings slots / showOriginal / return / unmount')
    } else {
        await show('.extension-hint')
        log('PASS legacy capability fallback')
    }

    for (const plugin of installed) {
        for (const surface of Object.keys(plugin.views ?? {}).filter((s) => s.startsWith('settings.'))) {
            await click('#tab-' + surface.slice(9))
            if (modern) {
                await readyExtension(plugin.id, plugin.views[surface])
                log('PASS public settings slot', plugin.name, surface)
                await click('.extension-hint button')
            } else {
                await show('.extension-hint')
                log('PASS public provider discovered / native fallback', plugin.name, surface)
            }
        }
    }
    await click('#tab-messages')
    await show('.message-preferences')
    const atLoad = prefReads
    await delay(420)
    assert.ok(prefReads - atLoad < 3, 'preferences cannot loop')
    await click('#tab-llm')
    await verifyModelSettings(desktop)
    await resize(360, 480)
    await capture('narrow-settings')
    await nav('校园地图首页')
    await show('.tn-layout')
    await capture('narrow')
    await layout('week')
    await show('.tn-daypicker button')
    await checkSmall()
    await click('.tn-daypicker button:nth-child(3)')
    await wait(
        () => view("document.querySelector('.tn-dayagenda').innerText.includes('数智化实用英文写作')"),
        'narrow Wednesday'
    )
    await click('.tn-daypicker button:first-child')
    await wait(
        () => view("document.querySelector('.tn-dayagenda').innerText.includes('H2110')"),
        'narrow Monday'
    )
    assert.equal(
        await view(
            "Array.from(document.querySelectorAll('.tn-entry')).find(x=>x.innerText.includes('H2110')).querySelectorAll('button').length"
        ),
        2
    )
    await view(
        "Array.from(document.querySelectorAll('.tn-entry')).find(x=>x.innerText.includes('H2110')).scrollIntoView({block:'center'})"
    )
    await capture('week-narrow')
    assert.ok(
        await view(
            "document.body.scrollWidth<=innerWidth && document.querySelector('.tn-dayagenda').scrollWidth<=document.querySelector('.tn-dayagenda').clientWidth"
        )
    )
    log('PASS compact agenda / day switching / both destinations')
    await layout('decisions')
    assert.ok(await view('document.body.scrollWidth<=innerWidth'))
    for (const id of ['chat', 'calendar', 'todos', 'mail', 'daily', 'notices']) {
        await go(id)
        await show('.route-' + id)
        assert.ok(await view('document.body.scrollWidth<=innerWidth'))
    }
    await nav('校园地图首页')
    await click('.tn-side .tn-heading button:last-child')
    await show('.tn-reveal')
    await show('.tn-map-toggle')
    await resize(1000, 700)
    await nav('校园地图首页')
    dataOff = true
    await nav('刷新校园数据')
    await wait(() => view("!document.querySelector('.tn-bulletin')"), 'empty states')
    await capture('empty')
    await nav('设置')
    await click('#tab-account')
    await click('.account-actions button:last-child')
    await show('#account-username')
    assert.equal(signed, false)
    assert.ok(await view("!document.querySelector('.tn-desk-body')"))
    signed = true
    dataOff = false
    await reload()
    log(
        'Post-login panel',
        await view(
            "document.querySelector('.tn-work')?.className || document.querySelector('.tn-side')?.className||'pending'"
        )
    )
    await show('.tn-desk-body')
    log('PASS logout clears campus panels and re-entry')

    await nav('插件管理')
    await show('.tn-manager .plugins-grid')
    await capture('manager')
    await nav('最大化面板')
    await checkFull()
    await capture('manager-full')
    await nav('还原小窗')
    await checkSmall()
    await click('.tn-manager .plugins-tab:nth-child(2)')
    assert.equal(await js("!!document.querySelector('.app-shell')"), false)
    await reload()
    await show('.tn-manager .plugins-tab:nth-child(2)[aria-pressed=true]')
    await click('.tn-manager .plugins-tab:first-child')
    await click('.tn-work .tn-heading button:last-child')
    await onlyMap()
    assert.equal(cardQueries, 1)
    log('PASS in-theme manager and market / same-tab reload / no extra balance request')
    await nav('设置')
    await click('.tn-work .tn-heading button:first-of-type')
    await wait(() => js("!!document.querySelector('.app-shell')"), 'native manager')
    await delay(250)
    if (!(await js("document.querySelector('.settings-page')?.checkVisibility()")))
        await js("document.querySelector('.app-rail [aria-label=设置]').click()")
    await js("document.querySelector('#settings-tab-plugins').click()")
    await wait(
        () => js("!!document.querySelector('#settings-panel-plugins')?.checkVisibility()"),
        'native manager visible'
    )

    for (const plugin of installed)
        for (const widget of plugin.widgets ?? []) {
            const invoke = (action) =>
                ok(
                    `pluginWidgets.invoke(${JSON.stringify(plugin.id)},${JSON.stringify(action)},{id:${JSON.stringify(widget.id)}})`
                )
            await invoke('open')
            const activated = await wait(
                () =>
                    BrowserWindow.getAllWindows().find(
                        (w) =>
                            w !== win &&
                            !w.isDestroyed() &&
                            w.webContents.mainFrame.frames.some((f) =>
                                f.url.startsWith('fdunav-plugin://' + plugin.id + '/')
                            )
                    ),
                'widget ' + widget.title
            )
            await wait(
                () =>
                    activated.webContents.executeJavaScript(
                        "!!document.querySelector('.plugin-host-widget iframe:not([inert])')||!!document.querySelector('.plugin-host-widget iframe')&&!document.querySelector('.plugin-loading')"
                    ),
                'widget ready ' + widget.title
            )
            await invoke('hide')
            log('PASS widget rendered and hidden', plugin.name, widget.title)
        }

    if (!modern) {
        // Test the real legacy host round trip before entering other settings.
        await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
        await wait(() => js("!document.querySelector('.app-shell')"), 'host Esc returns to selected theme')
        await loadTheme()
        await show('#tab-general[aria-selected=true]')
        await click('.tn-work .tn-heading button:first-of-type')
        await wait(
            () => js("!!document.querySelector('#settings-panel-plugins')?.checkVisibility()"),
            're-enter native manager'
        )
        log('PASS explicit native manager / Esc / original theme settings restored')
        // The public API 1 fallback opens the stock shell; it resolves installed settings itself.
        if (await js('!!document.querySelector("#settings-tab-messages:enabled")')) {
            await js('document.querySelector("#settings-tab-messages").click()')
            await wait(
                () => js('!!document.querySelector("#settings-tab-general:enabled")'),
                'native profile'
            )
        }
        for (const plugin of installed) {
            for (const surface of Object.keys(plugin.views ?? {}).filter((k) => k.startsWith('settings.'))) {
                const id = surface.slice(9)
                if (!(await js("document.querySelector('.settings-page')?.checkVisibility()"))) {
                    await js("document.querySelector('.app-rail [aria-label=设置]').click()")
                }
                await wait(
                    () => js(`!!document.querySelector('#settings-tab-${id}:enabled')`),
                    'native setting enabled ' + id
                )
                await js(`document.querySelector('#settings-tab-${id}').click()`)
                await readyExtension(plugin.id, plugin.views[surface])
                log('PASS provider in native manager', plugin.name, surface)
            }
        }
    }
    await manage('selectApplication(null)')
    await Promise.all([once(win.webContents, 'did-finish-load'), Promise.resolve(win.webContents.reload())])
    await wait(
        () => js("!!document.querySelector('.app-shell')&&!document.querySelector('.plugin-host-app')"),
        'stock UI'
    )
    log('PASS small viewport / empty data / native plugin manager / default restore')
    await manage('selectApplication(' + JSON.stringify(manifest.id) + ')')
    await reload()
    await wait(() => view('!!document.querySelector(".tn-nav")'), 'theme visible before safe mode')
    const loaded = once(win.webContents, 'did-finish-load')
    await js('void ' + manager + '.enterSafeMode()')
    await loaded
    await wait(
        () => js("!!document.querySelector('.app-shell')&&!document.querySelector('.plugin-host-app')"),
        'safe mode fallback'
    )
    assert.equal((await manage('get()')).safeMode, true)
    log('PASS safe mode fallback')
    assert.ok(
        !errors.some((x) =>
            /Uncaught|Minified React|TypeError|ReferenceError|Content Security Policy|Unhandled/.test(x)
        )
    )
    log('PASS completed')
}
