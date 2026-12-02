import { describe, expect, it } from 'vitest'
import { curvesFingerprint, previewBuilds } from './preview'
import { DETAIL_PER_TIP, SUBD_LEVELS } from './settings'

describe('the curves’ fingerprint', () => {
  it('changes when any number in the curves changes, so the surface in the view builds again', () => {
    const segs = Float64Array.from({ length: 800 }, (_, i) => Math.sin(i) * 10), system = new Uint8Array(100)
    const print = curvesFingerprint(segs, 100, system)
    expect(curvesFingerprint(Float64Array.from(segs), 100, Uint8Array.from(system))).toBe(print)
    for (const i of [1, 9, 300, 401, 798]) {
      const moved = Float64Array.from(segs)
      moved[i] += 0.01
      expect(curvesFingerprint(moved, 100, system), `number ${i}`).not.toBe(print)
    }
    const other = Uint8Array.from(system); other[50] = 1
    expect(curvesFingerprint(segs, 100, other)).not.toBe(print)
    // Only the segments in use count.
    expect(curvesFingerprint(Float64Array.from([...segs, 1, 2, 3, 4, 5, 6, 7, 8]), 100, system)).toBe(print)
  })
})

describe('previewBuilds', () => {
  it('ends with the surface as the STL will be', () => {
    for (const tubes of ['subd', 'voxel'] as const) for (const detail of ['draft', 'normal', 'fine', 'finest'] as const) for (const even of [false, true]) {
      expect(previewBuilds(tubes, detail, even).at(-1)).toEqual({ perTip: DETAIL_PER_TIP[detail], levels: SUBD_LEVELS[detail], even })
    }
  })

  it('shows Solid tubes at Draft without Even remesh first when Even remesh is on', () => {
    for (const detail of ['draft', 'normal', 'fine'] as const) {
      const builds = previewBuilds('voxel', detail, true)
      expect(builds).toHaveLength(2)
      expect(builds[0]).toMatchObject({ perTip: DETAIL_PER_TIP.draft, even: false })
    }
  })

  it('shows Solid tubes finer than Normal at Draft first, and Normal or Draft without the remesh at once', () => {
    expect(previewBuilds('voxel', 'fine', false)[0]).toMatchObject({ perTip: DETAIL_PER_TIP.draft, even: false })
    expect(previewBuilds('voxel', 'finest', false)).toHaveLength(2)
    expect(previewBuilds('voxel', 'normal', false)).toHaveLength(1)
    expect(previewBuilds('voxel', 'draft', false)).toHaveLength(1)
  })

  it('keeps Smooth tubes as before: Draft levels first above Draft, at the chosen grid', () => {
    expect(previewBuilds('subd', 'draft', false)).toHaveLength(1)
    expect(previewBuilds('subd', 'normal', false)[0]).toEqual({ perTip: DETAIL_PER_TIP.normal, levels: SUBD_LEVELS.draft, even: false })
    expect(previewBuilds('subd', 'fine', true)).toHaveLength(2)
  })
})
