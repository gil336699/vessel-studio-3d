import { useEffect, useRef, useState } from 'react'
import { typingIn, takesSpace } from '../lib/keys'
import { Pulse, soFar } from './pulse'

// The bar above the dock while the experiment is open: the place to press, what to do, and a vein with a dot for each
// beat, as far apart as the steps they grew.

const DOTS = 40, UNIT = 7

function Vein({ steps }: { steps: number[] }) {
  const shown = steps.slice(-DOTS), at = [4]
  for (const s of shown) at.push(at[at.length - 1] + s * UNIT)
  const width = (DOTS * 1.3 + 1) * UNIT
  return <svg className="pulse-vein" viewBox={`0 0 ${width} 10`} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
    <path d={`M4 5H${at[at.length - 1].toFixed(1)}`} />
    {at.map((x, i) => <circle key={i} cx={x.toFixed(1)} cy="5" r={i === at.length - 1 ? 3 : 1.8} />)}
  </svg>
}

export default function PulseBar({ onBeat, onClose, step, busy, done, off }: {
  // Grows one step this share of the segment length long. step: the veins' steps so far. busy: a step is still growing.
  // off: why it can't grow.
  onBeat: (share: number) => void; onClose: () => void; step: number; busy: boolean; done: boolean; off: string | false
}) {
  const [session, setSession] = useState(() => ({ pulse: new Pulse(), from: step, n: 0 }))
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    button.current?.focus({ preventScroll: true })
    // On a small screen the bar opens far above the button that opened it. The bar is at the bottom of the view.
    button.current?.closest('.center')?.scrollIntoView({ block: 'end' })
    return () => { if (document.activeElement === document.body) opener?.focus({ preventScroll: true }) }
  }, [])
  // Undo, Reset or a preset took the veins back, or a project brought others: the count starts again from there. A few
  // steps more are the Step button's, and keep it.
  const end = session.from + session.n, moved = !busy && (step > end + 20 || (step < end && !done))
  const mine = moved ? 0 : Math.min(session.n, busy ? Infinity : step - session.from)

  const beat = (at: number) => {
    if (off) return
    const now = moved ? { pulse: new Pulse(), from: step, n: 0 } : session
    const share = now.pulse.beat(at)
    if (share === null) return
    setSession({ ...now, n: now.n + 1 })
    onBeat(share)
  }

  // A click on another button takes the focus, and Space would press that button again: the focus comes back to Beat. The
  // keyboard's own moves and presses stay where they are.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const at = event.target instanceof Element ? event.target.closest('button, summary, [type=checkbox]') : null
      if (!at || !event.detail || at.closest('.pulse-bar')) return
      window.setTimeout(() => { if (!document.querySelector('[aria-modal]')) button.current?.focus({ preventScroll: true }) }, 0)
    }
    window.addEventListener('click', onClick)
    return () => window.removeEventListener('click', onClick)
  }, [])

  // Space beats as it goes down, not as it comes up, wherever the focus is, but for a control that Space presses.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[aria-modal]')) return
      if (typingIn(target) || (takesSpace(target) && target !== button.current)) return
      event.preventDefault(); event.stopPropagation()
      if (!event.repeat) beat(event.timeStamp)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const { pulse } = session
  return <div className="pulse-bar glass" role="group" aria-label="Grow with your pulse">
    <button ref={button} type="button" className="primary pulse-press" aria-disabled={off ? true : undefined}
      onPointerDown={event => { if (event.button === 0) beat(event.timeStamp) }}
      onClick={event => { event.currentTarget.focus({ preventScroll: true }); if (event.detail === 0) beat(event.timeStamp) }}>
      {mine > 0 && !off && <span key={mine} className="pulse-ring" aria-hidden="true" />}Beat</button>
    <div className="pulse-words">
      <p role="status" aria-live={done ? 'polite' : 'off'}>{mine ? soFar(mine, pulse.rate, step, done) : off || <>Find your pulse at your wrist or neck. Press Beat<span className="pulse-keys"> or Space</span> each time you feel it.</>}</p>
      <Vein steps={mine ? pulse.steps : []} />
    </div>
    <button type="button" className="pulse-done" onClick={onClose}>Done</button>
  </div>
}
