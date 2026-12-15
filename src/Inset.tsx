import { useState } from 'react'
import { maps, siteTitles, siteIds, surveyBounds } from './atlas'
import type { Nav } from './ui'
const colors = ['#59c7c2', '#93afe9', '#db9386', '#dfc86a', '#85d890', '#bb95ec', '#dc9870']
export function CampusInset({ nav }: { nav: Nav }) {
    const id = nav.site
    const [active, setActive] = useState('')
    const { regions, anchors, places, focus } = maps[id]
    const areas = Object.keys(regions)
    const hot = Math.max(0, areas.indexOf(active))
    const selected = areas[hot],
        site = anchors[hot]
    const count = places.filter(
        (p) => p.zone === selected || (selected === '南区' && p.zone === '南区二期')
    ).length
    const box = surveyBounds[id]
    const unit = Math.max(box[2], box[3]) / 170
    return (
        <section className="tn-inset">
            <header>
                {siteTitles[id]}校区　<span>分区定位</span>
                <small>{places.length} 个地点</small>
            </header>
            <div className="tn-site-tabs" role="group" aria-label="选择分区图">
                {siteIds.map((s) => (
                    <button
                        key={s}
                        onClick={() => {
                            setActive('')
                            nav.enter(s, true)
                        }}
                        aria-pressed={id === s}
                    >
                        {siteTitles[s]}
                    </button>
                ))}
            </div>
            <div className="tn-inset-main">
                <svg viewBox={box.join(' ')} aria-label={siteTitles[id] + '校区分区图'}>
                    {areas.map((name, i) => (
                        <g
                            key={name}
                            onPointerEnter={() => setActive(name)}
                            onClick={() => nav.locate(anchors[i], true)}
                            fill={colors[i % colors.length]}
                            fillOpacity={i === hot ? 0.68 : 0.19}
                            stroke={i === hot ? 'white' : colors[i % colors.length]}
                            strokeWidth={(i === hot ? 1.7 : 1) * unit}
                        >
                            {regions[name].map((points, j) => (
                                <polygon key={j} points={points} />
                            ))}
                        </g>
                    ))}
                    <circle cx={focus.x} cy={focus.y} r={3 * unit} fill="#f8d968" pointerEvents="none" />
                </svg>
                <div>
                    {areas.map((name, i) => (
                        <button
                            key={name}
                            style={{ color: colors[i % colors.length] }}
                            data-highlight={i === hot}
                            data-hint={'定位到' + anchors[i]}
                            onFocus={() => setActive(name)}
                            onPointerEnter={() => setActive(name)}
                            onClick={() => nav.locate(anchors[i], true)}
                        >
                            {name}
                            <span>▶</span>
                        </button>
                    ))}
                </div>
            </div>
            <footer>
                <b>{selected}</b>　{count} 处　·　<span>点击</span>定位到<strong>{site}</strong>
            </footer>
        </section>
    )
}
