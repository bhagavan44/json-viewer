import { diffJson } from './json-diff';
import { parseJson } from './json-parse';
import { SAMPLE_DOCUMENTS } from './sample-documents';

describe('SAMPLE_DOCUMENTS', () => {
  it('are two valid documents with something to compare', () => {
    const diff = diffJson(
      parseJson(SAMPLE_DOCUMENTS.left.text),
      parseJson(SAMPLE_DOCUMENTS.right.text),
      { matchArrays: true },
    );
    expect([diff.added > 0, diff.removed > 0, diff.changed > 0]).toEqual([true, true, true]);
  });
});
