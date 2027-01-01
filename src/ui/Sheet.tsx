import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { Icon } from './bits'

const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Selaimen oma modaali: kohdistus pysyy sisällä ja palaa avaajaan, Esc sulkee.
 * close() sulkee animaation kanssa, ja vasta sen jälkeen kutsutaan onClose.
 */
export function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const leaving = useRef(false)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true })
  }, [])
  const close = () => {
    const d = ref.current
    if (!d || leaving.current) return
    leaving.current = true
    if (calmMotion()) return d.close()
    d.classList.add('leaving')
    setTimeout(() => d.close(), 170)
  }
  return {
    close,
    props: {
      ref,
      onClose,
      onCancel: (e: Event) => {
        e.preventDefault()
        close()
      },
      // Sisältö täyttää ikkunan, joten osuma ikkunaan itseensä on osuma taustaan.
      onClick: (e: MouseEvent) => {
        if (e.target === ref.current) close()
      },
    },
  }
}

/** Alhaalta nouseva lehti. Sulkeutuu rastista, taustasta, Escillä tai vetämällä yläreunasta alas. */
export function Sheet({ title, onClose, children }: { title: ComponentChildren; onClose: () => void; children: ComponentChildren }) {
  const { close, props } = useModal(onClose)
  const from = useRef<number | null>(null)
  const pull = (y: number) => {
    const d = props.ref.current
    if (d) d.style.translate = y > 0 ? `0 ${y}px` : ''
  }
  const drop = (e: PointerEvent) => {
    if (from.current === null) return
    const far = e.clientY - from.current > 90
    from.current = null
    if (far && e.type === 'pointerup') close()
    else pull(0)
  }
  return (
    <dialog class="sheet" aria-labelledby="sheet-title" {...props}>
      <div class="sheet-body">
        <header
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return
            from.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => from.current !== null && pull(e.clientY - from.current)}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <h2 id="sheet-title" tabIndex={-1} data-first>
            {title}
          </h2>
          <button type="button" class="close" onClick={close} aria-label="Sulje">
            <Icon name="close" size={22} />
          </button>
        </header>
        <div class="sheet-scroll">{children}</div>
      </div>
    </dialog>
  )
}
