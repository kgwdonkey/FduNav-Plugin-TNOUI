import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { copyFile, readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { root, host as desktop, mobileHost, checkMobileHost, vite } from './host.mjs'
const { build } = await vite()
checkMobileHost()

// Keep a single copy of the atlas, media and docs. The two renderers have
// different controls, touch support and styles, and share no live runtime.
async function bundle(host, platform) {
    const mobile = platform === 'mobile'
    await build({
        root,
        base: './',
        define: { 'import.meta.env.TN_MOBILE': JSON.stringify(String(mobile)) },
        configFile: false,
        plugins: [
            {
                // Only adjust the bundled host UI. The public app-frame bridge cannot invoke
                // other owners' widgets. Never alter installed extensions or their frames.
                name: 'theme-host-panel',
                enforce: 'pre',
                transform(source, id) {
                    const file = id.replaceAll('\\', '/')
                    if (file.includes('/src/preload/'))
                        throw new Error('Host preloads cannot run in the plugin frame')
                    if (file.endsWith('/renderer/src/NoticesPage.tsx')) {
                        const heading = '{selected.title}</h1>'
                        if (source.includes(heading))
                            return (
                                "import {NoticeTitle} from './NoticeBody'\n" +
                                source.replace(heading, '<NoticeTitle title={selected.title}/></h1>')
                            )
                        return
                    }
                    if (file.endsWith('/renderer/src/AboutPanel.tsx')) {
                        const action = 'onClick={() => void check()}'
                        if (!source.includes('function AboutPanel()') || !source.includes(action) ||
                            !source.includes('{updates && <button'))
                            throw new Error('Check the bundled host About panel before upgrading FduNav')
                        return source
                            .replace('function AboutPanel()', 'function AboutPanel({openHost})')
                            .replace('{updates && <button', '{(updates || openHost) && <button')
                            .replace(action, 'onClick={updates ? () => void check() : openHost}')
                    }
                    if (!file.endsWith('/renderer/src/plugins/PluginPanel.tsx')) return
                    const openManager =
                        'event => { event.currentTarget.dispatchEvent(new CustomEvent("tn-native-manager", {bubbles:true})) }'
                    const adapted = source
                        .replace(
                            /onClick=\{\(\) => \{\s*openWidget\(manifest\.id, widget\.id\)\s*\}\}/,
                            'onClick={' + openManager + '}'
                        )
                        .replace('>打开{widget.title}', '>在原生窗口管理「{widget.title}」')
                        .replace(
                            /useEffect\(\(\) => \{\s*void loadMarket\(true\)\s*\}, \[\]\)/,
                            `const [marketRequested, requestMarket] = useState(false)
                            useEffect(() => {
                                if (tab !== 'market' || marketRequested) return
                                requestMarket(true)
                                void loadMarket(true)
                            }, [tab, marketRequested])`
                        )
                        .replace(
                            /disabled=\{blocked \|\| !updateApi \|\| (!installedReady [^}]+)\}\s+onClick=\{checkUpdates\}/,
                            `disabled={blocked || $1} title={updateApi ? undefined : '在宿主检查更新'} onClick={updateApi ? checkUpdates : ${openManager}}`
                        )
                        .replace('window.location.reload()', '/* the host reloads on application changes */')
                    if (!adapted.includes('onClick={' + openManager + '}'))
                        throw new Error('Check the bundled host widget action before upgrading FduNav')
                    if (source.includes('window.pluginUpdates') && !adapted.includes('在宿主检查更新'))
                        throw new Error('Check the bundled host update action before upgrading FduNav')
                    return adapted
                }
            }
        ],
        resolve: {
            alias: {
                '../../preload/mobile': resolve(root, 'src/mobileServices.ts'),
                'pdfjs-dist': resolve(host, 'node_modules/pdfjs-dist'),
                '@host': resolve(host, 'src'),
                // Use the theme's explicit-query card in the bundled stock dashboard, too.
                './CampusCardWidget': resolve(root, 'src/Card.tsx'),
                // Preserve the upstream body renderer, including image loading and table scrolling.
                './NoticeBody': resolve(root, 'src/ReadingBody.tsx'),
                react: resolve(host, 'node_modules/react'),
                'react-dom': resolve(host, 'node_modules/react-dom')
            }
        },
        build: {
            target: mobile ? ['chrome110', 'safari16.4'] : 'chrome140',
            cssTarget: mobile ? ['chrome110', 'safari16.4'] : 'chrome140',
            license: { fileName: mobile ? 'THIRD_PARTY_MOBILE.md' : 'THIRD_PARTY.md' },
            emptyOutDir: !mobile,
            copyPublicDir: !mobile,
            cssCodeSplit: false,
            rolldownOptions: {
                input: resolve(root, mobile ? 'src/mobile-entry.ts' : 'src/main.tsx'),
                output: {
                    entryFileNames: 'assets/' + platform + '.js',
                    assetFileNames: (asset) =>
                        asset.names.some((n) => n.endsWith('.css'))
                            ? 'assets/' + platform + '.css'
                            : 'assets/[name]-[hash][extname]'
                }
            },
            chunkSizeWarningLimit: 1800
        }
    })
}
await bundle(desktop, 'desktop')
await bundle(mobileHost, 'mobile')
await copyFile(resolve(root, 'index.html'), resolve(root, 'dist/index.html'))
// Only the new atlas tiles are needed at runtime. Retain the legacy plate in source.
await rm(resolve(root, 'dist/media/detail.jpg'), { force: true })
await mkdir(resolve(root, 'dist/docs'), { recursive: true })
// A fallback under the detail tiles should not require a second
// full-size map decode. Use the same Skia dependency as scripts/atlas.cjs.
const { createCanvas, loadImage } = createRequire(resolve(desktop, 'package.json'))('@napi-rs/canvas')
for (const campus of ['handan', 'jiangwan', 'fenglin', 'zhangjiang']) {
    for (const projection of ['plan', 'air']) {
        const stem = resolve(root, 'dist/atlas', campus + '-' + projection)
        const preview = createCanvas(1152, 1056)
        const ctx = preview.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(await loadImage(stem + '.webp'), 0, 0, preview.width, preview.height)
        await writeFile(stem + '-preview.webp', preview.toBuffer('image/webp', 78))
    }
    const file = campus + '.md'
    await copyFile(resolve(root, 'docs', file), resolve(root, 'dist/docs', file))
}
for (const file of ['plugin.json', 'README.md', 'LICENSE']) {
    await copyFile(resolve(root, file), resolve(root, 'dist', file))
}
await writeFile(
    resolve(root, 'dist', '开屏素材说明.md'),
    (await readFile(resolve(root, '开屏素材说明.md'), 'utf8')).replaceAll('(public/media/', '(media/')
)
