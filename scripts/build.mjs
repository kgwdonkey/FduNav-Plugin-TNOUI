import { resolve } from 'node:path'
import { copyFile, readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { root, host, vite } from './host.mjs'
const { build } = await vite()
await build({
    root,
    base: './',
    configFile: false,
    plugins: [
        {
            // Only adjust the bundled host UI. The public app-frame bridge cannot invoke
            // other owners' widgets. Never alter installed extensions or their frames.
            name: 'theme-host-panel',
            enforce: 'pre',
            transform(source, id) {
                if (id.replaceAll('\\', '/').endsWith('/renderer/src/NoticesPage.tsx')) {
                    const heading = '{selected.title}</h1>'
                    if (source.includes(heading))
                        return (
                            "import {NoticeTitle} from './NoticeBody'\n" +
                            source.replace(heading, '<NoticeTitle title={selected.title}/></h1>')
                        )
                    return
                }
                if (!id.replaceAll('\\', '/').endsWith('/renderer/src/plugins/PluginPanel.tsx')) return
                const adapted = source
                    .replace(
                        'openWidget(manifest.id, widget.id)',
                        'event.currentTarget.dispatchEvent(new CustomEvent("tn-native-widgets", {bubbles:true}))'
                    )
                    .replace(
                        /onClick=\{\(\) => \{\s*event\.currentTarget\.dispatchEvent/,
                        'onClick={event => { event.currentTarget.dispatchEvent'
                    )
                    .replace('>打开{widget.title}', '>在原生窗口管理「{widget.title}」')
                    .replace('window.location.reload()', '/* the host reloads on application changes */')
                if (!adapted.includes('onClick={event => { event.currentTarget.dispatchEvent'))
                    throw new Error('Check the bundled host widget action before upgrading FduNav')
                return adapted
            }
        }
    ],
    resolve: {
        alias: {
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
        target: 'chrome140',
        cssTarget: 'chrome140',
        license: { fileName: 'THIRD_PARTY.md' },
        chunkSizeWarningLimit: 1800
    }
})
// Only the new atlas tiles are needed at runtime. Retain the legacy plate in source.
await rm(resolve(root, 'dist/media/detail.jpg'), { force: true })
await mkdir(resolve(root, 'dist/docs'), { recursive: true })
for (const campus of ['handan', 'jiangwan', 'fenglin', 'zhangjiang']) {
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
