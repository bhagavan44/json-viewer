import {
  decodeShare,
  encodeShare,
  MAX_DECODED_BYTES,
  ShareLinkError,
  ShareLinkSizeError,
  SharedState,
} from './share-link';

const STATE: SharedState = {
  left: '{\n  "name": "Priya",\n  "emoji": "🙂",\n  "big": 1234567890123456789\n}',
  right: '{"name":"Priya","status":"done"}',
  view: 'compare',
  compareMode: 'structural',
  normalize: false,
};

describe('share links', () => {
  it('round-trips both documents and the view, including non-ASCII text', async () => {
    const payload = await encodeShare(STATE, false);
    expect(payload.startsWith('r.')).toBe(true);
    expect(payload).toMatch(/^r\.[A-Za-z0-9_-]+$/); // safe to put in a URL hash
    expect(await decodeShare(payload)).toEqual(STATE);
  });

  it('round-trips the text compare options', async () => {
    const text: SharedState = { ...STATE, compareMode: 'text', normalize: true };
    expect(await decodeShare(await encodeShare(text, false))).toEqual(text);
  });

  it('opens links from older versions with structural compare', async () => {
    const old = 'r.' + btoa('{"v":1,"l":"{}","r":"[]","m":"compare"}');
    expect(await decodeShare(old)).toEqual({
      left: '{}',
      right: '[]',
      view: 'compare',
      compareMode: 'structural',
      normalize: false,
    });
  });

  it('round-trips through compression where the engine supports it', async () => {
    if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined')
      return;
    const payload = await encodeShare(STATE, true);
    expect(payload.startsWith('z.')).toBe(true);
    expect(await decodeShare(payload)).toEqual(STATE);
  });

  it('compresses repetitive documents well', async () => {
    if (typeof CompressionStream === 'undefined') return;
    const big: SharedState = {
      left: JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ id: i, kind: 'row' }))),
      right: '',
      view: 'edit',
      compareMode: 'structural',
      normalize: false,
    };
    const compressed = await encodeShare(big, true);
    const plain = await encodeShare(big, false);
    expect(compressed.length).toBeLessThan(plain.length / 3);
  });

  it('rejects garbage and links from other formats', async () => {
    await expect(decodeShare('nonsense')).rejects.toThrow(/valid share link/);
    await expect(decodeShare('x.AAAA')).rejects.toThrow(/valid share link/);
    await expect(decodeShare('r.' + btoa('{"v":2}'))).rejects.toThrow(/valid share link/);
    await expect(decodeShare('r.' + btoa('{"v":1,"l":1,"r":""}'))).rejects.toThrow(
      /valid share link/,
    );
  });

  it('refuses to encode a share whose UTF-8 payload exceeds the decode limit', async () => {
    const large = { ...STATE, left: 'é'.repeat(MAX_DECODED_BYTES / 2), right: '' };
    await expect(encodeShare(large)).rejects.toBeInstanceOf(ShareLinkSizeError);
  });

  it('refuses a small link that inflates past the size limit', async () => {
    if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined')
      return;
    const source = new TextEncoder().encode('a'.repeat(MAX_DECODED_BYTES + 1));
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(source);
        controller.close();
      },
    }).pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const payload =
      'z.' +
      btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
    expect(payload.length).toBeLessThan(40_000);
    await expect(decodeShare(payload)).rejects.toThrow(/more than the allowed size/);
  });

  it('turns browser-internal decoding errors into a plain message', async () => {
    for (const damaged of ['z.not-real-data', 'r.@@@@', 'r.' + btoa('not json at all')]) {
      const error = await decodeShare(damaged).catch((e) => e);
      expect(error).toBeInstanceOf(ShareLinkError);
      expect(error.message).toMatch(/damaged or incomplete|valid share link/);
      expect(error.message).not.toMatch(/atob|Failed to execute|JSON/);
    }
  });
});

describe('redacted share links', () => {
  it('carry a flag, written only when set', async () => {
    const redacted: SharedState = { ...STATE, redacted: true };
    expect(await decodeShare(await encodeShare(redacted, false))).toEqual(redacted);
    expect(JSON.stringify(await decodeShare(await encodeShare(STATE, false)))).not.toContain(
      'redacted',
    );
  });
});
