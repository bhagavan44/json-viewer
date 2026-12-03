import { RecentDoc } from './file-store';

/** How many recent documents are kept. */
export const RECENT_MAX_DOCS = 10;
/** Longer documents are not kept (about 1 MB), so the list stays small whatever is opened. */
export const RECENT_MAX_CHARS = 1_000_000;

export interface RecentPlan {
  /** The list once `doc` is in it, most recently opened first. */
  list: RecentDoc[];
  /** Ids to delete from the store: the older copy of the same document, and whatever is over the cap. */
  evicted: string[];
}

/**
 * Adds `doc` to the top of `list`. A document with the same text is replaced rather than listed
 * twice, and the oldest entries beyond `RECENT_MAX_DOCS` are dropped. Returns null for a document
 * that is empty or too long to keep.
 */
export function planRecent(list: RecentDoc[], doc: RecentDoc): RecentPlan | null {
  if (!doc.content.trim() || doc.content.length > RECENT_MAX_CHARS) return null;
  const others = list.filter((d) => d.id !== doc.id && d.content !== doc.content);
  const next = [doc, ...others].sort((a, b) => b.openedAt - a.openedAt);
  const kept = next.slice(0, RECENT_MAX_DOCS);
  const keptIds = new Set(kept.map((d) => d.id));
  return {
    list: kept,
    evicted: list.filter((d) => !keptIds.has(d.id) && d.id !== doc.id).map((d) => d.id),
  };
}
