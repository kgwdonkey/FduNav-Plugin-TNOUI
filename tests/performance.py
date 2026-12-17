"""Compare a fresh Mobile session with and without TNOUI, using only mock school data."""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
from time import perf_counter

from playwright.sync_api import expect, sync_playwright
from mobile import prepare, runtime

VIEWPORTS = {"phone": (390, 844), "tablet": (834, 1194), "tablet-landscape": (1194, 834)}


def sample(session, system):
    metrics = {entry["name"]: entry["value"] for entry in session.send("Performance.getMetrics")["metrics"]}
    # Sum PSS, not RSS, across this isolated browser's renderers to avoid double-counting shared pages.
    processes = system.send("SystemInfo.getProcessInfo")["processInfo"]
    renderers = [p for p in processes if p["type"] == "renderer"]
    pss = gpu = 0
    try:
        for p in processes:
            if p["type"] not in ("renderer", "GPU"):
                continue
            for line in Path(f'/proc/{p["id"]}/smaps_rollup').read_text().splitlines():
                if line.startswith('Pss:'):
                    if p["type"] == "renderer":
                        pss += int(line.split()[1])
                    else:
                        gpu += int(line.split()[1])
    except OSError:
        pss = gpu = 0
    return dict(time=perf_counter(), cpu=sum(p["cpuTime"] for p in renderers),
                task=metrics["TaskDuration"], script=metrics["ScriptDuration"],
                heapMiB=round(metrics["JSHeapUsedSize"] / 2**20, 1),
                rendererPssMiB=round(pss / 1024, 1) or None, gpuPssMiB=round(gpu / 1024, 1) or None,
                nodes=metrics["Nodes"])


def interval(start, end):
    seconds = end["time"] - start["time"]
    return dict(seconds=round(seconds, 2), rendererCpuPct=round(100 * (end["cpu"] - start["cpu"]) / seconds, 2),
                taskMsPerSecond=round(1000 * (end["task"] - start["task"]) / seconds, 1),
                scriptMsPerSecond=round(1000 * (end["script"] - start["script"]) / seconds, 1),
                **{k: end[k] for k in ["heapMiB", "rendererPssMiB", "gpuPssMiB", "nodes"]})


def wait_for_map(find):
    expect(find(".tn-survey canvas:not([data-ready])")).to_have_count(0)
    find(".tn-survey").evaluate("""el => Promise.all([...el.querySelectorAll('img')].map(i=>i.decode()))""")


