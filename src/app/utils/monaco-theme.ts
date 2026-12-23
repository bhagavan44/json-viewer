/**
 * Monaco themes made from the app's own theme colours (the custom properties on
 * `.app-container`), so the editor colours JSON the way the tree does.
 */

/** The app's editor theme, named after the Monaco theme it builds on. */
export type EditorTheme = 'vs-dark' | 'vs';

/** The custom property that colours each token of Monaco's JSON language. */
const TOKEN_COLORS = {
  'string.key.json': '--json-key',
  'string.value.json': '--json-string',
  'number.json': '--json-number',
  'keyword.json': '--json-boolean', // true, false and null: Monaco does not tell them apart
  'delimiter.bracket.json': '--json-bracket',
  'delimiter.array.json': '--json-bracket',
  'delimiter.colon.json': '--json-muted',
  'delimiter.comma.json': '--json-muted',
};

const EDITOR_COLORS = {
  'editor.background': '--panel-bg',
  'editor.foreground': '--text-primary',
  'editorLineNumber.foreground': '--text-secondary',
  'editorLineNumber.activeForeground': '--text-primary',
  'editor.lineHighlightBorder': '--panel-border',
  'editorWidget.background': '--panel-header-bg',
  'editorWidget.border': '--panel-border',
  // Brackets have one colour at every depth, as in the tree.
  'editorBracketHighlight.foreground1': '--json-bracket',
  'editorBracketHighlight.foreground2': '--json-bracket',
  'editorBracketHighlight.foreground3': '--json-bracket',
  'editorBracketHighlight.foreground4': '--json-bracket',
  'editorBracketHighlight.foreground5': '--json-bracket',
  'editorBracketHighlight.foreground6': '--json-bracket',
};

/**
 * `#rgb` or `#rrggbb` as `#rrggbb`, or null for anything else. The production build shortens
 * colours, and Monaco's token rules only take the long form.
 */
export function toHex6(color: string): string | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!hex) return null;
  return '#' + (hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex);
}

/** Monaco theme data. A colour that `read` cannot supply is left to the base theme. */
export function jsonTheme(base: EditorTheme, read: (property: string) => string) {
  const rules: { token: string; foreground: string }[] = [];
  for (const [token, property] of Object.entries(TOKEN_COLORS)) {
    const color = toHex6(read(property));
    if (color) rules.push({ token, foreground: color.slice(1) });
  }
  const colors: Record<string, string> = {};
  for (const [key, property] of Object.entries(EDITOR_COLORS)) {
    const color = toHex6(read(property));
    if (color) colors[key] = color;
  }
  return { base, inherit: true, rules, colors };
}

/**
 * Builds the theme from the colours in effect at `host` and switches Monaco (every editor on the
 * page) to it. Returns the theme's name, for creating an editor with it.
 */
export function applyJsonTheme(monaco: any, host: Element, base: EditorTheme): string {
  const style = getComputedStyle(host);
  const name = base === 'vs' ? 'json-viewer-light' : 'json-viewer-dark';
  monaco.editor.defineTheme(
    name,
    jsonTheme(base, (property) => style.getPropertyValue(property)),
  );
  monaco.editor.setTheme(name);
  return name;
}
