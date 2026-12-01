/** The editor font, shared by the editor and the text diff. */
export const EDITOR_FONT_FAMILY = "'Cascadia Code', 'Fira Code', 'Consolas', monospace";

/** The globals Monaco's AMD loader puts on the window. */
export interface MonacoHost {
  monaco?: any;
  require?: any;
  /** The load in progress, shared by every editor that asks for Monaco. */
  monacoLoading?: Promise<any>;
}

/**
 * Loads Monaco from `vs/` (copied there at build time, outside the bundle) the first time it is
 * asked for, and resolves with the `monaco` namespace. Callers share one load; a failed load
 * can be tried again.
 */
export function loadMonaco(
  host: MonacoHost = window as unknown as MonacoHost,
  doc: Document = document,
): Promise<any> {
  if (host.monaco) return Promise.resolve(host.monaco);
  host.monacoLoading ??= new Promise((resolve, reject) => {
    const fail = () => {
      host.monacoLoading = undefined;
      reject(new Error('Failed to load Monaco editor from vs/loader.js'));
    };
    const script = doc.createElement('script');
    script.src = 'vs/loader.js';
    script.onload = () => {
      host.require.config({ paths: { vs: 'vs' } });
      host.require(['vs/editor/editor.main'], () => resolve(host.monaco), fail);
    };
    script.onerror = fail;
    doc.head.appendChild(script);
  });
  return host.monacoLoading;
}
