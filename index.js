/**
 * Host half of the model-group folding bundle.
 *
 * The feature is entirely a browser-side decoration of the composer's model
 * menu, so this half only has to exist: the bundle's patch inserts the row,
 * the Host loads this module, and nothing here touches requests, sessions, or
 * storage. Keeping it empty also means the plugin needs no configuration and
 * no Host reload when its behaviour changes.
 */

/** Package id, matching the `name` in package.json. */
export const name = 'dsh-model-group-fold'

/** Nothing to depend on: the fold lives in the browser bundle. */
export const inject = []

/** No Host-side work is needed. */
export function apply() {}

export default { name, inject, apply }
