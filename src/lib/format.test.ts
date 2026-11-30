import { describe, expect, it } from 'vitest'
import { about } from './format'

describe('estimates', () => {
  it('round to two figures, so a small file is never "about 0 triangles"', () => {
    expect(about(128)).toBe(130)
    expect(about(608448)).toBe(610000)
    expect(about(42)).toBe(42)
    expect(about(0)).toBe(0)
  })
})
