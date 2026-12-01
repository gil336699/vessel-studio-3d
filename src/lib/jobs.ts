// Jobs sent to a worker and answered by id. Each reply settles its own job, however many are running at once, so a
// second export started while the first is still being built can't leave the first waiting for good.
export type JobWorker = {
  postMessage: (message: unknown, transfer: Transferable[]) => void
  onmessage: ((event: MessageEvent) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  terminate?: () => void
}

/** The error a job is failed with when its runner is cancelled. */
export const CANCELLED = 'Cancelled for a newer build.'

// cancel() stops the worker, so a long build nobody wants any more doesn't hold up the next one, and fails every job
// still waiting with CANCELLED; the next job makes a fresh worker. Busy says whether any job is waiting.
export function jobRunner<R extends { id: number }>(make: () => JobWorker) {
  let worker: JobWorker | null = null
  const pending = new Map<number, { resolve: (reply: R) => void; reject: (error: Error) => void }>()
  const run = (job: { id: number }, transfer: Transferable[] = []): Promise<R> => new Promise((resolve, reject) => {
    if (!worker) {
      worker = make()
      worker.onmessage = (event: MessageEvent<R>) => {
        const job = pending.get(event.data.id)
        if (!job) return
        pending.delete(event.data.id)
        job.resolve(event.data)
      }
      worker.onerror = event => {
        const all = [...pending.values()]
        pending.clear()
        for (const job of all) job.reject(new Error(event.message || 'The export worker stopped.'))
      }
    }
    pending.set(job.id, { resolve, reject })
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
