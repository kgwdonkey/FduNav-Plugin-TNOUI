// Settings categories and built-in panels adapted from JackeryTU/FduNav-Plugin-BlueArchive (AGPL-3.0).
import { mobile } from './mobile'
import { useEffect, useState } from 'react'
import type { PluginClient, PluginViewState, PluginSettingRoute } from './sdk'
import { Manager } from './Manager'
import { FrameSlot } from './FrameSlot'
import type { ComponentType, KeyboardEvent, ReactNode } from 'react'
import type { AccountState } from '@host/shared/accounts'
import type { MessagePreferences } from '@host/shared/message-preferences'
import type { BuiltinSetting, PluginSettingLink } from '@host/shared/plugins'
import { AboutPanel as BuiltinAboutPanel } from '@host/renderer/src/AboutPanel'
import { AccountPanel } from '@host/renderer/src/AccountPanel'
import { DailySettingsPanel } from '@host/renderer/src/DailyReportPage'
import { GeneralPanel } from '@host/renderer/src/GeneralPanel'
import { Icon } from '@host/renderer/src/Icon'
import { LlmPanel } from '@host/renderer/src/LlmPanel'
import { MailPanel } from '@host/renderer/src/MailPanel'
import { MessagePreferencesPanel } from '@host/renderer/src/MessagePreferencesPanel'
import { NotificationSettingsPanel } from '@host/renderer/src/NotificationSettingsPanel'

import type { PluginRuntime } from '@host/renderer/src/plugins/runtime'
import { ResearchPanel } from '@host/renderer/src/ResearchPanel'
import { SourcesPanel } from '@host/renderer/src/SourcesPanel'

export type SettingsTab = BuiltinSetting | 'plugins'
export type SettingsRequirement = 'account' | 'messages' | null
const AboutPanel: ComponentType<{ openHost: () => void }> = BuiltinAboutPanel

export const settingsTabs = [
    { id: 'general', label: '通用', icon: 'settings' },
    { id: 'daily', label: '日报', icon: 'news' },
    { id: 'notifications', label: '通知', icon: 'notices' },
    { id: 'account', label: '账号', icon: 'user' },
    { id: 'messages', label: '消息偏好', icon: 'tag' },
    { id: 'sources', label: '消息来源', icon: 'folder' },
    { id: 'llm', label: 'LLM', icon: 'processor' },
    { id: 'research', label: '旦挞', icon: 'cup' },
    { id: 'mail', label: '邮箱', icon: 'mail' },
    { id: 'plugins', label: '插件', icon: 'puzzle' },
    { id: 'about', label: '关于', icon: 'info' }
] as const satisfies readonly { id: SettingsTab; label: string; icon: string }[]

export function tabAllowed(tab: SettingsTab, required: SettingsRequirement) {
    return !required || tab === required || tab === 'account' || tab === 'plugins' || tab === 'about'
}

export function hostModelSettings(tab: SettingsTab) {
    return tab === 'llm' && import.meta.env.TN_LEGACY_DESKTOP === 'true'
}

