import { mobile } from './mobile'
import type { CSSProperties } from 'react'
import type { Page } from './ui'
import type { NavLink } from './Topbar'
import { GlyphIcon, tint } from './Glyphs'
import { layoutItems, type Layout } from './model'
type Item = {
    id: string
    label: string
    action: () => void
    locked?: boolean
    icon?: NavLink['icon']
    source?: string
}
function shelf(title: string, items: Item[]) {
    return (
        items.length > 0 && (
            <section className="tn-shelf">
                <h2>
                    {title}
                    <span>{String(items.length).padStart(2, '0')}</span>
                </h2>
                <div className="tn-launchers">
                    {items.map((item) => (
                        <button
                            type="button"
                            key={item.id}
                            disabled={item.locked}
                            onClick={item.action}
                            style={{ '--tone': tint(item.id) } as CSSProperties}
                        >
                            <i>
                                <GlyphIcon name={item.id} fallback={item.icon} />
                            </i>
                            <span>
                                {item.label}
                                {item.source && item.source !== item.label && <small>{item.source}</small>}
                            </span>
                        </button>
                    ))}
                </div>
            </section>
        )
    )
}
export function Directory({
    links,
    user,
    choose,
    layout,
    replay,
    openHost,
    views,
    overrides
}: {
    links: NavLink[]
    user: boolean
    choose: (p: Page) => void
    layout: (l: Layout) => void
    replay: () => void
    openHost: () => void
    views: { id: string; name: string }[]
    overrides: readonly string[]
}) {
    const pages: Item[] = links.map((l) => ({
        id: l.id,
        action: () => choose(l.id),
        label: l.name,
        source: l.provider,
        locked: !l.provider && !user,
        icon: l.icon
    }))
    const local: Item[] = (Object.keys(layoutItems) as Layout[]).map((id) => ({
        id,
        label: layoutItems[id],
        action: () => layout(id),
        locked: !user
    }))
    if (mobile) {
        local.push(
            { id: 'card', label: '校园卡', action: () => choose('card'), locked: !user },
            { id: 'area', label: '校区与楼宇', action: () => choose('area'), locked: !user }
        )
    }
    local.push(
        { id: 'tree', label: '本周计划', action: () => choose('tree'), locked: !user },
        { id: 'desk', label: '仪表盘组件', action: () => choose('desk'), locked: !user },
        { id: 'replay', label: '回看开屏', action: replay },
        { id: 'manager', label: '原生插件管理', action: openHost }
    )
    return (
        <div className="tn-hub">
            {shelf(
                '常用功能',
                pages.filter((p) => !p.source)
            )}
            {shelf('地图与工作台', local)}
            {shelf(
                '扩展页面',
                pages.filter((p) => !!p.source)
            )}
            {!!views.length && (
                <div className="tn-extensions">
                    <b>已启用的扩展视图</b>
                    {views.map((v) => (
                        <span key={v.id}>
                            {v.name}
                            <code>{v.id}</code>
                        </span>
                    ))}
                </div>
            )}
            {!!overrides.length && <p>宿主有服务替换，使用这些功能请进入原生窗口。{overrides.join('、')}</p>}
            <footer>示意图 © OpenStreetMap contributors　·　行政边界参考 DataV　·　地图仅供参考</footer>
        </div>
    )
}
