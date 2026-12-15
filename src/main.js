import './base.css'
import './app.css'
import { t, setLang, getLang, num, monthName, fmtWhen, fmtDate, fmtShort, fmtDur, countLabel, MONTH_COLORS } from './i18n.js'
import { store, uuid, hashPin, checkPin } from './store.js'
import { backend } from './backend.js'
import { startSync, scheduleSync, syncNow, onSync, syncState, stopSync } from './sync.js'

const $ = id => document.getElementById(id)
const app = $('app'), html = document.documentElement
const LOCAL = backend.mode === 'local'
if (LOCAL) app.dataset.local = '1'

let session = null, uid = null, profile = null, entries = []
let prefs = { lang: 'ar', theme: 'auto' }

/* ---------- icons ---------- */
const I = {
  pen: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  mic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
  star: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8L12 3.5z"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  play: '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>',
  rec: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>',
  stop: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  chevL: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  img: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4.5-8 8"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chevR: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
}
// FASL pixel logo: 7x7 page with a folded corner
function logoSVG() {
  const cells = []
  for (let x = 0; x <= 4; x++) cells.push([x, 0])
  cells.push([0, 1], [4, 1], [0, 2], [4, 2], [5, 2], [6, 2])
  for (let y = 3; y <= 5; y++) cells.push([0, y], [6, y])
  for (let x = 0; x <= 6; x++) cells.push([x, 6])
  return '<svg viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true">' +
    cells.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="var(--btn)"/>`).join('') +
    '<rect x="5" y="1" width="1" height="1" fill="#A7A19A"/></svg>'
}
function cassetteSVG(color, deep, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 320 210" aria-hidden="true"><rect x="4" y="6" width="312" height="196" rx="16" fill="${color}"/><circle cx="18" cy="20" r="4" fill="${deep}"/><circle cx="302" cy="20" r="4" fill="${deep}"/><circle cx="18" cy="188" r="4" fill="${deep}"/><circle cx="302" cy="188" r="4" fill="${deep}"/><rect x="26" y="26" width="268" height="104" rx="8" fill="#F3F1EC"/><rect x="82" y="80" width="156" height="40" rx="20" fill="#292929"/><g class="reel"><circle cx="110" cy="100" r="13" fill="#F3F1EC"/><path d="M110 88v24M98 100h24M101.5 91.5l17 17M118.5 91.5l-17 17" stroke="#292929" stroke-width="2.5"/></g><g class="reel"><circle cx="210" cy="100" r="13" fill="#F3F1EC"/><path d="M210 88v24M198 100h24M201.5 91.5l17 17M218.5 91.5l-17 17" stroke="#292929" stroke-width="2.5"/></g><path d="M96 202l14-44h100l14 44z" fill="${deep}"/><circle cx="128" cy="180" r="4" fill="#F3F1EC"/><circle cx="192" cy="180" r="4" fill="#F3F1EC"/></svg>`
}
function darken(hex, k) { const n = parseInt(hex.slice(1), 16); const c = s => Math.round(((n >> s) & 255) * (1 - k)); return '#' + ((1 << 24) + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1) }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/* ---------- fit the 390x844 design to the screen ---------- */
let focusLock = false
function fit() {
  if (focusLock) return
  const w = innerWidth, h = innerHeight
  let s = Math.min(w / 390, h / 844)
  s = Math.min(s, 1.2)
  app.style.transform = `scale(${s})`
}
addEventListener('resize', fit)
document.addEventListener('focusin', e => { if (e.target.matches('input,textarea')) focusLock = true })
document.addEventListener('focusout', () => { focusLock = false; setTimeout(fit, 300) })
fit()

/* ---------- toast & sheets ---------- */
let toastT
function say(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1800) }
function openModal(kind, h) { $('msheet').innerHTML = '<div class="grab2"></div>' + h; app.dataset.modal = kind }
function closeModal() { delete app.dataset.modal }
$('dim2').onclick = () => { if (app.dataset.modal !== 'force') closeModal() }
function confirmSheet(title, sub, okLabel, onOk, danger = true) {
  openModal('confirm', `<h3>${title}</h3><p>${sub}</p><div class="btns"><button class="cancel" id="mCancel">${t('cancel')}</button><button class="${danger ? 'danger' : 'primary'}" id="mOk">${okLabel}</button></div>`)
  $('mCancel').onclick = closeModal
  $('mOk').onclick = () => { closeModal(); onOk() }
}

/* ---------- language & theme ---------- */
function applyI18n() {
  const l = getLang()
  html.lang = l; html.dir = l === 'ar' ? 'rtl' : 'ltr'
  app.lang = l; app.dir = html.dir
  document.title = t('appName')
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t) })
  document.querySelectorAll('[data-tl]').forEach(el => el.setAttribute('aria-label', t(el.dataset.tl)))
  document.querySelectorAll('[data-tp]').forEach(el => el.setAttribute('placeholder', t(el.dataset.tp)))
  document.querySelectorAll('[data-logo]').forEach(el => { el.innerHTML = logoSVG() })
  for (const id of ['back', 'tapeBack', 'pageBack', 'playerBack']) $(id).innerHTML = I.back
  $('pageDel').innerHTML = I.trash; $('playerDel').innerHTML = I.trash
}
const mq = matchMedia('(prefers-color-scheme: dark)')
function applyTheme() {
  const th = (profile && profile.theme) || prefs.theme || 'auto'
  const dark = th === 'dark' || (th === 'auto' && mq.matches)
  if (dark) app.dataset.theme = 'dark'; else delete app.dataset.theme
  html.classList.toggle('dark', dark)
  $('themeColor').content = dark ? '#292929' : '#F3F1EC'
}
mq.addEventListener && mq.addEventListener('change', applyTheme)
async function savePrefs() { await store.set('prefs', prefs) }

/* ---------- data helpers ---------- */
const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
async function loadEntries() { entries = (await store.allEntries()).filter(e => !e.deleted) }
function entriesIn(y, m) { return entries.filter(e => { const d = new Date(e.created_at); return d.getFullYear() === y && d.getMonth() === m }).sort((a, b) => b.created_at.localeCompare(a.created_at)) }
function titleOf(e) { return e.title || (e.type === 'text' ? t('untitledText') : t('untitledAudio')) }
async function saveEntry(e) {
  e.updated_at = new Date().toISOString(); e.dirty = true
  const { _new, ...row } = e
  await store.putEntry(row)
  const i = entries.findIndex(x => x.id === e.id)
  if (i >= 0) entries[i] = e; else entries.push(e)
  scheduleSync()
}
async function deleteEntry(e) {
  e.deleted = true
  await saveEntry(e)
  entries = entries.filter(x => x.id !== e.id)
  if (LOCAL) { await store.removeEntry(e.id); await store.removeAudio(e.id); await store.removeImage(e.id) }
}
async function saveProfile(patch) {
  profile = { ...(profile || {}), ...patch }
  await store.set('profile:' + uid, profile)
  try { await backend.updateProfile(uid, patch) } catch (err) { console.warn(err) }
}

