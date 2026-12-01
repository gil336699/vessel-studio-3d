// Export jobs: every reply reaches the job that asked for it, even with two jobs running, and a worker that stops
// fails every job still waiting.
import { describe, expect, it } from 'vitest'
import { CANCELLED, jobRunner, type JobWorker } from './jobs'

// A worker that keeps what it's sent and answers when told to.
function fakeWorker() {
  const sent: { id: number }[] = []
  let made = 0
  let stopped = 0
  const w: JobWorker = { postMessage: message => { sent.push(message as { id: number }) }, onmessage: null, onerror: null, terminate: () => { stopped++ } }
  return {
    make: () => { made++; return w },
    sent, made: () => made, stopped: () => stopped,
    reply: (id: number, value: string) => w.onmessage?.({ data: { id, value } } as MessageEvent),
    progress: (id: number, step: string) => w.onmessage?.({ data: { id, progress: true, step } } as MessageEvent),
    fail: (message: string) => w.onerror?.({ message } as ErrorEvent),
  }
}
const settle = <T,>(p: Promise<T>) => p.then(v => ({ ok: v }), (e: Error) => ({ error: e.message }))

describe('export jobs', () => {
  it('gives each of two running jobs its own reply, in whatever order they come', async () => {
    const f = fakeWorker()
    const run = jobRunner<{ id: number; value: string }>(f.make)
    const first = settle(run({ id: 1 })), second = settle(run({ id: 2 }))
    expect(f.sent.map(j => j.id)).toEqual([1, 2])
    expect(f.made()).toBe(1)
    f.reply(2, 'net'); f.reply(1, 'skin')
    expect(await first).toEqual({ ok: { id: 1, value: 'skin' } })
    expect(await second).toEqual({ ok: { id: 2, value: 'net' } })
  })

  it('fails every waiting job when the worker stops, and ignores replies no job is waiting for', async () => {
    const f = fakeWorker()
    const run = jobRunner<{ id: number; value: string }>(f.make)
    const a = settle(run({ id: 5 })), b = settle(run({ id: 6 }))
    f.reply(9, 'stray')
    f.fail('out of memory')
    expect(await a).toEqual({ error: 'out of memory' })
    expect(await b).toEqual({ error: 'out of memory' })
    const c = settle(run({ id: 7 }))
    f.reply(7, 'again')
    expect(await c).toEqual({ ok: { id: 7, value: 'again' } })
  })

  it('cancels: stops a busy worker, fails its jobs, ignores its late replies and makes a fresh one for the next job', async () => {
    const f = fakeWorker()
    const run = jobRunner<{ id: number; value: string }>(f.make)
    run.cancel()
    expect(f.stopped()).toBe(0)
    const a = settle(run({ id: 1 }))
    expect(run.busy()).toBe(true)
    const old = f.reply
    run.cancel()
    expect(f.stopped()).toBe(1)
    expect(run.busy()).toBe(false)
    expect(await a).toEqual({ error: CANCELLED })
    old(1, 'late')
    const b = settle(run({ id: 2 }))
    expect(f.made()).toBe(2)
    f.reply(2, 'fresh')
    expect(await b).toEqual({ ok: { id: 2, value: 'fresh' } })
    run.cancel()
    expect(f.stopped()).toBe(1)
  })

  it('passes progress to the job it is for, without settling it', async () => {
    const f = fakeWorker()
    const run = jobRunner<{ id: number; value: string }, { id: number; progress: true; step: string }>(f.make)
    const seen: string[] = []
    const a = settle(run({ id: 1 }, [], m => seen.push(`a ${m.step}`))), b = settle(run({ id: 2 }))
    f.progress(1, 'remesh'); f.progress(2, 'remesh'); f.progress(9, 'stray')
    expect(seen).toEqual(['a remesh'])
    expect(run.busy()).toBe(true)
    f.reply(1, 'skin'); f.reply(2, 'net')
    expect(await a).toEqual({ ok: { id: 1, value: 'skin' } })
    expect(await b).toEqual({ ok: { id: 2, value: 'net' } })
  })
})
