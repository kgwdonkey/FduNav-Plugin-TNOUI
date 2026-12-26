function replaceOnce(source, target, replacement, feature) {
    const changed = source.replace(target, replacement)
    const repeated = typeof target === 'string' ? changed.includes(target) : target.test(changed)
    if (changed === source || repeated) throw Error('宿主源码发生变化，请核对' + feature + '。')
    return changed
}

export function rendererViews({ mobile, legacyDesktop, desktopOnly }) {
    const openManager =
        'onClick={event => event.currentTarget.dispatchEvent(new CustomEvent("tn-native-manager", {bubbles:true}))}'
    return {
        name: 'theme-host-panel',
        enforce: 'pre',
        transform(source, id) {
            const file = id.replaceAll('\\', '/')
            if (file.includes('/src/preload/')) throw Error('插件不能引入宿主预加载脚本。')
            if (file.endsWith('/renderer/src/NoticesPage.tsx')) {
                const body = replaceOnce(source, '{selected.title}</h1>', '<NoticeTitle title={selected.title}/></h1>', '通知标题')
                return "import {NoticeTitle} from './NoticeBody'\n" + body
            }
            if (mobile && file.endsWith('/renderer/src/TracePayload.tsx')) {
                return replaceOnce(source, 'if (!result.ok) throw', 'if (!result.ok && !result.cancelled) throw', '移动端导出')
            }
            if (!desktopOnly && file.endsWith('/renderer/src/AboutPanel.tsx')) {
                let out = replaceOnce(source, 'function AboutPanel()', 'function AboutPanel({openHost})', '关于面板')
                out = replaceOnce(out, '{updates && <button', '{(updates || openHost) && <button', '关于面板更新入口')
                return replaceOnce(out, 'onClick={() => void check()}', legacyDesktop
                    ? 'onClick={openHost}' : 'onClick={updates ? () => void check() : openHost}', '主程序更新')
            }
            if (!file.endsWith('/renderer/src/plugins/PluginPanel.tsx')) return
            let out = replaceOnce(source, /onClick=\{\(\) => \{\s*openWidget\(manifest\.id, widget\.id\)\s*\}\}/,
                openManager, '桌面组件入口')
            out = replaceOnce(out, '>打开{widget.title}', '>在原生窗口管理「{widget.title}」', '桌面组件按钮')
            out = replaceOnce(out, 'window.location.reload()', 'void 0', '切换整窗应用')
            if (!out.includes("if (tab !== 'market' || market || marketRequest.current) return")) {
                out = replaceOnce(out, /useEffect\(\(\) => \{\s*void loadMarket\(true\)\s*\}, \[\]\)/,
                    "useEffect(() => { if (tab === 'market' && !market && !marketRequest.current) void loadMarket(true) }, [tab])",
                    '按需加载市场')
            }
            if (source.includes('onClick={checkUpdates}')) {
                out = replaceOnce(out, /disabled=\{blocked \|\| !updateApi \|\| (!installedReady [^}]+)\}\s+onClick=\{checkUpdates\}/,
                    "disabled={blocked || $1} title='在宿主检查更新' " + openManager, '旧版插件更新')
            }
            if (legacyDesktop) {
                out = replaceOnce(out, 'onClick={() => setShowProxy(true)}', openManager, '宿主代理设置')
                out = replaceOnce(out, 'onClick={() => void refresh()}', openManager, '宿主更新管理')
            }
            return out
        }
    }
}
