import { Injectable, OnDestroy, signal } from '@angular/core';
import {
  FileStore,
  LocalStorageFileStore,
  RecentDoc,
  SavedFile,
  createFileStore,
} from '../utils/file-store';
import { planRecent } from '../utils/recent-docs';

/** Set to `off` when the person turns recent documents off. */
export const RECENT_OFF_KEY = 'json-viewer-recent-off';

/**
 * The saved files. Loads them, keeps the list in step with other tabs, and saves, renames and
 * deletes them. The list only changes once the browser has actually stored the change; a refused
 * write rejects and leaves the list as it was.
 */
@Injectable()
export class FilesService implements OnDestroy {
  private readonly files = signal<SavedFile[]>([]);
  /**
   * Most recently saved first. Replaced, never mutated, whenever the files change. Backed by a
   * signal, so the session is saved again when it changes.
   */
  get list(): SavedFile[] {
    return this.files();
  }
  set list(files: SavedFile[]) {
    this.files.set(files);
  }
  private readonly recentDocs = signal<RecentDoc[]>([]);
  /** Documents opened from disk or a link but not saved, most recently opened first. */
  get recent(): RecentDoc[] {
    return this.recentDocs();
  }
  private readonly recentOn = signal(readRecentOn());
  /** Whether opened documents are remembered. Off, nothing is recorded and the list is empty. */
  get recentEnabled(): boolean {
    return this.recentOn();
  }
  private current: FileStore = createFileStore();
  private unwatch?: () => void;
  /** The file list is filtered on every render; this keeps it from being re-scanned each time. */
  private filtered: { files: SavedFile[]; query: string; result: SavedFile[] } | null = null;

  /** Where the files and the session are kept. Can change during `load()`. */
  get store(): FileStore {
    return this.current;
  }

  /** Loads the files from `store` (by default the browser's IndexedDB) into `list`. */
  async load(store: FileStore = this.current): Promise<SavedFile[]> {
    this.current = store;
    try {
      this.list = await store.load();
    } catch {
      // IndexedDB can be blocked (e.g. some private modes): fall back to localStorage.
      this.current = new LocalStorageFileStore();
      this.list = await this.current.load().catch(() => []);
    }
    await this.loadRecent();
    return this.list;
  }

  /** Reloads the list whenever another tab saves, renames or deletes a file, then calls `changed`. */
  watch(changed: () => void): void {
    this.unwatch?.();
    this.unwatch = this.current.watch(() => void this.reload(changed));
  }

  find(id: string | null): SavedFile | undefined {
    return id === null ? undefined : this.list.find((f) => f.id === id);
  }

  /** The files whose name or content contains `query`, ignoring case. All of them for no query. */
  filter(query: string): SavedFile[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.list;
    const memo = this.filtered;
    if (memo && memo.files === this.list && memo.query === q) return memo.result;
    const result = this.list.filter(
      (f) => f.name.toLowerCase().includes(q) || f.content.toLowerCase().includes(q),
    );
    this.filtered = { files: this.list, query: q, result };
    return result;
  }

  /** Stores `content` as a new file, or over the file with `id`, and moves it to the top. */
  async save(name: string, content: string, id?: string): Promise<SavedFile> {
    const file: SavedFile = {
      id: id ?? newId(),
      name,
      content,
      savedAt: Date.now(),
    };
    await this.current.put(file);
    this.list = [file, ...this.list.filter((f) => f.id !== file.id)];
    return file;
  }

  async rename(file: SavedFile, name: string): Promise<SavedFile> {
    const renamed = { ...file, name };
    await this.current.put(renamed);
    this.list = this.list.map((f) => (f.id === file.id ? renamed : f));
    return renamed;
  }

  async delete(id: string): Promise<void> {
    await this.current.delete(id);
    this.list = this.list.filter((f) => f.id !== id);
  }

  /** Undo for a delete: stores the file again, back in its place in the list. */
  async restore(file: SavedFile): Promise<void> {
    await this.current.put(file);
    this.list = [...this.list.filter((f) => f.id !== file.id), file].sort(
      (a, b) => b.savedAt - a.savedAt,
    );
  }

  /**
   * Remembers a document that was opened but not saved. Never throws: a failure only means the
   * document is not listed.
   */
  async record(name: string, content: string): Promise<void> {
    if (!this.recentOn()) return;
    const doc: RecentDoc = { id: newId(), name, content, openedAt: Date.now() };
    const plan = planRecent(this.recentDocs(), doc);
    if (!plan) return;
    try {
      await this.current.putRecent(doc);
      await this.current.deleteRecent(plan.evicted);
      this.recentDocs.set(plan.list);
    } catch {
      /* storage full or unavailable */
    }
  }

  /** Saves a recent document as a file, and takes it off the recent list. */
  async saveRecent(doc: RecentDoc): Promise<SavedFile> {
    const file = await this.save(doc.name, doc.content);
    await this.removeRecent(doc.id).catch(() => undefined);
    return file;
  }

  async removeRecent(id: string): Promise<void> {
    await this.current.deleteRecent([id]);
    this.recentDocs.set(this.recentDocs().filter((d) => d.id !== id));
  }

  async clearRecent(): Promise<void> {
    await this.current.deleteRecent(this.recentDocs().map((d) => d.id));
    this.recentDocs.set([]);
  }

  /** Turning it off also forgets what was recorded. */
  async setRecentEnabled(enabled: boolean): Promise<void> {
    try {
      if (enabled) localStorage.removeItem(RECENT_OFF_KEY);
      else localStorage.setItem(RECENT_OFF_KEY, '1');
    } catch {
      /* the choice then lasts until the page is closed */
    }
    this.recentOn.set(enabled);
    if (!enabled) await this.clearRecent().catch(() => undefined);
  }

  ngOnDestroy(): void {
    this.unwatch?.();
  }

  private async loadRecent(): Promise<void> {
    try {
      this.recentDocs.set(this.recentOn() ? await this.current.loadRecent() : []);
    } catch {
      this.recentDocs.set([]);
    }
  }

  private async reload(changed: () => void): Promise<void> {
    try {
      this.list = await this.current.load();
      await this.loadRecent();
      changed();
    } catch {
      /* keep the current list */
    }
  }
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

function readRecentOn(): boolean {
  try {
    return localStorage.getItem(RECENT_OFF_KEY) !== '1';
  } catch {
    return true;
  }
}
