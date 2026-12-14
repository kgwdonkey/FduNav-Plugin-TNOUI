import type { Timetable, TimetableCourse } from '@host/shared/timetable'
import type { CalendarOccurrence } from '@host/shared/calendar'

// The registrar may send a row per classroom. Join only rows from the same
// lesson, teachers, week and time slot. Keep an original ID for syllabus/replay.
export function normalizeTable(table: Timetable): Timetable {
    const perWeek = new Map<
        string,
        { course: TimetableCourse; week: number; rooms: Set<string>; signature: string }
    >()
    for (const c of table.courses) {
        const signature = JSON.stringify([
            c.lessonId || c.id,
            c.name.trim(),
            [...c.teachers].sort(),
            c.weekday,
            c.startUnit,
            c.endUnit
        ])
        for (const week of new Set(c.weeks)) {
            const k = signature + '/' + week
            const entry = perWeek.get(k) ?? { course: c, week, rooms: new Set<string>(), signature }
            if (c.room.trim()) entry.rooms.add(c.room.trim())
            perWeek.set(k, entry)
        }
    }
    const groups = new Map<string, TimetableCourse>()
    for (const { course, week, rooms, signature } of perWeek.values()) {
        const room = [...rooms].join(' / ')
        const key = JSON.stringify([signature, course.id, room])
        const row = groups.get(key) ?? { ...course, room, weeks: [] }
        row.weeks.push(week)
        groups.set(key, row)
    }
    return { ...table, courses: [...groups.values()] }
}

type Cell = { item: CalendarOccurrence; lane: number; lanes: number; from: number; to: number }
export function packDay(day: CalendarOccurrence[]) {
    const sorted = day
        .filter((a) => a.course)
        .sort((a, b) => a.course!.startUnit - b.course!.startUnit || a.course!.endUnit - b.course!.endUnit)
    const result: Cell[] = []
    let end = 0,
        first = 0
    const occupied: number[] = []
    for (const item of sorted) {
        const { startUnit: from, endUnit: to } = item.course!
        if (from > end) {
            occupied.length = 0
            first = result.length
        }
        let lane = occupied.findIndex((last) => last < from)
        if (lane < 0) lane = occupied.length
        occupied[lane] = to
        end = Math.max(end, to)
        result.push({ item, lane, lanes: occupied.length, from, to })
        for (let i = first; i < result.length; i++) result[i].lanes = occupied.length
    }
    return result
}
export const roomsOf = (s: string) => s.split(/\s+\/\s+/).filter(Boolean)
export function courseTone(name: string) {
    const colors = ['#91d6cd', '#b8c8ff', '#d8b3ec', '#efd3a1', '#9adc9d', '#f1ad99', '#88c8ee', '#e6b7ce']
    let hash = 0
    for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
    return colors[hash % colors.length]
}
