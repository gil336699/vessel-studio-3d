// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { takesSpace, typingIn } from './keys'

// The panels' own markup: a switch is a checkbox inside its label row (Controls' SwitchField).
const page = () => {
  document.body.innerHTML = `
    <label class="switch-row" id="switch"><span id="switch-label">Resample</span><input type="checkbox" role="switch"></label>
    <div role="group"><button type="button" aria-pressed="true">Shaped</button></div>
    <details><summary>More</summary></details>
    <input type="range" id="slider"><input class="number-input" id="box"><select id="list"></select>
    <canvas id="view"></canvas>`
  return (selector: string) => document.querySelector(selector)
}

describe('keys the focused control takes', () => {
  it('leaves Space to a focused switch, so Space flips it rather than growing', () => {
    const $ = page()
    expect(takesSpace($('#switch input'))).toBe(true)
    expect(takesSpace($('#switch-label'))).toBe(false)
    expect(typingIn($('#switch input'))).toBe(false)
  })

  it('leaves Space to buttons and folds, and to boxes and lists being typed in', () => {
    const $ = page()
    for (const selector of ['button', 'summary', '#box', '#list']) expect(takesSpace($(selector)), selector).toBe(true)
    expect(typingIn($('#box'))).toBe(true)
    expect(typingIn($('#list'))).toBe(true)
  })

  it('takes Space for Grow on the view, a slider or nothing focused', () => {
    const $ = page()
    for (const target of [$('#view'), $('#slider'), document.body, null]) expect(takesSpace(target)).toBe(false)
    expect(typingIn($('#slider'))).toBe(false)
  })
})
