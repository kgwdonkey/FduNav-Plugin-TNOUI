import type { CalendarOccurrence } from '@host/shared/calendar'
import { building, campusOf, campuses } from './model.ts'
import { roomsOf } from './schedule.ts'

export type MapEvent = CalendarOccurrence & { rooms: string[] }

// A single lesson can list multiple rooms in one building or across campuses.
// Group only its room references. Two distinct lessons at the same time are still two entries.
export function indexMapAgenda(items: readonly CalendarOccurrence[], detail: boolean) {
    const groups = new Map<string, MapEvent[]>()
    for (const item of items) {
        const destinations = new Map<string, Set<string>>()
        for (const raw of roomsOf(item.location)) {
            const room = raw.trim()
            if (!room) continue
            const name = detail ? building(room)?.name : campuses.find((p) => p.id === campusOf(room))?.name
            if (!name) continue
            const rooms = destinations.get(name) ?? new Set<string>()
            rooms.add(room)
            destinations.set(name, rooms)
        }
        for (const [name, rooms] of destinations) {
            const group = groups.get(name) ?? []
            group.push({ ...item, rooms: [...rooms] })
            groups.set(name, group)
        }
    }
    for (const group of groups.values()) {
        group.sort(
            (a, b) =>
                Number(b.allDay) - Number(a.allDay) ||
                a.startMinute - b.startMinute ||
                a.endMinute - b.endMinute
        )
    }
    return groups
}
export function eventPhase(item: CalendarOccurrence, minute: number, nextKey?: string) {
    if (item.allDay) return 'day'
    if (minute >= item.endMinute) return 'past'
    if (minute >= item.startMinute) return 'now'
    return item.key === nextKey ? 'next' : 'later'
}
export function agendaSize(count: number, withService: boolean) {
    // Keep the calendar icon and two time columns within the map's label spacing.
    return { width: count > 1 ? 122 : 77, height: 26 + (withService ? 23 : 0) + Math.ceil(count / 2) * 21 }
}
