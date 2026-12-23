import { applyJsonTheme, jsonTheme, toHex6 } from './monaco-theme';

const COLORS: Record<string, string> = {
  '--json-key': ' #0451a5',
  '--json-string': '#a31515',
  '--json-boolean': '#00f',
  '--json-bracket': '#795e26',
  '--panel-bg': '#fff',
};
const read = (property: string) => COLORS[property] ?? '';

describe('toHex6', () => {
  it('writes short and long hex colours in the long form', () => {
    expect(['#00f', ' #A31515 ', '#0451a5'].map(toHex6)).toEqual(['#0000ff', '#A31515', '#0451a5']);
  });

  it('is null for anything that is not a hex colour', () => {
    expect(['', 'red', 'rgb(0, 0, 0)', '#12345'].map(toHex6)).toEqual([null, null, null, null]);
  });
});

describe('jsonTheme', () => {
  const theme = jsonTheme('vs', read);
  const rule = (token: string) => theme.rules.find((r) => r.token === token)?.foreground;

  it('colours the JSON tokens and the editor from the app colours', () => {
    expect(theme.base).toBe('vs');
    expect(rule('string.key.json')).toBe('0451a5');
    expect(rule('string.value.json')).toBe('a31515');
    expect(rule('keyword.json')).toBe('0000ff');
    expect(theme.colors['editor.background']).toBe('#ffffff');
  });

  it('gives brackets one colour at every depth', () => {
    const depths = [1, 2, 3, 4, 5, 6].map(
      (n) => theme.colors[`editorBracketHighlight.foreground${n}`],
    );
    expect(new Set(depths)).toEqual(new Set(['#795e26']));
  });

  it('leaves a missing colour to the base theme', () => {
    expect(rule('number.json')).toBeUndefined();
    expect(theme.colors).not.toHaveProperty('editor.foreground');
  });
});

describe('applyJsonTheme', () => {
  it('defines a theme per mode from the host’s colours and switches to it', () => {
    const defined: Record<string, ReturnType<typeof jsonTheme>> = {};
    let current = '';
    const monaco = {
      editor: {
        defineTheme: (name: string, data: ReturnType<typeof jsonTheme>) => (defined[name] = data),
        setTheme: (name: string) => (current = name),
      },
    };
    const host = document.createElement('div');
    host.style.setProperty('--json-key', '#9cdcfe');
    document.body.appendChild(host);

    expect(applyJsonTheme(monaco, host, 'vs-dark')).toBe('json-viewer-dark');
    expect(current).toBe('json-viewer-dark');
    expect(defined['json-viewer-dark'].rules).toEqual([
      { token: 'string.key.json', foreground: '9cdcfe' },
    ]);
    expect(applyJsonTheme(monaco, host, 'vs')).toBe('json-viewer-light');
    host.remove();
  });
});
