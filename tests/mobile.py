"""Run the packaged app in a temporary FduNav-Mobile runtime and a touch browser."""
from contextlib import contextmanager
from datetime import date, timedelta
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
import time
import uuid
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
mobile = Path(os.environ.get("FDUNAV_MOBILE_ROOT", root.parent / "FduNav-Mobile")).resolve()


@contextmanager
def runtime(themed=True, width=390, height=844):
    bundle = mobile / "modules/fdunav/assets/runtime.cjs"
    if not bundle.is_file():
        raise RuntimeError("请先在 FduNav-Mobile 中运行 npm run build")
    with tempfile.TemporaryDirectory(prefix="tnoui-") as folder:
        home = Path(folder)
        directory = str(uuid.uuid4())
        dest = home / "plugins/packages" / directory
        with ZipFile(root / "package.zip") as archive:
            archive.extractall(dest)
        manifest = json.loads((dest / "plugin.json").read_text(encoding="utf8"))
        assert manifest == json.loads((root / "plugin.json").read_text(encoding="utf8"))
        installed = dict(directory=directory, manifest=manifest, enabled=True)
        (home / "plugins/catalog.json").write_text(
            json.dumps(dict(application=manifest["id"] if themed else None, installed=[installed])), encoding="utf8"
        )
        ready = home / "ready"
        config = home / "config.json"
        config.write_text(json.dumps(dict(
            home=folder, ready=str(ready), key=secrets.token_hex(32), platform="android",
            width=width, height=height, version="1.0.0"
        )), encoding="utf8")
        server = subprocess.Popen(["node", str(bundle), str(config)], cwd=mobile)
        try:
            for _ in range(200):
                if ready.is_file() or server.poll() is not None:
                    break
                time.sleep(0.1)
            if not ready.is_file():
                raise RuntimeError("移动端运行时启动失败")
            yield json.loads(ready.read_text(encoding="utf8"))
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()


def prepare(page, info, signed_in=False):
    # Keep the real iframe handshake, SDK, plugin storage, settings and native
    # renderer. Only account and school data are fixtures. No actual sign-in.
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(7000)
    page.clock.set_fixed_time("2026-09-23T07:30:00Z")
    today = date(2026, 9, 23)
    sunday = (today - timedelta(days=today.isoweekday() % 7)).isoformat()
    table = dict(
        kind="undergraduate", startDate=sunday, semesterId="spring",
        semesters=[dict(id="spring", name="春季", startDate=sunday)],
        courses=[dict(id="math", name="数学分析", room="H6301", teachers=["示例教师"],
                      weeks=[1], weekday=3, startUnit=1, endUnit=2)],
        updatedAt=today.isoformat()
    )
    account = dict(username="demo" if signed_in else None,
                   status="signed-in" if signed_in else "signed-out", lastLogin=None, message="")
    notice = dict(title="关于本学期教学安排和课程调整的通知", url="https://example.invalid/demo",
                  sourceName="教务处", sourceId="test", published=today.isoformat(), read=False)
    content = notice["title"] + "\n一、教学安排\n" + "请同学们查看课表，提前确认上课时间和地点。\n" * 16
    mocks = {
        "account:state": account,
        "account:login": account,
        "account:logout": account,
        "preferences:get-messages": dict(identity="student", gender="other", department="数学科学学院",
                                         educationLevel="undergraduate", grade=2025, major="数学", campus="邯郸校区"),
        "calendar:list": [], "todos:list": [],
        "notices:list": dict(items=[notice], sources=[], updatedAt=None),
        "notices:mark-read": None, "notices:get": notice,
        "notices:summary-queue": [dict(**notice, id="one", status="queued")],
        "notices:detail": dict(content=content, imageCount=0, attachments=[], requiresLogin=False,
                                body=[dict(type="element", tag="pre", children=[dict(type="text", text=content)])]),
        "timetable:cached": table, "timetable:get": table,
    }

    def invoke(route):
        channel = route.request.post_data_json["channel"]
        if channel == "account:login":
            account.update(username="demo", status="signed-in")
        elif channel == "account:logout":
            account.update(username=None, status="signed-out")
        if channel in mocks:
            route.fulfill(json=dict(result=dict(ok=True, data=mocks[channel]), bases={}))
        else:
            route.continue_()

    origin = info["origin"]
    page.route(origin + "/invoke", invoke)
    return origin + "/#" + info["renderer"], errors


