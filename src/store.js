// Local-first storage in IndexedDB. Everything is written here first; sync.js pushes it to the server.
const DB_NAME = 'fasl', VER = 2
let dbp = null

// In-memory fallback when IndexedDB is unavailable (private mode, sandboxed previews)
const mem = { entries: new Map(), audio: new Map(), images: new Map(), kv: new Map() }
let useMem = false
function memStore(name) {
  const m = mem[name]
  const r = v => { const o = {}; setTimeout(() => { o.result = v; o.onsuccess && o.onsuccess() }); return o }
  return {
    getAll: () => r([...m.values()]), get: k => r(m.get(k)),
    put: (v, k) => { m.set(k ?? v.id, v); return r(undefined) },
    delete: k => { m.delete(k); return r(undefined) }, clear: () => { m.clear(); return r(undefined) },
  }
}
function open() {
  if (dbp) return dbp
  dbp = new Promise((res, rej) => {
    try { if (!window.indexedDB) throw 0 } catch { useMem = true; return res(null) }
    let r
    try { r = indexedDB.open(DB_NAME, VER) } catch { useMem = true; return res(null) }
    r.onupgradeneeded = () => {
      const db = r.result
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio')
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv')
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images')
    }
    r.onsuccess = () => res(r.result)
    r.onerror = () => { useMem = true; res(null) }
  }).catch(() => { useMem = true; return null })
  return dbp
}
function tx(store, mode, fn) {
  return open().then(db => useMem || !db ? Promise.resolve(fn(memStore(store))) : new Promise((res, rej) => {
    const t = db.transaction(store, mode), s = t.objectStore(store)
    let out
    Promise.resolve(fn(s)).then(v => { out = v })
    t.oncomplete = () => res(out)
    t.onerror = () => rej(t.error)
  }))
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })

export const store = {
  async allEntries() { return tx('entries', 'readonly', s => req(s.getAll())) },
  async putEntry(e) { return tx('entries', 'readwrite', s => req(s.put(e))) },
  async putEntries(list) { return tx('entries', 'readwrite', s => Promise.all(list.map(e => req(s.put(e))))) },
  async removeEntry(id) { return tx('entries', 'readwrite', s => req(s.delete(id))) },
  async getAudio(id) { return tx('audio', 'readonly', s => req(s.get(id))) },
  async putAudio(id, blob) { return tx('audio', 'readwrite', s => req(s.put(blob, id))) },
  async removeAudio(id) { return tx('audio', 'readwrite', s => req(s.delete(id))) },
  async getImage(id) { return tx('images', 'readonly', s => req(s.get(id))) },
  async putImage(id, blob) { return tx('images', 'readwrite', s => req(s.put(blob, id))) },
  async removeImage(id) { return tx('images', 'readwrite', s => req(s.delete(id))) },
  async get(k) { return tx('kv', 'readonly', s => req(s.get(k))) },
  async set(k, v) { return tx('kv', 'readwrite', s => req(s.put(v, k))) },
  async wipe() {
    for (const n of ['entries', 'audio', 'images', 'kv']) await tx(n, 'readwrite', s => req(s.clear()))
  },
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('')
}
// PIN stored as "salt:hash" (never plain)
export async function hashPin(pin, salt) {
  salt = salt || uuid().replace(/-/g, '').slice(0, 16)
  return salt + ':' + await sha256(salt + ':' + pin)
}
export async function checkPin(pin, stored) {
  if (!stored) return false
  const [salt] = stored.split(':')
  return (await hashPin(pin, salt)) === stored
}
