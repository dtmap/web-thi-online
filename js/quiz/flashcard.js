import { getDueReviews } from '../../study-core.js';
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
  setFcVoiceLang,
  fcSpeechRate,
  setFcSpeechRate,
  fcAutoPlayTimer,
  setFcAutoPlayTimer,
  starredIds,
  clearTimerRef,
  stopAllQuizTimers,
  resetInteractiveModes,
  setCardMastery,
  speakText,
  renderMathIfReady,
  escapeHtml,
  getFilteredSourceList,
  getMasteryLabelText,
  returnToLibrary,
  setCurrentQuizTab,
  triggerQuizRender,
  triggerSubTabSync
} from './state.js';
import { toggleStarItem } from './library.js';

// Unit đang học ('ALL' hoặc tên unit). Không lọc/chấm mức trên màn thẻ:
// mastery cũ vẫn giữ nguyên, chỉ tự nâng 0 -> 1 khi đã lật xem đáp án rồi chuyển thẻ.
let fcPath = [];
let fcView = 'picker'; // picker | study
let fcSessionSize = 20; // 10 | 20 | 0 = tất cả
let fcSessionIds = null;

function pickSessionDeck(path = fcPath) {
  const all = buildPathDeck(path);
  if (!fcSessionSize || all.length <= fcSessionSize) { fcSessionIds = null; return all; }
  const dueIds = new Set(getDueReviews('word').map(e => String(e.id).replace(/^word:/, '')));
  const sorted = [...all].sort((a, b) => {
    const score = it => (dueIds.has(it.id) ? 100 : 0) + (starredIds.has(it.id) ? 20 : 0) + (2 - (it.mastery || 0)) * 10;
    return score(b) - score(a);
  });
  const picked = sorted.slice(0, fcSessionSize);
  fcSessionIds = new Set(picked.map(it => it.id));
  return picked;
}

const FLIP_MS = 420;
let fcSceneUrl = '';
let fcSceneLoading = false;
function loadNightScene() {
  if (fcSceneUrl || fcSceneLoading) return;
  const mobile = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
  const key = '__DTG_SCENE_QUIZ' + (mobile ? '_M' : '');
  const apply = () => {
    fcSceneUrl = window[key] || '';
    if (fcSceneUrl) document.querySelectorAll('.fc-ghibli').forEach(el => el.style.setProperty('--fc-scene', `url(${fcSceneUrl})`));
  };
  if (window[key]) { apply(); return; }
  fcSceneLoading = true;
  const sc = document.createElement('script');
  sc.src = 'lobby/scene-quiz' + (mobile ? '-m' : '') + '.js?v=4';
  sc.onload = () => { fcSceneLoading = false; apply(); };
  sc.onerror = () => { fcSceneLoading = false; };
  document.head.appendChild(sc);
}
function sceneStyle() { return fcSceneUrl ? ` style="--fc-scene:url(${fcSceneUrl})"` : ''; }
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
    map.set(pathKey(p), { path: p, name: p[p.length - 1], count: cards.length, image: cards.find(c => c.imageUrl)?.imageUrl || '' });
  });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
