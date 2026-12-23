import type { DiffKind } from './json-diff';
import { JsonNode, applyDiffMark } from './json-node';
import { childPath, jsonTypeOf } from './json-utils';
import type { TreeLine } from './tree-align';
import { ancestorPaths } from './json-walk';

/** A line of the merged list, and the document it is from. */
export type MergedLine = TreeLine<JsonNode> & { side: 'left' | 'right' };

/**
 * One document as tree nodes for the merged list. A changed value is marked as removed on the
 * left and added on the right, since it is listed once for each.
 */
export function mergedRoot(
  data: unknown,
  side: 'left' | 'right',
  marks: Record<string, DiffKind>,
): JsonNode {
  const kind: DiffKind = side === 'left' ? 'del' : 'add';
  const sided = Object.fromEntries(
    Object.entries(marks).map(([path, mark]) => [path, mark === 'chg' ? kind : mark]),
  );
  const changePaths = ancestorPaths(Object.keys(sided));

  const create = (
    parent: JsonNode | null,
    key: string | null,
    value: unknown,
    path: string,
    inArray: boolean,
  ): JsonNode => {
    const node = new JsonNode(children, key, value, jsonTypeOf(value), path, inArray);
    applyDiffMark(node, parent, sided, changePaths, undefined);
    return node;
  };

  const children = (parent: JsonNode): JsonNode[] => {
    const inArray = parent.type === 'array';
    return Object.entries(parent.value as object).map(([key, value]) =>
      create(parent, key, value, childPath(parent.path, key, inArray), inArray),
    );
  };

  return create(null, null, data, '$', false);
}

/**
 * Two aligned sides as one list: a value both have appears once, and a changed one as its old
 * lines followed by its new ones.
 */
export function mergeLines(left: TreeLine<JsonNode>[], right: TreeLine<JsonNode>[]): MergedLine[] {
  const out: MergedLine[] = [];
  let removed: MergedLine[] = [];
  let added: MergedLine[] = [];
  /** The depth of the changed value being collected. */
  let block: number | null = null;

  const flush = () => {
    out.push(...removed, ...added);
    removed = [];
    added = [];
    block = null;
  };

  for (let i = 0; i < left.length; i++) {
    const a: MergedLine = { ...left[i], side: 'left' };
    const b: MergedLine = { ...right[i], side: 'right' };
    const inBlock = block !== null && (a.depth > block || (a.depth === block && a.closing));
    if (!inBlock) {
      flush();
      if (!a.blank && !b.blank && (a.node.mark || b.node.mark)) block = a.depth;
    }
    if (block !== null) {
      if (!a.blank) removed.push(a);
      if (!b.blank) added.push(b);
    } else {
      // Only one side has it, or both have the same.
      out.push(b.blank ? a : b);
    }
  }
  flush();
  return out;
}
