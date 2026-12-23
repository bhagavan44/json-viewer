import { findArrayKey, identity } from './json-diff';
import type { JsonType } from './json-utils';

/** What the alignment needs from a tree node. */
export interface AlignNode<N> {
  /** The member name, or the index in an array. */
  readonly key: string | null;
  readonly value: any;
  readonly type: JsonType;
  /** Number of children, without creating them. */
  readonly size: number;
  readonly children: N[];
  collapsed: boolean;
}

/** One rendered line: a node, the closing bracket of an expanded one, or a gap. */
export interface TreeLine<N> {
  node: N;
  depth: number;
  closing: boolean;
  /** Nothing on this side: the line only keeps the other side's `node` level with it. */
  blank?: boolean;
}

export interface AlignOptions<N> {
  visibleLeft: (node: N) => boolean;
  visibleRight: (node: N) => boolean;
  /** Pair array items by an identifying key, as the diff does. */
  byKey: boolean;
}

export interface Alignment<N> {
  /** The same number of lines on both sides. */
  left: TreeLine<N>[];
  right: TreeLine<N>[];
  /** Each paired node's counterpart, in both directions. */
  partners: Map<N, N>;
}

const isContainer = (type: JsonType) => type === 'object' || type === 'array';

/**
 * The two documents' children side by side, in the left document's order: members pair by name,
 * array items by identifying key (or index), and one found on only one side pairs with nothing.
 * Right-only children follow the pair they follow in their own document, after the removals.
 */
export function pairChildren<N extends AlignNode<N>>(
  a: N,
  b: N,
  byKey: boolean,
): [N | null, N | null][] {
  const key = byKey && a.type === 'array' ? findArrayKey(a.value, b.value) : null;
  const id = (node: N) => (key === null ? node.key! : identity(node.value[key])!);

  const lefts = a.children;
  const rights = b.children;
  const indexInB = new Map(rights.map((node, j) => [id(node), j]));
  const partners = lefts.map((node) => indexInB.get(id(node)));
  const matched = new Set(partners);

  /** The right-only children from index `j` up to the next one the left has too. */
  const additions = (j: number): [null, N][] => {
    const run: [null, N][] = [];
    for (; j < rights.length && !matched.has(j); j++) run.push([null, rights[j]]);
    return run;
  };

  const pairs: [N | null, N | null][] = [];
  let pending = additions(0);
  lefts.forEach((node, i) => {
    const j = partners[i];
    if (j === undefined) {
      pairs.push([node, null]);
      return;
    }
    pairs.push(...pending, [node, rights[j]]);
    pending = additions(j + 1);
  });
  pairs.push(...pending);
  return pairs;
}

/**
 * The lines of two trees, with gaps where one side has nothing, so that matching values are level.
 * A pair is opened if either side is open.
 */
export function alignRows<N extends AlignNode<N>>(
  leftRoot: N,
  rightRoot: N,
  options: AlignOptions<N>,
): Alignment<N> {
  const out: Alignment<N> = { left: [], right: [], partners: new Map() };
  const { visibleLeft, visibleRight, byKey } = options;

  /** The lines inside an open node, of one side alone. */
  const inside = (node: N, depth: number, visible: (n: N) => boolean, lines: TreeLine<N>[]) => {
    if (!node.size || node.collapsed) return lines;
    for (const child of node.children) alone(child, depth + 1, visible, lines);
    lines.push({ node, depth, closing: true });
    return lines;
  };

  const alone = (node: N, depth: number, visible: (n: N) => boolean, lines: TreeLine<N>[]) => {
    if (visible(node)) {
      lines.push({ node, depth, closing: false });
      inside(node, depth, visible, lines);
    }
    return lines;
  };

  /** Adds two runs of lines next to each other, the shorter one padded with gaps. */
  const beside = (left: TreeLine<N>[], right: TreeLine<N>[]) => {
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      out.left.push(left[i] ?? { ...right[i], blank: true });
      out.right.push(right[i] ?? { ...left[i], blank: true });
    }
  };

  const pair = (a: N | null, b: N | null, depth: number): void => {
    if (!a || !b) {
      beside(a ? alone(a, depth, visibleLeft, []) : [], b ? alone(b, depth, visibleRight, []) : []);
      return;
    }
    out.partners.set(a, b).set(b, a);
    // Shown when either side would show it, so that the two stay level.
    if (!visibleLeft(a) && !visibleRight(b)) return;
    out.left.push({ node: a, depth, closing: false });
    out.right.push({ node: b, depth, closing: false });

    if (a.type !== b.type || !isContainer(a.type)) {
      beside(inside(a, depth, visibleLeft, []), inside(b, depth, visibleRight, []));
      return;
    }
    if (!a.collapsed || !b.collapsed) a.collapsed = b.collapsed = false;
    if (a.collapsed || !(a.size || b.size)) return;
    for (const [x, y] of pairChildren(a, b, byKey)) pair(x, y, depth + 1);
    out.left.push({ node: a, depth, closing: true });
    out.right.push({ node: b, depth, closing: true });
  };

  pair(leftRoot, rightRoot, 0);
  return out;
}
