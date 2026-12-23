import type { PanelMode } from './session';

export type PaneActionId =
  | 'format'
  | 'minify'
  | 'sort'
  | 'paste'
  | 'open'
  | 'copy'
  | 'download'
  | 'save'
  | 'clear'
  | 'expand'
  | 'collapse'
  | 'validate';

/** A pane toolbar command: a button when the pane is wide, an entry under "More" when it is not. */
export interface PaneAction {
  id: PaneActionId;
  icon: string;
  /** The button's accessible name, and its entry in the "More" menu. */
  label: string;
  tooltip: string;
  disabled: boolean;
}

export interface PaneActionsContext {
  view: PanelMode;
  /** The pane holds valid JSON. */
  valid: boolean;
  hasText: boolean;
  /** The other pane holds a JSON Schema to check this one against. */
  canValidate: boolean;
}

/** The toolbar's actions for a pane, in the groups a divider separates. */
export function paneActionGroups(ctx: PaneActionsContext): PaneAction[][] {
  const action = (
    id: PaneActionId,
    icon: string,
    label: string,
    tooltip: string,
    disabled = false,
  ): PaneAction => ({ id, icon, label, tooltip, disabled });

  const open = action(
    'open',
    'upload_file',
    'Open file',
    'Open a file from your computer, or drop one here (Ctrl/Cmd+O)',
  );
  const copy = action('copy', 'content_copy', 'Copy', 'Copy JSON to clipboard');
  const download = action('download', 'download', 'Download', 'Download as .json', !ctx.hasText);
  const save = action('save', 'save', 'Save', 'Save JSON (Ctrl/Cmd+S)', !ctx.hasText);

  const groups: PaneAction[][] = [];
  if (ctx.view === 'editor') {
    groups.push(
      [
        action('format', 'format_align_left', 'Format', 'Format / Pretty-print', !ctx.valid),
        action('minify', 'compress', 'Minify', 'Minify — remove whitespace', !ctx.valid),
        action('sort', 'sort_by_alpha', 'Sort keys', 'Sort keys A → Z', !ctx.valid),
      ],
      [
        action('paste', 'content_paste', 'Paste', 'Paste JSON from clipboard'),
        open,
        copy,
        download,
        save,
      ],
      [action('clear', 'delete_outline', 'Clear', 'Clear the editor')],
    );
  } else {
    if (ctx.view === 'tree') {
      groups.push([
        action('expand', 'unfold_more', 'Expand all', 'Expand all nodes'),
        action('collapse', 'unfold_less', 'Collapse all', 'Collapse all nodes'),
      ]);
    }
    groups.push([open, copy, download, save]);
  }
  if (ctx.canValidate) {
    groups.push([
      action(
        'validate',
        'rule',
        'Validate against schema',
        'Validate against the JSON Schema in the other pane',
      ),
    ]);
  }
  return groups;
}
