// The experiment Grow with your pulse (Grow tab): the person's heart is the clock. Each beat grows the veins one step,
// and a longer wait between two beats grows a longer step. A resting pulse varies by a few hundredths, too little to see
// in a vein, so the step varies three times as much.

// Quicker than this is a bounce of the finger, not a beat (over 220 a minute).
export const BOUNCE_MS = 270
// Longer than this is a rest, or beats missed (under 30 a minute): it says nothing about the pulse.
export const REST_MS = 2000
// How far a beat may stretch or shrink its step, so veins stay as the settings mean them.
export const REACH = 0.3
const SHOWN = 3
const RECENT = 8

/** One session's beats: when they came, and how long a step each one grew, as a share of the segment length. */
export class Pulse {
  steps: number[] = []
  private last = -Infinity
  private waits: number[] = []

  /** A beat at a time in ms. Its step as a share of the segment length, or null when it came too soon to be a beat. */
  beat(at: number): number | null {
    const wait = at - this.last
    if (wait < BOUNCE_MS) return null
    this.last = at
    let share = 1
    if (wait <= REST_MS) {
      const recent = this.waits.slice(-RECENT)
      if (recent.length) share = Math.min(1 + REACH, Math.max(1 - REACH, 1 + SHOWN * ((wait * recent.length) / recent.reduce((a, b) => a + b, 0) - 1)))
      this.waits.push(wait)
    }
    this.steps.push(share)
    return share
  }

  /** Beats a minute over the whole session, resting aside; null until there are enough to say. */
  get rate(): number | null {
    return this.waits.length < 4 ? null : Math.round((60_000 * this.waits.length) / this.waits.reduce((a, b) => a + b, 0))
  }
}

const beats = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'beat' : 'beats'}`

/** What the session made so far. steps: every step the veins have grown, yours or not. */
export function soFar(n: number, rate: number | null, steps: number, done: boolean): string {
  const pace = rate ? `, about ${rate} a minute` : ''
  if (!done) return `${beats(n)}${pace}.`
  const next = ' Press Surface, above the model, to see its tubes.'
  return (n >= steps ? `Grown by ${beats(n)} of your heart${pace}.` : `${n.toLocaleString('en-US')} of its ${steps.toLocaleString('en-US')} steps are beats of your heart${pace}.`) + next
}
