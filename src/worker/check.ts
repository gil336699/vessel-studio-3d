// The curve check's jobs (lib/check), answered off the page by check.worker.ts: a check takes up to a second or two
// on the biggest networks, and the page shouldn't stop for it.
import { checkCurves, type CurveCheck } from '../lib/check'
import type { CurveSegs } from '../lib/curves'

// pinned: the roots and entry points, [x, y, z] each. before: the curves Clean up works on, when Resample or Bevel
// shaped them afterward (lib/check's checkCurves).
export type CheckJob = { id: number; input: CurveSegs; pinned: number[]; before?: CurveSegs }
export type CheckReply = { id: number; ok: true; result: CurveCheck } | { id: number; ok: false; message: string }

export function answer(job: CheckJob): CheckReply {
  try {
    return { id: job.id, ok: true, result: checkCurves(job.input, job.pinned, job.before) }
  } catch (error) {
    return { id: job.id, ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}