/* ---------- home ---------- */
function renderHome() {
  $('date').textContent = fmtDate(new Date())
  if (app.dataset.view === 'home' || app.dataset.view === 'tape') $('headline').textContent = t('question')
  const name = profile && profile.display_name
  $('byline').textContent = session && name ? t('writtenBy', { name }) : ''
}
function setTab() {
  const v = app.dataset.view, chap = v === 'years' || v === 'months' || v === 'month'
  document.querySelectorAll('.tabs button').forEach(b => b.removeAttribute('aria-current'))
  $(v === 'settings' ? 'tabSet' : v === 'favs' ? 'tabFav' : chap ? 'tabChap' : 'tabHome').setAttribute('aria-current', 'page')
}
new MutationObserver(setTab).observe(app, { attributes: true, attributeFilter: ['data-view'] })

/* ---------- image inside a paper (shown only when the paper is open, above the text) ---------- */
function hasImg(e) { return !!(e && (e.image_local || e.image_path)) }
function imgSlot(e) { return hasImg(e) ? `<button class="pimg" data-img aria-label="${esc(t('viewImage'))}"><img alt=""></button>` : '' }
function addImgBtn(e) { return `<button class="addimg${hasImg(e) ? ' has' : ''}" data-addimg aria-label="${esc(t('addImage'))}">${I.img}</button>` }
const imgUrls = new Map()
async function imgBlob(e) {
  let b = await store.getImage(e.id)
  if (!b && e.image_path) { try { b = await backend.downloadImage(e.image_path); await store.putImage(e.id, b) } catch { b = null } }
  return b
}
async function imgUrl(e) {
  const key = e.id + '|' + (e.image_path || 'local')
  if (imgUrls.has(key)) return imgUrls.get(key)
  const b = await imgBlob(e); if (!b) return null
  for (const [k, u] of imgUrls) if (k.startsWith(e.id + '|')) { URL.revokeObjectURL(u); imgUrls.delete(k) }
  const u = URL.createObjectURL(b); imgUrls.set(key, u); return u
}
function forgetImgUrl(e) { for (const [k, u] of imgUrls) if (k.startsWith(e.id + '|')) { URL.revokeObjectURL(u); imgUrls.delete(k) } }
// Shrink a photo on the device before saving: long side up to 1600px, JPEG, about 300-500 KB
async function compressImage(file) {
  const src = URL.createObjectURL(file)
  try {
    const im = new Image(); im.decoding = 'async'; im.src = src
    await im.decode()
    let max = 1600, q = 0.82, out = null
    for (let i = 0; i < 6; i++) {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight))
      const w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k)
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h)
      out = await new Promise(r => cv.toBlob(r, 'image/jpeg', q))
      if (!out || out.size <= 500 * 1024) break
      if (q > 0.66) q -= 0.08; else max = Math.round(max * 0.8)
    }
    if (!out) throw new Error('encode')
    return out
  } finally { URL.revokeObjectURL(src) }
}
const imgInput = document.createElement('input')
imgInput.type = 'file'; imgInput.accept = 'image/*'; imgInput.hidden = true
document.body.appendChild(imgInput)
function pickImage(e, redraw) {
  imgInput.value = ''
  imgInput.onchange = async () => {
    const f = imgInput.files && imgInput.files[0]; if (!f) return
    let blob
    try { blob = await compressImage(f) } catch { return say(t('imageFailed')) }
    await store.putImage(e.id, blob)
    forgetImgUrl(e)
    if (e.image_path) e.image_trash = [...(e.image_trash || []), e.image_path]
    e.image_path = null; e.image_local = true
    if (e._new) delete e._new
    await saveEntry(e)
    redraw(); say(t('imageAdded'))
  }
  imgInput.click()
}
async function removeImage(e, redraw) {
  if (e.image_path) e.image_trash = [...(e.image_trash || []), e.image_path]
  e.image_path = null; e.image_local = false
  forgetImgUrl(e); await store.removeImage(e.id)
  await saveEntry(e)
  redraw(); say(t('imageRemoved'))
}
function bindImg(root, e, redraw) {
  const add = root.querySelector('[data-addimg]')
  if (add) add.onclick = ev => { ev.stopPropagation(); hasImg(e) ? viewImage(e, redraw) : pickImage(e, redraw) }
  const slot = root.querySelector('[data-img]'); if (!slot) return
  slot.onclick = ev => { ev.stopPropagation(); viewImage(e, redraw) }
  const im = slot.querySelector('img')
  imgUrl(e).then(u => { if (u) { im.src = u; im.onload = () => slot.classList.add('on') } else slot.classList.add('missing') })
}
function viewImage(e, redraw) {
  const v = $('imgView')
  v.innerHTML = `<button class="ivx" id="ivClose" aria-label="${esc(t('close'))}">${I.close}</button><div class="ivpic"><img alt="" id="ivImg"></div><div class="ivbtns"><button id="ivChange">${t('changeImage')}</button><button class="del" id="ivRemove">${t('removeImage')}</button></div>`
  imgUrl(e).then(u => { if (u) $('ivImg').src = u; else say(t('imageMissing')) })
  const close = () => { delete app.dataset.img }
  $('ivClose').onclick = close
  v.onclick = ev => { if (ev.target === v || ev.target.classList.contains('ivpic')) close() }
  $('ivChange').onclick = () => { close(); pickImage(e, redraw) }
  $('ivRemove').onclick = () => confirmSheet(t('removeImageQ'), t('removeImageSub'), t('removeImage'), () => { close(); removeImage(e, redraw) })
  app.dataset.img = '1'
}
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && app.dataset.img) delete app.dataset.img })

