const assert = require('node:assert/strict')
const failures = []

function check(log, name, value) {
    log(value ? 'PASS' : 'FAIL', name)
    if (!value) failures.push(name)
}

exports.beforeLogin = async ({ click, nav, view, log }) => {
    await click('#tab-plugins')
    await nav('设置')
    check(log, 'settings returns to the required account step', await view("!!document.querySelector('#account-username')"))
    await click('#tab-account')
    await click('#tab-plugins')
    await view("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))")
    check(log, 'Esc from the manager goes back to required setup', await view("!!document.querySelector('#account-username')"))
    if (!await view("!!document.querySelector('#account-username')")) await click('#tab-account')
}

exports.exercise = async ({ click, view, log, nav, go, show, wait, delay, movePanel, rect, js, mocksByChannel, resize }) => {
    const escape = () => view("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))")
    await resize(1440, 900)
    await show('.summary-queue-anchor')
    await nav('设置')
    await show('.settings-panel.slot-panel')
    await click('.extension-hint button')
    await show('.general-panel')
    await wait(() => js("!document.querySelector('.plugin-settings-layer')"), 'unmounted extension')
    check(log, 'switching to stock settings restores summary queue and normal controls',
        await view("!!document.querySelector('.summary-queue-anchor') && !document.querySelector('.tn-app.with-slot')"))
    await click('#tab-notifications')
    await click('#tab-general')
    await show('.settings-panel.slot-panel')
    check(log, 're-entering the category restores its extension',
        await view("!!document.querySelector('.tn-app.with-slot .frame-slot')&&!document.querySelector('.summary-queue-anchor')"))
    await click('#tab-plugins')
    await click('.plugins-install button')
    await show('.plugins-install-menu')
    await escape()
    await delay(320)
    check(log, 'Esc closes only the installation menu', await view("!!document.querySelector('.tn-manager')&&!document.querySelector('.plugins-install-menu')"))
    await click('.plugins-install button')
    await click('.plugins-install-menu button:last-child')
    await show('.plugins-install-dialog')
    await escape()
    await delay(320)
    check(log, 'Esc closes only the URL dialog',
        await view("!!document.querySelector('.tn-manager')&&!document.querySelector('.plugins-install-dialog')"))
    await nav('校园地图首页')
    let afterDrag
    await movePanel(100, 46, false, async () => {
        assert.ok(await view("!!document.querySelector('[data-dragging]')"))
        afterDrag = await rect()
        await view("window.dispatchEvent(new Event('blur'))")
        check(log, 'losing focus ends a captured title drag', await view("!document.querySelector('[data-dragging]')"))
    })
    const released = await rect()
    check(log, 'late movement does not move an unfocused panel', released.left === afterDrag.left && released.top === afterDrag.top)

    await view("document.querySelector('[aria-label=检索地点]').focus()")
    await nav('检索地点')
    await show('.tn-lookup input')
    await escape()
    await delay(240)
    check(log, 'search dismissal returns focus to its control', await view("document.activeElement.getAttribute('aria-label')==='检索地点'"))
    await nav('地图图层')
    await click('.tn-filter-tabs button:last-child')
    await view(`{const input=document.querySelector('.tn-filter-head input');input.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'光华楼');
        input.dispatchEvent(new Event('input',{bubbles:true}))}`)
    await escape()
    await delay(230)
    check(log, 'Esc in the layer filter leaves the panel open', await view("!!document.querySelector('.tn-filter-window')"))
    if (await view("!!document.querySelector('.tn-filter-window')")) {
        check(log, 'filter value survives leaving the input',
            await view("document.querySelector('.tn-filter-head input').value==='光华楼'&&!document.activeElement.matches('input')"))
        await escape()
        await delay(250)
        check(log, 'second Esc closes layers and restores focus',
            await view("!document.querySelector('.tn-filter-window')&&document.activeElement.matches('.tn-layer-tool')"))
    }

    await nav('校园地图首页')
    await click('.tn-progress')
    const heading = () => view("document.querySelector('.tn-taskdetail h3').textContent")
    const title = await heading()
    const lateSave = mocksByChannel.get('todos:save')
    mocksByChannel.set('todos:save', async input => {
        const saved = lateSave(input)
        await delay(400)
        return saved
    })
    await click('.tn-taskdetail button')
    await delay(530)
    check(log, 'event before save reply does not move selection to another task', (await heading()) === title)
    check(log, 'task detail is refreshed to the restore action',
        await view("document.querySelector('.tn-taskdetail button').textContent.includes('恢复待办')"))
    mocksByChannel.set('todos:save', lateSave)

    let release
    mocksByChannel.set('notices:get', () => new Promise(resolve => {
        release = () => resolve(mocksByChannel.get('notices:list')().items[0])
    }))
    await click('.summary-queue-anchor button')
    await click('.summary-queue-card-open')
    await wait(() => release, 'pending notice')
    await view("document.querySelector('[data-route=calendar]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
    await go('calendar')
    await show('.route-calendar')
    release()
    await delay(380)
    check(log, 'late summary response respects navigation to calendar', await view("!!document.querySelector('.route-calendar')"))
    release = undefined
    await click('.summary-queue-anchor button')
    await click('.summary-queue-card-open')
    await wait(() => release, 'pending notice on Escape')
    await escape()
    await wait(() => view("!document.querySelector('.summary-queue-panel')"), 'closed queue')
    release()
    await delay(300)
    check(log, 'dismissing a pending summary ignores its late reply', await view("!!document.querySelector('.route-calendar')"))
    mocksByChannel.set('notices:get', () => mocksByChannel.get('notices:list')().items[0])
    await click('.summary-queue-anchor button')
    await click('.summary-queue-card-open')
    await show('.notice-body')
    check(log, 'a current summary still opens the selected notice', await view("!!document.querySelector('.route-notices')"))
    assert.deepEqual(failures, [])
    log('PASS all interaction sequences')
}
