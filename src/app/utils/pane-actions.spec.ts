import { PaneActionsContext, paneActionGroups } from './pane-actions';

const ids = (ctx: Partial<PaneActionsContext> = {}) =>
  paneActionGroups({
    view: 'editor',
    valid: true,
    hasText: true,
    canValidate: false,
    ...ctx,
  }).map((group) => group.map((a) => a.id));

const disabled = (ctx: Partial<PaneActionsContext>) =>
  paneActionGroups({ view: 'editor', valid: true, hasText: true, canValidate: false, ...ctx })
    .flat()
    .filter((a) => a.disabled)
    .map((a) => a.id);

describe('paneActionGroups', () => {
  it('offers formatting, clipboard and file actions in the editor', () => {
    expect(ids()).toEqual([
      ['format', 'minify', 'sort'],
      ['paste', 'open', 'copy', 'download', 'save'],
      ['clear'],
    ]);
  });

  it('offers expand and collapse only in the tree', () => {
    expect(ids({ view: 'tree' })).toEqual([
      ['expand', 'collapse'],
      ['open', 'copy', 'download', 'save'],
    ]);
    expect(ids({ view: 'table' })).toEqual([['open', 'copy', 'download', 'save']]);
  });

  it('adds validation when the other pane holds a schema', () => {
    expect(ids({ view: 'table', canValidate: true }).at(-1)).toEqual(['validate']);
  });

  it('disables what needs valid JSON, or any text', () => {
    expect(disabled({ valid: false })).toEqual(['format', 'minify', 'sort']);
    expect(disabled({ valid: false, hasText: false })).toEqual([
      'format',
      'minify',
      'sort',
      'download',
      'save',
    ]);
    expect(disabled({})).toEqual([]);
  });
});