/* ---------- notebook (write) ---------- */
let pages = [], idx = 0, busy = false, expanded = false, saveT = null
const headline = $('headline'), card = $('card')
function newDraft() { return { id: uuid(), type: 'text', title: '', body: '', is_favorite: false, created_at: new Date().toISOString(), _new: true } }
function openNotebook() {
  if (app.dataset.view !== 'home') return
  const now = new Date()
  pages = [newDraft(), ...entriesIn(now.getFullYear(), now.getMonth())]
  idx = 0
  headline.style.opacity = 0
  setTimeout(() => {
    headline.innerHTML = `<input id="chTitle" class="chtitle" type="text" placeholder="${esc(t('chapterTitle'))}" aria-label="${esc(t('chapterTitle'))}" maxlength="80" autocomplete="off" dir="auto">`
    const inp = $('chTitle'); inp.value = (pages[idx] && pages[idx].title) || ''
    inp.oninput = () => { const e = pages[idx]; if (!e) return; e.title = inp.value; queueSave(e) }
    headline.style.opacity = 1
  }, 500)
  app.dataset.view = 'spread'
  setTimeout(() => { drawCard(); app.dataset.view = 'settle' }, 1250)
  setTimeout(() => { app.dataset.view = 'browse' }, 2450)
}
function flushSave() {
  if (!saveT) return
  clearTimeout(saveT); saveT = null
  const e = pages[idx]; if (e) persistPage(e)
}
async function persistPage(e) {
  if (e.type !== 'text') return saveEntry(e)
  const empty = !(e.body || '').trim() && !(e.title || '').trim() && !hasImg(e)
  if (e._new && empty) return // empty paper is not saved
  if (e._new) delete e._new
  await saveEntry(e)
  const s = $('saveState'); s.textContent = t('saved'); s.classList.add('on'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('on'), 1600)
}
function queueSave(e) {
  const s = $('saveState'); s.textContent = t('saving'); s.classList.add('on')
  clearTimeout(saveT); saveT = setTimeout(() => { saveT = null; persistPage(e) }, 1000)
}
function starBtn(e, cls = '') { return `<button class="fav ${cls}${e.is_favorite ? ' on' : ''}" data-star aria-label="${esc(t('fav'))}" aria-pressed="${e.is_favorite ? 'true' : 'false'}">${I.star}</button>` }
async function toggleFav(e, btn) {
  if (e._new && !(e.title || '').trim() && !(e.body || '').trim() && !hasImg(e)) return
  e.is_favorite = !e.is_favorite
  if (e._new) delete e._new
  await saveEntry(e)
  if (btn) { btn.classList.toggle('on', e.is_favorite); btn.setAttribute('aria-pressed', e.is_favorite); btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop') }
  say(e.is_favorite ? t('favAdded') : t('favRemoved'))
}
function wave() { return [10, 18, 28, 16, 34, 22, 40, 28, 18, 36, 44, 24, 14, 30, 38, 20, 12, 26, 34, 18].map(v => `<i style="height:${v}px"></i>`).join('') }
function drawCard() {
  const e = pages[idx], rtl = getLang() === 'ar'
  let body
  if (e.type === 'audio') body = `<div class="voice"><button class="play" id="play" aria-label="${esc(t('play'))}">${I.play}</button><div class="wave">${wave()}</div><span class="dur">${fmtDur(e.duration_sec)}</span></div>`
  else body = `${imgSlot(e)}<textarea class="ctext" id="cText" aria-label="${esc(t('writeHere'))}" placeholder="${esc(t('writeHere'))}" dir="auto"></textarea>`
  card.innerHTML = `<div class="crease"></div>${starBtn(e, 'star')}${e.type === 'text' ? addImgBtn(e) : ''}<div class="body"><div class="when">${fmtWhen(e.created_at)}</div>${body}</div>` +
    `<button class="done" id="cDone">${t('done')}</button>` +
    `<div class="foot"><span class="hint">${e.type === 'audio' ? t('tapToListen') : t('tapToEdit')}</span><span class="nav"><button id="nx" aria-label="${esc(t('nextPage'))}">${rtl ? I.chevL : I.chevR}</button><span>${num(idx + 1)}/${num(pages.length)}</span><button id="pv" aria-label="${esc(t('prevPage'))}">${rtl ? I.chevR : I.chevL}</button></span></div>`
  const tx = $('cText'), top = $('chTitle')
  if (top) top.value = e.title || ''
  if (tx) { tx.value = e.body || ''; tx.oninput = () => { e.body = tx.value; queueSave(e) } }
  $('cDone').onclick = ev => { ev.stopPropagation(); endWriting() }
  $('nx').onclick = ev => { ev.stopPropagation(); go(1) }
  $('pv').onclick = ev => { ev.stopPropagation(); go(-1) }
  card.querySelector('[data-star]').onclick = ev => { ev.stopPropagation(); toggleFav(e, ev.currentTarget) }
  const p = $('play'); if (p) p.onclick = ev => { ev.stopPropagation(); playInline(e, p) }
  if (e.type === 'text') bindImg(card, e, () => { if (pages[idx] === e) drawCard() })
  drawSheet()
}
card.addEventListener('focusin', ev => { if (ev.target.matches('textarea') || false) startWriting() })
card.addEventListener('click', ev => { if (app.dataset.view === 'browse' && !app.dataset.writing && pages[idx] && pages[idx].type === 'text' && !ev.target.closest('button')) { const tx = $('cText'); if (tx) tx.focus() } })
function startWriting() { if (app.dataset.view === 'browse') app.dataset.writing = '1' }
function endWriting() { delete app.dataset.writing; const a = document.activeElement; if (a && a.blur) a.blur(); flushSave() }
function go(dir) {
  const n = idx + dir; if (n < 0 || n >= pages.length || busy) return
  flushSave(); stopInline()
  busy = true; card.classList.add(dir > 0 ? 'out-fwd' : 'out-back')
  setTimeout(() => {
    idx = n; drawCard(); card.classList.remove('out-fwd', 'out-back'); card.style.transition = 'none'
    card.classList.add(dir > 0 ? 'out-back' : 'out-fwd'); void card.offsetWidth; card.style.transition = ''
    card.classList.remove('out-back', 'out-fwd'); setTimeout(() => { busy = false }, 330)
  }, 320)
}
function jumpToDay(day) {
  const i = pages.findIndex(p => new Date(p.created_at).getDate() === day && !p._new)
  const target = i >= 0 ? i : (day === new Date().getDate() ? 0 : -1)
  if (target < 0 || target === idx) return
  const d = target > idx ? 1 : -1; busy = false; idx = target - d; go(d)
}
function drawSheet() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth()
  $('sheetTitle').textContent = monthName(m) + ' ' + num(y)
  const sel = new Date(pages[idx].created_at)
  const selDay = sel.getMonth() === m && sel.getFullYear() === y ? sel.getDate() : -1
  const has = new Set(entriesIn(y, m).map(e => new Date(e.created_at).getDate()))
  const wd = t('weekdays'); let h = wd.map(w => `<div class="wd">${w}</div>`).join('')
  const dim = new Date(y, m + 1, 0).getDate()
  const btn = d => `<button class="day${has.has(d) ? ' has' : ''}${d === selDay ? ' sel' : ''}${d > now.getDate() ? ' dim' : ''}" data-d="${d}" aria-label="${num(d)} ${monthName(m)}${has.has(d) ? '، ' + t('hasEntry') : ''}"><span>${num(d)}</span><em></em></button>`
  if (expanded) {
    const first = new Date(y, m, 1).getDay()
    for (let i = 0; i < first; i++) h += '<div></div>'
    for (let d = 1; d <= dim; d++) h += btn(d)
  } else {
    const ref = selDay > 0 ? selDay : now.getDate()
    const start = ref - new Date(y, m, ref).getDay()
    for (let d = start; d < start + 7; d++) h += d >= 1 && d <= dim ? btn(d) : '<div></div>'
  }
  $('grid').innerHTML = h
  $('grid').querySelectorAll('.day').forEach(b => { b.onclick = () => jumpToDay(+b.dataset.d) })
}
$('grab').onclick = () => { expanded = !expanded; drawSheet() }
$('today').onclick = () => { expanded = false; if (idx !== 0) { busy = false; const d = -1; idx = 1; go(d) } drawSheet() }
function closeNotebook() {
  flushSave(); stopInline()
  delete app.dataset.writing
  app.dataset.view = 'home'
  headline.style.opacity = 0
  setTimeout(() => { headline.textContent = t('question'); headline.style.opacity = 1 }, 250)
}
$('nb').onclick = openNotebook
$('btnWrite').onclick = openNotebook
$('back').onclick = closeNotebook
// swipe pages: in Arabic notebooks you turn forward by swiping left to right
let sx = null
$('wrap').addEventListener('pointerdown', e => { sx = app.dataset.writing ? null : e.clientX })
$('wrap').addEventListener('pointerup', e => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 45) go((dx > 0) === (getLang() === 'ar') ? 1 : -1) })
$('wrap').addEventListener('pointercancel', () => { sx = null })
document.addEventListener('keydown', e => { if (app.dataset.view !== 'browse' || app.dataset.writing) return; const rtl = getLang() === 'ar'; if (e.key === 'ArrowRight') go(rtl ? -1 : 1); if (e.key === 'ArrowLeft') go(rtl ? 1 : -1) })

