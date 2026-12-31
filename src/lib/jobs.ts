// Jobs sent to a worker and answered by id. Each reply settles its own job, however many are running at once, so a
// second export started while the first is still being built can't leave the first waiting for good.
export type JobWorker = {
  postMessage: (message: unknown, transfer: Transferable[]) => void
  onmessage: ((event: MessageEvent) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  terminate?: () => void
}

/** Why a worker that never started, or a file one loads, isn't there: after a release, a page opened before it asks for
 *  files the site no longer has. */
export const NOT_LOADED = 'a file it needs didn’t load. The app may have been updated since you opened this page, or you may be offline. Save the project (Export tab), reload the page and open the project again.'

/** The error a job is failed with when its runner is cancelled. */
export const CANCELLED = 'Cancelled for a newer build.'

// cancel() stops the worker, so a long build nobody wants any more doesn't hold up the next one, and fails every job
// still waiting with CANCELLED; the next job makes a fresh worker. Busy says whether any job is waiting.
// A worker may also send progress for a job, marked `progress: true`, before its reply: it goes to the job's onProgress.
export function jobRunner<R extends { id: number }, P extends { id: number; progress: true } = never>(make: () => JobWorker) {
  let worker: JobWorker | null = null
  const pending = new Map<number, { resolve: (reply: R) => void; reject: (error: Error) => void; onProgress?: (message: P) => void }>()
  const isProgress = (data: R | P): data is P => (data as { progress?: unknown }).progress === true
  const run = (job: { id: number }, transfer: Transferable[] = [], onProgress?: (message: P) => void): Promise<R> => new Promise((resolve, reject) => {
    if (!worker) {
      worker = make()
      worker.onmessage = (event: MessageEvent<R | P>) => {
        const data = event.data, job = pending.get(data.id)
        if (!job) return
        if (isProgress(data)) { job.onProgress?.(data); return }
        pending.delete(data.id)
        job.resolve(data)
      }
      // A worker that failed answers nothing more, so the next job makes a fresh one. One whose file didn't load gives
      // no message.
      worker.onerror = event => {
        const all = [...pending.values()]
        pending.clear()
        if (worker) { worker.onmessage = null; worker.onerror = null; worker.terminate?.(); worker = null }
        for (const job of all) job.reject(new Error(event.message || NOT_LOADED))
      }
    }
    pending.set(job.id, { resolve, reject, onProgress })
    worker.postMessage(job, transfer)
  })
  const cancel = () => {
    if (!worker || !pending.size) return
    worker.onmessage = null; worker.onerror = null; worker.terminate?.(); worker = null
    const all = [...pending.values()]
    pending.clear()
    for (const job of all) job.reject(new Error(CANCELLED))
  }
  return Object.assign(run, { cancel, busy: () => pending.size > 0 })
}
