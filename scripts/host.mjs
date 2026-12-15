import {existsSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {spawnSync} from 'node:child_process'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const host = resolve(process.env.FDUNAV_ROOT || join(root, '../FduNav-Desktop'))
if (!existsSync(join(host, 'src/renderer/src/useAppSetup.ts'))) {
    throw Error('请将 FDUNAV_ROOT 指向包含新版设置初始化、已安装依赖的 FduNav 源码目录。')
}

const requireHost = createRequire(join(host, 'package.json'))
export const vite = () => import(pathToFileURL(requireHost.resolve('vite')).href)

if (import.meta.main) {
    const source = readFileSync(join(root, 'tsconfig.json'), 'utf8')
    const config = JSON.parse(source, (_, value) => typeof value === 'string' &&
        value.startsWith('../FduNav-Desktop/') ? resolve(host, value.slice('../FduNav-Desktop/'.length)) : value)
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
