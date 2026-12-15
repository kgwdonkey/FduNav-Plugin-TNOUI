import { libraryInfo } from './campus'
import { maps, siteTitles, roofY, type Site } from './atlas'
import { CampusInset } from './Inset'
import { destinations } from './model'
import { timeLabel } from '@host/shared/calendar'
import { Action, Badge, Label, Icon, type BoardProps } from './ui'
import { when } from './data'
import { useCard } from './Card'
import { titleIcon, deadline } from './model'

function Feed({ data: d, nav }: BoardProps) {
    const top = d.notices.slice(0, 3)
    return (
        <Label title="校园公告" icon="notices">
            {top.map((n) => (
                <button
                    type="button"
                    key={n.sourceId + n.url}
                    className="tn-bulletin"
                    onClick={() => nav.notice(n)}
                >
                    <img src="./media/s7.png" alt="" />
                    <span>
                        <b>{n.title}</b>
                        <small>
                            {n.sourceName}　{n.published}
                            {!n.read && <span className="tn-number">　◆ 未读</span>}
                        </small>
                    </span>
                </button>
            ))}
            <Action
                icon="docs"
                title={top.length ? '全部通知' : '查看通知'}
                value={String(d.notices.length)}
                onClick={() => nav.toggle('notices')}
            />
            <Action icon="chat" title="询问校园助手" onClick={() => nav.toggle('chat')} />
        </Label>
    )
}
function CampusPortrait({ site, wide = false }: { site: Site; wide?: boolean }) {
    if (site === 'handan')
        return (
            <img
                src={wide ? './media/Guanghua-Roalood.jpg' : './media/Guanghua-Xie.jpg'}
                alt="复旦大学光华楼"
            />
        )
    const map = maps[site],
        p = map.places.find((v) => v.name === map.major[0])!
    const width = wide ? 350 : 120,
        height = wide ? 100 : 155
    const u = (p.x + 750 - width / 2) / (3072 - width),
        v = (p.y - roofY(p, true) + 710 - height / 2) / (2816 - height)
    return (
        <img
            src={'./atlas/' + site + '-air.webp'}
            alt={siteTitles[site] + '校区斜俯视图'}
            style={{ objectFit: 'none', objectPosition: u * 100 + '% ' + v * 100 + '%' }}
        />
    )
}
function Agenda({ data: d, nav }: BoardProps) {
    const item = d.next
    return (
        <Label title="课程与日程" icon="calendar">
            <div className="tn-portrait-band">
                <CampusPortrait site={nav.site} wide />
                <span>{d.week ? '第 ' + d.week + ' 教学周' : siteTitles[nav.site] + '校区'}</span>
            </div>
            {item ? (
                <button className="tn-next" onClick={() => nav.toggle('calendar')}>
                    <Badge index={titleIcon(item.title)} size={35} />
                    <div>
                        <b className="tn-course-title">{item.title}</b>
                        <small>
                            <span className="tn-number">{when(item)}</span>　
                            <span className="tn-accent">{item.location || '日程'}</span>
                        </small>
                    </div>
                    <em>
                        {item.allDay
                            ? '全天'
                            : item.startMinute <= d.minute
                              ? '进行中'
                              : item.startMinute - d.minute + ' 分钟后'}
                    </em>
                </button>
            ) : (
                <p>
                    {d.loading
                        ? '正在载入今日安排…'
                        : d.errors.table || d.errors.events
                          ? '日程暂不可用，请刷新。'
                          : d.table
                            ? '今天没有后续安排。'
                            : '打开日历获取课表，或点击顶栏刷新。'}
                </p>
            )}
            {d.items
                .filter((a) => a !== item && (a.allDay || a.endMinute > d.minute))
                .slice(0, 2)
                .map((a) => (
                    <Action
                        key={a.key}
                        title={a.title}
                        value={when(a)}
                        icon="book"
                        onClick={() => nav.toggle('calendar')}
                    />
                ))}
            <Action
                icon="calendar"
                title="查看本周课表"
                value={d.errors.table ? '课表待刷新' : '今日 ' + d.items.length + ' 项'}
                onClick={() => nav.layout('week')}
            />
        </Label>
    )
}
export function Decisions(props: BoardProps) {
    const { data: d, nav } = props
    return (
        <div className="tn-desk-body">
            <div className="tn-trigger">
                <b>❯ 事件</b>
                <button onClick={() => nav.toggle('daily')}>校园日报</button>
                <button onClick={() => nav.toggle('notices')}>校园通知</button>
            </div>
            <Agenda {...props} />
            <Label title="待办事项" icon="todo">
                <button className="tn-progress" onClick={() => nav.toggle('tree')} title="打开国策式任务树">
                    <div>
                        完成进度{' '}
                        <strong>
                            <span className="tn-positive">{d.done}</span> /{' '}
                            <span className="tn-number">{d.todos.length}</span>
                        </strong>
                    </div>
                    <progress aria-label="待办完成进度" max={d.todos.length || 1} value={d.done} />
                </button>
                {d.pending.slice(0, 3).map((a) => (
                    <Action
                        icon="square-pen"
                        key={a.id}
                        title={a.title}
                        value={deadline(a, d.today)}
                        warn={!!a.dueDate && a.dueDate <= d.today}
                        onClick={() => nav.task(a.id)}
                    />
                ))}
                <Action
                    title="管理待办"
                    icon="todo"
                    value={d.pending.length + ' 项未完成'}
                    onClick={() => nav.toggle('todos')}
                />
            </Label>
            <Feed {...props} />
            <Label title="邮件速览" icon="mail">
                {d.mail?.items.slice(0, 3).map((m) => (
                    <Action
                        key={m.accountId + m.id}
                        title={m.subject || '无主题'}
                        icon="mail"
                        value={m.read ? '' : '未读'}
                        onClick={() => nav.mail(m)}
                    />
                ))}
                <Action icon="inbox" title="打开邮箱" onClick={() => nav.toggle('mail')} />
            </Label>
            <Action icon="dashboard" title="自定义仪表盘组件" onClick={() => nav.toggle('desk')} />
            <Errors {...props} />
        </div>
    )
}
export function Errors({ data, nav }: BoardProps) {
    const errors = Object.values(data.errors).filter(Boolean)
    return errors.length ? (
        <details className="tn-errors">
            <summary>有 {errors.length} 项数据未能更新</summary>
            {errors.map((e, i) => (
                <p key={i}>{e}</p>
            ))}
            <button onClick={data.refresh}>重试</button>{' '}
            <button onClick={() => nav.toggle('settings')}>设置</button>
        </details>
    ) : null
}
function Policy({
    icon,
    caption,
    value,
    click,
    bar
}: {
    icon: number
    caption: string
    value: string
    click: () => void
    bar?: number
}) {
    return (
        <button title={caption + ' · ' + value} className="tn-policy" onClick={click}>
            <img alt="" src={`./media/s${icon}.png`} />
            <span>
                <b>{caption}</b>
                <small>{value}</small>
                {bar !== undefined ? <progress max={1} value={bar} /> : <i />}
            </span>
        </button>
    )
}
export function Overview({ data: d, nav }: BoardProps) {
    const card = useCard()
    const n = d.next,
        first = d.pending[0]
    const ratio = d.done / Math.max(d.todos.length, 1)
    const lib = libraryInfo(siteTitles[nav.site] + '校区', d.library)?.count
    return (
        <div className="tn-a-body">
            <div className="tn-profile">
                <button className="tn-photo" onClick={() => nav.toggle('area')}>
                    <CampusPortrait site={nav.site} />
                    <b>{siteTitles[nav.site]}校区</b>
                </button>
                <button className="tn-course" onClick={() => nav.toggle('calendar')}>
                    <Badge index={n ? titleIcon(n.title) : 'calendar'} size={44} />
                    <span>
                        <small>
                            {n
                                ? n.allDay
                                    ? '全天'
                                    : when(n) + ' – ' + timeLabel(n.endMinute)
                                : d.items.length
                                  ? '今日课程已结束'
                                  : '今天没有排课'}
                        </small>
                        <b>{n?.title || '查看日历'}</b>
                    </span>
                </button>
                <section className="tn-icons">
                    <h4>
                        日程一览 <small>{d.items.length} 项</small>
                    </h4>
                    <div>
                        {d.items.length ? (
                            d.items.slice(0, d.items.length > 4 ? 3 : 4).map((a) => (
                                <button
                                    aria-label={a.title}
                                    key={a.key}
                                    title={when(a) + ' ' + a.title}
                                    data-hint={a.title}
                                    data-value={when(a) + '　' + a.location}
                                    onClick={() => nav.toggle('calendar')}
                                >
                                    <Badge index={titleIcon(a.title)} size={28} />
                                    <time>{when(a)}</time>
                                </button>
                            ))
                        ) : (
                            <small>暂无日程</small>
                        )}
                        {d.items.length > 4 && (
                            <button
                                className="tn-more-items"
                                aria-label="全部日程"
                                onClick={() => nav.toggle('calendar')}
                            >
                                +{d.items.length - 3}
                            </button>
                        )}
                    </div>
                </section>
                <button className="tn-term" onClick={() => nav.layout('week')}>
                    <Icon name="calendar" />
                    <span>
                        {d.table?.semesters.find((a) => a.id === d.table?.semesterId)?.name || '校园日历'}{' '}
                        <small>
                            {d.week ? '第 ' + d.week + ' 周　' : ''}
                            {d.today}
                        </small>
                    </span>
                </button>
                <div className="tn-book">
                    <h4>{n?.course ? '上课地点' : n ? '日程地点' : '校园地图'}</h4>
                    <button onClick={() => (n ? nav.toggle('calendar') : nav.layout('campus'))}>
                        <b>{n ? n.location || '未指定地点' : '四校区总览'}</b>
                        <small>
                            {n?.course
                                ? '第 ' + n.course.startUnit + '–' + n.course.endUnit + ' 节'
                                : n
                                  ? '查看日程'
                                  : '查看校区与楼宇'}
                        </small>
                    </button>
                    <h4>下一项待办</h4>
                    <button onClick={() => (first ? nav.task(first.id) : nav.toggle('todos'))}>
                        <b>{first?.title || '暂无未办事项'}</b>
                        <small>{first ? deadline(first, d.today) : '管理待办'}</small>
                    </button>
                </div>
                <button className="tn-pie" onClick={() => nav.toggle('tree')}>
                    待办进度
                    <i style={{ background: `conic-gradient(#75b577 ${ratio * 360}deg,#497082 0)` }} />
                    <small>
                        已完成 {d.done} / {d.todos.length}
                    </small>
                </button>
            </div>
            <div className="tn-switches">
                <button onClick={() => nav.toggle('daily')}>校园日报</button>
                <button onClick={() => nav.layout('week')}>周课表</button>
                <button onClick={() => nav.toggle('chat')}>发起聊天</button>
            </div>
            <div className="tn-policies">
                <Label title="校园服务" icon="dashboard">
                    <div className="tn-pgrid">
                        <Policy
                            icon={7}
                            caption="校园通知"
                            value={
                                d.errors.notices
                                    ? '暂不可用'
                                    : d.notices.filter((i) => !i.read).length + ' 条未读'
                            }
                            click={() => nav.toggle('notices')}
                        />
                        <Policy
                            icon={10}
                            caption="校内邮箱"
                            value={d.mail?.configured ? d.mail.items.length + ' 封速览' : '查看邮箱'}
                            click={() => nav.toggle('mail')}
                        />
                        <Policy
                            icon={11}
                            caption="校园卡"
                            value={card.value?.balance || '手动查询'}
                            click={() => nav.toggle('card')}
                        />
                        <Policy
                            icon={13}
                            caption="图书馆"
                            value={lib == null ? '查询人数' : lib + ' 人在馆'}
                            click={() => nav.toggle('area')}
                        />
                    </div>
                </Label>
                <Label title="学习安排" icon="book">
                    <div className="tn-pgrid">
                        <Policy
                            icon={0}
                            caption="课程安排"
                            value={'今天 ' + d.items.filter((a) => a.course).length + ' 门'}
                            click={() => nav.toggle('calendar')}
                        />
                        <Policy
                            icon={6}
                            caption="待办清单"
                            value={d.pending.length ? d.pending.length + ' 项未完成' : '没有未完成事项'}
                            bar={ratio}
                            click={() => nav.toggle('todos')}
                        />
                    </div>
                </Label>
                <Action icon="panel" title="自定义仪表盘组件" onClick={() => nav.toggle('desk')} />
                <Errors data={d} nav={nav} />
            </div>
        </div>
    )
}
export function Compact({ data: d, nav }: BoardProps) {
    return (
        <div className="tn-compact">
            <CampusInset nav={nav} />
            <div className="tn-switches">
                <button onClick={() => nav.toggle('notices')}>通知</button>
                <button onClick={() => nav.toggle('calendar')}>日历</button>
                <button onClick={() => nav.toggle('chat')}>聊天</button>
            </div>
            {d.items.slice(0, 4).map((a) => {
                const places = destinations(a.location)
                const p = places[0]
                if (places.length > 1)
                    return (
                        <div key={a.key} className="tn-entry">
                            <time>{when(a)}</time>
                            <strong>{a.title}</strong>
                            {places.map((place) => (
                                <button key={place.name} onClick={() => nav.locate(place.name, !place.id)}>
                                    <Icon name="map-pin" />
                                    {place.name}
                                </button>
                            ))}
                        </div>
                    )
                return (
                    <Action
                        key={a.key}
                        title={a.title}
                        value={p ? p.name + ' · ' + when(a) : when(a)}
                        icon={p ? 'map-pin' : 'book'}
                        onClick={() => (p ? nav.locate(p.name, !p.id) : nav.toggle('calendar'))}
                    />
                )
            })}
            <Action icon="compass" title="校区与楼宇" onClick={() => nav.toggle('area')} />
        </div>
    )
}
