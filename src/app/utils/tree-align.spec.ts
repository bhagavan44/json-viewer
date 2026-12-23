import { jsonTypeOf } from './json-utils';
import { AlignNode, TreeLine, alignRows, pairChildren } from './tree-align';

class Node implements AlignNode<Node> {
  collapsed = false;
  readonly type;
  private kids: Node[] | null = null;

  constructor(
    readonly value: any,
    readonly key: string | null = null,
  ) {
    this.type = jsonTypeOf(value);
  }

  get children(): Node[] {
    return (this.kids ??=
      this.type === 'object' || this.type === 'array'
        ? Object.entries(this.value).map(([k, v]) => new Node(v, k))
        : []);
  }

  get size(): number {
    return this.children.length;
  }
}

/** A line as text: what it shows, or `·` for a gap. */
function text({ node, depth, closing, blank }: TreeLine<Node>): string {
  if (blank) return '·';
  const open = node.type === 'array' ? '[' : node.type === 'object' ? '{' : String(node.value);
  const mark = closing ? (node.type === 'array' ? ']' : '}') : open;
  const name = node.key === null || closing ? '' : `${node.key}: `;
  return '  '.repeat(depth) + name + mark;
}

const align = (a: unknown, b: unknown, visible: (n: Node) => boolean = () => true) => {
  const result = alignRows(new Node(a), new Node(b), {
    visibleLeft: visible,
    visibleRight: visible,
    byKey: true,
  });
  return { ...result, sides: [result.left.map(text), result.right.map(text)] };
};

const keys = (a: unknown, b: unknown, byKey = true) =>
  pairChildren(new Node(a), new Node(b), byKey).map(([x, y]) => [x?.key ?? '·', y?.key ?? '·']);

describe('pairChildren', () => {
  it('pairs members by name, listing removals before additions', () => {
    expect(keys({ a: 1, gone: 2, b: 3 }, { a: 1, new: 4, b: 3 })).toEqual([
      ['a', 'a'],
      ['gone', '·'],
      ['·', 'new'],
      ['b', 'b'],
    ]);
  });

  it('follows the left order when the right has another', () => {
    expect(keys({ a: 1, b: 2 }, { b: 2, c: 3, a: 1 })).toEqual([
      ['a', 'a'],
      ['b', 'b'],
      ['·', 'c'],
    ]);
  });

  it('pairs array items by their key, or by index without one', () => {
    const before = [{ id: 1 }, { id: 2 }];
    const after = [{ id: 0 }, { id: 2 }, { id: 1 }];
    expect(keys(before, after)).toEqual([
      ['·', '0'],
      ['0', '2'],
      ['1', '1'],
    ]);
    expect(keys(before, after, false)).toEqual([
      ['0', '0'],
      ['1', '1'],
      ['·', '2'],
    ]);
  });
});

describe('alignRows', () => {
  it('leaves a gap opposite what only one side has, closing brackets included', () => {
    const { sides } = align({ a: 1, old: { x: 1 } }, { a: 2, added: [] });
    expect(sides[0]).toEqual(['{', '  a: 1', '  old: {', '    x: 1', '  }', '·', '}']);
    expect(sides[1]).toEqual(['{', '  a: 2', '·', '·', '·', '  added: [', '}']);
  });

  it('keeps a value that changed type level with what follows it', () => {
    const { sides } = align({ v: 'none', z: 1 }, { v: [1, 2], z: 1 });
    expect(sides[0]).toEqual(['{', '  v: none', '·', '·', '·', '  z: 1', '}']);
    expect(sides[1]).toEqual(['{', '  v: [', '    0: 1', '    1: 2', '  ]', '  z: 1', '}']);
  });

  it('fills an empty side of an open pair with gaps', () => {
    const { sides } = align({ list: [] }, { list: [1] });
    expect(sides[0]).toEqual(['{', '  list: [', '·', '  ]', '}']);
    expect(sides[1]).toEqual(['{', '  list: [', '    0: 1', '  ]', '}']);
  });

  it('opens a pair that either side has open, and records the counterparts', () => {
    const left = new Node({ o: { x: 1 } });
    const right = new Node({ o: { x: 1 } });
    left.children[0].collapsed = true;
    const { partners } = alignRows(left, right, {
      visibleLeft: () => true,
      visibleRight: () => true,
      byKey: true,
    });
    expect(left.children[0].collapsed).toBe(false);
    expect(partners.get(left.children[0])).toBe(right.children[0]);
    expect(partners.get(right.children[0])).toBe(left.children[0]);
  });

  it('lists a pair that either side would list', () => {
    const { sides } = align({ a: 1, b: 2 }, { a: 1, b: 3 }, (n) => n.key !== 'a');
    expect(sides).toEqual([
      ['{', '  b: 2', '}'],
      ['{', '  b: 3', '}'],
    ]);
  });
});
