import { GlyphIcon, tint, type Glyph } from './Glyphs'
import type { IconName, BuiltinPage } from '@host/shared/plugins'
import type { SidebarItemKey } from '@host/shared/general-settings'
import type { Notice, NoticeRef } from '@host/shared/notices'
import type { MailItem } from '@host/shared/mail'
import type { ReactNode } from 'react'
import type { CampusData } from './data'
import type { Layout } from './model'
import { Icon } from '@host/renderer/src/Icon'
export { Icon }
export const builtins: Record<BuiltinPage, [string, IconName]> = {
    dashboard: ['仪表盘', 'dashboard'],
    daily: ['日报', 'news'],
    notices: ['通知', 'notices'],
    chat: ['聊天', 'chat'],
    mail: ['邮箱', 'mail'],
    calendar: ['日历', 'calendar'],
    todos: ['待办', 'todo']
}
export const extra = {
    desk: '仪表盘组件',
    tree: '本周计划',
    area: '校区信息',
    settings: '设置',
    apps: '应用目录',
    week: '教学周报',
    card: '校园卡',
    profile: '校园总览'
}
export type Page = SidebarItemKey | keyof typeof extra
export interface Nav {
    site: import('./atlas').Site
    enter: (site: import('./atlas').Site, keepInset?: boolean) => void
    go: (p: Page) => void
    toggle: (p: Page) => void
    notice: (n: Notice) => void
    openSummary: (ref: NoticeRef) => Promise<void>
    mail: (m: MailItem) => void
    task: (id: string) => void
    layout: (l: Layout) => void
    trip?: import('./shuttle').TripIntent
    locate: (place: string, isLocal: boolean, trip?: import('./shuttle').TripIntent) => void
}
export interface BoardProps {
    data: CampusData
    nav: Nav
}
export function Badge({ index, size = 42 }: { index: number | Glyph; size?: number }) {
    if (typeof index === 'string')
        return (
            <span
                aria-hidden
                className="tn-badge tn-subject"
                style={{ width: size, height: size, color: tint(index) }}
            >
                <GlyphIcon name={index} />
            </span>
        )
    return (
        <span
            aria-hidden="true"
            className="tn-badge"
            style={{
                width: size,
                height: size,
                backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 100}%`
            }}
        />
    )
}
export function Brand() {
    return <img className="tn-brand" src="./media/FduNav.png" alt="" draggable={false} />
}
export function Key({
    title,
    act,
    icon,
    active,
    children,
    disabled
}: {
    title: string
    act: () => void
    icon?: IconName
    active?: boolean
    children?: ReactNode
    disabled?: boolean
}) {
    return (
        <button
            type="button"
            className="tn-key"
            aria-label={title}
            data-hint={title}
            onClick={act}
            disabled={disabled}
            aria-pressed={active}
        >
            {icon && <Icon name={icon} />}
            {children}
        </button>
    )
}
export function Label({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
    return (
        <details className="tn-group" open>
            <summary>
                <Icon name={icon} />
                <span>{title}</span>
            </summary>
            {children}
        </details>
    )
}
export function Action({
    title,
    icon,
    value,
    onClick,
    warn
}: {
    title: string
    icon: IconName
    value?: string
    onClick: () => void
    warn?: boolean
}) {
    return (
        <button
            type="button"
            className="tn-action"
            data-warn={!!warn}
            data-hint={title}
            data-value={value}
            onClick={onClick}
        >
            <Icon name={icon} />
            <span>{title}</span>
            <time>{value}</time>
            <Icon name="chevron" />
        </button>
    )
}