def check(page, info):
    url, errors = prepare(page, info)
    page.goto(url, wait_until="domcontentloaded")
    app = page.frame_locator("iframe").first
    find = app.locator

    def capture(name):
        if os.environ.get("FDU_MOBILE_CAPTURE"):
            find(".tn-app").evaluate('''async el => {
                const animations = el.getAnimations({subtree: true})
                await Promise.allSettled(animations.filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished))
                await document.fonts.ready
            }''')
            page.screenshot(path=root / f"artifacts/mobile/{name}.png", scale="css")

    def tap(selector):
        find(selector).first.tap()

    def tab(name):
        tap(f'.tn-tabs [data-route="{name}"]')
        expect(find(f'.tn-tabs [data-route="{name}"]')).to_have_attribute("aria-current", "page")

    def hit_test(selector):
        for button in find(selector).all():
            assert button.evaluate("""el => {
                const r = el.getBoundingClientRect()
                return el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2))
            }"""), (page.viewport_size, button.get_attribute("aria-label"))

    def size(w, h):
        page.set_viewport_size(dict(width=w, height=h))
        expect(find("html")).to_have_css("width", f"{w}px")
        page.wait_for_timeout(120)  # let the viewport and ResizeObserver settle
        assert find("html").evaluate("e => e.scrollWidth <= e.clientWidth + 1")
        assert find(".tn-app").evaluate("e => e.clientHeight <= innerHeight")

    expect(find(".tn-mobile .tn-app")).to_be_attached()
    if find(".tn-launch").count():
        tap('[aria-label="跳过开屏"]')
    expect(find(".tn-launch")).to_have_count(0)
    expect(find(".tn-tabs")).to_have_count(0)
    expect(find(".tn-fit")).to_have_count(0)
    expect(find(".tn-survey")).to_have_count(0)
    tap("#tab-plugins")
    tap(".tn-identity")
    expect(find("#tab-account")).to_have_attribute("aria-selected", "true")
    print("PASS signed-out account control returns from manager to the login form")
    find("#account-username").fill("demo")
    size(320, 310)
    find("#account-password").fill("local-fixture")
    tap(".account-form button[type=submit]")
    expect(find(".tn-tabs")).to_be_attached()
    size(390, 844)
    tab("campus")
    expect(find(".tn-map-next")).to_contain_text("数学分析")
    tap(".tn-more")
    find(".tn-more").press("Escape")
    expect(find(".tn-more")).to_have_attribute("aria-expanded", "false")
    expect(find(".tn-map-next")).to_be_visible()
    tap(".tn-more")
    tap(".tn-map-strip [data-site='jiangwan']")
    expect(find(".tn-more")).to_have_attribute("aria-expanded", "false")
    expect(find(".tn-geography")).to_have_attribute("data-map", "jiangwan")
    tap(".tn-more")
    tab("campus")
    expect(find(".tn-more")).to_have_attribute("aria-expanded", "false")
    expect(find(".tn-map-next")).to_be_visible()
    tap(".tn-map-strip [data-site='handan']")
    print("PASS dismiss map tools on Escape, campus change and map re-entry, restoring the next class")
    expect(find(".tn-survey canvas:not(.tn-plate)[data-ready]").first).to_be_attached()
    expect(find(".tn-survey canvas:not([data-ready])")).to_have_count(0)
    assert find(".tn-survey").evaluate("""el => {
        const plate = el.querySelector('.tn-plate')
        return plate.width === 1152 && el.querySelectorAll('canvas').length <= 7
    }""")
    capture("map")
    tap(".tn-map-next")
    expect(find(".tn-place")).to_be_visible()
    tap(".tn-dismiss")
    print("PASS mobile package, SDK handshake, login form, timetable and classroom focus")

    cdp = page.context.new_cdp_session(page)

    def touch(kind, *points):
        cdp.send("Input.dispatchTouchEvent", dict(
            type="touch" + kind,
            touchPoints=[dict(x=x, y=y, id=i + 1) for i, (x, y) in enumerate(points)]
        ))
        page.wait_for_timeout(60)

    world = find(".tn-geography")
    # Exercise an older WebView's image fallback and a fresh bitmap after switching back.
    world.evaluate("() => {window.savedBitmap = window.createImageBitmap; window.createImageBitmap = undefined}")
    tap(".tn-map-strip [data-site='zhangjiang']")
    expect(find(".tn-survey img:not(.tn-plate)").first).to_be_attached()
    find(".tn-survey").evaluate("el => Promise.all([...el.querySelectorAll('img')].map(i => i.decode()))")
    world.evaluate("() => {window.createImageBitmap = window.savedBitmap; delete window.savedBitmap}")
    tap(".tn-map-strip .tn-sites-row button:nth-child(2)")
    expect(world).to_have_attribute("data-map", "jiangwan")
    tap(".tn-air-switch")
    expect(world).to_have_attribute("data-projection", "air")
    expect(find(".tn-survey canvas:not(.tn-plate)[data-ready]").first).to_be_attached()
    print("PASS delayed map loading, bitmap tiles and image fallback")

    def projection():
        # Inspect the actual map layers, not just the camera's declared zoom.
        state = world.evaluate("""el => {
            const scale = selector => new DOMMatrix(getComputedStyle(el.querySelector(selector)).transform).a
            const labels = Array.from(el.querySelectorAll('.tn-pin,.tn-road-name'), pin => {
                const {x, y, width, height} = pin.getBoundingClientRect()
                return [pin.getAttribute('aria-label'), x, y, width, height]
            })
            return {zoom: Number(el.dataset.zoom), center: el.dataset.center,
                    map: scale('.tn-survey'), roads: scale('.tn-streets'),
                    world: scale('.tn-world'), labels}
        }""")
        assert state["world"] == 1 and state["labels"]
        assert state["map"] == state["roads"]
        return state

    def check_zoom(start, ratio):
        state = projection()
        assert abs(state["zoom"] / start["zoom"] - ratio) < 0.01
        assert abs(state["map"] / start["map"] - ratio) < 0.01
        return state

    # An increment too small to require a new collision pass must still
    # move the map, roads and labels on screen, in both directions.
    before = projection()
    touch("Start", (145, 360), (245, 360))
    touch("Move", (141, 360), (249, 360))
    subtle = check_zoom(before, 1.08)
    assert [item[0] for item in subtle["labels"]] == [item[0] for item in before["labels"]]
    assert subtle["labels"] != before["labels"]
    touch("End")
    assert projection() == subtle, "Small pinch snapped on release"
    touch("Start", (141, 360), (249, 360))
    touch("Move", (145, 360), (245, 360))
    restored = check_zoom(before, 1)
    touch("End")
    assert projection() == restored, "Small reverse pinch snapped on release"

    before = projection()
    touch("Start", (155, 360), (235, 360))
    touch("Move", (135, 360), (255, 360))
    check_zoom(before, 1.5)
    touch("Move", (115, 360), (275, 360))
    held = check_zoom(before, 2)
    touch("End")
    assert projection() == held, "Map or labels jumped on zoom-in release"

    touch("Start", (115, 360), (275, 360))
    touch("Move", (135, 360), (255, 360))
    check_zoom(held, 0.75)
    touch("Move", (155, 360), (235, 360))
    smaller = check_zoom(held, 0.5)
    touch("End")
    assert projection() == smaller, "Map or labels jumped on zoom-out release"

    touch("Start", (155, 360), (235, 360))
    touch("Move", (135, 360), (255, 360))
    held = check_zoom(smaller, 1.5)
    touch("Cancel")
    assert projection() == held, "Map changed on touch cancellation"
    # CDP lifts all fingers on touchEnd. Release only the captured primary
    # pointer here, then keep the real second contact moving via CDP.
    world.evaluate("""el => el.addEventListener('pointerdown', e => {
        el.dataset.firstPointer = e.pointerId
    }, {capture: true, once: true})""")
    touch("Start", (145, 360), (245, 360))
    touch("Move", (135, 360), (255, 360))
    held = projection()
    world.evaluate("""el => el.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, pointerType: 'touch', isPrimary: true,
        pointerId: Number(el.dataset.firstPointer), clientX: 135, clientY: 360
    }))""")
    assert projection() == held
    touch("Move", (135, 360), (235, 330))
    after = projection()
    assert after["center"] != held["center"] and after["zoom"] == held["zoom"]
    touch("End")
    assert projection() == after
    print("PASS live pinch, release, cancellation and continuing with one finger")
    center = world.get_attribute("data-center")
    touch("Start", (140, 431))
    touch("Move", (120, 361))
    touch("Cancel")
    assert center != world.get_attribute("data-center")
    expect(find(".tn-place")).to_have_count(0)
    tap(".tn-more")
    tap(".tn-scale")
    tap(".tn-more")
    tap(".tn-bus-tool")
    expect(find(".tn-shuttle")).to_be_visible()
    capture("shuttle")
    for direction, state in [(-1, "true"), (1, "false"), (1, None)]:
        box = find(".tn-place .tn-heading").bounding_box()
        y = box["y"] + 20
        touch("Start", (50, y))
        touch("Move", (48, y + direction * 68))
        touch("End")
        if state:
            expect(find(".tn-place")).to_have_attribute("data-full", state)
        else:
            expect(find(".tn-place")).to_have_count(0)
    tap(".tn-more")
    tap(".tn-map-toggle")
    for w, h in [(320, 568), (568, 320), (390, 844), (844, 390)]:
        size(w, h)
        expect(find(".tn-world.city .tn-pin")).to_have_count(4)
        for pin in find(".tn-world.city .tn-pin").all():
            expect(pin).to_be_in_viewport(ratio=0.999)
        hit_test(".tn-world.city .tn-pin")
        expect(find(".tn-map-strip .tn-key")).to_be_in_viewport(ratio=0.999)
        capture(f"city-{w}")
    tap(".tn-map-strip button")
    print("PASS campus switch, tilt, pinch, pan, cancel, shuttle and sheet gestures")

    # Rotate the same WebView without relaunching. Include a smaller tablet,
    # two iPad sizes and a narrow split view crossing both layout breakpoints.
    tablets = [(600, 960), (960, 600), (834, 1194), (1194, 834),
               (1024, 1366), (1366, 1024), (507, 1024), (834, 1194)]
    size(*tablets[0])
    tap(".tn-more")
    position = world.get_attribute("data-center")
    zoom = world.get_attribute("data-zoom")
    for w, h in tablets[1:]:
        size(w, h)
        expect(find(".tn-more")).to_have_attribute("aria-expanded", "true")
        expect(world).to_have_attribute("data-center", position)
        expect(world).to_have_attribute("data-zoom", zoom)
        hit_test(".tn-map-strip button, .tn-tools button, .tn-tabs button")
    tap(".tn-more")
    # A rotation can interrupt a two-finger gesture before pointerup.
    before = projection()
    touch("Start", (370, 510), (450, 510))
    touch("Move", (340, 510), (480, 510))
    held = check_zoom(before, 1.75)
    size(1194, 834)
    touch("Cancel")
    assert projection()["zoom"] == held["zoom"]
    center = world.get_attribute("data-center")
    touch("Start", (620, 450))
    touch("Move", (555, 390))
    touch("End")
    assert center != world.get_attribute("data-center")
    expect(find(".tn-place")).to_have_count(0)

    tap('[aria-label="检索地点"]')
    find(".tn-lookup input").fill("光华楼")
    size(834, 1194)
    expect(find(".tn-lookup input")).to_have_value("光华楼")
    size(320, 300)
    expect(find(".tn-results button").first).to_be_in_viewport(ratio=0.95)
    tap(".tn-results button")
    size(320, 568)
    expect(find(".tn-place .tn-heading")).to_contain_text("光华楼")
    sheet = find(".tn-place")
    pin = find('.tn-pin[aria-pressed="true"]')
    for w, h in [(844, 390), (390, 844), *tablets]:
        size(w, h)
        expect(sheet).to_have_attribute("data-full", "false")
        expect(pin).to_be_in_viewport(ratio=0.99)
        docked = w >= 760 or (w >= 568 and h <= 500)
        box, label = sheet.bounding_box(), pin.bounding_box()
        if docked:
            assert box["width"] < w / 2 and label["x"] > box["x"] + box["width"]
        else:
            assert box["width"] == w and label["y"] + label["height"] < box["y"]
        hit_test(".tn-place .tn-dismiss, .tn-place .tn-fit, .tn-tabs button")
        capture(f"rotate-{w}x{h}")
    tap(".tn-fit")
    size(1194, 834)
    expect(sheet).to_have_attribute("data-full", "true")
    expect(sheet).to_contain_text("光华楼")
    tap(".tn-fit")
    expect(pin).to_be_in_viewport(ratio=0.99)
    tap(".tn-dismiss")
    tab("week")
    size(507, 1024)
    day = find('.tn-daypicker button:nth-child(5)')
    day.tap()
    for w, h in [(834, 1194), (1194, 834), (507, 1024)]:
        size(w, h)
        if w == 507:
            expect(day).to_have_attribute("aria-pressed", "true")
        else:
            expect(find(".tn-timetable")).to_contain_text("数学分析")
        hit_test(".tn-dismiss, .tn-tabs button")
        capture(f"week-{w}x{h}")
    tab("campus")
    print("PASS tablet orientation, split view, interrupted pinch, search, selected place and timetable")
    tap(".tn-layer-tool")
    tap(".tn-filter-tabs button:last-child")
    find(".tn-filter-head input").fill("光华楼")
    size(360, 320)
    label = find(".tn-filter-place").first
    expect(label).to_be_in_viewport(ratio=0.95)
    checked = label.get_attribute("aria-checked")
    label.tap()
    expect(label).not_to_have_attribute("aria-checked", checked)
    tap(".tn-dismiss")
    print("PASS search results with keyboard, rotation, place sheet and map layers")

    for w, h in [(320, 568), (360, 640), (390, 844), (430, 932), (568, 320), (844, 390),
                 (768, 1024), (1024, 768)]:
        size(w, h)
        for name in ["dashboard", "week", "notices", "apps", "campus"]:
            tab(name)
            if name == "campus":
                expect(find(".tn-tools")).to_be_in_viewport(ratio=0.99)
                tap(".tn-more")
                expect(find(".tn-more")).to_have_attribute("aria-expanded", "true")
                hit_test(".tn-map-strip button, .tn-tools button, .tn-tabs button")
                capture(f"tools-{w}")
                tap(".tn-more")
            else:
                expect(find(".tn-dismiss")).to_be_in_viewport(ratio=0.99)
                assert find(".tn-floating").evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    size(320, 568)
    tap(".summary-queue-anchor button")
    expect(find(".summary-queue-panel")).to_be_in_viewport(ratio=0.99)
    tap(".summary-queue-backdrop")
    tap(".summary-queue-anchor button")
    tap(".summary-queue-card-open")
    expect(find(".notice-body")).to_be_visible()
    tap(".notice-detail-bar button")
    expect(find(".notice-open")).to_be_visible()
    tab("notices")
    tap(".notice-open")
    expect(find(".notice-body")).to_be_visible()
    capture("notice")
    reader = find(".notice-detail-scroll")
    assert reader.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    assert reader.evaluate("el => el.scrollHeight > el.clientHeight")
    swipe_start = reader.bounding_box()
    y = swipe_start["y"] + swipe_start["height"] - 22
    touch("Start", (150, y))
    touch("Move", (150, y - 90))
    touch("End")
    assert reader.evaluate("el => el.scrollTop > 0")
    tap(".notice-detail-bar button")
    expect(find(".notice-open")).to_be_visible()
    print("PASS summary queue and scrollable notice reading")
    for title in ["日报", "聊天", "邮箱", "日历", "待办", "本周计划", "仪表盘组件", "校区与楼宇", "校园卡"]:
        tab("apps")
        app.get_by_text(title, exact=True).and_(find(".tn-launchers button span")).first.tap()
        expect(find(".route-apps")).to_have_count(0)
        expect(find(".tn-work .tn-content")).to_be_visible()
        if title == "仪表盘组件":
            first_widget = find(".dashboard-grid > section").first
            expect(first_widget).to_have_attribute("aria-label", "今日安排")
            tap('[aria-label="编辑小组件"]')
            tap('[aria-label="下移今日安排"]')
            tap('[aria-label="完成编辑"]')
            expect(first_widget).to_have_attribute("aria-label", "待办事项")
            # Check persisted plugin storage, not just React's in-memory order.
            page.wait_for_timeout(400)
            # Reload the plugin frame only. Keep the host's event queue connected.
            with page.expect_event("framenavigated", predicate=lambda frame: frame.parent_frame is not None):
                find("html").evaluate("() => location.reload()")
            expect(first_widget).to_have_attribute("aria-label", "待办事项")
            print("PASS mobile dashboard order survives reload")
    tap('.tn-mobile-actions [aria-label="设置"]')
    expect(find("#launch-at-login, #close-action")).to_have_count(0)
    for name in ["daily", "notifications", "messages", "sources", "llm", "research", "mail", "plugins", "about", "account"]:
        tap("#tab-" + name)
        expect(find("#tno-setting")).to_have_attribute("aria-labelledby", "tab-" + name)
    tap(".tn-host-manager")
    page.get_by_text("返回整窗界面", exact=True).tap()
    expect(find("#tab-account")).to_be_visible()
    tap("#tab-account")
    tap(".account-actions button:last-child")
    expect(find("#account-username")).to_be_visible()
    expect(find(".tn-tabs, .tn-map-next, .tn-place")).to_have_count(0)
    expect(find(".tn-recovery")).to_have_count(0)
    assert not errors, errors
    print("PASS eight screen sizes, navigation, expanded tools, app directory, settings, host manager and logout")


