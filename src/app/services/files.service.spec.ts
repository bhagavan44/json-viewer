import {
  FileStore,
  LEGACY_FILES_KEY,
  LocalStorageFileStore,
  RecentDoc,
  SavedFile,
} from '../utils/file-store';
import { RECENT_MAX_DOCS } from '../utils/recent-docs';
import { FilesService, RECENT_OFF_KEY } from './files.service';

const file = (id: string, name: string, content: string, savedAt = 0): SavedFile => ({
  id,
  name,
  content,
  savedAt,
});

/** A store kept in memory. `refuse` makes every write fail, as a full browser storage does. */
function memoryStore(files: SavedFile[] = []): FileStore & {
  files: SavedFile[];
  recent: RecentDoc[];
  refuse: boolean;
  notify: () => void;
} {
  let listener = () => undefined as void;
  const store = {
    files: [...files],
    recent: [] as RecentDoc[],
    refuse: false,
    notify: () => listener(),
    maxSessionText: 1000,
    load: async () => [...store.files].sort((a, b) => b.savedAt - a.savedAt),
    put: async (f: SavedFile) => {
      if (store.refuse) throw new DOMException('full', 'QuotaExceededError');
      store.files = [f, ...store.files.filter((x) => x.id !== f.id)];
    },
    delete: async (id: string) => {
      if (store.refuse) throw new DOMException('full', 'QuotaExceededError');
      store.files = store.files.filter((x) => x.id !== id);
    },
    loadRecent: async () => [...store.recent].sort((a, b) => b.openedAt - a.openedAt),
    putRecent: async (d: RecentDoc) => {
      if (store.refuse) throw new DOMException('full', 'QuotaExceededError');
      store.recent = [d, ...store.recent.filter((x) => x.id !== d.id)];
    },
    deleteRecent: async (ids: string[]) => {
      store.recent = store.recent.filter((x) => !ids.includes(x.id));
    },
    watch: (l: () => void) => {
      listener = l;
      return () => (listener = () => undefined);
    },
    loadSession: async () => null,
    saveSession: async () => undefined,
  };
  return store;
}

