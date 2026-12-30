// Flashcard Giải phẫu: kho bộ riêng theo vùng, học/sửa dùng chung Quiz + SRS.
// Thẻ nằm trong cùng kho Quiz (topic "Giải phẫu · <vùng>") nên không trùng hệ:
// khách lưu localStorage, đăng nhập đồng bộ Firestore users/{uid}/quizData/mainDeck.
import { THUMBS } from '../thumbs.js?v=1';
let fb = null;

const DECK_KEY = 'dtgetsinh_quiz_deck_v1';
const STAR_KEY = 'dtgetsinh_quiz_starred_v1';
const FOLDER_KEY = 'dtgetsinh_quiz_folders_v1';
const SRS_KEY = 'dtgetsinh_srs_v1';
const main = document.getElementById('fc-main');
const params = new URLSearchParams(location.search);
const regionParam = params.get('region') || '';
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const topicOf = (r) => `Giải phẫu · ${r.nameVi}`;
const isAnatomy = (it) => it && (it.deckKind === 'anatomy' || String(it.topic || '').startsWith('Giải phẫu · '));
const readJson = (key, fallback) => { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; } };
const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} };
const scoped = (base, uid) => `${base}_${uid || 'guest'}`;

let regions = [];
let uid = null;
let deck = [];
let starred = [];
let folders = [];
let authReady = false;

document.getElementById('btn-source')?.addEventListener('click', () => document.getElementById('source-dialog')?.showModal());

function loadLocal() {
  deck = readJson(scoped(DECK_KEY, uid), []);
  if (!Array.isArray(deck)) deck = [];
  starred = readJson(scoped(STAR_KEY, uid), []);
  folders = readJson(scoped(FOLDER_KEY, uid), []);
}
function saveLocal() {
  writeJson(scoped(DECK_KEY, uid), deck);
  writeJson(scoped(STAR_KEY, uid), starred);
  writeJson(scoped(FOLDER_KEY, uid), folders);
}
async function saveCloud() {
  saveLocal();
  if (!uid || !fb) return;
  try {
    await fb.setDoc(fb.doc(fb.db, 'users', uid, 'quizData', 'mainDeck'), {
      items: deck, starred, folders, updatedAt: Date.now(), syncedAt: fb.serverTimestamp()
    }, { merge: true });
  } catch (e) { console.warn('Đồng bộ flashcard giải phẫu lỗi:', e); }
}
function cardsOf(region) {
  const topic = topicOf(region);
  return deck.filter((it) => isAnatomy(it) && (it.topic === topic || it.anatomyRegion === region.nameVi));
}
function allAnatomy() { return deck.filter(isAnatomy); }
function dueIds() {
  const map = readJson(scoped(SRS_KEY, uid), {});
  const now = Date.now();
  const out = new Set();
  Object.values(map || {}).forEach((e) => {
    if (e && e.type === 'word' && Number(e.dueAt || 0) <= now) out.add(String(e.id || '').replace(/^word:/, ''));
  });
  return out;
}
function stats(cards) {
  const due = dueIds();
  const learned = cards.filter((c) => Number(c.mastery || 0) >= 2).length;
  return {
    total: cards.length,
    learned,
    pct: cards.length ? Math.round((learned / cards.length) * 100) : 0,
    due: cards.filter((c) => due.has(c.id)).length
  };
}
function quizUrl(topic, action, regionId, cardId = '') {
  const q = new URLSearchParams({ anatomyDeck: topic, anatomyAction: action, region: regionId });
  if (cardId) q.set('card', cardId);
  return `../../?${q.toString()}#/quiz`;
}
function progressHtml(st) {
  return `<div class="fc-progress" role="progressbar" aria-valuenow="${st.pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${st.pct}%"></span></div>
  <p class="card-meta">${st.total} thẻ · ${st.pct}% đã thuộc · ${st.due} đến hạn ôn</p>`;
}

