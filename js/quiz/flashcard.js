import {
  quizItems,
  customFolders,
  activeUnitFolder,
  fcDeck,
  setFcDeck,
  fcIndex,
  setFcIndex,
  fcFlipped,
  setFcFlipped,
  fcVoiceLang,
  fcSpeechRate,
  starredIds,
  stopAllQuizTimers,
  resetInteractiveModes,
  setCardMastery,
  scopedStorageKey,
  readJsonStorage,
  writeJsonStorage,
  showLibraryToast,
  speakText,
  renderMathIfReady,
  escapeHtml,
  returnToLibrary,
  setCurrentQuizTab,
  triggerQuizRender,
  triggerSubTabSync
} from './state.js';
import { toggleStarItem } from './library.js?v=study-03';

// Giữ thứ tự xem riêng với hàng chờ tự chấm. Vuốt thẻ không thay đổi lịch ôn.
let pending = [];
let ratings = new Map();
function resetRound() {
  ratings = new Map();
  pending = [...fcDeck.slice(fcIndex), ...fcDeck.slice(0, fcIndex)].map(card => card.id);
}

function rateCard(known) {
  const card = fcDeck[fcIndex];
  if (!fcFlipped || !card || !pending.includes(card.id)) return false;
  setFcFlipped(false);
  pending.splice(pending.indexOf(card.id), 1);
  // Mỗi thẻ quên được thử lại một lần trong phiên, không lặp vô hạn với bộ ít thẻ.
  if (!known && !ratings.has(card.id)) pending.splice(3, 0, card.id);
  ratings.set(card.id, known);
  setCardMastery(card.id, known ? 2 : 1);
  return true;
}

function renderSummary(stage) {
  const missed = [...ratings.values()].filter(value => !value).length;
  stage.innerHTML = `
    <div class="fc-ghibli fc-finish">
      <section>
        <h3>Đã ôn xong</h3>
        <p>${escapeHtml(pathLabel(fcPath))}</p>
        <p>Nhớ ${ratings.size - missed} · Còn quên ${missed}</p>
        <button type="button" id="fc-restart">Học lại từ đầu</button>
        <button type="button" id="fc-finish-folders">Chọn bộ thẻ</button>
      </section>
    </div>`;
  document.getElementById('fc-restart').onclick = () => beginStudy(fcPath, null, true);
  document.getElementById('fc-finish-folders').onclick = () => {
    fcView = 'picker';
    triggerQuizRender();
  };
}