describe('FilesService', () => {
  let service: FilesService;
  beforeEach(() => {
    localStorage.clear();
    service = new FilesService();
  });
  afterEach(() => service.ngOnDestroy());

  it('loads the files, most recently saved first', async () => {
    const store = memoryStore([file('a', 'old', '1', 1), file('b', 'new', '2', 2)]);
    expect((await service.load(store)).map((f) => f.id)).toEqual(['b', 'a']);
    expect(service.list.map((f) => f.id)).toEqual(['b', 'a']);
    expect(service.store).toBe(store);
  });

  it('falls back to localStorage when the store cannot be opened', async () => {
    localStorage.setItem(LEGACY_FILES_KEY, JSON.stringify([file('a', 'kept', '{}')]));
    const blocked = memoryStore();
    blocked.load = () => Promise.reject(new Error('blocked'));

    expect((await service.load(blocked)).map((f) => f.name)).toEqual(['kept']);
    expect(service.store).toBeInstanceOf(LocalStorageFileStore);
  });

  it('saves a new file at the top, and saves over an existing one in place', async () => {
    const store = memoryStore([file('a', 'first', '1', 1)]);
    await service.load(store);

    const created = await service.save('second', '2');
    expect(service.list.map((f) => f.name)).toEqual(['second', 'first']);
    expect(store.files).toContainEqual(created);

    const updated = await service.save('first', '3', 'a');
    expect(updated.id).toBe('a');
    expect(service.list.map((f) => [f.id, f.content])).toEqual([
      ['a', '3'],
      [created.id, '2'],
    ]);
  });

  it('renames, deletes and restores a file in its place', async () => {
    const store = memoryStore([file('a', 'one', '1', 1), file('b', 'two', '2', 2)]);
    await service.load(store);

    await service.rename(service.find('a')!, 'renamed');
    expect(service.find('a')?.name).toBe('renamed');
    expect(store.files.find((f) => f.id === 'a')?.name).toBe('renamed');

    const deleted = service.find('b')!;
    await service.delete('b');
    expect(service.find('b')).toBeUndefined();
    expect(store.files.map((f) => f.id)).toEqual(['a']);

    await service.restore(deleted);
    expect(service.list.map((f) => f.id)).toEqual(['b', 'a']);
  });

  it('leaves the list unchanged when the browser refuses a write', async () => {
    const store = memoryStore([file('a', 'one', '1')]);
    await service.load(store);
    const before = service.list;
    store.refuse = true;

    await expect(service.save('two', '2')).rejects.toThrow();
    await expect(service.rename(before[0], 'renamed')).rejects.toThrow();
    await expect(service.delete('a')).rejects.toThrow();
    expect(service.list).toBe(before);
  });

  it('finds files by id, and nothing for no id', async () => {
    await service.load(memoryStore([file('a', 'one', '1')]));
    expect(service.find('a')?.name).toBe('one');
    expect(service.find('missing')).toBeUndefined();
    expect(service.find(null)).toBeUndefined();
  });

  it('filters by name and by content, ignoring case, and reuses the result', async () => {
    await service.load(
      memoryStore([
        file('1', 'orders', '{"sku":"KB-114"}'),
        file('2', 'users', '{"name":"Priya"}'),
      ]),
    );

    expect(service.filter('  ')).toBe(service.list);
    expect(service.filter('ORDER').map((f) => f.id)).toEqual(['1']);
    expect(service.filter('priya').map((f) => f.id)).toEqual(['2']);
    expect(service.filter('priya')).toBe(service.filter('Priya'));
  });

  it('reloads the list when another tab changes the files, until it is destroyed', async () => {
    const store = memoryStore([file('a', 'one', '1')]);
    await service.load(store);
    let changes = 0;
    service.watch(() => changes++);

    store.files = [...store.files, file('b', 'from another tab', '2')];
    store.notify();
    await vi.waitFor(() => expect(changes).toBe(1));
    expect(service.list.map((f) => f.id).sort()).toEqual(['a', 'b']);

    service.ngOnDestroy();
    store.notify();
    await Promise.resolve();
    expect(changes).toBe(1);
  });

  describe('recent documents', () => {
    it('records opened documents, newest first, and keeps them in the store', async () => {
      const store = memoryStore();
      await service.load(store);
      await service.record('a.json', '{"a":1}');
      await service.record('b.json', '{"b":1}');
      expect(service.recent.map((d) => d.name)).toEqual(['b.json', 'a.json']);
      expect(store.recent).toHaveLength(2);
    });

    it('lists a document opened twice once, and keeps only the newest ten', async () => {
      const store = memoryStore();
      await service.load(store);
      await service.record('a.json', '{"a":1}');
      await service.record('again.json', '{"a":1}');
      expect(service.recent.map((d) => d.name)).toEqual(['again.json']);
      for (let i = 0; i < RECENT_MAX_DOCS + 3; i++) await service.record(`d${i}`, `[${i}]`);
      expect(service.recent).toHaveLength(RECENT_MAX_DOCS);
      expect(store.recent).toHaveLength(RECENT_MAX_DOCS);
    });

    it('restores the list on load and reloads it when another tab changes it', async () => {
      const store = memoryStore();
      store.recent = [{ id: 'r', name: 'r.json', content: '{}', openedAt: 1 }];
      await service.load(store);
      expect(service.recent.map((d) => d.id)).toEqual(['r']);
      store.recent = [];
      const changed = vi.fn();
      service.watch(changed);
      store.notify();
      await vi.waitFor(() => expect(changed).toHaveBeenCalled());
      expect(service.recent).toEqual([]);
    });

    it('saves a recent document as a file and takes it off the list', async () => {
      const store = memoryStore();
      await service.load(store);
      await service.record('a.json', '{"a":1}');
      const file = await service.saveRecent(service.recent[0]);
      expect(file).toMatchObject({ name: 'a.json', content: '{"a":1}' });
      expect(service.list.map((f) => f.id)).toEqual([file.id]);
      expect(service.recent).toEqual([]);
      expect(store.recent).toEqual([]);
    });

    it('removes one document and clears the list', async () => {
      const store = memoryStore();
      await service.load(store);
      await service.record('a.json', '[1]');
      await service.record('b.json', '[2]');
      await service.removeRecent(service.recent[0].id);
      expect(service.recent.map((d) => d.name)).toEqual(['a.json']);
      await service.clearRecent();
      expect(service.recent).toEqual([]);
      expect(store.recent).toEqual([]);
    });

    it('records nothing when turned off, and forgets what it had', async () => {
      const store = memoryStore();
      await service.load(store);
      await service.record('a.json', '[1]');
      await service.setRecentEnabled(false);
      expect(service.recent).toEqual([]);
      expect(store.recent).toEqual([]);
      expect(localStorage.getItem(RECENT_OFF_KEY)).toBe('1');
      await service.record('b.json', '[2]');
      expect(store.recent).toEqual([]);

      await service.setRecentEnabled(true);
      expect(localStorage.getItem(RECENT_OFF_KEY)).toBeNull();
      await service.record('c.json', '[3]');
      expect(service.recent.map((d) => d.name)).toEqual(['c.json']);
    });

    it('stays off in a new session', async () => {
      localStorage.setItem(RECENT_OFF_KEY, '1');
      const fresh = new FilesService();
      expect(fresh.recentEnabled).toBe(false);
      const store = memoryStore();
      store.recent = [{ id: 'r', name: 'r.json', content: '{}', openedAt: 1 }];
      await fresh.load(store);
      expect(fresh.recent).toEqual([]);
      fresh.ngOnDestroy();
    });

    it('does not fail when the browser refuses the write', async () => {
      const store = memoryStore();
      await service.load(store);
      store.refuse = true;
      await expect(service.record('a.json', '[1]')).resolves.toBeUndefined();
      expect(service.recent).toEqual([]);
    });
  });
});
