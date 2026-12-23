import { stringifyJson } from './json-parse';
import { sortJsonKeys } from './json-utils';

/** How Compare shows the two documents: by key and path, or as lines of text. */
export type CompareMode = 'structural' | 'text';

/** Added and removed lines in a text diff. */
export interface TextDiffStats {
  added: number;
  removed: number;
  /** Runs of changed lines, which is what "next difference" steps through. */
  blocks: number;
}

/**
 * A line change as Monaco's diff editor reports it. An end line of 0 means that side has no
 * lines in the change (a pure insertion or deletion).
 */
export interface LineChange {
  originalStartLineNumber: number;
  originalEndLineNumber: number;
  modifiedStartLineNumber: number;
  modifiedEndLineNumber: number;
}

/**
 * The text a document is compared as with "Normalise" on: keys sorted A → Z at every depth and
 * formatted with two spaces, so only real differences in the data are left. Numbers keep their
 * exact digits.
 */
export function normalizeJson(doc: unknown): string {
  return stringifyJson(sortJsonKeys(doc), 2);
}

/** Counts the removed (left) and added (right) lines in Monaco's line changes. */
export function countLineChanges(changes: readonly LineChange[]): TextDiffStats {
  let added = 0;
  let removed = 0;
  for (const c of changes) {
    if (c.originalEndLineNumber > 0)
      removed += c.originalEndLineNumber - c.originalStartLineNumber + 1;
    if (c.modifiedEndLineNumber > 0)
      added += c.modifiedEndLineNumber - c.modifiedStartLineNumber + 1;
  }
  return { added, removed, blocks: changes.length };
}
