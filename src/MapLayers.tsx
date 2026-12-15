import { useState, useMemo, useEffect, useRef } from 'react'
import type { PluginClient } from './sdk'
import { Panel } from './Window'
import { byName, findPlaces } from './model'
import {
    groups,
    keys,
    labelsByLayer,
    layerOf,
    labelOn,
    readLayers,
    toggleLayer,
    togglePoint,
    layerPreset,
    defaults,
    type Layers
} from './layers'
import { siteTitles, siteIds, type Site, type Place } from './atlas'
const key = 'map-layers-v1'
export function useMapLayers(client: PluginClient, report: (s: string) => void) {
    const [layers, set] = useState<Layers>(defaults)
    const touched = useRef(false),
        queue = useRef(Promise.resolve())
    useEffect(() => {
        let alive = true
        void client.storage
            .get(key)
            .then((v) => {
                if (alive && !touched.current) set(readLayers(v, byName))
            })
            .catch(() => {
                if (alive) report('未读到图层偏好，暂用默认显示。')
            })
        return () => {
            alive = false
        }
    }, [client, report])
    function change(next: Layers) {
        touched.current = true
        set(next)
        queue.current = queue.current
            .then(() => client.storage.set(key, next))
            .catch(() => report('图层设置未能保存，本次窗口仍然生效。'))
    }
    return { layers, change }
}
export function LayerPanel({
    value,
    change,
    site,
    close
}: {
    value: Layers
    change: (next: Layers) => void
    site: Site
    close: () => void
}) {
    const [mode, tab] = useState<'layers' | 'labels'>('layers')
    const [area, viewArea] = useState<Site>(site)
    const [q, search] = useState('')
    const [onlyChanges, filter] = useState(false)
    const custom = Object.keys(value.individual).length
    const results = useMemo(
        () =>
            mode === 'labels'
                ? findPlaces(q, '全部', area, area).filter(
                      (p) => !onlyChanges || Object.hasOwn(value.individual, p.name)
                  )
                : [],
        [mode, q, area, onlyChanges, value.individual]
    )
    const count = keys.filter((k) => value.flags[k]).length
    return (
        <Panel
            kind="tn-filter-window"
            size="column"
            id="map-layers"
            title="地图图层"
            closeName="关闭地图图层"
            close={close}
            extra={
                <small>
                    {count} / {keys.length}
                </small>
            }
        >
            <div className="tn-filter-head">
                <div className="tn-filter-tabs">
                    <button aria-pressed={mode === 'layers'} onClick={() => tab('layers')}>
                        分类显示
                    </button>
                    <button aria-pressed={mode === 'labels'} onClick={() => tab('labels')}>
                        单独地名{custom ? ' · ' + custom : ''}
                    </button>
                </div>
                {mode === 'layers' ? (
                    <div className="tn-presets" aria-label="快速选择">
                        {(
                            [
                                ['all', '全部显示'],
                                ['study', '上课'],
                                ['travel', '出行'],
                                ['minimal', '精简'],
                                ['none', '全关']
                            ] as const
                        ).map(([k, label]) => (
                            <button key={k} onClick={() => change(layerPreset(k))}>
                                {label}
                            </button>
                        ))}
                    </div>
                ) : (
                    <>
                        <div className="tn-presets">
                            {siteIds.map((s) => (
                                <button
                                    key={s}
                                    aria-pressed={s === area}
                                    onClick={() => {
                                        viewArea(s)
                                        search('')
                                    }}
                                >
                                    {siteTitles[s]}
                                </button>
                            ))}
                        </div>
                        <input
                            type="search"
                            aria-label="查找单独地名"
                            placeholder="输入地名、教室号或道路名"
                            value={q}
                            onChange={(e) => search(e.target.value)}
                        />
                        <button aria-pressed={onlyChanges} onClick={() => filter(!onlyChanges)}>
                            仅看单独设置
                        </button>
                    </>
                )}
            </div>
            {mode === 'layers' ? (
                <div className="tn-filter-list" key="groups">
                    {groups.map(([name, items]) => (
                        <section key={name}>
                            <h3>{name}</h3>
                            <div className="tn-filter-cells">
                                {items.map(([k, label]) => (
                                    <button
                                        key={k}
                                        data-layer={k}
                                        role="switch"
                                        aria-checked={value.flags[k]}
                                        onClick={() => change(toggleLayer(value, k, byName))}
                                    >
                                        <i aria-hidden />
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            ) : (
                <div className="tn-filter-list" key={area + q + onlyChanges}>
                    {results.map((p: Place) => (
                        <button
                            className="tn-filter-place"
                            key={p.name}
                            role="switch"
                            aria-checked={labelOn(p, value)}
                            aria-label={p.name}
                            data-custom={Object.hasOwn(value.individual, p.name)}
                            onClick={() => change(togglePoint(value, p))}
                        >
                            <i aria-hidden />
                            <span>{p.name}</span>
                            <small>{labelsByLayer.get(layerOf(p))}</small>
                        </button>
                    ))}
                    {!results.length && <p>没有匹配的地名</p>}
                </div>
            )}
            <div className="tn-filter-foot">
                <small>
                    {mode === 'layers'
                        ? '四校区共用。隐藏标签后，仍可搜索或点选楼体。'
                        : '单独设置优先，切换相应分类后随分类显示。'}
                </small>
                <button onClick={() => change(mode === 'layers' ? defaults() : { ...value, individual: {} })}>
                    {mode === 'layers' ? '恢复默认' : '清空单独设置'}
                </button>
            </div>
        </Panel>
    )
}