/* ---------- audio playback helpers ---------- */
let player = null, playerUrl = null
async function audioBlob(e) {
  let b = await store.getAudio(e.id)
  if (!b && e.audio_path) { try { b = await backend.downloadAudio(e.audio_path); await store.putAudio(e.id, b) } catch { b = null } }
  return b
}
function stopInline() { if (player) { player.pause(); player = null } if (playerUrl) { URL.revokeObjectURL(playerUrl); playerUrl = null } }
async function playInline(e, btn) {
  if (player && !player.paused) { player.pause(); btn.innerHTML = I.play; return }
  if (player) { player.play(); btn.innerHTML = I.pause; return }
  const b = await audioBlob(e); if (!b) return say(t('audioMissing'))
  playerUrl = URL.createObjectURL(b); player = new Audio(playerUrl)
  player.onended = () => { btn.innerHTML = I.play; stopInline() }
  player.play(); btn.innerHTML = I.pause
}

/* ---------- recording (cassette) ---------- */
const tape = $('tape'), MAX = 600
let rec = null, recChunks = [], recState = 'idle', recStart = 0, recElapsed = 0, recTick = null, recStream = null, recCreated = null, warned = false
function setGo() {
  $('tapeGo').innerHTML = recState === 'recording' ? I.pause : I.rec
  $('tapeGo').setAttribute('aria-label', t(recState === 'recording' ? 'pauseRec' : recState === 'paused' ? 'resumeRec' : 'startRec'))
  $('tapeStop').disabled = recState === 'idle'
  $('timer').style.opacity = recState === 'idle' ? 0 : 1
}
function elapsed() { return recElapsed + (recState === 'recording' ? (Date.now() - recStart) / 1000 : 0) }
function tick() {
  const s = elapsed()
  $('timer').textContent = fmtDur(s) + ' / ' + fmtDur(MAX)
  if (s >= MAX - 60 && !warned) { warned = true; say(t('oneMinuteLeft')) }
  if (s >= MAX) stopRec(true)
}
function openTape() {
  if (app.dataset.view !== 'home') return
  $('tapeTitle').value = ''; recState = 'idle'; recElapsed = 0; warned = false; $('timer').textContent = fmtDur(0) + ' / ' + fmtDur(MAX); setGo()
  app.dataset.view = 'tape'
}
async function goRec() {
  if (recState === 'recording') { rec.pause(); recElapsed = elapsed(); recState = 'paused'; tape.classList.remove('rec'); setGo(); return }
  if (recState === 'paused') { rec.resume(); recStart = Date.now(); recState = 'recording'; tape.classList.add('rec'); setGo(); return }
  try { recStream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { return say(t('micDenied')) }
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']
  const mimeType = types.find(x => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x))
  rec = new MediaRecorder(recStream, mimeType ? { mimeType } : undefined)
  recChunks = []; rec.ondataavailable = ev => { if (ev.data.size) recChunks.push(ev.data) }
  rec.start(1000); recCreated = new Date().toISOString(); recStart = Date.now(); recElapsed = 0; recState = 'recording'
  tape.classList.add('rec'); setGo(); clearInterval(recTick); recTick = setInterval(tick, 250)
}
function endStream() { clearInterval(recTick); if (recStream) recStream.getTracks().forEach(x => x.stop()); recStream = null; tape.classList.remove('rec') }
function stopRec() {
  if (recState === 'idle' || !rec) return
  const dur = Math.min(MAX, Math.round(elapsed()))
  recState = 'idle'; setGo()
  rec.onstop = async () => {
    endStream()
    const blob = new Blob(recChunks, { type: rec.mimeType || 'audio/webm' })
    const e = { id: uuid(), type: 'audio', title: $('tapeTitle').value.trim(), body: null, duration_sec: dur, is_favorite: false, created_at: recCreated, audio_path: null }
    await store.putAudio(e.id, blob)
    await saveEntry(e)
    say(t('recSaved'))
    setTimeout(() => { if (app.dataset.view === 'tape') app.dataset.view = 'home' }, 700)
  }
  rec.stop()
}
function discardRec() { if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop() } endStream(); recState = 'idle'; setGo(); app.dataset.view = 'home' }
function leaveTape(then) {
  if (recState === 'idle') { app.dataset.view = 'home'; then && then(); return }
  confirmSheet(t('discardRecQ'), t('discardRecSub'), t('discard'), () => { discardRec(); then && then() })
}
$('btnRecord').onclick = openTape
$('tapeGo').onclick = goRec
$('tapeStop').onclick = () => stopRec()
$('tapeBack').onclick = () => leaveTape()

