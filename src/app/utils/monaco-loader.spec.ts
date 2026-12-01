import { MonacoHost, loadMonaco } from './monaco-loader';

describe('loadMonaco', () => {
  afterEach(() =>
    document.head.querySelectorAll('script[src="vs/loader.js"]').forEach((s) => s.remove()),
  );

  const scripts = () =>
    document.head.querySelectorAll<HTMLScriptElement>('script[src="vs/loader.js"]');

  /** A host whose AMD `require` loads a fake Monaco, or fails when `fail` is set. */
  function fakeHost(fail = false): MonacoHost {
    const host: MonacoHost = {};
    const require = (_deps: string[], done: () => void, onError: () => void) => {
      if (fail) return onError();
      host.monaco = { editor: {} };
      done();
    };
    host.require = Object.assign(require, { config: () => undefined });
    return host;
  }

  it('returns Monaco straight away once it is loaded', async () => {
    const monaco = { editor: {} };
    await expect(loadMonaco({ monaco })).resolves.toBe(monaco);
    expect(scripts().length).toBe(0);
  });

  it('adds the loader script once and shares the load between callers', async () => {
    const host = fakeHost();
    const first = loadMonaco(host);
    const second = loadMonaco(host);
    expect(scripts().length).toBe(1);
    scripts()[0].onload?.(new Event('load'));
    const [a, b] = await Promise.all([first, second]);
    expect(a).toBe(host.monaco);
    expect(b).toBe(host.monaco);
  });

  it('rejects when the script fails, and tries again on the next call', async () => {
    const host = fakeHost();
    const failed = loadMonaco(host);
    scripts()[0].onerror?.(new Event('error'));
    await expect(failed).rejects.toThrow('Failed to load Monaco');

    const retry = loadMonaco(host);
    expect(scripts().length).toBe(2);
    scripts()[1].onload?.(new Event('load'));
    await expect(retry).resolves.toBe(host.monaco);
  });

  it('rejects when the editor module fails to load', async () => {
    const host = fakeHost(true);
    const failed = loadMonaco(host);
    scripts()[0].onload?.(new Event('load'));
    await expect(failed).rejects.toThrow('Failed to load Monaco');
    expect(host.monacoLoading).toBeUndefined();
  });
});