let fcPath = [];
let fcView = 'picker'; // picker | study
const FLIP_MS = 320;
function parseTopicPath(topic) {
  return String(topic || 'Unit 1').split(/\s*(?:·|\/|>|»|\|)\s*/).map(x => x.trim()).filter(Boolean);
}
function pathKey(path) { return path.join('\u001f'); }
function pathLabel(path) { return path.length ? path.join(' · ') : 'Tất cả thẻ'; }
function cardPath(it) { return parseTopicPath(it.topic); }
function isUnderPath(it, path) {
  const cp = cardPath(it);
  return path.every((seg, i) => cp[i] === seg);
}
function buildPathDeck(path = []) {
  return quizItems.filter(it => isUnderPath(it, path));
}
function allFolderPaths() {
  const paths = [];
  const seen = new Set();
  const add = topic => {
    const parts = parseTopicPath(topic);
    for (let i = 1; i <= parts.length; i++) {
      const p = parts.slice(0, i), k = pathKey(p);
      if (!seen.has(k)) { seen.add(k); paths.push(p); }
    }
  };
  (customFolders || []).forEach(add);
  quizItems.forEach(it => add(it.topic));
  return paths;
}
function childFolders(path = []) {
  const map = new Map();
  allFolderPaths().forEach(p => {
    if (p.length !== path.length + 1) return;
    if (!path.every((seg, i) => p[i] === seg)) return;
    const cards = buildPathDeck(p);
    map.set(pathKey(p), { path: p, name: p[p.length - 1], count: cards.length });
  });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
function rootFolders() { return childFolders([]); }
function siblingFolders(path = fcPath) {
  if (!path.length) return rootFolders();
  return childFolders(path.slice(0, -1));
}
function getViewDeck() { return fcDeck; }
// Phiên học chỉ lưu ID và kết quả, không sao chép nội dung hoặc ảnh.
function sessionKey(path) {
  return scopedStorageKey('dtgetsinh_fc_round_v1_' + JSON.stringify(path));
}

function saveRound() {
  if (!fcDeck[fcIndex]) return;
  const saved = writeJsonStorage(sessionKey(fcPath), {
    order: fcDeck.map(card => card.id), current: fcDeck[fcIndex].id,
    pending, ratings: [...ratings], updatedAt: Date.now()
  });
  if (!saved) showLibraryToast('Không lưu được vị trí học trên máy. Hãy kiểm tra dung lượng.', 6000);
}

function restoreRound(path, cards) {
  const raw = readJsonStorage(sessionKey(path), null);
  if (!Array.isArray(raw?.order) || !Array.isArray(raw.pending) || !Array.isArray(raw.ratings)) return null;
  const byId = new Map(cards.map(card => [card.id, card]));
  const order = new Set(raw.order.filter(id => byId.has(id)));
  if (!order.size) return null;
  const marks = new Map(raw.ratings.filter(pair =>
    Array.isArray(pair) && order.has(pair[0]) && typeof pair[1] === 'boolean'));
  const waiting = new Set(raw.pending.filter(id => order.has(id) && marks.get(id) !== true));
  // Thẻ mới nối ở cuối, thẻ đã xóa hoặc chuyển ra ngoài thư mục không còn trong hàng chờ.
  for (const id of byId.keys()) {
    order.add(id);
    if (!marks.has(id)) waiting.add(id);
  }
  if (!waiting.size) return null;
  const deck = [...order].map(id => byId.get(id));
  const current = byId.has(raw.current) ? raw.current : waiting.values().next().value;
  return { deck, marks, waiting: [...waiting], index: deck.findIndex(card => card.id === current) };
}

function beginStudy(path, focusCardId = null, restart = false) {
  fcPath = [...path];
  fcView = 'study';
  const cards = buildPathDeck(fcPath);
  const saved = restart ? null : restoreRound(fcPath, cards);
  setFcDeck(saved?.deck ?? cards);
  setFcIndex(saved?.index ?? 0);
  if (focusCardId) {
    const i = fcDeck.findIndex(it => it.id === focusCardId);
    if (i >= 0) setFcIndex(i);
  }
  setFcFlipped(false);
  if (saved) {
    ratings = saved.marks;
    pending = saved.waiting;
  } else {
    resetRound();
  }
  saveRound();
  triggerQuizRender();
}


export function startFlashcardMode(focusCardId = null) {
  stopAllQuizTimers();
  setCurrentQuizTab('flashcard');
  resetInteractiveModes();
  if (focusCardId) {
    const card = quizItems.find(it => it.id === focusCardId);
    beginStudy(card ? cardPath(card) : [], focusCardId);
  } else {
    fcView = 'picker';
    fcPath = activeUnitFolder && activeUnitFolder !== 'ALL' ? parseTopicPath(activeUnitFolder) : [];
    // Nếu folder đang chọn ở thư viện không còn tồn tại thì về gốc.
    if (fcPath.length && !allFolderPaths().some(p => pathKey(p) === pathKey(fcPath))) fcPath = [];
    setFcFlipped(false);
    triggerQuizRender();
  }
  triggerSubTabSync();
}


function renderFolderPicker(stage, statusEl) {
  if (statusEl) statusEl.innerText = '';
  const children = childFolders(fcPath);
  const cards = buildPathDeck(fcPath);
  const saved = restoreRound(fcPath, cards);
  const crumbs = [`<button type="button" class="fc-crumb ${fcPath.length ? '' : 'is-current'}" data-fc-crumb="-1">Flashcard</button>`]
    .concat(fcPath.map((seg, i) => `<span aria-hidden="true">›</span><button type="button" class="fc-crumb ${i === fcPath.length - 1 ? 'is-current' : ''}" data-fc-crumb="${i}">${escapeHtml(seg)}</button>`)).join('');
  const folderHtml = children.length ? children.map((f, i) => `
    <article class="fc-folder-card">
      <button type="button" class="fc-folder-open" data-fc-open="${i}" aria-label="Mở ${escapeHtml(f.name)}">
        <span class="fc-folder-name">${escapeHtml(f.name)}</span>
        <span class="fc-folder-count">${f.count} thẻ</span>
      </button>
    </article>`).join('')
    : cards.length ? `<div class="fc-card-list">${cards.slice(0,60).map(c=>`<button type="button" class="fc-card-row" data-fc-card="${escapeHtml(c.id)}"><b>${escapeHtml(c.front)}</b><span>${escapeHtml(c.back)}</span></button>`).join('')}${cards.length>60?`<p class="fc-card-more">Còn ${cards.length-60} thẻ nữa — bấm Học toàn bộ để học hết.</p>`:''}</div>`
    : `<div class="fc-folder-empty"><p>Chưa có thẻ trong folder này.</p><span>Thêm thẻ ở danh sách Quiz, đặt chủ đề theo dạng Vùng · Chủ đề · Folder con.</span></div>`;

  stage.innerHTML = `
  <div class="fc-ghibli fc-picker">
    <section class="fc-picker-main">
      <div class="fc-banner">
        <div class="fc-banner-copy">
          ${fcPath.length ? `<div class="fc-breadcrumb">${crumbs}</div>` : ''}
          <h3>${escapeHtml(fcPath.length ? fcPath[fcPath.length - 1] : 'Flashcard')}</h3>
          ${fcPath.length>1?`<p>${escapeHtml(fcPath.slice(0,-1).join(' · '))}</p>`:fcPath.length?'':'<p>Tất cả thẻ</p>'}
        </div>
        <div class="fc-banner-actions">
          <button type="button" id="fc-learn-all" ${cards.length ? '' : 'disabled'}>${saved ? 'Học lại từ đầu' : 'Học toàn bộ →'}</button>
          <button type="button" id="fc-exit-card" aria-label="Thoát flashcard">✕</button>
        </div>
      </div>
      ${saved ? `<button type="button" id="fc-resume">
        <strong>Tiếp tục học</strong>
        <span>Thẻ ${saved.index + 1}/${saved.deck.length} · Đã chấm ${saved.marks.size} · Chờ ôn lại ${saved.waiting.filter(id => saved.marks.has(id)).length}</span>
      </button>` : ''}
      <div class="fc-folder-grid${children.length && children.length <= 4 ? ' fc-grid-few' : ''}">${folderHtml}</div>
    </section>
  </div>`;

  stage.querySelectorAll('[data-fc-crumb]').forEach(btn => btn.onclick = () => {
    const i = Number(btn.dataset.fcCrumb);
    fcPath = i < 0 ? [] : fcPath.slice(0, i + 1);
    triggerQuizRender();
  });
  stage.querySelectorAll('[data-fc-open]').forEach(btn => btn.onclick = () => {
    const f = children[Number(btn.dataset.fcOpen)];
    if (!f) return;
    fcPath = [...f.path]; triggerQuizRender();
  });
  stage.querySelectorAll('[data-fc-card]').forEach(btn => btn.onclick = () => beginStudy(fcPath, btn.dataset.fcCard));
  if (saved) document.getElementById('fc-resume').onclick = () => beginStudy(fcPath);
  document.getElementById('fc-learn-all').onclick = () => { if (cards.length) beginStudy(fcPath, null, true); };
  document.getElementById('fc-exit-card').onclick = () => returnToLibrary();
}

function cardContent(card, back) {
  if (back) return `
    <div class="fc-answer font-extrabold fc-math-target">${escapeHtml(card.back).replace(/\n/g, '<br>')}</div>
    ${card.explanation ? `<div class="fc-explain text-xs sm:text-sm rounded-2xl p-3 fc-math-target">${escapeHtml(card.explanation)}</div>` : ''}`;
  return `
    ${card.imageUrl ? `<button type="button" class="fc-zoom" aria-label="Phóng to ảnh thẻ">
      <img class="fc-card-img" alt="Hình minh họa" decoding="async" referrerpolicy="no-referrer" src="${escapeHtml(card.imageUrl)}">
    </button>` : ''}
    <div class="fc-term font-extrabold fc-math-target">${escapeHtml(card.front)}</div>
    ${card.ipa ? `<div class="fc-ipa text-xs sm:text-sm font-semibold">${escapeHtml(card.ipa)}</div>` : ''}`;
}

function bindCardImage(stage) {
  const button = stage.querySelector('.fc-zoom');
  if (button) {
    const image = button.querySelector('img');
    const failed = () => {
      button.textContent = 'Không tải được ảnh';
      button.disabled = true;
      button.removeAttribute('aria-label');
    };
    image.onerror = failed;
    if (image.complete && !image.naturalWidth) failed();
    button.onclick = () => {
      const dialog = stage.querySelector('.fc-photo-dialog');
      const photo = dialog.querySelector('img');
      photo.src = image.src;
      dialog.onclose = () => photo.removeAttribute('src');
      dialog.showModal();
    };
  }
  const nextId = pending[0] === fcDeck[fcIndex]?.id ? pending[1] : pending[0];
  const next = fcDeck.find(card => card.id === nextId)?.imageUrl;
  if (next && !next.startsWith('data:') && !navigator.connection?.saveData) {
    const preview = new Image();
    preview.fetchPriority = 'low';
    preview.referrerPolicy = 'no-referrer';
    preview.src = next;
  }
}

export function renderFlashcardMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  if (fcView === 'picker') { renderFolderPicker(stage, statusEl); return; }
  // Đồng bộ lại deck nếu số thẻ trong folder đã đổi (thêm/xóa từ)
  const freshAll = buildPathDeck(fcPath);
  const fresh = freshAll;
  if (fcDeck.length !== fresh.length || fcDeck.some(it => !quizItems.includes(it))) {
    const order = new Map(fcDeck.map((it, i) => [it.id, i]));
    setFcDeck([...fresh].sort((x, y) => (order.get(x.id) ?? 1e9) - (order.get(y.id) ?? 1e9)));
    resetRound();
  }

  if (statusEl) statusEl.innerText = '';

  if (quizItems.length === 0) {
    stage.innerHTML = `
      <div class="fc-tone fc-empty p-6 rounded-2xl text-center space-y-3">
        <p class="text-sm font-bold text-amber-200 text-crisp">Chưa có thẻ từ vựng nào.</p>
        <button type="button" id="fc-empty-go-lib" class="px-5 py-2 rounded-full text-xs font-extrabold bg-sky-200 text-slate-950">← Quay lại Từ của tuii</button>
      </div>
    `;
    document.getElementById('fc-empty-go-lib').onclick = () => returnToLibrary();
    return;
  }

  const viewDeck = getViewDeck();
  const siblings = siblingFolders(fcPath);
  const sideNamesHtml = siblings.map((f, i) => `<button type="button" class="fc-side-name ${pathKey(f.path) === pathKey(fcPath) ? 'is-active' : ''}" data-fc-side="${i}">${escapeHtml(f.name)}</button>`).join('');
  const headerHtml = `
      <div class="fc-study-head">
        <button type="button" id="fc-back-folders" class="fc-head-btn">← Folder</button>
        <div class="fc-study-title"><b>${escapeHtml(fcPath.length ? fcPath[fcPath.length - 1] : 'Tất cả thẻ')}</b><span>${escapeHtml(pathLabel(fcPath))}</span></div>
        <button type="button" id="fc-shuffle-btn" title="Trộn thẻ" aria-label="Trộn thẻ" class="fc-head-btn">trộn</button>
        <button type="button" id="fc-exit-card" title="Thoát flashcard" aria-label="Thoát flashcard" class="fc-icon-btn">✕</button>
      </div>`;

  const bindHeader = () => {
    document.getElementById('fc-back-folders').onclick = () => { fcView = 'picker'; setFcFlipped(false); triggerQuizRender(); };
    document.getElementById('fc-exit-card').onclick = () => returnToLibrary();
    document.getElementById('fc-shuffle-btn').onclick = () => {
      const copy = [...fcDeck];
      for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
      setFcDeck(copy);
      const waiting = new Set(pending);
      pending = copy.map(card => card.id).filter(id => waiting.has(id));
      setFcIndex(Math.max(0, copy.findIndex(card => card.id === pending[0])));
      setFcFlipped(false);
      saveRound();
      triggerQuizRender();
    };
    document.querySelectorAll('[data-fc-side]').forEach(btn => btn.onclick = () => {
      const f = siblings[Number(btn.dataset.fcSide)];
      if (f?.count) beginStudy(f.path);
      else if (f) { fcPath = [...f.path]; fcView = 'picker'; triggerQuizRender(); }
    });
  };

  if (viewDeck.length === 0) {
    stage.innerHTML = `
      <div class="fc-ghibli fc-study">
        ${headerHtml}
        <div class="fc-empty p-6 rounded-2xl text-center">
          <p class="text-sm font-bold text-crisp">Chưa có thẻ trong folder này.</p>
        </div>
      </div>
    `;
    bindHeader();
    return;
  }

  if (fcIndex >= viewDeck.length || fcIndex < 0) setFcIndex(0);
  const card = viewDeck[fcIndex];
  const isStarred = starredIds.has(card.id);
  const pct = Math.round(((fcIndex + 1) / viewDeck.length) * 100);

  const innerTransform = fcFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
  const faceBaseStyle = 'position:absolute;inset:0;width:100%;height:100%;overflow-y:auto;backface-visibility:hidden;-webkit-backface-visibility:hidden;';
  const backFaceStyle = `${faceBaseStyle}transform:rotateY(180deg);`;

  stage.innerHTML = `
    <div class="fc-ghibli fc-study">
      ${headerHtml}
      <div class="fc-study-layout"><div class="fc-study-main">

      <div class="fc-progress-row flex items-center gap-2.5">
        <span id="fc-rated" aria-live="polite"></span>
        <div class="fc-progress flex-1" role="progressbar" aria-valuemin="1" aria-valuemax="${viewDeck.length}" aria-valuenow="${fcIndex + 1}" aria-label="${fcIndex + 1} / ${viewDeck.length}">
          <div class="fc-progress-bar" style="width: ${pct}%"></div>
        </div>
        <span class="fc-progress-count text-[11px] font-bold shrink-0">${fcIndex + 1} / ${viewDeck.length}</span>
      </div>

      <div id="fc-card-stage" class="fc-scene relative cursor-pointer select-none" role="button" tabindex="0" aria-label="Lật thẻ" aria-pressed="${fcFlipped}">
        <div id="fc-card-inner" class="fc-card-inner ${fcFlipped ? 'is-flipped' : ''}" style="position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform ${FLIP_MS}ms ease-out;transform:${innerTransform};">
          <div class="fc-face p-5 sm:p-6 flex flex-col justify-between" style="${faceBaseStyle}">
            <div class="fc-face-head flex items-center justify-between gap-2 text-xs">
              <span class="fc-face-kicker">${escapeHtml(pathLabel(cardPath(card)))}</span>
              <span class="fc-card-actions">
                <button type="button" class="fc-speak-btn liquid-pill" title="Phát âm (phím S)" aria-label="Phát âm thẻ hiện tại">nghe</button>
                <button type="button" class="fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp" aria-label="Đánh dấu sao" aria-pressed="${isStarred}">${isStarred ? '★' : '☆'}</button>
              </span>
            </div>
            <div class="my-auto text-center space-y-2 py-2">
              ${cardContent(card, false)}
            </div>
          </div>

          <div class="fc-face fc-face-back p-5 sm:p-6 flex flex-col justify-between" style="${backFaceStyle}">
            <div class="fc-face-head fc-face-head-back flex items-center justify-between gap-2 text-xs">
              <span class="fc-face-kicker">đáp án</span>
              <span class="fc-card-actions">
                <button type="button" class="fc-speak-btn liquid-pill" title="Phát âm (phím S)" aria-label="Phát âm thẻ hiện tại">nghe</button>
                <button type="button" class="fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp" aria-label="Đánh dấu sao" aria-pressed="${isStarred}">${isStarred ? '★' : '☆'}</button>
              </span>
            </div>
            <div class="my-auto text-center space-y-2.5 py-2">
              ${cardContent(card, true)}
            </div>
          </div>
        </div>
      </div>

      <div class="fc-nav-row">
        <button type="button" id="fc-prev-btn" class="fc-nav-btn" aria-label="Thẻ trước">←</button>
        <button type="button" id="fc-reveal" class="fc-action">Lật thẻ</button>
        <button type="button" id="fc-again" class="fc-action" hidden>Quên</button>
        <button type="button" id="fc-known" class="fc-action" hidden>Nhớ</button>
        <button type="button" id="fc-next-btn" class="fc-nav-btn fc-nav-next" aria-label="Thẻ tiếp">→</button>
      </div>
      </div><aside class="fc-side-names" aria-label="Bộ phận">${sideNamesHtml}</aside></div>
      <dialog class="fc-photo-dialog" aria-label="Ảnh thẻ phóng to">
        <form method="dialog"><button type="submit" autofocus>Đóng ảnh</button></form>
        <img alt="Hình minh họa phóng to" referrerpolicy="no-referrer">
      </dialog>
    </div>
  `;

  if (window.renderMathInElement) {
    renderMathIfReady(stage);
  }

  bindCardImage(stage);
  const updateControls = () => {
    const id = fcDeck[fcIndex].id;
    const graded = ratings.has(id);
    const canRate = pending.includes(id);
    const reveal = document.getElementById('fc-reveal');
    reveal.hidden = fcFlipped && canRate;
    reveal.textContent = fcFlipped ? 'Xem câu hỏi' : 'Lật thẻ';
    for (const btn of [document.getElementById('fc-again'), document.getElementById('fc-known')]) {
      btn.hidden = !fcFlipped || !canRate;
    }
    const label = graded ? (canRate ? 'Ôn lại' : ratings.get(id) ? 'Đã nhớ' : 'Còn quên') : '';
    document.getElementById('fc-rated').textContent =
      [label, `Đã chấm ${ratings.size}/${fcDeck.length}`].filter(Boolean).join(' · ');
    document.getElementById('fc-card-inner').querySelectorAll('.fc-face').forEach((face, i) => {
      face.inert = (i === 1) !== fcFlipped;
    });
  };
  updateControls();
  const flipCard = () => {
    const nextFlipped = !fcFlipped;
    setFcFlipped(nextFlipped);
    const innerEl = document.getElementById('fc-card-inner');
    if (innerEl) {
      innerEl.style.transition = `transform ${FLIP_MS}ms ease-out`;
      innerEl.classList.toggle('is-flipped', nextFlipped);
      innerEl.style.transform = nextFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
    }
    document.getElementById('fc-card-stage')?.setAttribute('aria-pressed', String(nextFlipped));
    updateControls();
  };

  const renderCardFacesInPlace = (targetIndex) => {
    const list = getViewDeck();
    if (!list.length) {
      triggerQuizRender();
      return;
    }
    const normalizedIdx = ((targetIndex % list.length) + list.length) % list.length;
    setFcIndex(normalizedIdx);
    setFcFlipped(false);

    saveRound();
    const cur = list[normalizedIdx];
    const cardStageEl = document.getElementById('fc-card-stage');
    const innerEl = document.getElementById('fc-card-inner');
    if (!cardStageEl || !innerEl || !cur) {
      triggerQuizRender();
      return;
    }

    innerEl.style.transition = 'none';
    innerEl.classList.remove('is-flipped');
    innerEl.style.transform = 'rotateY(0deg)';

    const nextPct = Math.round(((normalizedIdx + 1) / list.length) * 100);
    const wrapper = cardStageEl.parentElement;
    if (wrapper) {
      const bar = wrapper.querySelector('.fc-progress-bar');
      const track = wrapper.querySelector('.fc-progress');
      const counter = wrapper.querySelector('.fc-progress-count');
      if (bar) bar.style.width = `${nextPct}%`;
      if (track) { track.setAttribute('aria-valuenow', String(normalizedIdx + 1)); track.setAttribute('aria-label', `${normalizedIdx + 1} / ${list.length}`); }
      if (counter) counter.textContent = `${normalizedIdx + 1} / ${list.length}`;
    }

    const starredNow = starredIds.has(cur.id);
    innerEl.querySelectorAll('.fc-face').forEach((face, i) => {
      face.scrollTop = 0;
      if (!i) face.querySelector('.fc-face-kicker').textContent = pathLabel(cardPath(cur));
      const star = face.querySelector('.fc-star-btn');
      star.textContent = starredNow ? '★' : '☆';
      star.classList.toggle('is-starred', starredNow);
      star.setAttribute('aria-pressed', String(starredNow));
      face.querySelector('.my-auto').innerHTML = cardContent(cur, i === 1);
    });
    bindCardImage(stage);

    cardStageEl.setAttribute('aria-pressed', 'false');
    updateControls();
    if (window.renderMathInElement) {
      innerEl.querySelectorAll('.fc-math-target').forEach((el) => {
        const raw = el.textContent || '';
        if (raw.includes('$') || raw.includes('\\')) {
          renderMathIfReady(el);
        }
      });
    }

    requestAnimationFrame(() => {
      innerEl.style.transition = `transform ${FLIP_MS}ms ease-out`;
    });
  };

  const goPrev = () => renderCardFacesInPlace(fcIndex - 1);
  const goNext = () => renderCardFacesInPlace(fcIndex + 1);
  const grade = known => {
    if (!rateCard(known)) return;
    if (!pending.length) {
      try { localStorage.removeItem(sessionKey(fcPath)); } catch (_) {
        showLibraryToast('Không xóa được vị trí của phiên đã hoàn thành.');
      }
      renderSummary(stage);
      return;
    }
    renderCardFacesInPlace(fcDeck.findIndex(card => card.id === pending[0]));
  };
  document.getElementById('fc-reveal').onclick = flipCard;
  document.getElementById('fc-known').onclick = () => grade(true);
  document.getElementById('fc-again').onclick = () => grade(false);

  bindHeader();
  const cardStage = document.getElementById('fc-card-stage');
  let swipeStart = null;
  let suppressFlipUntil = 0;
  cardStage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    swipeStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  cardStage.addEventListener('pointerup', (e) => {
    if (!swipeStart || swipeStart.id !== e.pointerId) return;
    const dx = e.clientX - swipeStart.x;
    const dy = e.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      suppressFlipUntil = Date.now() + 350;
      if (dx < 0) goNext(); else goPrev();
    }
  });
  cardStage.addEventListener('pointercancel', () => { swipeStart = null; });
  cardStage.onclick = (e) => {
    if (e.target.closest('button')) return;
    if (Date.now() >= suppressFlipUntil) flipCard();
  };
  cardStage.onkeydown = (e) => {
    if (e.target.closest('button')) return;
    if (e.key === 'Enter') { e.preventDefault(); flipCard(); }
  };
  document.getElementById('fc-prev-btn').onclick = goPrev;
  document.getElementById('fc-next-btn').onclick = goNext;

  document.querySelectorAll('.fc-star-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      toggleStarItem(getViewDeck()[fcIndex].id);
    };
  });
  document.querySelectorAll('.fc-speak-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const cur = getViewDeck()[fcIndex];
      if (cur) speakText(cur.front, fcVoiceLang, fcSpeechRate);
    };
  });
}
