// Offline-first sync: push local changes, pull remote ones. Conflict rule: last edit wins (updated_at).
import { backend } from './backend.js'
import { store } from './store.js'

let uid = null, timer = null, running = false, again = false
const listeners = new Set()
export const syncState = { pending: 0, online: navigator.onLine }
function emit() { listeners.forEach(f => f(syncState)) }
export function onSync(f) { listeners.add(f) }

export function startSync(userId, onPulled) {
  uid = userId
  if (backend.mode !== 'supabase') return
  window.addEventListener('online', () => { syncState.online = true; emit(); syncNow(onPulled) })
  window.addEventListener('offline', () => { syncState.online = false; emit() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(onPulled) })
  setInterval(() => syncNow(onPulled), 30000)
  syncNow(onPulled)
  pulledCb = onPulled
}
let pulledCb = null
export function stopSync() { uid = null }

export function scheduleSync(delay = 2500) {
  if (backend.mode !== 'supabase') return
  clearTimeout(timer)
  timer = setTimeout(() => syncNow(pulledCb), delay)
}

export async function syncNow(onPulled) {
  if (!uid || backend.mode !== 'supabase' || !navigator.onLine) return
  if (running) { again = true; return }
  running = true
  try {
    // 1) upload audio that only exists on this device
    let all = await store.allEntries()
    for (const e of all) {
      if (e.type === 'audio' && !e.audio_path && !e.deleted) {
        const blob = await store.getAudio(e.id)
        if (!blob) continue
        e.audio_path = await backend.uploadAudio(uid, e.id, blob)
        e.dirty = true
        await store.putEntry(e)
      }
    }
    // 1b) upload images that only exist on this device, and clear replaced/removed ones
    if (backend.imagesReady) for (const e of all) {
      if (e.deleted) continue
      try {
        if (e.image_local && !e.image_path) {
          const blob = await store.getImage(e.id)
          if (!blob) { e.image_local = false; await store.putEntry(e); continue }
          const path = await backend.uploadImage(uid, e.id, blob)
          const cur = (await store.allEntries()).find(x => x.id === e.id)
          if (!cur || !cur.image_local || cur.image_path) { await backend.deleteImage(path); continue } // changed meanwhile
          cur.image_path = path; cur.image_local = false; cur.dirty = true
          await store.putEntry(cur)
        }
      } catch (err) { console.warn('image upload failed', err) }
    }
    for (const e of await store.allEntries()) {
      if (!e.image_trash || !e.image_trash.length) continue
      try {
        await backend.deleteImage(e.image_trash)
        const cur = (await store.allEntries()).find(x => x.id === e.id)
        if (cur) { cur.image_trash = (cur.image_trash || []).filter(p => !e.image_trash.includes(p)); await store.putEntry(cur) }
      } catch {}
    }
    // 2) push changed rows
    all = await store.allEntries()
    const dirty = all.filter(e => e.dirty)
    syncState.pending = dirty.length; emit()
    if (dirty.length) {
      for (const e of dirty) if (e.deleted && e.audio_path) { try { await backend.deleteAudio(e.audio_path) } catch {} }
      for (const e of dirty) if (e.deleted && e.image_path) { try { await backend.deleteImage(e.image_path) } catch {} }
      await backend.pushEntries(uid, dirty)
      for (const e of dirty) {
        const cur = (await store.allEntries()).find(x => x.id === e.id)
        if (!cur || cur.updated_at !== e.updated_at) continue // edited again meanwhile
        if (e.deleted) { await store.removeEntry(e.id); await store.removeAudio(e.id); await store.removeImage(e.id) }
        else await store.putEntry({ ...cur, dirty: false })
      }
    }
    // 3) pull remote changes
    const since = await store.get('lastPull:' + uid)
    const rows = await backend.pullEntries(since)
    if (rows.length) {
      const local = new Map((await store.allEntries()).map(e => [e.id, e]))
      let max = since || ''
      for (const r of rows) {
        r.updated_at = new Date(r.updated_at).toISOString(); r.created_at = new Date(r.created_at).toISOString()
        if (r.updated_at > max) max = r.updated_at
        const l = local.get(r.id)
        if (l && l.dirty && l.updated_at >= r.updated_at) continue
        if (r.deleted) { await store.removeEntry(r.id); await store.removeAudio(r.id); await store.removeImage(r.id); continue }
        if (!l || r.updated_at >= l.updated_at) {
          if (l && (l.image_path || null) !== (r.image_path || null)) await store.removeImage(r.id) // image changed on another device
          await store.putEntry({ ...r, dirty: false })
        }
      }
      await store.set('lastPull:' + uid, max)
      onPulled && onPulled()
    }
    syncState.pending = (await store.allEntries()).filter(e => e.dirty).length; emit()
  } catch (err) {
    console.warn('sync failed', err)
  } finally {
    running = false
    if (again) { again = false; setTimeout(() => syncNow(onPulled), 500) }
  }
}
