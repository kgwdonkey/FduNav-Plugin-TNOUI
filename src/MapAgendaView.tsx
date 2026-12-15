import type { CSSProperties } from 'react'
import { timeLabel } from '@host/shared/calendar'
import { eventPhase, type MapEvent } from './mapAgenda'
import { Icon, type BoardProps } from './ui'
import { when } from './data'

export function PinTimes({
    items,
    minute,
    nextKey,
    withService
}: {
    items: MapEvent[]
    minute: number
    nextKey?: string
    withService: boolean
}) {
    return (
        <span
            className="tn-pin-times"
            data-service={withService}
            data-single={items.length === 1}
            style={{ '--slot-rows': Math.ceil(items.length / 2) } as CSSProperties}
        >
            <Icon name="calendar" />
            {items.map((item) => (
                <time key={item.key} data-phase={eventPhase(item, minute, nextKey)}>
                    {when(item)}
                </time>
            ))}
        </span>
    )
}

export function DailyLocationList({ items, data, nav }: BoardProps & { items: MapEvent[] }) {
    if (!items.length) return null
    return (
        <div className="tn-location-agenda">
            <div>
                今日安排 <small>{items.length} 项</small>
            </div>
            {items.map((item) => {
                const phase = eventPhase(item, data.minute, data.next?.key)
                return (
                    <button
                        className="tn-action"
                        key={item.key}
                        data-phase={phase}
                        onClick={() => nav.go('calendar')}
                    >
                        <time>
                            {when(item)}
                            {!item.allDay && <small>{timeLabel(item.endMinute)}</small>}
                        </time>
                        <span>
                            {item.title}
                            <small>{item.rooms.join(' / ')}</small>
                        </span>
                        {phase === 'now' && <em>进行中</em>}
                        {phase === 'next' && <em>接下来</em>}
                        <Icon name="chevron" />
                    </button>
                )
            })}
        </div>
    )
}
