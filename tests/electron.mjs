import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, existsSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createRequire } from 'node:module'
import { root, host as base, vite } from '../scripts/host.mjs'
const { build } = await vite()
const host = process.env.FDU_TEST_HOST || base
const temp = mkdtempSync(join(realpathSync(tmpdir()), 'tnoui-test-'))
const profile = join(temp, 'user')
const artifacts = join(root, 'artifacts', process.env.FDU_TEST_LABEL || 'stable')
mkdirSync(artifacts, { recursive: true })
mkdirSync(profile)
const exe = createRequire(import.meta.url)(join(base, 'node_modules/electron'))
const env = {
    ...process.env,
    FDUNAV_USER_DATA_DIR: profile,
    FDU_TEST_HOST: host,
    FDU_EXPECT_SETTINGS: process.env.FDU_EXPECT_SETTINGS ?? 'yes',
    FDU_TEST_ARTIFACTS: artifacts
}
for (const key of ['ELECTRON_RUN_AS_NODE', 'ELECTRON_RENDERER_URL', 'FDUNAV_CLI_PORT', 'FDUNAV_CLI_TOKEN'])
    delete env[key]
await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    resolve: { alias: { '@host': resolve(base, 'src') } },
    build: {
        outDir: temp,
        emptyOutDir: false,
        lib: {
            entry: resolve(root, 'tests/guest.ts'),
            name: 'testGuest',
            formats: ['iife'],
            fileName: () => 'guest.js'
        }
    }
})
const run = spawnSync(
    exe,
    [
        join(root, 'tests/host.cjs'),
        '--user-data-dir=' + profile,
        '--force-device-scale-factor=1',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-gpu'
    ],
    { windowsHide: true, env, stdio: 'inherit', timeout: 240000 }
)
const log = join(artifacts, 'results.txt')
if (existsSync(log)) console.log(readFileSync(log, 'utf8'))
const passed = existsSync(join(temp, 'passed'))
if (realpathSync(temp) === temp && temp.startsWith(join(realpathSync(tmpdir()), 'tnoui-test-')))
    rmSync(temp, { recursive: true, force: true, maxRetries: 4 })
if (run.error) throw run.error
if (run.status !== 0 || !passed)
    throw new Error('Electron integration checks did not complete')
