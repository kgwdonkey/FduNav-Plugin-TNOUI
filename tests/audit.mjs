import test from 'node:test'
import assert from 'node:assert/strict'
import { readDining } from '../src/campus.ts'
import { schedulePeriod, bundled, dayFor, trips, term } from '../src/shuttle.ts'
import { routeInbox } from '../src/sdk.ts'
import { mountRetryDelay } from '../src/settingMount.ts'
import { mapResolution } from '../src/camera.ts'
import { preferRefresh, toggleTask } from '../src/requests.ts'
import { rendererViews } from '../scripts/renderer.mjs'

const owner = { username: 'test', lastLogin: 'session-a' }
const todo = {
    id: 'task', title: '测试', notes: '原备注', dueDate: '', dueTime: '23:59', reminderMinutes: 30,
    completed: false, updatedAt: '1'
}
const ok = (data) => ({ ok: true, data })
const noReset = () => assert.fail('unexpected session reset')
function setup() {
    const writes = []
    return {
        writes,
        accounts: { getState: async () => ok({ ...owner, status: 'signed-in' }) },
        todos: { list: async () => ok([todo]), save: async row => { writes.push(row); return ok(row) } }
    }
}

test('only toggle the same ordinary task in a confirmed login session', async () => {
    const api = setup()
    const result = await toggleTask(api, todo, owner, () => true, noReset)
    assert.equal(result.ok, true)
    assert.deepEqual(api.writes, [{ id: 'task', title: '测试', notes: '原备注', dueDate: '', dueTime: '23:59', reminderMinutes: 30, completed: true }])
})

test('stale, deleted, managed and already completed rows cannot be overwritten', async () => {
    const api = setup()
    for (const update of [null, { title: '其他标题' }, { notes: '另一备注' }, { dueDate: '2027-01-01' },
        { dueTime: '08:00' }, { completed: true }, { updatedAt: '2' }, { reminderMinutes: null }, { elearning: {} }]) {
        api.todos.list = async () => ok(update ? [{...todo,...update}] : [])
        assert.equal((await toggleTask(api, todo, owner, () => true, noReset)).ok, false)
    }
    api.todos.list = async () => ({ ok: false, error: 'offline' })
    assert.equal((await toggleTask(api, todo, owner, () => true, noReset)).ok, false)
    assert.deepEqual(api.writes, [])
})

test('account logout, another login, failed identity and unmount cancel the task update', async () => {
    const api = setup()
    let resets = 0
    for (const item of [null, { username: 'other' }, { status: 'expired' }, { lastLogin: 'session-b' }]) {
        api.accounts.getState = async () => item ? ok({ ...owner, status: 'signed-in', ...item }) : { ok: false }
        assert.equal((await toggleTask(api, todo, owner, () => true, () => { resets++ })).ok, false)
    }
    assert.equal(resets, 4)
    const late = Promise.withResolvers()
    let live = true
    api.accounts.getState = () => late.promise
    const write = toggleTask(api, todo, owner, () => live, noReset)
    live = false
    late.resolve(ok({ ...owner, status: 'signed-in' }))
    assert.equal((await write).ok, false)
    assert.deepEqual(api.writes, [])
})

test('focus cannot supersede a forced read and rejected refresh releases the next request', async () => {
    const deferred = Promise.withResolvers()
    const calls = []
    const read = preferRefresh(async forced => {
        calls.push(forced)
        if (forced) await deferred.promise
    })
    const first = read(true)
    assert.equal(read(false), first)
    assert.equal(read(true), first)
    deferred.reject(Error('offline'))
    await assert.rejects(first, /offline/)
    await read(false)
    assert.deepEqual(calls, [true, false])
})

test('settings mount retries only a pending host setup and stops within a finite budget', () => {
    const gate = Error('请先完成账号与消息偏好设置。')
    const delays = Array.from({ length: 7 }, (_, count) => mountRetryDelay(count, gate))
    assert.ok(delays.every(delay => Number.isFinite(delay) && delay > 0))
    assert.equal(delays.reduce((total, next) => total + next, 0), 6700)
    for (const count of [7,8,1000]) assert.equal(mountRetryDelay(count, gate), undefined)
    for (const setup of ['login','preferences']) assert.equal(mountRetryDelay(0, gate, setup), undefined)
    for (const error of [Error('设置区域无效。'),Error('服务不可用。'),null])
        assert.equal(mountRetryDelay(0, error), undefined)
})

