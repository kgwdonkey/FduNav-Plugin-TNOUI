import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Result } from '@host/shared/accounts'
import {
    calendarOccurrences,
    localToday,
    timeLabel,
    type CalendarEvent,
    type CalendarOccurrence
} from '@host/shared/calendar'
import { currentWeek, type Timetable } from '@host/shared/timetable'
import type { Notice } from '@host/shared/notices'
import type { WeatherCampus } from '@host/shared/weather'
import type { Todo } from '@host/shared/todos'
import type { MailOverview } from '@host/shared/mail'
import type { PluginClient } from './sdk'
import { readDining, portal, type MealRow } from './campus'
import type { LibraryCrowding } from '@host/shared/library'
import { circledCourse, orderTodos } from './model'
import { useShuttle } from './useShuttle'
interface Snapshot {
    events: CalendarEvent[]
    table: Timetable | null
    notices: Notice[]
    todos: Todo[]
    mail: MailOverview | null
    library: LibraryCrowding
    weather: WeatherCampus[]
}
const empty: Snapshot = {
    events: [],
    table: null,
    notices: [],
    todos: [],
    mail: null,
    library: { items: [], updatedAt: '' },
    weather: []
}
export function when(x: CalendarOccurrence) {
    return x.allDay ? '全天' : timeLabel(x.startMinute)
}
export function useClock() {
    const [now, set] = useState(() => new Date())
    useEffect(() => {
        const t = setInterval(() => set(new Date()), 15000)
        return () => clearInterval(t)
    }, [])
    return now
}
export function useCampusData(user: string | null, now: Date, client: PluginClient) {
    const [dining, setDining] = useState<{ rows: MealRow[]; busy: boolean; error: string; stamp: number }>({
        rows: [],
        busy: false,
        error: '',
        stamp: 0
    })
    const mealSeq = useRef(0),
        mealPending = useRef(false)
    const [canReadMeals, authorize] = useState(false)
    const [canReadSchedule, permitSchedule] = useState(false)
    const shuttle = useShuttle(client, user, now, canReadSchedule)
    useEffect(() => {
        let alive = true
        void client
            .call('plugins.get')
            .then((r) => {
                if (!alive || !r.ok) return
                const own = r.data.installed.find((p) => p.manifest.id === client.pluginId)?.manifest
                permitSchedule(
                    !!own?.accessPermissions?.includes('net') &&
                        !!own.hostPermissions?.includes('https://www.xyfw.fudan.edu.cn')
                )
                authorize(
                    !!own?.accessPermissions?.includes('fudan-uis') &&
                        !!own.accessPermissions.includes('net') &&
                        !!own.hostPermissions?.includes('https://my.fudan.edu.cn')
                )
            })
            .catch(() => {})
        return () => {
            alive = false
        }
    }, [client])
    useEffect(() => {
        setDining({ rows: [], busy: false, error: '', stamp: 0 })
        mealPending.current = false
        return () => {
            mealSeq.current++
        }
    }, [user])
    async function checkMeal() {
        if (!canReadMeals || !user || mealPending.current) return
        const seq = ++mealSeq.current
        mealPending.current = true
        setDining((s) => ({ ...s, busy: true, error: '' }))
        try {
            const result = await client.net.fetch({
                url: portal,
                method: 'GET',
                auth: 'fudan-uis',
                responseType: 'text',
                timeoutMs: 12000
            })
            if (seq !== mealSeq.current) return
            if (!result.ok || typeof result.body !== 'string')
                throw Error('校方暂未提供数据，可打开校方页面。')
            const rows = readDining(result.body)
            setDining({ rows, busy: false, error: '', stamp: Date.now() })
        } catch (e) {
            if (seq === mealSeq.current)
                setDining({
                    rows: [],
                    stamp: 0,
                    busy: false,
                    error:
                        e instanceof Error && /校方|就餐/.test(e.message)
                            ? e.message
                            : '查询失败，请在校方页面登录或稍后重试。'
                })
        } finally {
            if (seq === mealSeq.current) mealPending.current = false
        }
    }
    const refreshLibrary = useRef<() => void>(() => {})
    const [libBusy, libLoading] = useState(false)
    const [snapshot, setData] = useState<Snapshot>(empty)
    const [owner, assign] = useState(user)
    const data = owner === user ? snapshot : empty
    const cached = useRef<() => void>(() => {})
    const readCache = useCallback(() => cached.current(), [])
    const [errors, setErrors] = useState<Record<string, string>>({})
    const [loading, setLoading] = useState(false)
    const today = localToday(),
        minute = now.getHours() * 60 + now.getMinutes()
    const reload = useRef<(force?: boolean) => void>(() => {})
    const refresh = useCallback(() => reload.current(true), [])
    useEffect(() => {
        let live = true
        assign(user)
        setData(empty)
        setErrors({})
        setLoading(false)
        if (!user) return
        // Independent reads keep fast data visible when one campus service is down.
        const stamps = new Map<string, number>()
        const fetch = async <K extends keyof Snapshot, T>(
            key: K,
            label: string,
            request: () => Promise<Result<T>>,
            select: (data: T) => Snapshot[K]
        ) => {
            const n = (stamps.get(key) ?? 0) + 1
            stamps.set(key, n)
            try {
                const result = await request()
                if (!live || stamps.get(key) !== n) return
                if (!result.ok) throw new Error(result.error)
                const value = select(result.data)
                setData((old) => ({ ...old, [key]: value }))
                setErrors((old) => ({ ...old, [key]: '' }))
            } catch (e) {
                if (live && stamps.get(key) === n)
                    setErrors((old) => ({
                        ...old,
                        [key]: label + ' · ' + (e instanceof Error ? e.message : '读取失败')
                    }))
            }
        }
        const agenda = () =>
            fetch(
                'events',
                '日程',
                () => window.calendar!.list(),
                (a) => a
            )
        const tasks = () =>
            fetch(
                'todos',
                '待办',
                () => window.todos!.list(),
                (a) => orderTodos(a)
            )
        const msgs = (force = false) =>
            fetch(
                'notices',
                '通知',
                () => window.notices!.list(force),
                (a) =>
                    a.items
                        .slice()
                        .sort(
                            (x, y) =>
                                Number(x.read) - Number(y.read) || y.published.localeCompare(x.published)
                        )
            )
        const table = (force = false) =>
            fetch(
                'table',
                '课表',
                () => (force ? window.timetable!.get({ refresh: true }) : window.timetable!.cached()),
                (a) => a
            )
        let libraryPending = false
        const library = async (force = false) => {
            if (libraryPending || !live) return
            libraryPending = true
            libLoading(true)
            await fetch(
                'library',
                '图书馆',
                () => window.library!.crowding(force),
                (a) => a
            )
            libraryPending = false
            if (live) libLoading(false)
        }
        refreshLibrary.current = () => void library(true)
        let pending = false
        async function load(force = false) {
            if (!live || pending) return
            pending = true
            setLoading(true)
            await Promise.all([
                agenda(),
                tasks(),
                msgs(force),
                table(force),
                library(force),
                fetch(
                    'weather',
                    '天气',
                    () => window.weather!.forecast(force),
                    (a) => a.campuses
                ),
                fetch(
                    'mail',
                    '邮箱',
                    () => window.mail!.overview(force),
                    (a) => a
                )
            ])
            pending = false
            if (live) setLoading(false)
        }
        reload.current = load
        void load()
        const focus = () => {
            if (live) {
                void table()
                void agenda()
                void tasks()
            }
        }
        cached.current = () => {
            focus()
            void fetch(
                'mail',
                '邮箱',
                () => window.mail!.overview(false),
                (a) => a
            )
        }
        const stop = [
            window.calendar!.onChanged(agenda),
            window.todos!.onChanged(tasks),
            window.notices!.onChanged(() => void msgs()),
            window.notices!.onUnreadChanged(() => void msgs())
        ]
        const timer = setInterval(() => {
            if (!document.hidden) void load()
        }, 300000)
        window.addEventListener('focus', focus)
        return () => {
            live = false
            reload.current = () => {}
            cached.current = () => {}
            clearInterval(timer)
            stop.forEach((f) => f())
            window.removeEventListener('focus', focus)
        }
    }, [user, today])
    const items = useMemo(
        () => calendarOccurrences(data.table, data.events, today, today),
        [data.table, data.events, today]
    )
    const next = circledCourse(items, minute)
    const pending = data.todos.filter((t) => !t.completed),
        done = data.todos.length - pending.length
    const week = data.table?.startDate ? currentWeek(data.table.startDate, now) : null
    return {
        ...data,
        library: data.library.items,
        libraryUpdated: data.library.updatedAt,
        libBusy,
        refreshLibrary: () => refreshLibrary.current(),
        shuttle,
        canReadMeals,
        checkMeal,
        dining: owner === user ? dining : { rows: [], busy: false, error: '', stamp: 0 },
        errors: owner === user ? errors : ({} as Record<string, string>),
        loading,
        refresh,
        readCache,
        items,
        next,
        pending,
        done,
        today,
        minute,
        now,
        week: week && week > 0 && week <= 50 ? week : null
    }
}
export type CampusData = ReturnType<typeof useCampusData>