/* ---------- chapters ---------- */
let curYear = new Date().getFullYear(), picked = -1
function yearsList() {
  const ys = new Set(entries.map(e => new Date(e.created_at).getFullYear())); ys.add(new Date().getFullYear())
  return [...ys].sort((a, b) => b - a)
}
function renderYears() {
  let h = `<h2 class="yh">${t('chapters')}</h2><p class="ys">${t('chaptersSub')}</p>`
  for (const y of yearsList()) {
    const n = entries.filter(e => new Date(e.created_at).getFullYear() === y).length
    h += `<button class="yr${n ? '' : ' dimy'}" data-y="${y}" aria-label="${esc(t('year', { y: num(y) }))}"><b>${num(y)}</b><small>${countLabel(n)}</small></button>`
  }
  $('years').innerHTML = h
  $('years').querySelectorAll('.yr').forEach(b => { b.onclick = () => openYear(+b.dataset.y) })
}
function openYear(y) {
  curYear = y; buildMonths(); app.dataset.view = 'months'
  const now = new Date()
  const target = y === now.getFullYear() ? now.getMonth() : Math.max(0, [...Array(12).keys()].find(m => entriesIn(y, m).length) ?? 0)
  requestAnimationFrame(() => { const el = $('rail').children[target]; if (el) $('rail').scrollLeft = el.offsetLeft - ($('rail').clientWidth - el.clientWidth) / 2; fitNames(); railDots() })
}
function ecardHTML(e, mi) {
  const [c] = MONTH_COLORS[mi]
  if (e.type === 'text') return `<div class="ecard" role="button" tabindex="0" data-id="${e.id}"><span class="fold"></span><div class="etop"><span class="ic">${I.pen}</span>${starBtn(e)}</div><span class="kind">${t('paper')}</span><b class="${e.title ? '' : 'faded'}">${esc(titleOf(e))}</b><span class="pv">${esc((e.body || '').slice(0, 140))}</span><small>${fmtShort(e.created_at)}</small></div>`
  return `<div class="ecard" role="button" tabindex="0" data-id="${e.id}"><div class="etop"><span class="ic">${I.mic}</span>${starBtn(e)}</div><span class="kind">${t('cassette')}</span>${cassetteSVG(c, darken(c, .2), 'mini')}<b class="${e.title ? '' : 'faded'}">${esc(titleOf(e))}</b><span class="dur">${fmtDur(e.duration_sec)}</span><small>${fmtShort(e.created_at)}</small></div>`
}
function buildMonths() {
  const rail = $('rail'); let h = ''
  for (let i = 0; i < 12; i++) {
    const [c, f] = MONTH_COLORS[i], list = entriesIn(curYear, i)
    h += `<div class="mp${list.length ? '' : ' empty'}" data-i="${i}" role="button" tabindex="0" aria-label="${esc(monthName(i))}" style="background:${c};color:${f}">` +
      `<div class="mname">${monthName(i)}</div><div class="mname2">${monthName(i)}</div><div class="mcount">${countLabel(list.length)}</div>` +
      `<button class="mback" data-back aria-label="${esc(t('backToMonths'))}">${I.back}</button><div class="erail">${list.map(e => ecardHTML(e, i)).join('')}</div></div>`
  }
  rail.innerHTML = h
  $('yearPill').textContent = num(curYear)
  $('railDots').innerHTML = '<i></i>'.repeat(12)
  rail.querySelectorAll('.mp').forEach(el => {
    el.onclick = ev => {
      if (ev.target.closest('.ecard') || ev.target.closest('[data-back]') || app.dataset.view !== 'months') return
      const i = +el.dataset.i
      if (!entriesIn(curYear, i).length) return say(t('nothingIn', { m: monthName(i) }))
      const r = el.getBoundingClientRect(), a = rail.getBoundingClientRect()
      if (Math.abs((r.left + r.width / 2) - (a.left + a.width / 2)) < 24) pick(i)
      else { el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); setTimeout(() => pick(i), 450) }
    }
    el.onkeydown = ev => { if (ev.key === 'Enter' && ev.target === el) el.click() }
  })
  rail.querySelectorAll('[data-back]').forEach(b => { b.onclick = ev => { ev.stopPropagation(); unpick() } })
  bindCards(rail)
}
function bindCards(root) {
  root.querySelectorAll('.ecard').forEach(c => {
    const e = () => entries.find(x => x.id === c.dataset.id)
    c.onclick = ev => { if (ev.target.closest('[data-star]')) return; const x = e(); if (x) openEntry(x) }
    c.onkeydown = ev => { if (ev.key === 'Enter') { const x = e(); if (x) openEntry(x) } }
    c.querySelector('[data-star]').onclick = ev => { ev.stopPropagation(); const x = e(); if (x) toggleFav(x, ev.currentTarget) }
  })
}
function fitNames() { $('rail').querySelectorAll('.mname').forEach(el => { el.style.fontSize = '100px'; const h = el.offsetHeight || 1, tt = $('rail').clientHeight * 0.84; el.style.fontSize = Math.min(185, 100 * tt / h) + 'px' }) }
function railDots() {
  const rail = $('rail'), mid = rail.scrollLeft + rail.clientWidth / 2
  let best = 0, bd = 1e9
  ;[...rail.children].forEach((el, i) => { const d = Math.abs(el.offsetLeft + el.clientWidth / 2 - mid); if (d < bd) { bd = d; best = i } })
  $('railDots').querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === best))
}
$('rail').addEventListener('scroll', () => requestAnimationFrame(railDots), { passive: true })
function pick(i) {
  picked = i; app.dataset.view = 'month'
  $('rail').querySelectorAll('.mp').forEach(el => { const k = +el.dataset.i; if (k === i) el.classList.add('picked'); else el.classList.add((k < i) === (getLang() === 'ar') ? 'gone-r' : 'gone-l') })
}
function unpick() { app.dataset.view = 'months'; $('rail').querySelectorAll('.mp').forEach(el => el.classList.remove('picked', 'gone-r', 'gone-l')); picked = -1 }
function refreshMonthCards() {
  if (!['months', 'month'].includes(app.dataset.view)) return
  $('rail').querySelectorAll('.mp').forEach(el => {
    const i = +el.dataset.i, list = entriesIn(curYear, i)
    el.querySelector('.erail').innerHTML = list.map(e => ecardHTML(e, i)).join('')
    el.querySelector('.mcount').textContent = countLabel(list.length)
    el.classList.toggle('empty', !list.length)
  })
  bindCards($('rail'))
  if (app.dataset.view === 'month' && picked >= 0 && !entriesIn(curYear, picked).length) unpick()
}
$('yearPill').onclick = () => { renderYears(); app.dataset.view = 'years' }

