import { mobile } from './mobile'
import { useEffect, useRef } from 'react'
import { PluginPanel } from '@host/renderer/src/plugins/PluginPanel'
import type { PluginManagerTab } from '@host/shared/plugins'

export function Manager({
    tab,
    sequence,
    onTab,
    openHost
}: {
    tab: PluginManagerTab
    sequence?: number
    onTab: (t: PluginManagerTab) => void
    openHost: () => void
}) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const node = ref.current!
        const handle = () => openHost()
        node.addEventListener('tn-native-manager', handle)
        return () => node.removeEventListener('tn-native-manager', handle)
    }, [openHost])
    return (
        <div
            className="tn-manager"
            ref={ref}
            onClickCapture={(e) => {
                const button = (e.target as Element).closest('.plugins-tab')
                if (button) onTab(button === ref.current?.querySelector('.plugins-tab') ? 'local' : 'market')
            }}
        >
            <div className="tn-manager-help">
                {mobile ? (
                    '请在原生管理器中检查更新或打开组件。轻触「返回整窗界面」回到主题。'
                ) : (
                    <>
                        请在原生管理器中检查更新、管理助手或打开桌面组件。在原生「插件」页按 <kbd>Esc</kbd> 返回。
                    </>
                )}
            </div>
            <PluginPanel initialTab={tab} managerSequence={sequence} />
        </div>
    )
}
