// How long a Solid surface takes to build, for the progress bar. Both steps take time in proportion to their size, as
// measured on Tree mode's tree from Draft to Fine, with and without fillets: the skin about 0.8 µs a grid sample in Chrome
// (0.5 in Node), the Even remesh about 0.1 ms a triangle of the skin it starts from (±15 %). The speeds are this computer's, learnt from
// each build; the remesh's triangle count is known exactly once the skin is built, which the worker says.

/** Milliseconds a grid sample (the skin) and a triangle (the remesh). */
export type Speed = { skin: number; remesh: number }
export const SPEED: Speed = { skin: 0.0008, remesh: 0.1 }

/** The tubes' outside area (mm²), as round cones without their ends. */
export function tubeArea(segs: ArrayLike<number>): number {
  let area = 0
  for (let o = 0; o < segs.length; o += 8) area += Math.PI * (segs[o + 6] + segs[o + 7]) * Math.hypot(segs[o + 3] - segs[o], segs[o + 4] - segs[o + 1], segs[o + 5] - segs[o + 2])
  return area
}

/** The skin's triangles, before it's built: about 2.2 a grid square of the tubes' surface. */
export const skinTriangles = (area: number, voxel: number) => (2.2 * area) / (voxel * voxel)

/** Milliseconds each step should take. */
export type Plan = { skin: number; remesh: number }
export const planOf = (samples: number, triangles: number, even: boolean, speed: Speed): Plan =>
  ({ skin: samples * speed.skin, remesh: even ? triangles * speed.remesh : 0 })

/** The speeds after a build, half way to what it measured, kept within a quarter and four times the defaults. */
export function learn(speed: Speed, step: keyof Speed, units: number, ms: number): Speed {
  if (!(units > 0) || !(ms > 0)) return speed
  const measured = Math.min(4 * SPEED[step], Math.max(SPEED[step] / 4, ms / units))
  return { ...speed, [step]: (speed[step] + measured) / 2 }
}

/**
 * Where a build is: the share done (0–1), the seconds left, and which step it's on. `remeshFrom` is when the remesh
 * started (ms after the start), with its plan from the skin's real triangle count; null while the skin is built. A
 * step that runs over its time waits at 95 % of it, rather than going backwards or saying 0 s.
 */
export function progressOf(elapsed: number, plan: Plan, remeshFrom: number | null): { done: number; left: number; step: 'skin' | 'remesh' } {
  const step = remeshFrom === null ? 'skin' : 'remesh'
  const skin = remeshFrom ?? plan.skin
  const total = skin + plan.remesh
  const done = remeshFrom === null ? Math.min(elapsed, 0.95 * plan.skin) : remeshFrom + Math.min(elapsed - remeshFrom, 0.95 * plan.remesh)
  return { done: total > 0 ? done / total : 0, left: Math.max(0, total - done) / 1000, step }
}

/** "about 12 s left", in steps that don't flicker: whole seconds under 10, fives under a minute, then minutes. */
export function timeLeft(seconds: number): string {
  if (seconds < 1.5) return 'almost done'
  if (seconds < 10) return `about ${Math.round(seconds)} s left`
  if (seconds < 60) return `about ${Math.round(seconds / 5) * 5} s left`
  return `about ${Math.round(seconds / 60)} min left`
}