def run(playwright, themed, args):
    width, height = VIEWPORTS[args.viewport]
    with runtime(themed=themed, width=width, height=height) as info:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
        try:
            page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True, is_mobile=True,
                                    device_scale_factor=2, locale="zh-CN", timezone_id="UTC")
            url, errors = prepare(page, info, signed_in=True)
            session = page.context.new_cdp_session(page)
            system = browser.new_browser_cdp_session()
            session.send("Performance.enable")
            session.send("Emulation.setCPUThrottlingRate", dict(rate=args.slowdown))
            if themed and not args.splash:
                page.add_init_script("if (window !== top) sessionStorage.setItem('tn-launch-130','shown')")
            # Record readiness in the document, avoiding the host driver's polling delay.
            target = "window !== top" if themed else "window === top"
            page.add_init_script("if (" + target + """) {
                function ready(){
                    const stock=window===top && document.querySelector('.dashboard-page')
                    const map=document.querySelector('.tn-map-next') && !document.querySelector('.tn-launch') &&
                        document.querySelector('.tn-plate') && !document.querySelector('.tn-survey canvas:not([data-ready])') &&
                        [...document.querySelectorAll('.tn-survey img')].every(i=>i.complete && i.naturalWidth>0)
                    if (stock || map) {
                        requestAnimationFrame(()=>{window.readyTime=performance.timeOrigin+performance.now()})
                    } else if(performance.now()<15000) requestAnimationFrame(ready)
                }
                requestAnimationFrame(ready)
            }""")
            page.goto(url, wait_until="domcontentloaded")
            view = page.frame_locator("iframe").first if themed else page
            find = view.locator
            if themed:
                expect(find(".tn-map-next")).to_be_visible()
                expect(find(".tn-launch")).to_have_count(0, timeout=12000)
                wait_for_map(find)
            else:
                expect(find(".dashboard-page")).to_be_visible()
            anchor = find(".tn-app" if themed else ".dashboard-page").first
            ready = anchor.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(window.readyTime))))")
            result = dict(theme=themed, viewport=args.viewport, browser=browser.version,
                          slowdown=args.slowdown, splash=themed and args.splash,
                          readyMs=round(ready - page.evaluate("performance.timeOrigin")))
            page.wait_for_timeout(900)
            result["startup"] = anchor.evaluate("""() => {
                const tiles=[...document.querySelectorAll('.tn-survey img,.tn-survey canvas')]
                const mib=n=>Math.round(n/1048576*100)/100
                return {mapImages:tiles.length,
                    mapRgbaMiB:mib(tiles.reduce((s,i)=>s+(i.naturalWidth||i.width)*(i.naturalHeight||i.height)*4,0))}
            }""")
            session.send("HeapProfiler.collectGarbage")
            before = sample(session, system)
            page.wait_for_timeout(args.idle * 1000)
            result["idle"] = interval(before, sample(session, system))
            if themed:
                world = find(".tn-geography")

                def touch(kind, *points):
                    session.send("Input.dispatchTouchEvent", dict(type="touch" + kind, touchPoints=[
                        dict(x=x, y=y, id=i+1) for i, (x, y) in enumerate(points)]))

                cx, cy = width / 2, height / 2
                for mode in ["pan", "pinch"]:
                    # Use real CDP input events. rAF intervals describe scheduling, not device/GPU FPS.
                    attr = "data-center" if mode == "pan" else "data-zoom"
                    previous = world.get_attribute(attr)
                    before = sample(session, system)
                    anchor.evaluate("""() => {
                        window.samples = []
                        let last
                        function tick(t){if(last) samples.push(t-last); last=t; window.tickId=requestAnimationFrame(tick)}
                        window.tickId=requestAnimationFrame(tick)
                    }""")
                    for i in range(91):
                        angle = i * math.pi / 45
                        if mode == "pan":
                            points = [(cx - 3 + 110 * math.sin(angle), cy - 12 + 165 * math.cos(angle))]
                        else:
                            distance = 62 - 28 * math.cos(angle)
                            points = [(cx - distance, cy - 22), (cx + distance, cy - 22)]
                        touch("Move" if i else "Start", *points)
                        if i == 45:
                            assert world.get_attribute(attr) != previous, f"{mode} did not move map"
                    touch("End")
                    values = sorted(anchor.evaluate("() => {cancelAnimationFrame(tickId);return samples}"))
                    result[mode] = dict(**interval(before, sample(session, system)), frames=len(values),
                                        medianMs=round(values[len(values)//2], 1),
                                        p95Ms=round(values[int(len(values)*.95)], 1),
                                        over50Ms=sum(t > 50.5 for t in values))
                    page.wait_for_timeout(400)
                for turn in range(2):
                    for site in ["jiangwan", "fenglin", "zhangjiang", "handan"]:
                        find(f'.tn-map-strip button[data-site="{site}"]').tap()
                        expect(world).to_have_attribute("data-map", site)
                        wait_for_map(find)
                    for tab in ["week", "notices", "apps", "dashboard", "campus"]:
                        find(f'.tn-tabs [data-route="{tab}"]').tap()
                        page.wait_for_timeout(160)
                    page.wait_for_timeout(800)
                    session.send("HeapProfiler.collectGarbage")
                    snap = sample(session, system)
                    result[f"afterCycle{turn+1}"] = {k: snap[k] for k in ["heapMiB", "rendererPssMiB", "gpuPssMiB", "nodes"]}
                if args.pressure:
                    session.send("Memory.simulatePressureNotification", dict(level="critical"))
                    page.wait_for_timeout(1200)
                    result["afterPressureMiB"] = sample(session, system)["rendererPssMiB"]
            assert not errors, errors
            return result
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--viewport", choices=VIEWPORTS, default="phone")
    parser.add_argument("--idle", default=16, type=int, help="seconds of inactivity (default includes clock tick)")
    parser.add_argument("--slowdown", default=1, type=float, help="Chromium CPU slowdown multiplier")
    parser.add_argument("--splash", action="store_true", help="include intentional splash duration")
    parser.add_argument("--pressure", action="store_true", help="simulate a Chromium low-memory notification")
    parser.add_argument("--mode", choices=["both", "stock", "theme"], default="both")
    parser.add_argument("--runs", type=int, default=1)
    args = parser.parse_args()
    with sync_playwright() as driver:
        for _ in range(args.runs):
            for themed in [False, True]:
                if args.mode in ("both", "theme" if themed else "stock"):
                    print(json.dumps(run(driver, themed, args)), flush=True)
