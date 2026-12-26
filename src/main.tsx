import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { PluginClient } from './sdk'
import { connection } from '@theme/connection'
import { pluginApiVersion } from '@host/shared/plugins'
import { installServices } from './services'
import { bindForms } from './forms'
import { PluginReadmes } from '@host/renderer/src/plugins/PluginReadme'
import { applyTheme } from '@host/renderer/src/theme'
import '@host/renderer/src/styles/base.css'
import '@host/renderer/src/styles/app.css'
import { App } from './App'
import './theme.css'
import './desktop.css'
import './pages.css'
import './controls.css'
import './review.css'
import './launch.css'
import './terminal.css'
import './paper.css'
import './windows.css'
import './survey.css'
import './shuttle.css'
import './mapAgenda.css'
import './layers.css'
import { mobile } from './mobile'

class Recovery extends Component<{ client: PluginClient; children: ReactNode }, { failed: boolean }> {
    state = { failed: false }
    static getDerivedStateFromError() {
        return { failed: true }
    }
    render() {
        if (this.state.failed)
            return (
                <div className="tn-recovery" role="alert">
                    <p>校园界面遇到问题，可返回原生插件管理器。</p>
                    <button
                        className="secondary-button"
                        onClick={() => void this.props.client.window.openPluginManager()}
                    >
                        打开宿主插件管理器
                    </button>
                </div>
            )
        return this.props.children
    }
}
async function start() {
    const client = await connection
    if (mobile) document.documentElement.classList.add('tn-mobile')
    const services = installServices(client.host, pluginApiVersion)
    bindForms()
    if (client.theme) {
        applyTheme(client.theme)
        client.onThemeChanged?.(applyTheme)
    } else {
        void services.accounts.getTheme().then((r) => {
            if (r.ok && r.data) applyTheme(r.data)
        })
    }
    createRoot(document.getElementById('root')!).render(
        <Recovery client={client}>
            <PluginReadmes initialIds={[]}>
                <App client={client} services={services} />
            </PluginReadmes>
        </Recovery>
    )
}
void start()
