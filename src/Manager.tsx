import { mobile } from './mobile'
import { useEffect, useRef } from 'react'
import { PluginPanel } from '@host/renderer/src/plugins/PluginPanel'
import type { PluginManagerTab } from '@host/shared/plugins'

// API 1 exposes plugin management but a widget invocation is scoped to its owner.
// Keep that one operation explicitly in the native manager.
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
        node.addEventListener('tn-native-widgets', handle)
        return () => node.removeEventListener('tn-native-widgets', handle)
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
                    '组件由原生管理器启动。轻触「返回整窗界面」回到主题。'
                ) : (
                    <>
                        桌面组件由原生管理器启动。返回本界面时，在原生「插件」页按 <kbd>Esc</kbd>。
                    </>
                )}
            </div>
            <PluginPanel initialTab={tab} managerSequence={sequence} />
        </div>
    )
}
