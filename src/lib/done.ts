// What the status says once growth has stopped.
import type { Growth } from './design'

const count = (n: number) => n.toLocaleString('en-US')

// left: attractors not used up. missed: used up with no vein near them (the engine's missed()). rootless: of those left,
// on a part of the model with no root. several: two or three systems. rise: Min rise, degrees.
export type DoneCounts = { left: number; total: number; missed: number; rootless: number; several: boolean; rise: number }

// Attractors on a separate piece of the model with no root (of their own system, with two or three): veins never cross
// from one piece to another, so only a root there reaches them.
const rootlessText = ({ left, rootless, several }: DoneCounts) =>
  `Stopped: ${rootless >= left ? `all ${count(left)}` : `${count(rootless)} of the ${count(left)}`} attractors left ${rootless === 1 && left > 1 ? 'is' : 'are'} on a part of the model with no root${several ? ' of their system' : ''}. Click it with the Roots tool (O) to grow there too.`

export const NO_ROOTS = 'No roots yet: click the model with the Roots tool (O) to add one.'

// A few left over is normal, up to this many: no vein has a clear path to them, or room to branch to them.
const few = (total: number) => Math.max(3, 0.02 * total)

export function doneText(done: NonNullable<Growth['done']>, c: DoneCounts): string {
  const { left, total, missed, rise } = c
  switch (done) {
    case 'empty': return NO_ROOTS
    case 'cap': return 'Stopped at the limit of 400,000 vein points. Use fewer attractors or a longer segment.'
    case 'out-of-reach': return c.rootless > 0 ? rootlessText(c)
      : `Stopped: ${count(left)} of ${count(total)} attractors are beyond the attraction distance. Raise it, or set it to 0 for no limit.`
    // Most left over means the veins had no room, or, with Min rise, lie lower or flatter than the veins may climb to.
    case 'stalled':
      if (c.rootless > 0) return rootlessText(c)
      if (left > few(total)) return rise > 0
        ? `Stopped: ${count(left)} of ${count(total)} attractors can’t be reached climbing at ${rise}° or steeper. A lower Min rise, or a root further down, reaches more.`
        : left > 0.5 * total
          ? `Stopped early: ${count(left)} of ${count(total)} attractors can’t be reached. The model may be too thin, or the roots boxed in: try a smaller edge clearance or segment, another root, or the other mode.`
          : `Stopped: ${count(left)} of ${count(total)} attractors can’t be reached from here. A longer segment, a shorter kill distance or another root may help.`
  }
  // Wide tubes need room between their forks, so the branches to these were left out (Space forks).
  if (missed > few(total)) return `Done, but ${count(missed)} of ${count(total)} attractors have no vein near them: thinner veins would reach more.`
  if (missed) return `Done: all but ${count(left + missed)} of ${count(total)} attractors are reached; no vein has room or a clear path to the rest.`
  return left ? `Done: all but ${count(left)} of ${count(total)} attractors are reached; no vein has a clear path to the rest.` : 'Done: every attractor is reached.'
}
