import { diffJson } from './json-diff';
import { MergedLine, mergeLines, mergedRoot } from './merged-lines';
import { alignRows } from './tree-align';

/** The merged list as text: `-` old, `+` new, a space for both. */
function merged(before: unknown, after: unknown): string[] {
  const diff = diffJson(before, after, { matchArrays: true });
  const aligned = alignRows(
    mergedRoot(before, 'left', diff.left),
    mergedRoot(after, 'right', diff.right),
    { visibleLeft: () => true, visibleRight: () => true, byKey: true },
  );
  return mergeLines(aligned.left, aligned.right).map((line: MergedLine) => {
    const { node, depth, closing } = line;
    const mark = node.mark === 'del' ? '-' : node.mark === 'add' ? '+' : ' ';
    const bracket = { object: '{}', array: '[]' }[node.type as 'object' | 'array'];
    const value = bracket ? bracket[closing ? 1 : 0] : String(node.value);
    const name = node.key === null || closing ? '' : `${node.key}: `;
    return `${mark} ${'  '.repeat(depth)}${name}${value}`;
  });
}

describe('mergeLines', () => {
  it('lists a changed value as its old line, then its new one', () => {
    expect(merged({ a: 1, b: 2, c: 3 }, { a: 1, b: 20, c: 3 })).toEqual([
      '  {',
      '    a: 1',
      '-   b: 2',
      '+   b: 20',
      '    c: 3',
      '  }',
    ]);
  });

  it('lists a removed or added value once', () => {
    expect(merged({ old: 1 }, { added: [2] })).toEqual([
      '  {',
      '-   old: 1',
      '+   added: [',
      '+     0: 2',
      '+   ]',
      '  }',
    ]);
  });

  it('keeps each side of a value that changed type together', () => {
    expect(merged({ v: { x: 1 }, z: 0 }, { v: [1], z: 0 })).toEqual([
      '  {',
      '-   v: {',
      '-     x: 1',
      '-   }',
      '+   v: [',
      '+     0: 1',
      '+   ]',
      '    z: 0',
      '  }',
    ]);
  });
});
