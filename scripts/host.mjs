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
    if (host !== mobileHost) config.exclude = ['src/mobile-entry.ts']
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
    checkMobileHost()
    typecheck(host)
    if (!process.exitCode) typecheck(mobileHost)
}
