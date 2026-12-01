import { describe, expect, it } from 'vitest'
import { previewBuilds } from './preview'
import { DETAIL_PER_TIP, SUBD_LEVELS } from './settings'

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