/* ---------- opened paper / cassette ---------- */
let openE = null, pT = null, pl = null
function openEntry(e) {
  openE = e
  const mi = new Date(e.created_at).getMonth(), [c] = MONTH_COLORS[mi]
  if (e.type === 'text') {
    $('pageIn').innerHTML = `<div class="pg" style="--month:${c}"><div class="crease"></div>${starBtn(e, 'ovstar')}${addImgBtn(e)}<div class="when">${fmtWhen(e.created_at)}</div>${imgSlot(e)}<textarea class="pgtext" id="pgText" dir="auto" placeholder="${esc(t('writeHere'))}" aria-label="${esc(t('writeHere'))}"></textarea></div>`
    const px = $('pgText'); px.value = e.body || ''
    const q = () => { clearTimeout(pT); pT = setTimeout(() => { pT = null; saveEntry(e) }, 1000) }
    px.oninput = () => { e.body = px.value; q() }
    $('pageIn').querySelector('[data-star]').onclick = ev => toggleFav(e, ev.currentTarget)
    bindImg($('pageIn'), e, () => { if (openE === e) { const v = px.value; openEntry(e); $('pgText').value = v } })
    app.dataset.entry = 'page'
  } else {
    $('playerIn').innerHTML = `<div class="pl" id="pl">${cassetteSVG(c, darken(c, .2))}<input class="ptitle" id="plTitle" type="text" maxlength="40" autocomplete="off" dir="auto" placeholder="${esc(t('untitledAudio'))}" aria-label="${esc(t('tapeTitle'))}"><div class="ptray"><button class="go" id="plGo" aria-label="${esc(t('play'))}">${I.play}</button><button class="stop" id="plStop" aria-label="${esc(t('stopRec'))}">${I.stop}</button></div><div class="scrub"><span id="plCur">${fmtDur(0)}</span><input type="range" id="plSeek" min="0" max="${e.duration_sec || 1}" step="0.1" value="0" aria-label="seek"><span>${fmtDur(e.duration_sec)}</span></div><div class="pwhen">${fmtWhen(e.created_at)}</div>${starBtn(e)}</div>`
    pl = $('pl')
    const st = pl.querySelector('[data-star]'); st.style.margin = '16px auto 0'; st.onclick = ev => toggleFav(e, ev.currentTarget)
    const plt = $('plTitle'); plt.value = e.title || ''
    plt.oninput = () => { e.title = plt.value; clearTimeout(pT); pT = setTimeout(() => { pT = null; saveEntry(e) }, 1000) }
    let au = null, url = null
    const go = $('plGo'), seek = $('plSeek')
    const ui = () => { go.innerHTML = au && !au.paused ? I.pause : I.play; pl.classList.toggle('rec', !!(au && !au.paused)) }
    go.onclick = async () => {
      if (!au) {
        const b = await audioBlob(e); if (!b) return say(t('audioMissing'))
        url = URL.createObjectURL(b); au = new Audio(url); pl._au = au; pl._url = url
        au.ontimeupdate = () => { seek.value = au.currentTime; $('plCur').textContent = fmtDur(au.currentTime) }
        au.onended = () => { au.currentTime = 0; ui() }
        au.onpause = ui; au.onplay = ui
      }
      if (au.paused) au.play(); else au.pause()
    }
    $('plStop').onclick = () => { if (au) { au.pause(); au.currentTime = 0 } ui() }
    seek.oninput = () => { if (au) au.currentTime = +seek.value }
    app.dataset.entry = 'tape'
  }
}
function closeEntry() {
  if (pT) { clearTimeout(pT); pT = null; if (openE) saveEntry(openE) }
  if (pl && pl._au) { pl._au.pause(); URL.revokeObjectURL(pl._url) } pl = null
  delete app.dataset.entry; openE = null
  refreshMonthCards(); if (app.dataset.view === 'favs') renderFavs()
}
$('pageBack').onclick = closeEntry; $('playerBack').onclick = closeEntry
function askDelete() {
  const e = openE; if (!e) return
  confirmSheet(e.type === 'text' ? t('deletePaperQ') : t('deleteTapeQ'), t('cantUndo'), t('delete'), async () => { closeEntry(); await deleteEntry(e); refreshMonthCards(); renderFavs(); say(t('deleted')) })
}
$('pageDel').onclick = askDelete; $('playerDel').onclick = askDelete

/* ---------- favourites ---------- */
function renderFavs() {
  const list = entries.filter(e => e.is_favorite).sort((a, b) => b.created_at.localeCompare(a.created_at))
  let h = ''
  for (const e of list) {
    const mi = new Date(e.created_at).getMonth(), [c, f] = MONTH_COLORS[mi]
    h += `<div class="frow" role="button" tabindex="0" data-id="${e.id}"><span class="dot" style="background:${c};color:${f}">${e.type === 'text' ? I.pen : I.mic}</span><span class="tx"><b class="${e.title ? '' : 'faded'}">${esc(titleOf(e))}</b><small>${monthName(mi)} · ${fmtShort(e.created_at)}${e.type === 'audio' ? ' · ' + fmtDur(e.duration_sec) : ''}</small></span>${starBtn(e)}</div>`
  }
  $('flist').innerHTML = h || `<div class="fempty">${t('favEmpty')}</div>`
  $('flist').querySelectorAll('.frow').forEach(r => {
    const e = () => entries.find(x => x.id === r.dataset.id)
    r.onclick = ev => { if (ev.target.closest('[data-star]')) return; const x = e(); if (x) openEntry(x) }
    r.onkeydown = ev => { if (ev.key === 'Enter') { const x = e(); if (x) openEntry(x) } }
    r.querySelector('[data-star]').onclick = async ev => { ev.stopPropagation(); const x = e(); if (x) { await toggleFav(x, ev.currentTarget); renderFavs() } }
  })
}

/* ---------- tabs ---------- */
function leaveCurrent(then) {
  const v = app.dataset.view
  if (app.dataset.entry) closeEntry()
  if (v === 'tape') return leaveTape(then)
  if (v === 'month') unpick()
  then()
}
$('tabHome').onclick = () => leaveCurrent(() => { app.dataset.view = 'home'; renderHome() })
$('tabFav').onclick = () => leaveCurrent(() => { renderFavs(); app.dataset.view = 'favs' })
$('tabChap').onclick = () => leaveCurrent(() => { renderYears(); app.dataset.view = 'years' })
$('tabSet').onclick = () => leaveCurrent(() => { renderSettings(); app.dataset.view = 'settings' })

