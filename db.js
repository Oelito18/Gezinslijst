// Gegevenslaag: Supabase (echt) of localStorage (demo). Beide hebben dezelfde vorm.
export const TABLES = ['lists', 'categories', 'items', 'recipes', 'people'];

// ---------- Supabase ----------
export async function createSupabaseBackend(url, key) {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gezinslijst-auth' },
  });
  let channel = null;

  async function ensureSession() {
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session;
    const res = await sb.auth.signInAnonymously();
    if (res.error) throw new Error('Inloggen mislukt: ' + res.error.message +
      ' (staat "Anonymous sign-ins" aan in Supabase?)');
    return res.data.session;
  }

  return {
    mode: 'supabase',
    async isMember() {
      await ensureSession();
      const { data, error } = await sb.rpc('is_member');
      if (error) throw new Error(error.message);
      return !!data;
    },
    async join(code) {
      await ensureSession();
      const { data, error } = await sb.rpc('join_family', { code });
      if (error) throw new Error(error.message);
      return data;
    },
    async loadAll() {
      const out = {};
      await Promise.all(TABLES.map(async (t) => {
        const { data, error } = await sb.from(t).select('*');
        if (error) throw new Error(error.message);
        out[t] = data;
      }));
      return out;
    },
    async insert(table, rows) {
      const { error } = await sb.from(table).insert(rows);
      if (error) throw new Error(error.message);
    },
    async update(table, id, patch) {
      const { error } = await sb.from(table).update(patch).eq('id', id);
      if (error) throw new Error(error.message);
    },
    async remove(table, ids) {
      const { error } = await sb.from(table).delete().in('id', ids);
      if (error) throw new Error(error.message);
    },
    subscribe(onChange, onStatus) {
      if (channel) sb.removeChannel(channel);
      channel = sb.channel('gezin');
      for (const t of TABLES) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => {
          if (p.eventType === 'DELETE') onChange(t, 'delete', p.old);
          else onChange(t, 'upsert', p.new);
        });
      }
      channel.subscribe((status) => onStatus && onStatus(status));
    },
    async signOut() { await sb.auth.signOut(); },
  };
}

// ---------- Demo (alleen op dit apparaat) ----------
export function createLocalBackend() {
  const KEY = 'gezinslijst-demo';
  const bc = 'BroadcastChannel' in self ? new BroadcastChannel(KEY) : null;
  const load = () => JSON.parse(localStorage.getItem(KEY) || 'null') ||
    { code: null, member: false, lists: [], categories: [], items: [], recipes: [], people: [] };
  const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
  let listener = null;
  const emit = (t, type, row) => bc && bc.postMessage({ t, type, row });
  if (bc) bc.onmessage = (e) => listener && listener(e.data.t, e.data.type, e.data.row);

  return {
    mode: 'demo',
    async isMember() { return load().member; },
    async join(code) {
      const db = load();
      if (code.trim().length < 6) return 'too_short';
      const c = code.trim().toLowerCase();
      if (!db.code) { db.code = c; db.member = true; save(db); return 'created'; }
      if (db.code === c) { db.member = true; save(db); return 'joined'; }
      return 'wrong';
    },
    async loadAll() { const db = load(); const o = {}; TABLES.forEach((t) => (o[t] = db[t])); return o; },
    async insert(t, rows) {
      const db = load();
      for (const r of rows) { db[t].push(r); emit(t, 'upsert', r); }
      save(db);
    },
    async update(t, id, patch) {
      const db = load();
      const r = db[t].find((x) => x.id === id);
      if (r) { Object.assign(r, patch); emit(t, 'upsert', r); }
      if (t === 'lists' || t === 'categories') { /* geen cascade nodig bij update */ }
      save(db);
    },
    async remove(t, ids) {
      const db = load();
      db[t] = db[t].filter((x) => !ids.includes(x.id));
      if (t === 'lists') {
        db.categories = db.categories.filter((c) => !ids.includes(c.list_id));
        db.items = db.items.filter((i) => !ids.includes(i.list_id));
      }
      if (t === 'categories') db.items.forEach((i) => { if (ids.includes(i.category_id)) i.category_id = null; });
      ids.forEach((id) => emit(t, 'delete', { id }));
      save(db);
    },
    subscribe(onChange, onStatus) { listener = onChange; onStatus && onStatus('SUBSCRIBED'); },
    async signOut() { localStorage.removeItem(KEY); },
  };
}
