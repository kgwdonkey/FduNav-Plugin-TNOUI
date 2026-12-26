import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { dateAfter, courseStartTimes, currentWeek } from '@host/shared/timetable'
import { calendarOccurrences, asDate, timeLabel } from '@host/shared/calendar'
import { destinations, deadline, titleIcon } from './model'
import { Badge, Icon, Key, type BoardProps } from './ui'
import { when } from './data'
import { packDay, courseTone } from './schedule'
const compactView = window.matchMedia('(max-width: 760px)')
function listenCompact(notify: () => void) {
    compactView.addEventListener('change', notify)
    return () => compactView.removeEventListener('change', notify)
}
export function Weekly({ data: d, nav }: BoardProps) {
    const narrow = useSyncExternalStore(listenCompact, () => compactView.matches)
    const [focused, focus] = useState('')
    const [offset, shift] = useState(0)
    const [selected, set] = useState('')
    const monday = dateAfter(d.today, offset * 7 - ((asDate(d.today).getUTCDay() + 6) % 7))
    const dates = Array.from({ length: 7 }, (_, i) => dateAfter(monday, i))
    const all = useMemo(
        () => calendarOccurrences(d.table, d.events, monday, dateAfter(monday, 6)),
        [monday, d.table, d.events]
    )
    const counts = dates.map((date) =>
        all
            .filter((i) => i.date === date && i.course)
            .reduce((s, i) => s + i.course!.endUnit - i.course!.startUnit + 1, 0)
    )
    const sum = counts.reduce((s, n) => s + n, 0)
    const week = d.table?.startDate ? currentWeek(d.table.startDate, new Date(monday + 'T12:00:00')) : null
    const legend = new Map<string, number>()
    all.forEach((a) => {
        if (a.course)
            legend.set(a.title, (legend.get(a.title) ?? 0) + a.course.endUnit - a.course.startUnit + 1)
    })
    const keys = [...legend.keys()]
    const current = all.find((a) => a.key === selected) || all.find((a) => a.key === d.next?.key) || all[0]
    const location = current?.location ?? ''
    const targets = destinations(location)
    const day = dates.includes(focused)
        ? focused
        : dates.includes(d.today)
          ? d.today
          : (all[0]?.date ?? monday)
    const agenda = all.filter((i) => i.date === day)
    const columns = dates.map((day) => packDay(all.filter((item) => item.date === day)))
    const sizes = columns.map((c, i) => {
        const lanes = Math.max(1, ...c.map((o) => o.lanes))
        // Empty days yield space to conflicts before the grid needs to scroll.
        return all.some((a) => a.date === dates[i])
            ? 'minmax(calc(' + lanes + ' * var(--lane-min,103px)),' + lanes + 'fr)'
            : 'minmax(var(--free-day,66px),0.66fr)'
    })
    const hasEvents = all.some((item) => !item.course)
    const units = courseStartTimes.slice(0, Math.max(10, ...all.map((x) => x.course?.endUnit ?? 0)))
    let cursor = 0
    const stops = keys.map((name) => {
        const pct = cursor
        cursor += (100 * legend.get(name)!) / sum
        return courseTone(name) + ' ' + pct + '% ' + cursor + '%'
    })
    return (
        <div className="tn-week">
            <div className="tn-weekbar">
                <Key title="上一周" act={() => shift((v) => v - 1)} disabled={offset <= -104}>
                    ◀
                </Key>
                <button onClick={() => shift(0)}>
                    {week && week > 0 && week <= 50 ? '第 ' + week + ' 周　' : ''}
                    {monday} ～ {dates[6].slice(5)}
                </button>
                <Key title="下一周" act={() => shift((v) => v + 1)} disabled={offset >= 104}>
                    ▶
                </Key>
                <button
                    onClick={() => {
                        shift(0)
                        focus(d.today)
                    }}
                >
                    本周
                </button>
                <button onClick={() => nav.go('calendar')}>完整日历</button>
                <button onClick={() => nav.toggle('chat')}>询问助手</button>
            </div>
            {!d.table?.startDate && (
                <p>{d.errors.table || '未取得有效课表。请在完整日历中获取课表并核对学期起始日期。'}</p>
            )}
            <div className="tn-weeklayout">
                {narrow ? (
                    <div className="tn-dayagenda">
                        <div role="group" aria-label="选择日期" className="tn-daypicker">
                            {dates.map((date, i) => (
                                <button
                                    type="button"
                                    key={date}
                                    aria-pressed={day === date}
                                    aria-label={'周' + '一二三四五六日'[i] + ' ' + date}
                                    className={date === d.today ? 'today' : ''}
                                    onClick={() => focus(date)}
                                >
                                    {'一二三四五六日'[i]}
                                    <b>{date.slice(8)}</b>
                                    {all.some((a) => a.date === date) && <i />}
                                </button>
                            ))}
                        </div>
                        {agenda.length ? (
                            agenda.map((item) => (
                                <div
                                    className="tn-entry"
                                    key={item.key}
                                    style={{ borderLeftColor: courseTone(item.title) }}
                                >
                                    <time>
                                        {item.allDay
                                            ? '全天'
                                            : when(item) + ' – ' + timeLabel(item.endMinute)}
                                        {item.course && (
                                            <span>
                                                第 {item.course.startUnit}
                                                {item.course.endUnit > item.course.startUnit
                                                    ? '–' + item.course.endUnit
                                                    : ''}{' '}
                                                节
                                            </span>
                                        )}
                                    </time>
                                    <strong style={{ color: courseTone(item.title) }}>{item.title}</strong>
                                    {item.location && <div>{item.location}</div>}
                                    {destinations(item.location).map((place) => (
                                        <button
                                            key={place.name}
                                            onClick={() => nav.locate(place.name, !place.id)}
                                        >
                                            <Icon name="map-pin" />
                                            {place.name}
                                        </button>
                                    ))}
                                </div>
                            ))
                        ) : (
                            <p>这一天没有课程或日程。</p>
                        )}
                    </div>
                ) : (
                    <div className="tn-weekscroll">
                        <div
                            className="tn-timetable"
                            role="group"
                            aria-label="每周课程表"
                            style={{
                                gridTemplateColumns: '72px ' + sizes.join(' '),
                                gridTemplateRows:
                                    '36px repeat(' +
                                    units.length +
                                    ',var(--period))' +
                                    (hasEvents ? ' auto' : '')
                            }}
                        >
                            <div className="tn-day tn-corner" style={{ gridColumn: 1, gridRow: 1 }}>
                                节次
                            </div>
                            {dates.map((day, i) => (
                                <div
                                    key={day}
                                    className={'tn-day' + (day === d.today ? ' today' : '')}
                                    style={{ gridColumn: i + 2, gridRow: 1 }}
                                >
                                    周{'一二三四五六日'[i]}　{day.slice(8)}
                                </div>
                            ))}
                            {units.map((u, i) => (
                                <div key={u} style={{ gridColumn: 1, gridRow: i + 2 }} className="tn-period">
                                    <small>{i + 1}</small>
                                    {u}
                                </div>
                            ))}
                            {dates.map((day, i) => (
                                <div
                                    className={'tn-daybody' + (day === d.today ? ' today' : '')}
                                    key={day}
                                    style={{ gridColumn: i + 2, gridRow: '2 / span ' + units.length }}
                                >
                                    {columns[i].map(({ item, lane, lanes, from, to }) => (
                                        <button
                                            key={item.key}
                                            type="button"
                                            className="tn-class"
                                            data-periods={to - from + 1}
                                            data-hint={item.title}
                                            data-value={'第 ' + from + '–' + to + ' 节　' + item.location}
                                            aria-label={
                                                item.title +
                                                ' 周' +
                                                '一二三四五六日'[i] +
                                                ' 第 ' +
                                                from +
                                                ' 至 ' +
                                                to +
                                                ' 节 ' +
                                                item.location
                                            }
                                            aria-pressed={current?.key === item.key}
                                            onClick={() => set(item.key)}
                                            style={{
                                                top: 'calc(' + (from - 1) + ' * var(--period) + 2px)',
                                                height: 'calc(' + (to - from + 1) + ' * var(--period) - 4px)',
                                                left: 'calc(' + (100 * lane) / lanes + '% + 2px)',
                                                width: 'calc(' + 100 / lanes + '% - 4px)',
                                                color: courseTone(item.title)
                                            }}
                                        >
                                            <b>{item.title}</b>
                                            {item.location && <small>{item.location}</small>}
                                        </button>
                                    ))}
                                </div>
                            ))}
                            {hasEvents && (
                                <>
                                    <div
                                        className="tn-period"
                                        style={{ gridRow: units.length + 2, gridColumn: 1 }}
                                    >
                                        日程
                                    </div>
                                    {dates.map((day, i) => (
                                        <div
                                            key={day}
                                            className="tn-week-events"
                                            style={{ gridColumn: i + 2, gridRow: units.length + 2 }}
                                        >
                                            {all
                                                .filter((a) => !a.course && a.date === day)
                                                .map((a) => (
                                                    <button
                                                        key={a.key}
                                                        aria-pressed={current?.key === a.key}
                                                        onClick={() => set(a.key)}
                                                    >
                                                        {a.title}
                                                        <small>{when(a)}</small>
                                                    </button>
                                                ))}
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    </div>
                )}
                <aside>
                    <h3 className="tn-week-total">
                        每周课时 <b>{sum} 节</b>
                    </h3>
                    <div className="tn-bars" aria-label="本周各日课时分布">
                        {counts.map((n, i) => (
                            <div
                                key={i}
                                data-empty={n === 0}
                                title={'周' + '一二三四五六日'[i] + '　' + n + ' 节'}
                            >
                                <b style={{ height: Math.max(2, (76 * n) / Math.max(...counts, 1)) }}>{n}</b>
                                <span>{'一二三四五六日'[i]}</span>
                            </div>
                        ))}
                    </div>
                    <h3>学时分布</h3>
                    {sum > 0 ? (
                        <>
                            <div
                                className="tn-wpie"
                                style={{ background: 'conic-gradient(' + stops.join(',') + ')' }}
                            />
                            {keys.map((name) => (
                                <p key={name} style={{ color: courseTone(name) }}>
                                    {name}{' '}
                                    <span style={{ whiteSpace: 'nowrap' }}>· {legend.get(name)} 节</span>
                                </p>
                            ))}
                        </>
                    ) : (
                        <p>本周没有课程记录。</p>
                    )}
                </aside>
            </div>
            {!narrow && current && (
                <div className="tn-selected">
                    <Badge index={titleIcon(current.title)} size={35} />
                    <strong>{current.title}</strong>
                    <span>
                        {current.date.slice(5)}
                        {'　'}
                        {current.allDay ? '全天' : when(current) + ' – ' + timeLabel(current.endMinute)}
                        {'　'}
                        <b className="tn-accent">{current.location}</b>
                    </span>
                    {targets.map((place) => (
                        <button key={place.name} onClick={() => nav.locate(place.name, !place.id)}>
                            {targets.length > 1 ? place.name : '地图定位'}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

export function TaskTree({ data: d, nav, initial }: { initial?: string } & BoardProps) {
    const [key, pick] = useState(initial)
    const [query, search] = useState('')
    const [scale, scaleTo] = useState(1)
    const [busy, working] = useState(false)
    const [error, fail] = useState('')
    const shown = d.todos.filter((a) => a.title.toLowerCase().includes(query.toLowerCase().trim()))
    const current = shown.find((a) => a.id === key) ?? shown[0]
    const pending = useRef<{ id: string } | null>(null)
    useLayoutEffect(() => {
        pending.current = null
        working(false)
        fail('')
        return () => { pending.current = null }
    }, [current?.id])
    async function mark() {
        if (!current || current.elearning || pending.current || d.errors.todos) return
        const request = { id: current.id }
        pending.current = request
        pick(request.id)
        const valid = () => pending.current === request
        working(true)
        fail('')
        try {
            const result = await d.toggleTask(current, valid)
            if (!valid()) return
            if (!result.ok) fail(result.error)
        } catch {
            if (valid()) fail('保存失败，请重试。')
        } finally {
            if (valid()) {
                pending.current = null
                working(false)
            }
        }
    }
    return (
        <div className="tn-tasktree">
            <div className="tn-treebar">
                <input
                    value={query}
                    placeholder="查找待办"
                    aria-label="查找待办"
                    onChange={(e) => search(e.target.value)}
                />
                <button onClick={() => nav.go('todos')}>管理待办</button>
                <div className="tn-treezoom">
                    <button
                        aria-label="缩小任务树"
                        disabled={scale <= 0.7}
                        onClick={() => scaleTo(Math.max(0.7, scale - 0.15))}
                    >
                        −
                    </button>
                    <button aria-label="任务树复位" onClick={() => scaleTo(1)}>
                        {Math.round(scale * 100)}%
                    </button>
                    <button
                        aria-label="放大任务树"
                        disabled={scale >= 1.75}
                        onClick={() => scaleTo(Math.min(1.75, scale + 0.15))}
                    >
                        ＋
                    </button>
                </div>
                <span>
                    已完成 {d.done} / {d.todos.length}
                </span>
            </div>
            <div className="tn-branches">
                <div className="tn-branch-canvas" style={{ zoom: scale }}>
                    <div className="tn-node root-node">
                        <Badge index={0} />
                        <strong>我的计划</strong>
                    </div>
                    <div className="tn-branches-grid">
                        {['有截止时间', '灵活安排'].map((name, i) => (
                            <div className="tn-branch" key={name}>
                                <div className="tn-node">
                                    <Badge index={i ? 3 : 5} />
                                    <strong>{name}</strong>
                                </div>
                                <div className="tn-twigs">
                                    {shown
                                        .filter((a) => !!a.dueDate === (i === 0))
                                        .map((a) => (
                                            <button
                                                className="tn-node"
                                                data-done={a.completed}
                                                data-hint={a.title}
                                                data-value={deadline(a, d.today)}
                                                data-urgent={
                                                    !a.completed && !!a.dueDate && a.dueDate <= d.today
                                                }
                                                aria-pressed={current?.id === a.id}
                                                key={a.id}
                                                onClick={() => {
                                                    pick(a.id)
                                                    fail('')
                                                }}
                                            >
                                                <Badge index={titleIcon(a.title)} size={54} />
                                                <strong>{a.title}</strong>
                                                <time>{deadline(a, d.today)}</time>
                                            </button>
                                        ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <aside key={current?.id} className="tn-taskdetail">
                {current ? (
                    <>
                        <h3>{current.title}</h3>
                        <div className="tn-selected">
                            <Badge index={titleIcon(current.title)} />
                            <span>
                                {current.completed
                                    ? '已完成'
                                    : (current.dueDate || '无截止日') + ' ' + current.dueTime}
                            </span>
                        </div>
                        <h4>待办详情</h4>
                        <p>{current.notes || '暂无备注'}</p>
                        {current.elearning ? (
                            <button onClick={() => nav.go('todos')}>打开待办查看课程作业</button>
                        ) : (
                            <button onClick={() => void mark()} disabled={busy || !!d.errors.todos}>
                                <Icon name="check" />
                                {current.completed ? '恢复待办' : '标为已完成'}
                            </button>
                        )}
                        {(d.errors.todos || error) && <p role="alert">{d.errors.todos || error}</p>}
                        <button onClick={() => nav.toggle('chat')}>发起聊天</button>
                    </>
                ) : (
                    <p>{d.errors.todos || (query ? '没有匹配项。' : '暂无待办，请在待办列表添加。')}</p>
                )}
            </aside>
        </div>
    )
}
