// Which keys the focused control takes for itself, so the app's shortcuts leave them alone: every key while typing in a
// box, and Space on a control that Space presses (a button, a switch or checkbox, a fold's summary).

const TYPING = 'input:not([type=range]):not([type=checkbox]):not([type=radio]), select, textarea'
const PRESSED_BY_SPACE = 'button, input[type=checkbox], input[type=radio], [role=switch], summary'

/** Typing in a number box, a text box or a list: shortcuts other than ⌘S and ⌘O wait. */
export function typingIn(target: Element | null): boolean {
  return Boolean(target?.closest(TYPING))
}

/** Space presses the focused control (or types), rather than growing or pausing. */
export function takesSpace(target: Element | null): boolean {
  return typingIn(target) || Boolean(target?.closest(PRESSED_BY_SPACE))
}
