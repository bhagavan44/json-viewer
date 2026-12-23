import { jsonTypeOf } from './json-utils';
import { AlignNode, TreeLine } from './tree-align';
import { LinkedTree, TreeLink } from './tree-link';

class Node implements AlignNode<Node> {
  collapsed = false;
  readonly type;
  readonly children: Node[];
  readonly size: number;

  constructor(
    readonly value: any,
    readonly key: string | null = null,
  ) {
    this.type = jsonTypeOf(value);
    this.children =
      this.type === 'object' ? Object.entries(value).map(([k, v]) => new Node(v, k)) : [];
    this.size = this.children.length;
  }
}

/** An element that, like a real one, clamps the position and only holds what it was set to. */
function scroller(max: number): HTMLElement {
  let top = 0;
  return {
    get scrollTop() {
      return top;
    },
    set scrollTop(value: number) {
      top = Math.min(value, max);
    },
  } as HTMLElement;
}

function tree(value: unknown, max = 1000) {
  const element = scroller(max);
  const root = new Node(value);
  const state = { lines: null as TreeLine<Node>[] | null, collapsed: [] as boolean[] };
  const linked: LinkedTree<Node> = {
    alignRoot: () => root,
    alignByKey: true,
    isListed: () => true,
    showAligned: (lines) => (state.lines = lines),
    setAllCollapsed: (collapsed) => state.collapsed.push(collapsed),
    scrollElement: () => element,
  };
  return { linked, element, root, state };
}

const aligned = () => new Promise<void>((done) => queueMicrotask(done));

describe('TreeLink', () => {
  async function linked(max = 1000) {
    const link = new TreeLink<Node>();
    const left = tree({ a: { x: 1 } });
    const right = tree({ a: { x: 1 }, b: 2 }, max);
    link.register('left', left.linked);
    link.register('right', right.linked);
    await aligned();
    return { link, left, right };
  }

  it('gives both trees the same number of lines, and takes them back when one goes', async () => {
    const { link, left, right } = await linked();
    expect(left.state.lines!.length).toBe(right.state.lines!.length);
    link.unregister('right', right.linked);
    await aligned();
    expect(left.state.lines).toBeNull();
  });

  it('opens and closes the counterpart with the node', async () => {
    const { link, left, right } = await linked();
    left.root.children[0].collapsed = true;
    link.toggled(left.root.children[0]);
    expect(right.root.children[0].collapsed).toBe(true);
    link.allToggled('right', true);
    expect(left.state.collapsed).toEqual([true]);
  });

  it('scrolls the other side along, without the echo scrolling back', async () => {
    const { link, left, right } = await linked(100);
    left.element.scrollTop = 300;
    link.scrolled('left');
    expect(right.element.scrollTop).toBe(100);
    // The right side cannot go as far; its own scroll event must not drag the left back.
    link.scrolled('right');
    expect(left.element.scrollTop).toBe(300);
    right.element.scrollTop = 40;
    link.scrolled('right');
    expect(left.element.scrollTop).toBe(40);
  });
});
