// Sammlung eigener Modelle (M6): Körperbau + Muster + Name + Vorschaubild, lokal gespeichert.
// storage: Objekt mit getItem/setItem/removeItem (im Browser localStorage).
const IDX = 'falt.models', KEY = id => 'falt.model.' + id;

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

export function createCollection(storage = globalThis.localStorage) {
  const readIdx = () => { try { return JSON.parse(storage.getItem(IDX)) || []; } catch { return []; } };
  const writeIdx = idx => storage.setItem(IDX, JSON.stringify(idx));
  const entry = m => ({ id: m.id, name: m.name, updated: m.updated, thumb: m.thumb || '' });

  function put(m) {
    storage.setItem(KEY(m.id), JSON.stringify(m)); // wirft bei vollem Speicher → Aufrufer meldet
    const idx = readIdx().filter(e => e.id !== m.id);
    idx.push(entry(m));
    writeIdx(idx);
    return m.id;
  }

  return {
    list: () => readIdx().sort((a, b) => b.updated - a.updated),
    get(id) { const t = storage.getItem(KEY(id)); return t ? JSON.parse(t) : null; },
    // model: { name, tree (Körperbau-JSON-Objekt), fold, thumb }; mit id = überschreiben
    save(model) {
      const now = Date.now(), old = model.id ? this.get(model.id) : null;
      return put({ falt_model: 1, ...model, id: old ? model.id : newId(), name: (model.name || '').trim() || 'Ohne Namen',
        created: old?.created || now, updated: now });
    },
    rename(id, name) { const m = this.get(id); if (!m) return; m.name = name.trim() || m.name; m.updated = Date.now(); put(m); },
    remove(id) { storage.removeItem(KEY(id)); writeIdx(readIdx().filter(e => e.id !== id)); },
    exportText(ids = null) {
      const models = (ids || readIdx().map(e => e.id)).map(id => this.get(id)).filter(Boolean);
      return JSON.stringify({ falt_collection: 1, models }, null, 1);
    },
    // nimmt Sammlungs- oder Einzel-Modell-Datei; neue ids, damit nichts überschrieben wird
    importText(text) {
      const d = typeof text === 'string' ? JSON.parse(text) : text;
      const list = d.falt_collection ? d.models : d.falt_model ? [d] : null;
      if (!list) throw new Error('Keine Sammlungs-Datei');
      let n = 0;
      for (const m of list) {
        if (!m?.fold?.vertices_coords || !m.fold.edges_vertices) continue;
        put({ ...m, falt_model: 1, id: newId(), name: String(m.name || 'Import'), created: m.created || Date.now(), updated: Date.now() + n });
        n++;
      }
      return n;
    },
  };
}