function rootFolders() { return childFolders([]); }
function siblingFolders(path = fcPath) {
  if (!path.length) return rootFolders();
  return childFolders(path.slice(0, -1));
}
function getViewDeck() { return fcDeck; }
function beginStudy(path, focusCardId = null) {
  fcPath = [...path];
  fcView = 'study';
  setFcDeck(pickSessionDeck(fcPath));
  setFcIndex(0);
  if (focusCardId) {
    const i = fcDeck.findIndex(it => it.id === focusCardId);
    if (i >= 0) setFcIndex(i);
  }
  setFcFlipped(false);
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
  const roots = rootFolders();
  const children = childFolders(fcPath);
  const cards = buildPathDeck(fcPath);
  const dueIds = new Set(getDueReviews('word').map(e => String(e.id).replace(/^word:/, '')));
  const due = cards.filter(it => dueIds.has(it.id)).length;
  const starred = cards.filter(it => starredIds.has(it.id)).length;
  const crumbs = [`<button type="button" class="fc-crumb ${fcPath.length ? '' : 'is-current'}" data-fc-crumb="-1">Flashcard</button>`]
    .concat(fcPath.map((seg, i) => `<span aria-hidden="true">›</span><button type="button" class="fc-crumb ${i === fcPath.length - 1 ? 'is-current' : ''}" data-fc-crumb="${i}">${escapeHtml(seg)}</button>`)).join('');
  const folderHtml = children.length ? children.map((f, i) => `
    <article class="fc-folder-card">
      <button type="button" class="fc-folder-open" data-fc-open="${i}" aria-label="Mở ${escapeHtml(f.name)}">
        <span class="fc-folder-art">${f.image ? `<img src="${escapeHtml(f.image)}" alt="" loading="lazy">` : `<span class="fc-chapter-no">${String(i + 1).padStart(2, '0')}</span>`}</span>
        <span class="fc-paper-label"><span class="fc-folder-name">${escapeHtml(f.name)}</span><span class="fc-folder-count">${f.count} thẻ</span></span>
      </button>
      <button type="button" class="fc-folder-learn" data-fc-learn="${i}" ${f.count ? '' : 'disabled'}>Học bộ này →</button>
    </article>`).join('')
    : cards.length ? `<div class="fc-card-list">${cards.slice(0,60).map((c, i)=>`<button type="button" class="fc-card-row" data-fc-card="${escapeHtml(c.id)}"><i>${i + 1}</i><b>${escapeHtml(c.front)}</b><span class="fc-leader" aria-hidden="true"></span><span>${escapeHtml(c.back)}</span></button>`).join('')}${cards.length>60?`<p class="fc-card-more">Còn ${cards.length-60} thẻ nữa — bấm Học toàn bộ để học hết.</p>`:''}</div>`
    : `<div class="fc-folder-empty"><p>Chưa có thẻ trong folder này.</p><span>Thêm thẻ ở danh sách Quiz, đặt chủ đề theo dạng Vùng · Chủ đề · Folder con.</span></div>`;

  stage.innerHTML = `
  <div class="fc-ghibli fc-picker"${sceneStyle()}>
    <section class="fc-picker-main">
      <div class="fc-banner">
        <div class="fc-banner-copy">
          <div class="fc-breadcrumb">${crumbs}</div>
          <h3>${escapeHtml(fcPath.length ? fcPath[fcPath.length - 1] : 'Flashcard')}</h3>
          ${fcPath.length>1?`<p>${escapeHtml(fcPath.slice(0,-1).join(' · '))}</p>`:fcPath.length?'':'<p>Tất cả thẻ</p>'}
          <p class="fc-meta-line">${cards.length} thẻ — ${due} đến hạn, ${starred} đã lưu</p>
        </div>
        <div class="fc-banner-actions">
          <select id="fc-session-size" aria-label="Số thẻ mỗi phiên">
            <option value="10" ${fcSessionSize === 10 ? 'selected' : ''}>10 thẻ</option>
            <option value="20" ${fcSessionSize === 20 ? 'selected' : ''}>20 thẻ</option>
            <option value="0" ${fcSessionSize === 0 ? 'selected' : ''}>Tất cả</option>
          </select>
          <button type="button" id="fc-learn-all" ${cards.length ? '' : 'disabled'}>Học toàn bộ →</button>
          <button type="button" id="fc-exit-card" aria-label="Thoát flashcard">✕</button>
        </div>
      </div>
      <div class="fc-folder-grid">${folderHtml}</div>
    </section>
  </div>`;

  loadNightScene();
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
  stage.querySelectorAll('[data-fc-learn]').forEach(btn => btn.onclick = () => {
    const f = children[Number(btn.dataset.fcLearn)];
    if (f?.count) beginStudy(f.path);
  });
  stage.querySelectorAll('[data-fc-card]').forEach(btn => btn.onclick = () => beginStudy(fcPath, btn.dataset.fcCard));
  document.getElementById('fc-session-size').onchange = e => { fcSessionSize = parseInt(e.target.value, 10) || 0; };
  document.getElementById('fc-learn-all').onclick = () => { if (cards.length) beginStudy(fcPath); };
  document.getElementById('fc-exit-card').onclick = () => returnToLibrary();
}

