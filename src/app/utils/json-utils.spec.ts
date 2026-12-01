import { LosslessNumber, stringifyJson } from './json-parse';
import { looksLikeSchema, sortJsonKeys } from './json-utils';

describe('looksLikeSchema', () => {
  it('recognises schemas', () => {
    expect(looksLikeSchema({ $schema: 'https://json-schema.org/draft/2020-12/schema' })).toBe(true);
    expect(looksLikeSchema({ type: 'object', properties: {} })).toBe(true);
    expect(looksLikeSchema({ type: 'order', id: 1 })).toBe(false);
    expect(looksLikeSchema([{ type: 'object', properties: {} }])).toBe(false);
    expect(looksLikeSchema(null)).toBe(false);
  });
});

describe('sortJsonKeys', () => {
  it('sorts keys at every depth and keeps array order', () => {
    const sorted = sortJsonKeys({ b: 1, a: { d: [{ z: 1, y: 2 }, 3], c: null } });
    expect(JSON.stringify(sorted)).toBe('{"a":{"c":null,"d":[{"y":2,"z":1},3]},"b":1}');
  });

  it('keeps lossless numbers and a "__proto__" key', () => {
    const big = new LosslessNumber('12345678901234567890');
    const doc = JSON.parse('{"__proto__":1,"a":0}');
    doc.n = big;
    const sorted = sortJsonKeys(doc) as Record<string, unknown>;
    expect(Object.keys(sorted)).toEqual(['__proto__', 'a', 'n']);
    expect(stringifyJson(sorted)).toBe('{"__proto__":1,"a":0,"n":12345678901234567890}');
  });

  it('returns primitives unchanged', () => {
    expect(sortJsonKeys('x')).toBe('x');
    expect(sortJsonKeys(null)).toBe(null);
  });
});