function renderCatalog(query = '') {
  const all = allAnatomy();
  const stAll = stats(all);
  const nq = fold(query);
  const cards = regions.filter((r) => {
    if (!nq) return true;
    const hay = fold(`${r.nameVi} ${r.nameEn} ${r.description} ${(r.topics || []).join(' ')}`);
    return nq.split(' ').every((t) => hay.includes(t));
  }).map((r) => {
    const st = stats(cardsOf(r));
    const thumb = THUMBS[r.id];
    const desc = String(r.description || '').split('—')[0].trim().replace(/\.$/, '') + '.';
    return `<article class="card folder">
      <div class="stage">${thumb ? `<img src="${thumb}" alt="${esc(r.nameVi)}" loading="lazy">` : `<span class="stage-empty">${esc(r.nameEn)}</span>`}</div>
      <h2>${esc(r.nameVi)}</h2>
      <p class="card-desc">${esc(desc)}</p>
      ${progressHtml(st)}
      <div class="card-foot">
        <a class="open" href="./?region=${encodeURIComponent(r.id)}">Mở bộ</a>
        ${st.total
          ? `<a class="arrow-btn" href="${quizUrl(topicOf(r), 'study', r.id)}" aria-label="Học tiếp ${esc(r.nameVi)}">→</a>`
          : `<a class="arrow-btn" href="${quizUrl(topicOf(r), 'add', r.id)}" aria-label="Thêm thẻ ${esc(r.nameVi)}">+</a>`}
      </div>
      <p class="fc-card-actions">${st.total
        ? `<a href="${quizUrl(topicOf(r), 'study', r.id)}">Học tiếp</a> · <a href="${quizUrl(topicOf(r), 'add', r.id)}">Thêm thẻ</a>`
        : `<span>Chưa có thẻ</span> · <a href="${quizUrl(topicOf(r), 'add', r.id)}">Thêm thẻ đầu tiên</a>`}</p>
    </article>`;
  }).join('');
  main.innerHTML = `
    <section class="hero">
      <div class="hero-text">
        <h1>Thẻ học giải phẫu</h1>
        <p>Chọn một vùng để học thẻ theo chủ đề, lật thẻ nhớ cấu trúc và ôn lại chỗ chưa thuộc. Nội dung thẻ do cậu tự soạn.</p>
        ${stAll.total
          ? `<a class="hero-cta" href="${quizUrl('__ANATOMY_ALL__', 'study', 'mixed')}">Học bộ trộn mọi vùng · ${stAll.total} thẻ →</a>`
          : `<span class="hero-cta is-empty">Bộ trộn mọi vùng · chưa có thẻ</span>`}
        <p class="fc-hero-meta">${stAll.total} thẻ · ${stAll.pct}% đã thuộc · ${stAll.due} đến hạn ôn${uid ? '' : ' · khách: lưu trên máy này'}</p>
      </div>
      <div class="hero-art" aria-hidden="true"><img src="${THUMBS['head-neck'] || ''}" alt=""></div>
    </section>
    <div class="section-head">
      <h2>Khám phá giải phẫu theo vùng</h2>
      <div class="cat-head"><input id="fc-search" type="search" placeholder="Tìm vùng…" aria-label="Tìm vùng" value="${esc(query)}"></div>
    </div>
    <nav class="cat-tabs" aria-label="Khu giải phẫu">
      <a class="cat-tab" href="../catalog.html">Mô hình 3D</a>
      <a class="cat-tab active" href="./" aria-current="page">Flashcard</a>
    </nav>
    <div class="grid" id="fc-grid">${cards || '<p class="muted">Không thấy vùng khớp.</p>'}</div>`;
  const search = document.getElementById('fc-search');
  search?.addEventListener('input', (e) => {
    const pos = e.target.selectionStart;
    renderCatalog(e.target.value);
    const next = document.getElementById('fc-search');
    next?.focus();
    try { next?.setSelectionRange(pos, pos); } catch (_) {}
  });
}