export function Settings({
    client,
    state,
    runtime,
    link,
    mounted,
    isCurrent,
    onOriginal,
    tab,
    onTab,
    account,
    onAccount,
    onProfile,
    requiredTab,
    enabledViews,
    managerTab,
    onManagerTab,
    openManager
}: {
    client: PluginClient
    state: PluginViewState
    runtime: PluginRuntime
    link?: PluginSettingLink
    mounted: boolean
    isCurrent?: () => boolean
    onOriginal: () => void
    tab: SettingsTab
    onTab: (id: SettingsTab) => void
    account: AccountState | null
    onAccount: (x: AccountState) => void
    onProfile: (x: MessagePreferences) => void
    requiredTab: SettingsRequirement
    enabledViews: Map<string, string>
    managerTab: 'local' | 'market'
    onManagerTab: (tab: 'local' | 'market') => void
    openManager: () => void
}) {
    const [failure, fail] = useState('')
    const route = `settings.${tab}` as PluginSettingRoute
    const owner = enabledViews.get(route)
    const label = settingsTabs.find((t) => t.id === tab)?.label
    function openHostSettings(target: PluginSettingRoute) {
        fail('')
        if (!client.capabilities.settings) return openManager()
        void client.settings.open(target).catch(() =>
            fail(`无法直接打开此设置。请在原生窗口选择「${label}」。`)
        )
    }
    const panels: Record<SettingsTab, ReactNode> = {
        general: <GeneralPanel runtime={runtime} />,
        daily: <DailySettingsPanel />,
        notifications: <NotificationSettingsPanel />,
        account: <AccountPanel account={account} onChange={onAccount} />,
        messages: (
            <MessagePreferencesPanel requiredProfile={account?.status === 'signed-in'} onChange={onProfile} />
        ),
        sources: <SourcesPanel active />,
        llm: hostModelSettings(tab) ? (
            <button type="button" className="secondary-button" onClick={openManager}>
                在原生窗口管理模型
            </button>
        ) : <LlmPanel active />,
        research: <ResearchPanel active />,
        mail: <MailPanel active campusUsername={account?.username ?? undefined} />,
        plugins: (
            <Manager
                tab={managerTab}
                sequence={state.managerSequence}
                onTab={onManagerTab}
                openHost={openManager}
            />
        ),
        about: <AboutPanel openHost={() => openHostSettings('settings.about')} />
    }
    function move(e: KeyboardEvent<HTMLButtonElement>) {
        const items = settingsTabs.filter((t) => tabAllowed(t.id, requiredTab))
        const i = items.findIndex((t) => t.id === tab)
        const delta: Record<string, number> = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -1,
            ArrowDown: 1,
            Home: -i,
            End: items.length - 1 - i
        }
        if (!Object.hasOwn(delta, e.key)) return
        e.preventDefault()
        const next = items[(i + delta[e.key] + items.length) % items.length]
        onTab(next.id)
        document.getElementById('tab-' + next.id)?.focus()
    }
    const nativeModel = hostModelSettings(tab)
    useEffect(() => {
        fail('')
    }, [route, link?.pluginId])
    useEffect(() => {
        const button = document.getElementById('tab-' + tab)
        const reveal = () => {
            const bar = button?.parentElement
            if (!bar) return
            const style = getComputedStyle(bar)
            bar.setAttribute('aria-orientation',
                style.display === 'flex' && style.flexDirection === 'row' ? 'horizontal' : 'vertical')
            button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
        const observer = new ResizeObserver(reveal)
        if (button?.parentElement) observer.observe(button.parentElement)
        reveal()
        return () => observer.disconnect()
    }, [tab])
    return (
        <div className="settings-layout tno-settings">
            <div className="settings-tabs" role="tablist" aria-label="设置分类">
                {settingsTabs.map((t) => (
                    <button
                        key={t.id}
                        role="tab"
                        className={'settings-tab' + (tab === t.id ? ' is-active' : '')}
                        id={'tab-' + t.id}
                        type="button"
                        aria-selected={tab === t.id}
                        tabIndex={tab === t.id ? 0 : -1}
                        aria-controls="tno-setting"
                        disabled={!tabAllowed(t.id, requiredTab)}
                        onKeyDown={move}
                        onClick={() => onTab(t.id)}
                    >
                        <Icon name={t.icon} />
                        <span>{t.label}</span>
                        {enabledViews.has('settings.' + t.id) && <small title="已启用扩展">◆</small>}
                    </button>
                ))}
            </div>
            <section
                key={tab}
                className={'settings-panel' + (mounted ? ' slot-panel' : '')}
                id="tno-setting"
                role="tabpanel"
                aria-labelledby={'tab-' + tab}
            >
                {requiredTab === 'messages' && tab === 'messages' && <h2>完善消息偏好</h2>}
                {link && (
                    <div className="extension-hint">
                        <span>{link.pluginName}</span>
                        {!nativeModel && (
                            <button
                                className="secondary-button"
                                onClick={onOriginal}
                            >
                                {mounted ? '使用内置面板' : '返回扩展'}
                            </button>
                        )}
                        <button className="secondary-button" onClick={() => openHostSettings(route)}>
                            {nativeModel ? '转到宿主设置' : '在宿主打开'}
                        </button>
                    </div>
                )}
                {!link && owner && (
                    <div className="extension-hint">
                        <span>
                            当前宿主不能嵌入「{owner}」。可在原生窗口选择「
                            {label}
                            」。若分类置灰，请先打开「消息偏好」。
                            {mobile ? '轻触「返回整窗界面」返回。' : '返回时选「插件」并按 Esc。'}
                        </span>
                        <button onClick={openManager} className="secondary-button">
                            进入原生窗口
                        </button>
                    </div>
                )}
                {failure && (
                    <div className="extension-hint" role="alert">
                        <span>{failure}</span>
                        <button type="button" className="secondary-button" onClick={openManager}>
                            进入原生窗口
                        </button>
                    </div>
                )}
                {mounted ? (
                    <FrameSlot client={client} route={route} kind="settings" isCurrent={isCurrent}
                        onHost={() => openHostSettings(route)} />
                ) : (
                    panels[tab]
                )}
            </section>
        </div>
    )
}
