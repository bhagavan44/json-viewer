import type { DiffKind } from './json-diff';
import { looksLikeJson } from './json-unwrap';
import type { JsonType } from './json-utils';

/**
 * One value in the tree. Children are created the first time they are read, so a large
 * document only gets nodes for the parts that are opened, searched or revealed.
 */
export class JsonNode {
  collapsed = true;
  /** Diff mark for this node, inherited from the nearest marked ancestor. */
  mark: DiffKind | null = null;
  /** True when the mark was set on this node itself (not inherited). */
  markOwn = false;
  /** This node, or something inside it, differs from the other document. */
  hasChange = false;
  /** The search query matches this node's key or value. */
  match = false;
  /** A match, or inside one. */
  withinMatch = false;
  /** Visible in "filter" mode: a match, inside a match, or containing one. */
  searchVisible = true;
  /** A string that looks like it holds a JSON object or array. */
  readonly embedsJson: boolean;
  private kids: JsonNode[] | null = null;
  private count = -1;

  constructor(
    private readonly build: (node: JsonNode) => JsonNode[],
    readonly key: string | null,
    readonly value: any,
    readonly type: JsonType,
    /** JSONPath-style path, unique within the document (e.g. `$.items[1].qty`). */
    readonly path: string,
    /** True when the parent is an array, so the key is an index. */
    readonly inArray: boolean,
  ) {
    this.embedsJson = type === 'string' && looksLikeJson(value);
  }

  /** The child nodes, created on first access. */
  get children(): JsonNode[] {
    return (this.kids ??= this.build(this));
  }

  /** The children created so far (none until `children` is first read). */
  get loadedChildren(): JsonNode[] {
    return this.kids ?? [];
  }

  /** Number of children, without creating them. */
  get size(): number {
    if (this.count < 0) {
      this.count =
        this.type === 'array'
          ? this.value.length
          : this.type === 'object'
            ? Object.keys(this.value).length
            : 0;
    }
    return this.count;
  }
}

/**
 * Sets a new node's diff mark, taken from `inheritFrom` when it has none of its own, and whether
 * it starts open. `open` is the state it had before, if it was there.
 */
export function applyDiffMark(
  node: JsonNode,
  inheritFrom: JsonNode | null,
  marks: Record<string, DiffKind> | null,
  changePaths: ReadonlySet<string>,
  collapsed: boolean | undefined,
): void {
  const inherited = inheritFrom?.mark ?? null;
  const own = marks?.[node.path] ?? null;
  node.mark = own ?? inherited;
  node.markOwn = !!own;
  node.hasChange = !!node.mark || changePaths.has(node.path);
  node.collapsed = collapsed ?? node.path !== '$';
  // When comparing, open the branches that lead to a difference (but not the inside of a
  // wholly added or removed subtree), so large documents are not expanded in full.
  if (marks && node.hasChange && !inherited) node.collapsed = false;
}
