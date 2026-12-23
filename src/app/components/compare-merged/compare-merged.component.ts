import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { Component, Input, OnChanges, SimpleChanges, ViewChild, signal } from '@angular/core';
import { DiffEntry, DiffResult } from '../../utils/json-diff';
import { pathSegments } from '../../utils/json-locate';
import { MergedLine, mergeLines, mergedRoot } from '../../utils/merged-lines';
import { alignRows } from '../../utils/tree-align';
import { JsonNode, TREE_ROW_HEIGHT, TreeContext } from '../json-tree/json-tree.component';

export type MergedSide = 'both' | 'left' | 'right';

/**
 * Compare on a phone: both documents as one read-only list, removed lines followed by added ones,
 * or either side alone.
 */
@Component({
  selector: 'app-compare-merged',
  standalone: false,
  templateUrl: './compare-merged.component.html',
  styleUrl: './compare-merged.component.scss',
})
export class CompareMergedComponent implements OnChanges {
  @Input() left: unknown;
  @Input() right: unknown;
  /** Null while the comparison is still running. */
  @Input() diff: DiffResult | null = null;
  @Input() matchArrays = true;
  @Input() changesOnly = false;
  @Input() show: MergedSide = 'both';
  /** The difference to scroll to and outline; a new object for each request. */
  @Input() current: { entry: DiffEntry } | null = null;
  /** Counters: each increase expands or collapses everything. */
  @Input() expandAllTrigger = 0;
  @Input() collapseAllTrigger = 0;

  @ViewChild(CdkVirtualScrollViewport) viewport?: CdkVirtualScrollViewport;

  readonly rowHeight = TREE_ROW_HEIGHT;
  lines: MergedLine[] = [];
  private roots: { left: JsonNode; right: JsonNode } | null = null;
  private partners = new Map<JsonNode, JsonNode>();

  readonly ctx: TreeContext = {
    query: '',
    active: false,
    pathMode: false,
    filter: false,
    changesOnly: false,
    tintClosing: true,
    readonly: true,
    selectedPath: signal(null),
    activePath: signal(null),
    flashPath: signal(null),
    select: () => undefined,
    toggle: (node) => {
      node.collapsed = !node.collapsed;
      const partner = this.partners.get(node);
      if (partner) partner.collapsed = node.collapsed;
      this.refresh();
    },
    unwrap: () => undefined,
  };

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['left'] || changes['right'] || changes['diff']) {
      this.roots = this.diff && {
        left: mergedRoot(this.left, 'left', this.diff.left),
        right: mergedRoot(this.right, 'right', this.diff.right),
      };
    }
    if (changes['expandAllTrigger'] && !changes['expandAllTrigger'].firstChange) {
      this.setAllCollapsed(false);
    }
    if (changes['collapseAllTrigger'] && !changes['collapseAllTrigger'].firstChange) {
      this.setAllCollapsed(true);
    }
    this.refresh();
    if (changes['current'] && this.current) this.reveal(this.current.entry);
  }

  trackLine = (_: number, line: MergedLine): string =>
    line.side + line.node.path + (line.closing ? '}' : '');

  isCurrent(line: MergedLine): boolean {
    const entry = this.current?.entry;
    if (!entry || line.closing) return false;
    if (line.side === 'left') return entry.kind !== 'add' && line.node.path === entry.path;
    return entry.kind !== 'del' && line.node.path === (entry.rightPath ?? entry.path);
  }

  private refresh(): void {
    if (!this.roots) {
      this.lines = [];
      return;
    }
    const listed = (node: JsonNode) => !this.changesOnly || node.hasChange;
    const aligned = alignRows(this.roots.left, this.roots.right, {
      visibleLeft: listed,
      visibleRight: listed,
      byKey: this.matchArrays,
    });
    this.partners = aligned.partners;
    this.lines =
      this.show === 'both'
        ? mergeLines(aligned.left, aligned.right)
        : aligned[this.show]
            .filter((line) => !line.blank)
            .map((line) => ({ ...line, side: this.show as 'left' | 'right' }));
  }

  private setAllCollapsed(collapsed: boolean): void {
    const walk = (node: JsonNode): void => {
      node.collapsed = collapsed;
      if (node.size) (collapsed ? node.loadedChildren : node.children).forEach(walk);
    };
    if (this.roots) {
      walk(this.roots.left);
      walk(this.roots.right);
    }
  }

  /** Opens the way to a difference, then scrolls its line to the middle. */
  private reveal(entry: DiffEntry): void {
    if (!this.roots) return;
    const open = (root: JsonNode, path: string) => {
      let node: JsonNode | undefined = root;
      for (const step of pathSegments(path).slice(1)) {
        node.collapsed = false;
        node = node.children.find((c) => c.path === step.path);
        if (!node) return;
      }
    };
    if (entry.kind !== 'add') open(this.roots.left, entry.path);
    if (entry.kind !== 'del') open(this.roots.right, entry.rightPath ?? entry.path);
    this.refresh();
    // After the new lines have rendered.
    setTimeout(() => {
      const index = this.lines.findIndex((line) => this.isCurrent(line));
      const viewport = this.viewport;
      if (index < 0 || !viewport) return;
      const top = index * TREE_ROW_HEIGHT;
      viewport.scrollToOffset(Math.max(0, top - viewport.getViewportSize() / 2));
    });
  }
}
