// A no at the door of a neighbour is about us, and not about this refund: our pass or our key does not count right now, or the way is closed.
import { NoAnswer } from '../platform/calls.ts'

/** Then the refund waits until we are let in, however long it takes. Any other no is an answer, and asking again does not change it. */
export function mustLetUsIn(name: string, status: number): void {
  if ([401, 403, 404, 408, 429].includes(status)) throw new NoAnswer(`${name} does not let us in: ${status}.`, name)
}