/* ---------- settings ---------- */
function segSet(id, v) { $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false')) }
function renderSettings() {
  $('valName').textContent = (profile && profile.display_name) || ''
  $('valEmail').textContent = (session && session.user && session.user.email) || ''
  segSet('segLang', getLang()); segSet('segTheme', (profile && profile.theme) || 'auto')
  const on = !!pinHash()
  $('swPin').setAttribute('aria-checked', on ? 'true' : 'false'); $('rowPin').classList.toggle('dim', !on)
}
$('segLang').querySelectorAll('button').forEach(b => { b.onclick = async () => {
  setLang(b.dataset.v); prefs.lang = b.dataset.v; savePrefs(); applyI18n(); renderHome(); renderSettings(); renderFavs()
  await saveProfile({ ui_language: b.dataset.v })
} })
$('segTheme').querySelectorAll('button').forEach(b => { b.onclick = async () => {
  prefs.theme = b.dataset.v; savePrefs(); profile = { ...(profile || {}), theme: b.dataset.v }; applyTheme(); renderSettings()
  await saveProfile({ theme: b.dataset.v })
} })
$('rowName').onclick = () => {
  openModal('name', `<h3>${t('editName')}</h3><p>${t('editNameSub')}</p><input class="fieldin" id="mName" maxlength="40" dir="auto" autocomplete="name"><div class="btns"><button class="cancel" id="mCancel">${t('cancel')}</button><button class="primary" id="mOk">${t('save')}</button></div>`)
  const inp = $('mName'); inp.value = (profile && profile.display_name) || ''
  const ok = $('mOk'); const v = () => { ok.disabled = !inp.value.trim() }; inp.oninput = v; v()
  $('mCancel').onclick = closeModal
  ok.onclick = async () => { await saveProfile({ display_name: inp.value.trim() }); closeModal(); renderSettings(); renderHome(); say(t('nameSaved')) }
}
$('rowPass').onclick = () => {
  openModal('pass', `<h3>${t('newPassword')}</h3><p>${t('newPasswordSub')}</p><input class="fieldin" id="mPass" type="password" dir="ltr" autocomplete="new-password" minlength="8"><div class="btns"><button class="cancel" id="mCancel">${t('cancel')}</button><button class="primary" id="mOk" disabled>${t('save')}</button></div>`)
  const inp = $('mPass'), ok = $('mOk'); inp.oninput = () => { ok.disabled = inp.value.length < 8 }
  $('mCancel').onclick = closeModal
  ok.onclick = async () => { ok.disabled = true; const r = await backend.updatePassword(inp.value); if (r.error) { ok.disabled = false; return say(t(r.error)) } closeModal(); say(t('passwordChanged')) }
}
$('btnOut').onclick = async () => {
  await syncNow()
  await backend.signOut(); stopSync()
  await store.wipe(); await savePrefs(); await store.set('onboarded', true)
  location.reload()
}
$('btnDel').onclick = () => {
  openModal('del', `<h3>${t('deleteAccQ')}</h3><p>${t('deleteAccSub')}</p><input class="fieldin" id="delIn" type="text" autocomplete="off" placeholder="${esc(t('deleteWord'))}" dir="auto"><div class="btns"><button class="cancel" id="mCancel">${t('cancel')}</button><button class="danger" id="mOk" disabled>${t('deleteAccount')}</button></div>`)
  const inp = $('delIn'), ok = $('mOk')
  inp.oninput = () => { ok.disabled = inp.value.trim().toLowerCase() !== t('deleteWord') }
  $('mCancel').onclick = closeModal
  ok.onclick = async () => {
    ok.disabled = true
    try { await backend.deleteAccount(uid) } catch (err) { console.warn(err); ok.disabled = false; return say(t('somethingWrong')) }
    stopSync(); await store.wipe(); await savePrefs(); await store.set('onboarded', true)
    closeModal(); say(t('accountDeleted')); setTimeout(() => location.reload(), 900)
  }
}

/* ---------- PIN ---------- */
function pinHash() { return profile && profile.pin_hash }
function padHTML() {
  let h = ''; for (let n = 1; n <= 9; n++) h += `<button data-n="${n}">${num(n)}</button>`
  return h + `<button class="x" data-x="cancel"></button><button data-n="0">${num(0)}</button><button class="x" data-x="b">${t('clear')}</button>`
}
function bindPad(root, dotsEl, onFull, onCancel) {
  let buf = ''
  const paint = () => dotsEl.querySelectorAll('i').forEach((d, k) => d.classList.toggle('f', k < buf.length))
  root.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { if (buf.length >= 4) return; buf += b.dataset.n; paint(); if (buf.length === 4) { const v = buf; setTimeout(() => { buf = ''; paint(); onFull(v) }, 180) } } })
  root.querySelector('[data-x=b]').onclick = () => { buf = buf.slice(0, -1); paint() }
  const c = root.querySelector('[data-x=cancel]')
  if (onCancel) { c.textContent = t('cancel'); c.onclick = onCancel } else c.style.visibility = 'hidden'
  return { reset() { buf = ''; paint() } }
}
function pinFlow(done) {
  const step = (title, sub, cb) => {
    openModal('force', `<h3>${title}</h3><p>${sub}</p><div class="dots" id="pdots"><i></i><i></i><i></i><i></i></div><div class="pad" id="mpad">${padHTML()}</div>`)
    bindPad($('mpad'), $('pdots'), cb, () => { closeModal(); renderSettings() })
  }
  step(t('pinCreate'), t('pinCreateSub'), first => step(t('pinConfirm'), t('pinConfirmSub'), async second => {
    if (first !== second) { $('pdots').classList.add('shake'); say(t('pinMismatch')); setTimeout(() => pinFlow(done), 500); return }
    const h = await hashPin(first)
    await saveProfile({ pin_hash: h }); closeModal(); renderSettings(); done && done()
  }))
}
$('swPin').onclick = async () => {
  if (pinHash()) { await saveProfile({ pin_hash: null }); renderSettings(); say(t('pinOff')) }
  else pinFlow(() => say(t('pinOn')))
}
$('rowPin').onclick = () => { if (pinHash()) pinFlow(() => say(t('pinChanged'))) }
let lockPad = null
function showLock() {
  app.dataset.gate = 'lock'
  $('lockPad').innerHTML = padHTML()
  lockPad = bindPad($('lockPad'), $('lockDots'), async v => {
    if (await checkPin(v, pinHash())) { delete app.dataset.gate; return }
    $('lockDots').classList.remove('shake'); void $('lockDots').offsetWidth; $('lockDots').classList.add('shake'); say(t('wrongPin'))
  })
}
$('lockForgot').onclick = () => {
  confirmSheet(t('forgotPinQ'), t('forgotPinSub'), t('signIn'), async () => {
    await store.set('resetPin', true)
    await syncNow(); await backend.signOut(); stopSync()
    if (LOCAL) { await saveProfile({ pin_hash: null }); delete app.dataset.gate; pinFlow(() => say(t('pinChanged'))); return }
    showAuth('signin')
  }, false)
}
let hiddenAt = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); flushSave() }
  else if (session && pinHash() && !app.dataset.gate && Date.now() - hiddenAt > 30000) showLock()
})

/* ---------- onboarding ---------- */
const OB_ART = [
  '<svg class="art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M30 18h44l18 18v66H30z"/><path d="M74 18v18h18"/><path d="M42 58h34M42 70h34M42 82h22"/></svg>',
  '<svg class="art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="22" y="28" width="76" height="66" rx="10"/><path d="M22 46h76"/><rect x="38" y="58" width="44" height="22" rx="11"/><circle cx="50" cy="69" r="4"/><circle cx="70" cy="69" r="4"/></svg>',
  '<svg class="art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M28 30h26a10 10 0 0110 10v54a8 8 0 00-8-8H28z"/><path d="M92 30H66a10 10 0 00-2 .2M92 30v56H64"/><path d="M80 14l-8 8 8 8"/></svg>',
]
let obI = 0
function showOnboarding() {
  app.dataset.gate = 'onboard'
  $('obTrack').innerHTML = [1, 2, 3].map((n, i) => `<div class="obslide">${OB_ART[i]}<h2>${t('ob' + n)}</h2><p>${t('ob' + n + 's')}</p></div>`).join('')
  const tr = $('obTrack')
  const paint = () => { $('obDots').querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === obI)); $('obNext').textContent = obI === 2 ? t('start') : t('next') }
  tr.onscroll = () => { obI = Math.round(Math.abs(tr.scrollLeft) / tr.clientWidth); paint() }
  $('obNext').onclick = () => { if (obI < 2) { const el = tr.children[obI + 1]; el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }) } else finishOnboarding() }
  $('obSkip').onclick = finishOnboarding
  obI = 0; paint()
}
async function finishOnboarding() { await store.set('onboarded', true); showAuth('signup') }