test('cold navigation keeps the latest raw route until React subscribes once', async () => {
    const inbox = routeInbox(), seen = []
    inbox.receive('page.chat')
    inbox.receive('plugin.demo/board/1?filter=new')
    const stop = await inbox.subscribe(route => seen.push(route))
    inbox.receive('page.todos')
    stop()
    inbox.receive('page.daily')
    await inbox.subscribe(route => seen.push(route))
    stop()
    inbox.receive('settings.llm')
    assert.deepEqual(seen, ['plugin.demo/board/1?filter=new','page.todos','page.daily','settings.llm'])
})

test('ignore explicitly named IDs, refuse ambiguous columns and conflicting meals', () => {
    const parse = code => readDining('<script>' + code + '</script>')
    const values = parse('halls=["旦苑一楼","北区一楼"]; diningIds=[1234,1235]; current=[31,72]; peaks=[97,136]')
    assert.deepEqual(values.map(item => [item.current, item.peak]), [[31,97],[72,136]])
    assert.equal(parse('["南区一楼"],[0],[4]')[0].current, 0)
    for (const value of [
        '["南区一楼"],[1],[2],[3]', '["旦苑一楼"],[40],[3]',
        '["旦苑一楼","旦苑一楼"],[10,9],[22,22]',
        '["北区一楼"],[2],[3],["北区一楼"],[1],[3]',
        'halls=["旦苑一楼"];ids=[1];current=[2]'
    ]) assert.throws(() => parse(value))
})

test('term expiry suppresses automatic trips while keeping reference times', () => {
    const clock = { date: '2027-01-09', minute: 5 }
    assert.ok(trips(bundled, clock, 'today', 'handan', 'jiangwan').next)
    const tomorrow = trips(bundled, clock, 'tomorrow', 'handan', 'jiangwan')
    assert.equal(tomorrow.next, undefined)
    assert.ok(tomorrow.outside && tomorrow.warning.includes(term.period.end))
    const later = { date: '2027-01-11', minute: 5 }
    const manual = trips(bundled, later, 'weekday', 'handan', 'jiangwan')
    assert.ok(manual.outside && manual.times.length)
    assert.equal(manual.next, undefined)
})

test('only a dated matching term can update the calendar, preserving local exclusions', () => {
    const label = '有效期：2026年9月19日至2027年1月12日'
    const period = schedulePeriod(term.title + label)
    assert.deepEqual(period, { start:'2026-09-19', end:'2027-01-12' })
    assert.equal(trips({ ...bundled, period }, { date:'2027-01-11',minute:5 }, 'today', 'handan', 'jiangwan').outside, false)
    assert.ok(dayFor({ date: '2027-01-01', minute: 0 }, 'today', period).warning)
    for (const bad of [label, term.title + '<script>' + label + '</script>', term.title + '发布日期 2027年1月1日'])
        assert.deepEqual(schedulePeriod(bad), term.period)
    assert.throws(() => schedulePeriod(term.title + label + label))
    assert.throws(() => schedulePeriod(term.title + label.replace('12日','42日')))
    assert.throws(() => schedulePeriod(term.title + label.replace('2027年','2028年')))
})

test('desktop and mobile no longer change detail level repeatedly at a threshold', () => {
    let previous
    for (const density of [1.19,1.21,1.19,1.21,1.19,1.21,1.19,1.21,1.19,1.21]) {
        previous = mapResolution(density, previous)
        assert.equal(previous, 'plate')
    }
    assert.equal(mapResolution(1.4, previous), 'tiles')
})

test('renderer change guards reject missing or ambiguous stock actions', () => {
    const { transform } = rendererViews({ mobile: true })
    const notices = '/renderer/src/NoticesPage.tsx'
    assert.throws(() => transform('new layout', notices), /通知标题/)
    assert.throws(() => transform('{selected.title}</h1>{selected.title}</h1>', notices), /通知标题/)
    assert.throws(() => transform('updated', '/renderer/src/TracePayload.tsx'), /移动端导出/)
    assert.throws(() => transform('updated', '/renderer/src/plugins/PluginPanel.tsx'), /桌面组件/)
    assert.throws(() => transform('updated', '/src/preload/index.ts'), /预加载/)
})
