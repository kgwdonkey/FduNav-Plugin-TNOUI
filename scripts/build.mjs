import { resolve } from 'node:path'
import { rendererViews } from './renderer.mjs'
import { createRequire } from 'node:module'
import { copyFile, readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { root, host as desktop, mobileHost, checkMobileHost, vite, desktopOnly, supportsV2 } from './host.mjs'
const { build } = await vite()
if (!desktopOnly) checkMobileHost()
const output = resolve(root, desktopOnly ? 'dist-desktop' : 'dist')

// Keep a single copy of the atlas, media and docs. The two renderers have
// different controls, touch support and styles, and share no live runtime.
async function bundle(host, platform) {
    const mobile = platform === 'mobile'
    const legacyDesktop = !mobile && !desktopOnly && supportsV2
    await build({
        root,
        base: './',
        define: {
            'import.meta.env.TN_MOBILE': JSON.stringify(String(mobile)),
            'import.meta.env.TN_LEGACY_DESKTOP': JSON.stringify(String(legacyDesktop))
        },
        configFile: false,
        plugins: [rendererViews({ mobile, legacyDesktop, desktopOnly })],
        resolve: {
            alias: {
                '../../preload/mobile': resolve(root, 'src/mobileServices.ts'),
                'pdfjs-dist': resolve(host, 'node_modules/pdfjs-dist'),
                '@host': resolve(host, 'src'),
                '@theme/connection': resolve(root, desktopOnly ? 'src/desktop.ts' : 'src/connection.ts'),
                // Use the theme's explicit-query card in the bundled stock dashboard, too.
                './CampusCardWidget': resolve(root, 'src/Card.tsx'),
                // Preserve the upstream body renderer, including image loading and table scrolling.
                './NoticeBody': resolve(root, 'src/ReadingBody.tsx'),
                react: resolve(host, 'node_modules/react'),
                'react-dom': resolve(host, 'node_modules/react-dom')
            }
        },
        build: {
            outDir: output,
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
if (!desktopOnly) await bundle(mobileHost, 'mobile')
await copyFile(resolve(root, 'index.html'), resolve(output, 'index.html'))
// Only the new atlas tiles are needed at runtime. Retain the legacy plate in source.
await rm(resolve(output, 'media/detail.jpg'), { force: true })
await mkdir(resolve(output, 'docs'), { recursive: true })
// A fallback under the detail tiles should not require a second
// full-size map decode. Use the same Skia dependency as scripts/atlas.cjs.
const { createCanvas, loadImage } = createRequire(resolve(desktop, 'package.json'))('@napi-rs/canvas')
for (const campus of ['handan', 'jiangwan', 'fenglin', 'zhangjiang']) {
    for (const projection of ['plan', 'air']) {
        const stem = resolve(output, 'atlas', campus + '-' + projection)
        const preview = createCanvas(1152, 1056)
        const ctx = preview.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(await loadImage(stem + '.webp'), 0, 0, preview.width, preview.height)
        await writeFile(stem + '-preview.webp', preview.toBuffer('image/webp', 78))
    }
    const file = campus + '.md'
    await copyFile(resolve(root, 'docs', file), resolve(output, 'docs', file))
}
if (desktopOnly) {
    const {desktopVersion: version} = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
    const { id, name, description, views } = JSON.parse(await readFile(resolve(root, 'plugin.json'), 'utf8'))
    const manifest = { apiVersion: 2, id, name, version, description: description.replace('桌面端和移动端', '桌面端（API 2）'), views }
    await writeFile(resolve(output, 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n')
} else {
    await copyFile(resolve(root, 'plugin.json'), resolve(output, 'plugin.json'))
}
for (const file of ['README.md', 'LICENSE']) {
    await copyFile(resolve(root, file), resolve(output, file))
}
await writeFile(
    resolve(output, '开屏素材说明.md'),
    (await readFile(resolve(root, '开屏素材说明.md'), 'utf8')).replaceAll('(public/media/', '(media/')
)