function renderDeck(region) {
  const isMixed = !region;
  const cards = isMixed ? allAnatomy() : cardsOf(region);
  const st = stats(cards);
  const title = isMixed ? 'Bộ trộn mọi vùng' : region.nameVi;
  const topic = isMixed ? '__ANATOMY_ALL__' : topicOf(region);
  const regionId = isMixed ? 'mixed' : region.id;
  const thumb = region ? THUMBS[region.id] : THUMBS['head-neck'];
  const rows = cards.map((c) => `<article class="fc-row">
      <div class="fc-row-main">
        <strong>${esc(c.front)}</strong>
        <span>${esc(c.back)}</span>
        ${c.explanation ? `<small>${esc(c.explanation)}</small>` : ''}
        <small>${esc(c.topic || '')}</small>
      </div>
      <div class="fc-row-actions">
        <a href="${quizUrl(c.topic || topic, 'study', regionId, c.id)}">Học</a>
        <a href="${quizUrl(c.topic || topic, 'edit', regionId, c.id)}">Sửa</a>
        <button type="button" data-delete-card="${esc(c.id)}">Xóa</button>
      </div>
    </article>`).join('');
  main.innerHTML = `
    <p class="fc-back"><a href="./">← Tất cả vùng</a></p>
    <section class="hero fc-deck-hero">
      <div class="hero-text">
        <h1>${esc(title)}</h1>
        <p>${isMixed ? 'Trộn thẻ giải phẫu của mọi vùng.' : esc(String(region.description || '').split('—')[0].trim())}</p>
        ${progressHtml(st)}
        <div class="fc-deck-actions">
          ${st.total ? `<a class="hero-cta" href="${quizUrl(topic, 'study', regionId)}">Học bộ này →</a>` : ''}
          ${!isMixed ? `<a class="hero-cta secondary" href="${quizUrl(topic, 'add', regionId)}">+ Thêm thẻ</a>` : ''}
          ${region && region.status === 'ready' ? `<a class="hero-cta secondary" href="../${String(region.href || './index.html').replace('./', '')}">Mô hình 3D</a>` : ''}
        </div>
      </div>
      <div class="hero-art" aria-hidden="true"><img src="${thumb || ''}" alt=""></div>
    </section>
    <nav class="cat-tabs" aria-label="Khu giải phẫu">
      <a class="cat-tab" href="../catalog.html">Mô hình 3D</a>
      <a class="cat-tab active" href="./" aria-current="page">Flashcard</a>
    </nav>
    ${st.total ? `<div class="fc-list">${rows}</div>` : `<div class="fc-empty-deck">
      <h2>Chưa có thẻ trong bộ này</h2>
      <p>Bộ đang trống. Cậu tự thêm thẻ đầu tiên, lưu xong thẻ nằm riêng ở bộ ${esc(title)} và học bằng màn lật thẻ Quiz.</p>
      ${!isMixed ? `<a class="hero-cta" href="${quizUrl(topic, 'add', regionId)}">+ Thêm thẻ đầu tiên</a>` : '<a class="hero-cta" href="./">Chọn vùng để thêm thẻ</a>'}
    </div>`}`;
  main.querySelectorAll('[data-delete-card]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteCard;
      const card = deck.find((c) => c.id === id);
      if (!card || !confirm(`Xóa thẻ "${card.front}"?`)) return;
      deck = deck.filter((c) => c.id !== id);
      starred = starred.filter((x) => x !== id);
      await saveCloud();
      renderDeck(region);
    });
  });
}

function render() {
  if (!regions.length) { main.innerHTML = '<p class="muted">Đang tải thư mục…</p>'; return; }
  if (regionParam === 'mixed') { renderDeck(null); return; }
  const region = regions.find((r) => r.id === regionParam);
  if (region) renderDeck(region);
  else renderCatalog();
}

async function syncAccount(user) {
  uid = user?.uid || null;
  authReady = true;
  loadLocal();
  if (uid) {
    try {
      const snap = await fb.getDoc(fb.doc(fb.db, 'users', uid, 'quizData', 'mainDeck'));
      if (snap.exists()) {
        const cloud = snap.data() || {};
        const cloudItems = Array.isArray(cloud.items) ? cloud.items : [];
        // Gộp thẻ giải phẫu khách đã tạo trên máy này vào tài khoản, không mất thẻ.
        const guestDeck = readJson(scoped(DECK_KEY, null), []);
        const guestAnatomy = (Array.isArray(guestDeck) ? guestDeck : []).filter(isAnatomy);
        const ids = new Set(cloudItems.map((c) => c.id));
        const merged = [...cloudItems, ...guestAnatomy.filter((c) => !ids.has(c.id))];
        deck = merged;
        starred = Array.isArray(cloud.starred) ? cloud.starred : starred;
        folders = Array.isArray(cloud.folders) ? cloud.folders : folders;
        guestAnatomy.forEach((c) => { if (c.topic && !folders.includes(c.topic)) folders.push(c.topic); });
        if (merged.length !== cloudItems.length) await saveCloud();
        else saveLocal();
      } else if (deck.length) {
        await saveCloud();
      }
    } catch (e) { console.warn('Tải kho flashcard giải phẫu lỗi:', e); }
  }
  render();
}

try {
  const data = await fetch('../regions.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  regions = data.regions || [];
} catch (e) {
  console.error('regions.json', e);
  main.innerHTML = '<p class="muted">Chưa tải được thư mục. <button type="button" onclick="location.reload()">Thử lại</button></p>';
}
loadLocal();
render();
import('../../firebase.js').then((mod) => {
  fb = mod;
  mod.onAuthStateChanged(mod.auth, (user) => { syncAccount(user); });
}).catch((e) => { console.warn('Firebase chưa tải được, dùng kho local:', e); authReady = true; render(); });
// Nếu Firebase chậm, vẫn hiện kho khách/local sau 2.5s.
setTimeout(() => { if (!authReady) render(); }, 2500);
