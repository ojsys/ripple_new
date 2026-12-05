import type { Session } from './types'

/** Initial state rendered by Django into templates/spa.html. */
export const session: Session = JSON.parse(
  document.getElementById('ripple-bootstrap')?.textContent || 'null',
)
