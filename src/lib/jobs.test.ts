// Export jobs: every reply reaches the job that asked for it, even with two jobs running, and a worker that stops
// fails every job still waiting.
import { describe, expect, it } from 'vitest'
import { jobRunner, type JobWorker } from './jobs'

// A worker that keeps what it's sent and answers when told to.
function fakeWorker() {
  const sent: { id: number }[] = []
  let made = 0
  const w: JobWorker = { postMessage: message => { sent.push(message as { id: number }) }, onmessage: null, onerror: null }
  return {
    make: () => { made++; return w },
    sent, made: () => made,
    reply: (id: number, value: string) => w.onmessage?.({ data: { id, value } } as MessageEvent),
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
})
