import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { PaneAction, PaneActionId } from '../../utils/pane-actions';
import type { PanelMode } from '../../utils/session';

/**
 * A pane's header: which side it is, the document's name, its actions and the view switch. When
 * the pane is too narrow for the buttons, the actions move into a "More" menu, so the name and the
 * switch stay on screen.
 */
@Component({
  selector: 'app-pane-header',
  standalone: false,
  templateUrl: './pane-header.component.html',
  styleUrl: './pane-header.component.scss',
  host: {
    class: 'panel-header',
    '[class]': "'panel-header view-' + view + (showViews ? ' has-views' : '')",
  },
})
export class PaneHeaderComponent {
  @Input() icon = '';
  @Input() sideLabel = '';
  @Input() fileName: string | null = null;
  @Input() dirty = false;
  @Input() view: PanelMode = 'editor';
  /** Workspace only: Compare always shows trees. */
  @Input() showViews = false;
  @Input() actions: PaneAction[][] = [];
  @Output() action = new EventEmitter<PaneActionId>();
  @Output() viewChange = new EventEmitter<PanelMode>();

  readonly views: { mode: PanelMode; icon: string; label: string; tooltip: string }[] = [
    { mode: 'editor', icon: 'code', label: 'Editor view', tooltip: 'Editor' },
    { mode: 'tree', icon: 'account_tree', label: 'Tree view', tooltip: 'Tree' },
    {
      mode: 'table',
      icon: 'table_chart',
      label: 'Table view',
      tooltip: 'Table (arrays of records)',
    },
  ];
}
