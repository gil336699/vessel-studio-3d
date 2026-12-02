import { touchFirst } from '../lib/touch'
import { Modal } from './Modal'

// The quick start card, the ? dialog with every shortcut, and the dialog that asks before discarding work.

export function QuickStart({ onClose }: { onClose: () => void }) {
  const touch = touchFirst()
  return <section className="quick-start glass" aria-labelledby="quick-start-title">
    <h2 id="quick-start-title">Quick start</h2>
    <ol>
      <li><b>Grow the curves:</b> {touch ? 'tap Grow' : <>press <kbd>Space</kbd></>} and watch vessels grow from the root toward attractors scattered through the model, as a network of curves: dots where they fork, rings where they end. Smooth, resample or bevel them under Refine curves on the Grow tab, and check and clean them up under Check the curves. Pick a shape or open your own STL on the Model tab.</li>
      <li><b>Turn on the surface:</b> {touch ? 'tap Surface' : <>press <kbd>5</kbd>, or Surface</>} above the model to build smooth SubD tubes round the curves, as Rhino’s MultiPipe does, and tune their sizes, joints and caps on the Surface tab.</li>
      <li><b>Export:</b> save the tubes to print as STL, 3MF or OBJ; STEP NURBS or the SubD net for Fusion, Rhino or Blender; the centre lines; or a picture.</li>
    </ol>
    <p>{touch ? 'Tap a greyed-out control to see why it can’t be used yet.' : 'Hover over any control to see what it does.'}</p>
    <button type="button" className="primary" data-tip="Hide this guide, which the ? button opens again." onClick={onClose}>Got it</button>
  </section>
}

const SHORTCUTS: [string, string][] = [
  ['Space', 'Grow or pause; on a focused switch or button, press it'],
  ['S', 'Grow one step'],
  ['R', 'Reset to the roots'],
  ['O', 'Roots tool: click the model to add a root'],
  ['A  B  C', 'Which system the next root starts'],
  ['Drag', 'Orbit; right-drag or two fingers pan'],
  ['Scroll, pinch', 'Zoom'],
  ['F', 'Fit the model in the view'],
  ['1  2  3  4', 'Show veins, attractors, model, roots'],
  ['5', 'Curves or surface: the curve network, or the tubes built round it'],
  ['6', 'Compare the curves: shaped, both, or as they grew'],
  ['⌘Z  ⇧⌘Z', 'Undo, redo'],
  ['⌘S  ⌘O', 'Save, open project'],
  ['Esc', 'Close, or leave the Roots tool'],
  ['?', 'This list'],
]

// version: the app's, so you can tell which one is open, as when the site updates or to report a problem.
export function HelpDialog({ onClose, onQuickStart, version }: { onClose: () => void; onQuickStart: () => void; version: string }) {
  return <Modal labelledBy="help-title" onClose={onClose}>
    <h2 id="help-title">Keyboard shortcuts</h2>
    <dl>{SHORTCUTS.map(([keys, action]) => <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{action}</dd></div>)}</dl>
    <p className="hint">On touch screens, one finger orbits and two fingers pan and zoom; with the Roots tool, a tap adds a root. On Windows, use Ctrl for ⌘.</p>
    <p className="hint">Vessel Studio 3D {version} grows vessels by space colonization (Runions, Lane and Prusinkiewicz 2007): attractors fill the model, each pulls on the nearest vein that can see it, and veins grow toward them until every one is reached. Two systems can grow together and join (Kinstlinger et al. 2020) or stay apart.</p>
    <div className="confirm-actions">
      <button type="button" data-tip="Show the three-step guide again." onClick={onQuickStart}>Show quick start</button>
      <button type="button" className="primary" data-autofocus onClick={onClose}>Close</button>
    </div>
  </Modal>
}

export type Pending = { title: string; body: string; confirm: string; run: () => void }

export function ConfirmDialog({ pending, onCancel }: { pending: Pending; onCancel: () => void }) {
  return <Modal role="alertdialog" labelledBy="confirm-title" describedBy="confirm-body" onClose={onCancel}>
    <h2 id="confirm-title">{pending.title}</h2>
    <p id="confirm-body" className="hint">{pending.body}</p>
    <div className="confirm-actions">
      <button type="button" data-autofocus data-tip="Keep the current design." onClick={onCancel}>Cancel</button>
      <button type="button" className="primary" data-tip="Continue. Undo can bring the current design back during this session." onClick={() => { onCancel(); pending.run() }}>{pending.confirm}</button>
    </div>
  </Modal>
}
