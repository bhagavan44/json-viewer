import { parseJson } from './json-parse';
import { countLineChanges, normalizeJson } from './json-text-diff';

describe('normalizeJson', () => {
  it('sorts keys and formats with two spaces', () => {
    expect(normalizeJson(parseJson('{"b":[2,1],"a":{"d":1,"c":2}}'))).toBe(
      '{\n  "a": {\n    "c": 2,\n    "d": 1\n  },\n  "b": [\n    2,\n    1\n  ]\n}',
    );
  });

  it('gives the same text for documents that differ only in key order and formatting', () => {
    expect(normalizeJson(parseJson('{"a":1,"b":2}'))).toBe(
      normalizeJson(parseJson('{\n\t"b": 2,\n\t"a": 1\n}')),
    );
  });

  it('keeps every digit of large numbers', () => {
    expect(normalizeJson(parseJson('{"id":12345678901234567890,"x":0.12345678901234567890}'))).toBe(
      '{\n  "id": 12345678901234567890,\n  "x": 0.12345678901234567890\n}',
    );
  });
});

describe('countLineChanges', () => {
  it('counts changed, inserted and deleted lines', () => {
    expect(
      countLineChanges([
        // lines 2-3 replaced by line 2
        {
          originalStartLineNumber: 2,
          originalEndLineNumber: 3,
          modifiedStartLineNumber: 2,
          modifiedEndLineNumber: 2,
        },
        // two lines inserted after line 5
        {
          originalStartLineNumber: 5,
          originalEndLineNumber: 0,
          modifiedStartLineNumber: 5,
          modifiedEndLineNumber: 6,
        },
        // line 9 deleted
        {
          originalStartLineNumber: 9,
          originalEndLineNumber: 9,
          modifiedStartLineNumber: 8,
          modifiedEndLineNumber: 0,
        },
      ]),
    ).toEqual({ added: 3, removed: 3, blocks: 3 });
  });

  it('is zero for no changes', () => {
    expect(countLineChanges([])).toEqual({ added: 0, removed: 0, blocks: 0 });
  });
});
