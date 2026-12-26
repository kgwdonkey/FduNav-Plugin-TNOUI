import { host } from './services'
import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import type { CampusCardBalance } from '@host/shared/campus-card'
import { Icon } from './ui'

function useBalance() {
    const [value, set] = useState<CampusCardBalance>()
    const [status, show] = useState<'query' | 'records' | ''>('')
    const [error, fail] = useState('')
    const pending = useRef(false)
    async function request(action: 'query' | 'records') {
        if (pending.current) return
        pending.current = true
        show(action)
        fail('')
        try {
            if (action === 'records') {
                const r = await host.campusCard.openRecords()
                if (!r.ok) fail(r.error)
            } else {
                const r = await host.campusCard.balance(true)
                if (r.ok) set(r.data)
                else fail(r.error)
            }
        } catch {
            fail('暂时无法连接校园卡服务，请稍后再试。')
        } finally {
            pending.current = false
            show('')
        }
    }
    return { value, status, error, request }
}
const CardContext = createContext<ReturnType<typeof useBalance> | null>(null)
export function CardSession({ children }: { children: ReactNode }) {
    return <CardContext.Provider value={useBalance()}>{children}</CardContext.Provider>
}
export function useCard() {
    return useContext(CardContext)!
}
// Only an explicit click on this control may initiate an interactive card request.
// The dashboard and the separate card panel share the same, account-scoped instance.
export function CampusCardWidget() {
    const { value, status, error, request } = useCard()
    return (
        <div className="tn-card-service" aria-busy={!!status}>
            <div className="dashboard-widget-heading">
                <h2>
                    <Icon name="card" />
                    校园卡余额
                </h2>
                <button
                    type="button"
                    className="dashboard-card-refresh"
                    disabled={!!status}
                    onClick={() => void request('query')}
                >
                    <Icon name="refresh" />
                    {status === 'query' ? '查询中…' : value ? '刷新余额' : '查询余额'}
                </button>
            </div>
            <div className="dashboard-card-balance" aria-live="polite">
                <strong>{value ? '¥ ' + value.balance.replace(/^[¥￥]\s*/, '') : '—'}</strong>
            </div>
            <p className="dashboard-widget-caption">
                {value
                    ? '上次查询　' + new Date(value.updatedAt).toLocaleString('zh-CN')
                    : '手动查询时可能需要校园卡身份验证。'}
            </p>
            {error && (
                <p className="tn-negative" role="alert">
                    {error}
                </p>
            )}
            <button
                type="button"
                className="dashboard-card-records"
                disabled={!!status}
                onClick={() => void request('records')}
            >
                查看消费记录 <Icon name="chevron" />
            </button>
        </div>
    )
}
