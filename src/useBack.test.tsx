// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useBack } from './useBack'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('Back', () => {
  let push: ReturnType<typeof vi.spyOn>, back: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    vi.useFakeTimers()
    push = vi.spyOn(window.history, 'pushState').mockImplementation(() => {})
    back = vi.spyOn(window.history, 'go').mockImplementation(() => {})
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
  const Page = ({ open, close }: { open: boolean; close: () => void }) => { useBack(open, close); return null }

  it('closes what’s open, and takes its entry out when it closes another way', () => {
    const close = vi.fn(), root = createRoot(document.createElement('div'))
    const show = (open: boolean) => act(() => root.render(createElement(Page, { open, close })))
    show(false)
    expect(push).not.toHaveBeenCalled()
    show(true)
    expect(push).toHaveBeenCalledTimes(1)
    act(() => { window.dispatchEvent(new Event('popstate')) })
    expect(close).toHaveBeenCalledTimes(1)
    show(false)
    vi.runAllTimers()
    expect(back).not.toHaveBeenCalled()
    // Closed with its own button: the entry goes, so the next Back leaves the page as it should.
    show(true); show(false)
    vi.runAllTimers()
    expect(back).toHaveBeenCalledTimes(1)
    expect(back).toHaveBeenCalledWith(-1)
    act(() => { window.dispatchEvent(new Event('popstate')) }) // the pop that makes
    // Two closed at once are taken out in one step, as Safari gives one pop for two.
    const two = createRoot(document.createElement('div'))
    const both = (o: boolean) => act(() => two.render([createElement(Page, { key: 1, open: o, close }), createElement(Page, { key: 2, open: o, close })]))
    both(true); both(false)
    vi.runAllTimers()
    expect(back).toHaveBeenLastCalledWith(-2)
    expect(back).toHaveBeenCalledTimes(2)
    act(() => { window.dispatchEvent(new Event('popstate')) })
    // Back goes to the entry of the first of two: the other closes. Forward, onto the second's entry, closes nothing.
    const state = vi.spyOn(window.history, 'state', 'get')
    close.mockClear()
    both(true)
    state.mockReturnValue({ open: 1 })
    act(() => { window.dispatchEvent(new Event('popstate')) })
    expect(close).toHaveBeenCalledTimes(1)
    state.mockReturnValue({ open: 2 })
    act(() => { window.dispatchEvent(new Event('popstate')) })
    expect(close).toHaveBeenCalledTimes(1)
    act(() => root.unmount())
  })
})