export function renderFlashcardMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  if (fcView === 'picker') { renderFolderPicker(stage, statusEl); return; }
  // Đồng bộ lại deck nếu số thẻ trong folder đã đổi (thêm/xóa từ)
  const freshAll = buildPathDeck(fcPath);
  const fresh = fcSessionIds ? freshAll.filter(it => fcSessionIds.has(it.id)) : freshAll;
  if (fcDeck.length !== fresh.length || fcDeck.some(it => !quizItems.includes(it))) {
    const order = new Map(fcDeck.map((it, i) => [it.id, i]));
    setFcDeck([...fresh].sort((x, y) => (order.get(x.id) ?? 1e9) - (order.get(y.id) ?? 1e9)));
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
        <select id="fc-session-size" aria-label="Số thẻ mỗi phiên">
          <option value="10" ${fcSessionSize === 10 ? 'selected' : ''}>10</option>
          <option value="20" ${fcSessionSize === 20 ? 'selected' : ''}>20</option>
          <option value="0" ${fcSessionSize === 0 ? 'selected' : ''}>Tất cả</option>
        </select>
        <button type="button" id="fc-shuffle-btn" title="Trộn thẻ" aria-label="Trộn thẻ" class="fc-head-btn">trộn</button>
        <button type="button" id="fc-exit-card" title="Thoát flashcard" aria-label="Thoát flashcard" class="fc-icon-btn">✕</button>
      </div>`;

  const bindHeader = () => {
    document.getElementById('fc-session-size').onchange = (e) => {
      fcSessionSize = parseInt(e.target.value, 10) || 0;
      setFcDeck(pickSessionDeck(fcPath));
      setFcIndex(0); setFcFlipped(false); triggerQuizRender();
    };
    document.getElementById('fc-back-folders').onclick = () => { fcView = 'picker'; setFcFlipped(false); triggerQuizRender(); };
    document.getElementById('fc-exit-card').onclick = () => returnToLibrary();
    document.getElementById('fc-shuffle-btn').onclick = () => {
      const copy = [...fcDeck];
      for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
      setFcDeck(copy); setFcIndex(0); setFcFlipped(false); triggerQuizRender();
    };
    document.querySelectorAll('[data-fc-side]').forEach(btn => btn.onclick = () => {
      const f = siblings[Number(btn.dataset.fcSide)];
      if (f?.count) beginStudy(f.path);
      else if (f) { fcPath = [...f.path]; fcView = 'picker'; triggerQuizRender(); }
    });
  };

  if (viewDeck.length === 0) {
    stage.innerHTML = `
      <div class="fc-ghibli fc-study"${sceneStyle()}>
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
    <div class="fc-ghibli fc-study"${sceneStyle()}>
      ${headerHtml}
      <div class="fc-study-layout"><div class="fc-study-main">

      <div class="fc-progress-row flex items-center gap-2.5">
        <div class="fc-progress flex-1" role="progressbar" aria-valuemin="1" aria-valuemax="${viewDeck.length}" aria-valuenow="${fcIndex + 1}" aria-label="${fcIndex + 1} / ${viewDeck.length}">
          <div class="fc-progress-bar" style="width: ${pct}%"></div>
        </div>
        <span class="fc-progress-count text-[11px] font-bold shrink-0">${fcIndex + 1} / ${viewDeck.length}</span>
      </div>

      <div id="fc-card-stage" class="fc-scene relative cursor-pointer select-none" role="button" tabindex="0" aria-label="Lật thẻ" aria-pressed="${fcFlipped}">
        <div id="fc-card-inner" class="fc-card-inner ${fcFlipped ? 'is-flipped' : ''}" style="position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform ${FLIP_MS}ms cubic-bezier(0.22,1,0.36,1);transform:${innerTransform};">
          <div class="fc-face p-5 sm:p-6 flex flex-col justify-between" style="${faceBaseStyle}">
            <div class="fc-face-head flex items-center justify-between gap-2 text-xs">
              <span class="fc-face-kicker">${escapeHtml(pathLabel(cardPath(card)))}</span>
              <span class="fc-card-actions">
                <button type="button" class="fc-speak-btn liquid-pill" title="Phát âm (phím S)" aria-label="Phát âm thẻ hiện tại">nghe</button>
                <button type="button" class="fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp" aria-label="Đánh dấu sao" aria-pressed="${isStarred}">${isStarred ? '★' : '☆'}</button>
              </span>
            </div>
            <div class="my-auto text-center space-y-2 py-2">
              <div class="fc-term font-extrabold fc-math-target">${escapeHtml(card.front)}</div>
              ${card.ipa ? `<div class="fc-ipa text-xs sm:text-sm font-semibold">${escapeHtml(card.ipa)}</div>` : ''}
              ${card.imageUrl ? `<img src="${escapeHtml(card.imageUrl)}" alt="Card" class="fc-card-img">` : ''}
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
              <div class="fc-answer font-extrabold fc-math-target">${escapeHtml(card.back).replace(/\n/g, '<br>')}</div>
              ${card.explanation ? `<div class="fc-explain text-xs sm:text-sm rounded-2xl p-3 fc-math-target">${escapeHtml(card.explanation)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>

      <div class="fc-nav-row">
        <button type="button" id="fc-prev-btn" class="fc-nav-btn">← trước</button>
        <button type="button" id="fc-next-btn" class="fc-nav-btn fc-nav-next">tiếp →</button>
      </div>
      </div><aside class="fc-side-names" aria-label="Bộ phận">${sideNamesHtml}</aside></div>
    </div>
  `;

  if (window.renderMathInElement) {
    renderMathIfReady(stage);
  }

  const flipCard = () => {
    const nextFlipped = !fcFlipped;
    setFcFlipped(nextFlipped);
    const innerEl = document.getElementById('fc-card-inner');
    if (innerEl) {
      innerEl.style.transition = `transform ${FLIP_MS}ms cubic-bezier(0.22,1,0.36,1)`;
      innerEl.classList.toggle('is-flipped', nextFlipped);
      innerEl.style.transform = nextFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
    }
    document.getElementById('fc-card-stage')?.setAttribute('aria-pressed', String(nextFlipped));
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
    const faces = innerEl.querySelectorAll('.fc-face');
    if (faces[0]) {
      const sBtn = faces[0].querySelector('.fc-star-btn');
      if (sBtn) {
        sBtn.textContent = starredNow ? '★' : '☆';
        sBtn.className = `fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${starredNow ? 'is-starred' : ''}`;
        sBtn.setAttribute('aria-pressed', String(starredNow));
        sBtn.onclick = (e) => { e.stopPropagation(); toggleStarItem(cur.id); };
      }
      const center0 = faces[0].querySelector('.my-auto');
      if (center0) {
        center0.innerHTML = `
          <div class="fc-term font-extrabold fc-math-target">${escapeHtml(cur.front)}</div>
          ${cur.ipa ? `<div class="fc-ipa text-xs sm:text-sm font-semibold">${escapeHtml(cur.ipa)}</div>` : ''}
          ${cur.imageUrl ? `<img src="${escapeHtml(cur.imageUrl)}" alt="Card" class="fc-card-img">` : ''}
        `;
      }
    }
    if (faces[1]) {
      const sBtn = faces[1].querySelector('.fc-star-btn');
      if (sBtn) {
        sBtn.textContent = starredNow ? '★' : '☆';
        sBtn.className = `fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${starredNow ? 'is-starred' : ''}`;
        sBtn.setAttribute('aria-pressed', String(starredNow));
        sBtn.onclick = (e) => { e.stopPropagation(); toggleStarItem(cur.id); };
      }
      const center1 = faces[1].querySelector('.my-auto');
      if (center1) {
        center1.innerHTML = `
          <div class="fc-answer font-extrabold fc-math-target">${escapeHtml(cur.back).replace(/\n/g, '<br>')}</div>
          ${cur.explanation ? `<div class="fc-explain text-xs sm:text-sm rounded-2xl p-3 fc-math-target">${escapeHtml(cur.explanation)}</div>` : ''}
        `;
      }
    }

    cardStageEl.setAttribute('aria-pressed', 'false');
    if (window.renderMathInElement) {
      innerEl.querySelectorAll('.fc-math-target').forEach((el) => {
        const raw = el.textContent || '';
        if (raw.includes('$') || raw.includes('\\')) {
          renderMathIfReady(el);
        }
      });
    }

    requestAnimationFrame(() => {
      innerEl.style.transition = `transform ${FLIP_MS}ms cubic-bezier(0.22,1,0.36,1)`;
    });
  };

  const markSeenIfFlipped = () => {
    const cur = getViewDeck()[fcIndex];
    if (fcFlipped && cur && (cur.mastery || 0) === 0) setCardMastery(cur.id, 1);
  };

  const goPrev = () => {
    markSeenIfFlipped();
    renderCardFacesInPlace(fcIndex - 1);
  };

  const goNext = () => {
    markSeenIfFlipped();
    renderCardFacesInPlace(fcIndex + 1);
  };

  bindHeader();
  loadNightScene();
  const cardStage = document.getElementById('fc-card-stage');
  let swipeStart = null;
  let suppressFlipUntil = 0;
  cardStage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.fc-star-btn, .fc-speak-btn')) return;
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
  cardStage.onclick = () => { if (Date.now() >= suppressFlipUntil) flipCard(); };
  cardStage.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); flipCard(); }
  };
  document.getElementById('fc-prev-btn').onclick = goPrev;
  document.getElementById('fc-next-btn').onclick = goNext;

  document.querySelectorAll('.fc-star-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      toggleStarItem(card.id);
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
