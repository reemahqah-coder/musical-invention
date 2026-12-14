// Server adapter. With VITE_SUPABASE_URL set it uses Supabase (auth, database, private audio storage).
// Without it, the app runs in local demo mode: everything stays on this device.
import { createClient } from '@supabase/supabase-js'
import { store } from './store.js'

import { SUPABASE_URL, SUPABASE_KEY } from './config.js'
const URL_ = import.meta.env.VITE_LOCAL_DEMO ? '' : SUPABASE_URL
const KEY = import.meta.env.VITE_LOCAL_DEMO ? '' : SUPABASE_KEY

function errCode(error) {
  if (!error) return null
  const m = (error.message || '').toLowerCase()
  if (m.includes('already registered') || m.includes('already been registered') || error.code === 'user_already_exists') return 'emailTaken'
  if (m.includes('email not confirmed') || error.code === 'email_not_confirmed') return 'notConfirmed'
  if (m.includes('invalid login') || error.code === 'invalid_credentials') return 'wrongLogin'
  if (m.includes('invalid') && m.includes('email')) return 'badEmail'
  if (m.includes('password')) return 'shortPassword'
  if (m.includes('fetch') || m.includes('network')) return 'offline'
  return 'somethingWrong'
}

function supabaseBackend() {
  let imagesReady = true
  const sb = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  const redirect = location.origin + location.pathname
  return {
    mode: 'supabase',
    async getSession() { const { data } = await sb.auth.getSession(); return data.session },
    onAuth(cb) { sb.auth.onAuthStateChange((ev, session) => cb(ev, session)) },
    async signUp(name, email, password, lang) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: { display_name: name, ui_language: lang } } })
      if (error) return { error: errCode(error) }
      // Supabase hides "already registered" behind an empty identities list
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return { error: 'emailTaken' }
      return { session: data.session }
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password })
      return error ? { error: errCode(error) } : { session: data.session }
    },
    async resend(email) { const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirect } }); return { error: errCode(error) } },
    async resetPassword(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect }); return { error: errCode(error) } },
    async updatePassword(password) { const { error } = await sb.auth.updateUser({ password }); return { error: errCode(error) } },
    async signOut() { await sb.auth.signOut() },
    async getProfile(uid) {
      const { data, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle()
      if (error) throw error
      return data
    },
    async updateProfile(uid, patch) {
      const { error } = await sb.from('profiles').upsert({ id: uid, ...patch, updated_at: new Date().toISOString() })
      if (error) throw error
    },
    async pushEntries(uid, list) {
      if (!list.length) return
      const rows = list.map(e => ({
        id: e.id, user_id: uid, type: e.type, title: e.title || null, body: e.body ?? null,
        audio_path: e.audio_path || null, image_path: e.image_path || null, duration_sec: e.duration_sec ?? null, is_favorite: !!e.is_favorite,
        created_at: e.created_at, updated_at: e.updated_at, deleted: !!e.deleted,
      }))
      let { error } = await sb.from('entries').upsert(rows)
      // Server not updated for images yet: keep syncing everything else (the image stays on this device)
      if (error && /image_path/.test(error.message || '')) {
        ({ error } = await sb.from('entries').upsert(rows.map(({ image_path, ...r }) => r)))
        if (!error) imagesReady = false
      }
      if (error) throw error
    },
    get imagesReady() { return imagesReady },
    async pullEntries(since) {
      let q = sb.from('entries').select('*').order('updated_at', { ascending: true }).limit(1000)
      if (since) q = q.gt('updated_at', since)
      const { data, error } = await q
      if (error) throw error
      return data
    },
    async uploadAudio(uid, id, blob) {
      const ext = (blob.type || '').includes('mp4') ? 'm4a' : 'webm'
      const path = `${uid}/${id}.${ext}`
      const { error } = await sb.storage.from('audio').upload(path, blob, { upsert: true, contentType: blob.type || 'audio/webm' })
      if (error) throw error
      return path
    },
    async downloadAudio(path) {
      const { data, error } = await sb.storage.from('audio').download(path)
      if (error) throw error
      return data
    },
    async deleteAudio(path) { await sb.storage.from('audio').remove([path]) },
    async uploadImage(uid, id, blob) {
      const path = `${uid}/${id}-${Date.now().toString(36)}.jpg`
      const { error } = await sb.storage.from('images').upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
      if (error) { imagesReady = false; throw error }
      return path
    },
    async downloadImage(path) {
      const { data, error } = await sb.storage.from('images').download(path)
      if (error) throw error
      return data
    },
    async deleteImage(path) { const { error } = await sb.storage.from('images').remove([].concat(path)); if (error) throw error },
    async deleteAccount(uid) {
      // remove every audio file and image in the person's folder, then the auth user (cascades rows)
      for (const bucket of ['audio', 'images']) for (;;) {
        const { data } = await sb.storage.from(bucket).list(uid, { limit: 100 })
        if (!data || !data.length) break
        const { error } = await sb.storage.from(bucket).remove(data.map(f => `${uid}/${f.name}`))
        if (error) break
      }
      const { error } = await sb.rpc('delete_my_account')
      if (error) throw error
      await sb.auth.signOut()
    },
  }
}

function localBackend() {
  const session = { user: { id: 'local', email: '' } }
  return {
    mode: 'local',
    async getSession() { return (await store.get('localSignedIn')) ? session : null },
    onAuth() {},
    async signUp(name, email, password, lang) {
      await store.set('localSignedIn', true)
      await store.set('localProfile', { id: 'local', display_name: name, ui_language: lang, theme: 'auto', pin_hash: null, chapter_titles: {} })
      session.user.email = email; await store.set('localEmail', email)
      return { session }
    },
    async signIn(email) { await store.set('localSignedIn', true); session.user.email = email; return { session } },
    async resend() { return {} }, async resetPassword() { return {} }, async updatePassword() { return {} },
    async signOut() { await store.set('localSignedIn', false) },
    async getProfile() { session.user.email = (await store.get('localEmail')) || ''; return (await store.get('localProfile')) || null },
    async updateProfile(uid, patch) { const p = (await store.get('localProfile')) || { id: 'local' }; await store.set('localProfile', { ...p, ...patch }) },
    async pushEntries() {}, async pullEntries() { return [] },
    async uploadAudio() { return null }, async downloadAudio() { throw new Error('local') }, async deleteAudio() {},
    imagesReady: false, async uploadImage() { return null }, async downloadImage() { throw new Error('local') }, async deleteImage() {},
    async deleteAccount() { await store.wipe() },
  }
}

export const backend = URL_ && KEY ? supabaseBackend() : localBackend()