/* ---------- sign up / sign in ---------- */
let authMode = 'signup', pendingCreds = null
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i
function showAuth(mode) {
  authMode = mode; app.dataset.gate = 'auth'
  const su = mode === 'signup', rs = mode === 'reset'
  $('authTitle').textContent = su ? t('signUp') : rs ? t('resetTitle') : t('signIn')
  $('fldName').style.display = su ? '' : 'none'
  $('fldPass').style.display = rs ? 'none' : ''
  $('inPass').autocomplete = su ? 'new-password' : 'current-password'
  $('authGo').textContent = su ? t('createAccount') : rs ? t('send') : t('enter')
  $('authForgot').style.display = mode === 'signin' && !LOCAL ? '' : 'none'
  $('authSwapQ').textContent = su ? t('haveAccount') : t('noAccount')
  $('authSwap').textContent = su ? t('signIn') : t('signUp')
  $('errForm').textContent = ''; $('errEmail').textContent = ''; $('inEmail').removeAttribute('aria-invalid')
  validate(false)
}
let emailTouched = false
function cleanEmail() { return $('inEmail').value.trim().toLowerCase() }
function validate(show) {
  const em = cleanEmail(), okEmail = EMAIL_RE.test(em)
  const okName = authMode !== 'signup' || $('inName').value.trim().length > 0
  const okPass = authMode === 'reset' || (authMode === 'signup' ? $('inPass').value.length >= 8 : $('inPass').value.length >= 1)
  if (show || emailTouched) {
    $('errEmail').textContent = em && !okEmail ? t('badEmail') : ''
    if (em && !okEmail) $('inEmail').setAttribute('aria-invalid', 'true'); else $('inEmail').removeAttribute('aria-invalid')
  }
  if (show && authMode === 'signup' && $('inPass').value && $('inPass').value.length < 8) $('errForm').textContent = t('shortPassword')
  const ok = okEmail && okName && okPass
  $('authGo').disabled = !ok
  return ok
}
$('inEmail').addEventListener('blur', () => { if ($('inEmail').value) { emailTouched = true; $('inEmail').value = cleanEmail(); validate(true) } })
;['inEmail', 'inName', 'inPass'].forEach(id => $(id).addEventListener('input', () => { $('errForm').textContent = ''; validate(false) }))
$('inPass').addEventListener('blur', () => validate(true))
$('authSwap').onclick = () => showAuth(authMode === 'signup' ? 'signin' : 'signup')
$('authForgot').onclick = () => showAuth('reset')
$('authForm').onsubmit = async ev => {
  ev.preventDefault()
  emailTouched = true
  if (!validate(true)) return
  const email = cleanEmail(), pass = $('inPass').value, name = $('inName').value.trim()
  $('authGo').disabled = true
  try {
    if (authMode === 'reset') {
      const r = await backend.resetPassword(email)
      if (r.error) $('errForm').textContent = t(r.error); else { say(t('resetSent')); showAuth('signin') }
      return
    }
    if (authMode === 'signup') {
      const r = await backend.signUp(name, email, pass, getLang())
      if (r.error) { $('errForm').textContent = t(r.error); return }
      await store.set('suggestPin', true)
      if (r.session) return enterApp(r.session)
      pendingCreds = { email, pass }; showVerify(email); return
    }
    const r = await backend.signIn(email, pass)
    if (r.error === 'notConfirmed') { pendingCreds = { email, pass }; showVerify(email); return }
    if (r.error) { $('errForm').textContent = t(r.error); return }
    enterApp(r.session)
  } finally { validate(false) }
}
let cool = null
function showVerify(email) {
  app.dataset.gate = 'verify'; $('verifyEmail').textContent = email
  startCooldown()
}
function startCooldown() {
  let s = 60; const b = $('vResend'); b.disabled = true
  const paint = () => { b.textContent = s > 0 ? t('resendIn', { s: num(s) }) : t('resend'); b.disabled = s > 0 }
  clearInterval(cool); paint(); cool = setInterval(() => { s--; paint(); if (s <= 0) clearInterval(cool) }, 1000)
}
$('vResend').onclick = async () => { const r = await backend.resend($('verifyEmail').textContent); if (r.error) say(t(r.error)); else { say(t('resent')); startCooldown() } }
$('vChange').onclick = () => { showAuth('signup'); $('inEmail').focus() }
$('vDone').onclick = async () => {
  if (!pendingCreds) return showAuth('signin')
  const r = await backend.signIn(pendingCreds.email, pendingCreds.pass)
  if (r.error) return say(t(r.error === 'wrongLogin' ? 'notConfirmed' : r.error))
  enterApp(r.session)
}

/* ---------- enter the app ---------- */
let entered = false
async function enterApp(s) {
  session = s; uid = s.user.id
  try { profile = await backend.getProfile(uid) } catch { profile = null }
  if (profile) await store.set('profile:' + uid, profile)
  else profile = (await store.get('profile:' + uid)) || { id: uid, display_name: '', theme: prefs.theme, ui_language: prefs.lang, chapter_titles: {} }
  if (profile.ui_language && profile.ui_language !== getLang()) { setLang(profile.ui_language); prefs.lang = profile.ui_language; savePrefs(); applyI18n() }
  if (profile.theme) { prefs.theme = profile.theme; savePrefs() }
  applyTheme()
  await loadEntries()
  app.dataset.view = 'home'; renderHome(); renderSettings()
  if (await store.get('resetPin')) { await store.set('resetPin', false); await saveProfile({ pin_hash: null }); delete app.dataset.gate; pinFlow(() => say(t('pinChanged'))) }
  else if (pinHash()) showLock()
  else delete app.dataset.gate
  if (await store.get('suggestPin')) {
    await store.set('suggestPin', false)
    if (!pinHash()) confirmSheet(t('suggestPin'), t('suggestPinSub'), t('setPin'), () => pinFlow(() => say(t('pinOn'))), false)
    const c = $('mCancel'); if (c) c.textContent = t('later')
  }
  if (!entered) {
    entered = true
    startSync(uid, async () => { await loadEntries(); refreshMonthCards(); if (app.dataset.view === 'favs') renderFavs(); if (app.dataset.view === 'years') renderYears() })
  }
  if (LOCAL) { const b = $('netBadge'); b.textContent = t('localMode'); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 4000) }
}
onSync(st => { const b = $('netBadge'); if (LOCAL) return; if (!st.online && st.pending) { b.textContent = t('notSynced'); b.classList.add('on') } else b.classList.remove('on') })

/* ---------- boot ---------- */
async function boot() {
  prefs = { ...prefs, ...((await store.get('prefs')) || {}) }
  if (!(await store.get('prefs')) && navigator.language && !navigator.language.startsWith('ar')) prefs.lang = 'ar' // Arabic is the default
  setLang(prefs.lang); applyI18n(); applyTheme(); renderHome()
  backend.onAuth((ev, s) => {
    if (ev === 'PASSWORD_RECOVERY' && s) {
      enterApp(s).then(() => $('rowPass').click())
    } else if (ev === 'SIGNED_IN' && s && !session) enterApp(s)
  })
  const s = await backend.getSession()
  if (s) return enterApp(s)
  if (!(await store.get('onboarded'))) showOnboarding()
  else showAuth('signin')
}
boot()

if ('serviceWorker' in navigator && location.protocol === 'https:' && !LOCAL_DEV()) navigator.serviceWorker.register('./sw.js').catch(() => {})
function LOCAL_DEV() { return location.hostname === 'localhost' || location.hostname === '127.0.0.1' }