def check_export(page):
    source = subprocess.check_output([
        "node", "--disable-warning=ExperimentalWarning", "-e",
        "process.stdout.write(require('node:module').stripTypeScriptTypes(require('node:fs').readFileSync(process.argv[1],'utf8')))",
        str(root / "src/mobileExport.ts")
    ], encoding="utf8")
    page.set_content("<!doctype html><meta charset='utf-8'><body></body>")
    page.add_script_tag(type="module", content=source + "\nwindow.exportJson = exportJson")
    page.wait_for_function("typeof window.exportJson === 'function'")
    page.evaluate("""() => {
        window.write = () => exportJson({filename:'fixture.json', value:{demo:true}})
        Object.defineProperty(navigator,'canShare',{value:()=>window.sharing})
        Object.defineProperty(navigator,'share',{value:async () => {
            if (window.cancel) throw new DOMException('cancel','AbortError')
        }})
        document.execCommand = op => op === 'copy' && window.copyOk
    }""")
    assert page.evaluate("sharing=true;write()") == {"ok": True, "data": "shared"}
    assert page.evaluate("cancel=true;write()") == {"ok": False, "cancelled": True, "data": "cancelled"}
    for copied, status in [(True, 'copied'), (False, 'manual'), (None, 'cancelled')]:
        page.evaluate("""ok => {
            window.copyOk=ok;window.sharing=false;window.result=null
            void write().then(value=>window.result=value)
        }""", copied)
        dialog = page.locator(".tn-export")
        expect(dialog).to_be_visible()
        field = dialog.locator("textarea")
        field.evaluate("node=>window.lastField=node")
        if copied is not None:
            dialog.get_by_text("复制 JSON").click()
            expect(dialog.get_by_text("已复制" if copied else "请长按复制")).to_be_visible()
        assert page.evaluate("window.result") is None
        dialog.get_by_text("关闭").click()
        expect(dialog).to_have_count(0)
        result = page.evaluate("window.result")
        assert result["data"] == status and result["ok"] == (status == "copied"), result
        assert page.evaluate("window.lastField.value") == ""
    print("PASS export waits for completion, handles cancellation, manual copy and clears sensitive text")


if __name__ == "__main__":
    with runtime() as info, sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        try:
            page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True,
                                    is_mobile=True, device_scale_factor=2, locale="zh-CN", timezone_id="UTC")
            check(page, info)
            check_export(browser.new_page())
        finally:
            browser.close()
