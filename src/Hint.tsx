import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
type Help = { name: string; value?: string; x: number; y: number; mark: boolean }
export function HintLayer() {
    const [hint, set] = useState<Help | null>(null)
    useEffect(() => {
        let timer = 0,
            active: HTMLElement | null = null
        function clear() {
            clearTimeout(timer)
            active = null
            set(null)
        }
        function enter(e: PointerEvent) {
            const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-hint]') : null
            if (active === el) return
            clear()
            if (!el || e.buttons || e.pointerType === 'touch') return
            active = el
            timer = window.setTimeout(() => {
                if (!el.isConnected || !el.matches(':hover') || el.closest('[inert]')) return
                const { left, top, bottom } = el.getBoundingClientRect()
                set({
                    name: el.dataset.hint ?? '',
                    value: el.dataset.value,
                    x: Math.max(5, Math.min(innerWidth - 277, left + 17)),
                    y: bottom + 128 > innerHeight ? Math.max(0, top - 118) : bottom + 5,
                    mark: el.classList.contains('tn-mark')
                })
            }, 230)
        }
        document.addEventListener('pointerover', enter)
        window.addEventListener('pointerdown', clear, true)
        window.addEventListener('keydown', clear)
        window.addEventListener('blur', clear)
        window.addEventListener('scroll', clear, true)
        document.addEventListener('pointerleave', clear)
        return () => {
            clearTimeout(timer)
            document.removeEventListener('pointerover', enter)
            window.removeEventListener('pointerdown', clear, true)
            window.removeEventListener('keydown', clear)
            window.removeEventListener('blur', clear)
            window.removeEventListener('scroll', clear, true)
            document.removeEventListener('pointerleave', clear)
        }
    }, [])
    return hint
        ? createPortal(
              <div className="tn-map-tip" role="tooltip" style={{ left: hint.x, top: hint.y }}>
                  {hint.mark ? (
                      <>
                          <strong>复旦大学</strong>
                          <p>
                              <em>点击</em>切换<b>校园总览</b>　<kbd>Q</kbd>
                          </p>
                          <p>
                              <em>右键点击</em>打开<b>应用目录</b>
                          </p>
                      </>
                  ) : (
                      <>
                          <b>{hint.name}</b>
                          {hint.value && <p>{hint.value}</p>}
                          {hint.name === '检索地点' && (
                              <>
                                  　<kbd>F</kbd>
                              </>
                          )}
                          {hint.name === '关闭面板' && (
                              <>
                                  　<kbd>Esc</kbd>
                              </>
                          )}
                      </>
                  )}
              </div>,
              document.body
          )
        : null
}
