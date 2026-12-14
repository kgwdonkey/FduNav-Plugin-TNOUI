import { useState } from 'react'
import regions from './regions.json'
import { locations } from './model'
import type { Nav } from './ui'

const areas = [
    ['本部', '光华楼', '#59c7c2'],
    ['北区', '北区食堂', '#93afe9'],
    ['东区', '新闻学院教学楼', '#db9386'],
    ['邯郸路以南', '第六教学楼', '#dfc86a'],
    ['南区', '正大体育馆', '#85d890']
] as const
export function CampusInset({ nav }: { nav: Nav }) {
    const [hot, show] = useState(0)
    const [selected, site] = areas[hot]
    const count = locations.filter(
        (p) => p.zone === selected || (selected === '南区' && p.zone === '南区二期')
    ).length
    return (
        <section className="tn-inset">
            <header>
                邯郸校区　<span>分区定位</span>
                <small>{locations.length} 个地点</small>
            </header>
            <div className="tn-inset-main">
                <svg viewBox="-230 -130 1850 1740" aria-label="邯郸校区分区图">
                    {areas.map(([name, dest, tint], i) => (
                        <g
                            key={name}
                            onPointerEnter={() => show(i)}
                            onClick={() => nav.locate(dest, true)}
                            fill={tint}
                            fillOpacity={i === hot ? 0.68 : 0.19}
                            stroke={i === hot ? 'white' : tint}
                            strokeWidth={i === hot ? 21 : 13}
                        >
                            {regions[name].map((points, j) => (
                                <polygon key={j} points={points} />
                            ))}
                        </g>
                    ))}
                    <path d="M321 846L1306 500" stroke="#77bab899" strokeWidth="8" strokeDasharray="23 15" />
                    <text x="970" y="306" fontSize="167" fill="#f3df77" style={{ pointerEvents: 'none' }}>
                        ★
                    </text>
                </svg>
                <div>
                    {areas.map(([name, dest, tint], i) => (
                        <button
                            key={name}
                            style={{ color: tint }}
                            data-highlight={i === hot}
                            data-hint={'定位到' + dest}
                            onFocus={() => show(i)}
                            onPointerEnter={() => show(i)}
                            onClick={() => nav.locate(dest, true)}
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
