import { AlignNode, TreeLine, alignRows } from './tree-align';

export type Side = 'left' | 'right';

/** A tree that can be kept level with the one for the other document. */
export interface LinkedTree<N> {
  /** Null while it cannot be aligned: nothing to show, or filtered to its search matches. */
  alignRoot(): N | null;
  alignByKey: boolean;
  /** Whether the tree would list the node on its own. */
  isListed(node: N): boolean;
  /** Shows the aligned lines, or its own again when null. */
  showAligned(lines: TreeLine<N>[] | null): void;
  setAllCollapsed(collapsed: boolean): void;
  scrollElement(): HTMLElement | null;
}

const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left');

/** Keeps two trees' lines, open nodes and scroll positions in step (Compare's two panes). */
export class TreeLink<N extends AlignNode<N>> {
  private readonly trees = new Map<Side, LinkedTree<N>>();
  private partners = new Map<N, N>();
  private aligned = false;
  private scheduled = false;
  /** Where each side was last scrolled to from here, to tell that event from the user's. */
  private readonly followed = new Map<Side, number>();

  register(side: Side, tree: LinkedTree<N>): void {
    this.trees.set(side, tree);
    this.schedule();
  }

  unregister(side: Side, tree: LinkedTree<N>): void {
    if (this.trees.get(side) !== tree) return;
    this.trees.delete(side);
    this.schedule();
  }

  /**
   * Aligns again after the current task: both trees have then taken in their new inputs, and
   * nothing has been painted yet.
   */
  schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.align();
    });
  }

  private align(): void {
    const left = this.trees.get('left');
    const right = this.trees.get('right');
    const a = left?.alignRoot();
    const b = right?.alignRoot();
    this.aligned = !!a && !!b;
    if (!left || !right || !a || !b) {
      this.partners = new Map();
      left?.showAligned(null);
      right?.showAligned(null);
      return;
    }
    const result = alignRows(a, b, {
      visibleLeft: (node) => left.isListed(node),
      visibleRight: (node) => right.isListed(node),
      byKey: left.alignByKey,
    });
    this.partners = result.partners;
    left.showAligned(result.left);
    right.showAligned(result.right);
  }

  /** A node was opened or closed: its counterpart follows. */
  toggled(node: N): void {
    const partner = this.partners.get(node);
    if (partner) partner.collapsed = node.collapsed;
  }

  /** One tree was expanded or collapsed as a whole: so is the other. */
  allToggled(side: Side, collapsed: boolean): void {
    this.trees.get(otherSide(side))?.setAllCollapsed(collapsed);
  }

  /** One side scrolled: the other goes to the same place. */
  scrolled(side: Side): void {
    const element = this.trees.get(side)?.scrollElement();
    if (!element) return;
    const followed = this.followed.get(side);
    this.followed.delete(side);
    if (followed !== element.scrollTop) this.follow(otherSide(side));
  }

  /** Scrolls `side` to where the other side is. */
  follow(side: Side): void {
    if (!this.aligned) return;
    const from = this.trees.get(otherSide(side))?.scrollElement();
    const to = this.trees.get(side)?.scrollElement();
    if (!from || !to || Math.abs(to.scrollTop - from.scrollTop) < 1) return;
    to.scrollTop = from.scrollTop;
    // Read back: the element clamps a position past its end.
    this.followed.set(side, to.scrollTop);
  }
}
