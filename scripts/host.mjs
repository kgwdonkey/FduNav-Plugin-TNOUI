import {existsSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {spawnSync} from 'node:child_process'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const host = resolve(process.env.FDUNAV_ROOT || join(root, '../FduNav-Desktop'))
export const mobileHost = resolve(process.env.FDUNAV_MOBILE_ROOT || join(root, '../FduNav-Mobile'))
if (!existsSync(join(host, 'src/renderer/src/useAppSetup.ts'))) {
    throw Error('请将 FDUNAV_ROOT 指向包含新版设置初始化、已安装依赖的 FduNav 源码目录。')
}

export const desktopOnly = process.argv.includes('--desktop')
const sdk = readFileSync(join(host, 'src/plugin-sdk/index.ts'), 'utf8')
export const supportsV2 = /export\s+(?:async\s+)?function\s+connect\s*\(/.test(sdk)
if (desktopOnly && !supportsV2) throw Error('桌面版构建需要支持插件 API 2 的 FduNav-Desktop。')

const requireHost = createRequire(join(host, 'package.json'))
export const vite = () => import(pathToFileURL(requireHost.resolve('vite')).href)

export function checkMobileHost() {
    if (!existsSync(join(mobileHost, 'src/renderer/src/touch.ts'))) {
        throw Error('请将 FDUNAV_MOBILE_ROOT 指向已安装依赖的 FduNav-Mobile 源码目录。')
    }
}

function typecheck(host) {
    console.log('Typecheck', host)
    const source = readFileSync(join(root, 'tsconfig.json'), 'utf8')
    const config = JSON.parse(source, (_, value) => typeof value === 'string' &&
        value.startsWith('../FduNav-Desktop/') ? resolve(host, value.slice('../FduNav-Desktop/'.length)) : value)
    config.exclude = desktopOnly
        ? ['src/connection.ts', 'src/mobile-entry.ts', 'src/mobileServices.ts']
        : host === mobileHost ? ['src/desktop.ts'] : ['src/desktop.ts', 'src/mobile-entry.ts', 'src/mobileServices.ts']
    if (desktopOnly) config.compilerOptions.paths['@theme/connection'] = ['./src/desktop.ts']
    const file = join(root, '.tsconfig-' + process.pid + '.json')
    writeFileSync(file, JSON.stringify(config), {flag: 'wx'})
    try {
        const run = spawnSync(process.execPath, [join(host, 'node_modules/typescript/bin/tsc'), '-p', file],
            {stdio: 'inherit', windowsHide: true})
        if (run.error) throw run.error
        process.exitCode = run.status ?? 1
    } finally {
        unlinkSync(file)
    }
}

if (import.meta.main) {
    if (!desktopOnly) checkMobileHost()
    typecheck(host)
    if (!desktopOnly && !process.exitCode) typecheck(mobileHost)
}
