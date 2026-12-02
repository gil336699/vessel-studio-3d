// The curve check's worker: checks the curves off the page (worker/check), so the view and the panels never wait on it.
import { answer, type CheckJob } from './check'

const scope = self as unknown as { postMessage: (message: unknown) => void; onmessage: ((event: MessageEvent<CheckJob>) => void) | null }
scope.onmessage = event => scope.postMessage(answer(event.data))
