import { DETAIL_PER_TIP, SUBD_LEVELS, type Detail } from './settings'
import type { TubeStyle } from './skin'

/** How one surface build in the view is made: the grid per tip width, Smooth tubes' levels and Solid's Even remesh. */
export type PreviewBuild = { perTip: number; levels: number; even: boolean }

/**
 * The surface builds for the view. The last one is the surface as the STL will be. When that one is slow to build, a
 * quick Draft one comes first, so the view never waits long with nothing new to show.
 *
 * Smooth tubes: Draft levels first above Draft. Solid tubes: the Draft grid without Even remesh first, whenever Even
 * remesh is on (the remesh is most of the time: 2 s of skin and 14 s of remesh for Tree mode's tree at Normal) or
 * the grid is finer than Normal (Fine's skin alone takes about 6 s). At Normal without the remesh the full surface
 * takes about 2 s, so it comes on its own.
 */
export function previewBuilds(tubes: TubeStyle, detail: Detail, even: boolean): PreviewBuild[] {
  const full: PreviewBuild = { perTip: DETAIL_PER_TIP[detail], levels: SUBD_LEVELS[detail], even }
  const quick = tubes === 'subd' ? SUBD_LEVELS[detail] > SUBD_LEVELS.draft : even || DETAIL_PER_TIP[detail] > DETAIL_PER_TIP.normal
  return quick ? [{ perTip: tubes === 'subd' ? full.perTip : DETAIL_PER_TIP.draft, levels: SUBD_LEVELS.draft, even: false }, full] : [full]
}
