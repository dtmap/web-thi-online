import { getDueReviews } from '../../study-core.js';
import {
  quizItems,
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
let fcUnit = 'ALL';
let fcSessionSize = 20; // 10 | 20 | 0 = tất cả
let fcSessionIds = null;

function pickSessionDeck(unit) {
  const all = buildUnitDeck(unit);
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

const FLIP_MS = 580;
function unitOf(it) {
  return String(it.topic || 'Unit 1').trim() || 'Unit 1';
}

function buildUnitDeck(unit) {
  if (unit === '__ANATOMY_ALL__') return quizItems.filter(it => it.deckKind === 'anatomy' || unitOf(it).startsWith('Giải phẫu · '));
  return quizItems.filter(it => unit === 'ALL' || unitOf(it) === unit);
}

function getViewDeck() {
  return fcDeck;
}

export function startFlashcardMode(focusCardId = null, unitOverride = null) {
  stopAllQuizTimers();
  setCurrentQuizTab('flashcard');
  resetInteractiveModes();
  fcUnit = unitOverride || activeUnitFolder;
  setFcDeck(pickSessionDeck(fcUnit));
  setFcIndex(0);
  if (focusCardId) {
    const focusIndex = fcDeck.findIndex(it => it.id === focusCardId);
    if (focusIndex >= 0) setFcIndex(focusIndex);
  }
  setFcFlipped(false);
  triggerSubTabSync();
  triggerQuizRender();
}

export function renderFlashcardMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  // Đồng bộ lại deck nếu số thẻ trong unit đã đổi (thêm/xóa từ)
  const freshAll = buildUnitDeck(fcUnit);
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

  // Thanh chọn Unit + 3 mục
  const unitNames = [];
  quizItems.forEach(it => { const u = unitOf(it); if (!unitNames.includes(u)) unitNames.push(u); });
  if (fcUnit !== 'ALL' && !unitNames.includes(fcUnit)) fcUnit = 'ALL';
  const anatomyCount = buildUnitDeck('__ANATOMY_ALL__').length;
  const unitOptions = [`<option value="ALL" ${fcUnit === 'ALL' ? 'selected' : ''}>Tất cả Unit (${quizItems.length})</option>`, ...(anatomyCount ? [`<option value="__ANATOMY_ALL__" ${fcUnit === '__ANATOMY_ALL__' ? 'selected' : ''}>Giải phẫu · Trộn mọi vùng (${anatomyCount})</option>`] : [])]
    .concat(unitNames.map(u => {
      const n = quizItems.filter(it => unitOf(it) === u).length;
      return `<option value="${escapeHtml(u)}" ${u === fcUnit ? 'selected' : ''}>${escapeHtml(u)} (${n})</option>`;
    })).join('');

  const viewDeck = getViewDeck();
  const headerHtml = `
      <div class="fc-toolbar flex items-center gap-1.5">
        <select id="fc-unit-select" aria-label="Unit" class="liquid-input min-w-0 flex-1 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-slate-900/90 border border-white/35 outline-none cursor-pointer">${unitOptions}</select>
        <select id="fc-session-size" aria-label="Số thẻ mỗi phiên" class="liquid-input px-2 py-1.5 rounded-xl text-xs font-bold text-white bg-slate-900/90 border border-white/35 outline-none cursor-pointer">
          <option value="10" ${fcSessionSize === 10 ? 'selected' : ''}>10</option>
          <option value="20" ${fcSessionSize === 20 ? 'selected' : ''}>20</option>
          <option value="0" ${fcSessionSize === 0 ? 'selected' : ''}>Tất cả</option>
        </select>
        <button type="button" id="fc-shuffle-btn" title="Trộn thẻ" aria-label="Trộn thẻ" class="fc-icon-btn liquid-pill">🔀</button>
        <button type="button" id="fc-exit-card" title="Thoát flashcard" aria-label="Thoát flashcard" class="fc-icon-btn liquid-pill">✕</button>
      </div>`;

  const bindHeader = () => {
    document.getElementById('fc-session-size').onchange = (e) => {
      fcSessionSize = parseInt(e.target.value, 10) || 0;
      setFcDeck(pickSessionDeck(fcUnit));
      setFcIndex(0);
      setFcFlipped(false);
      triggerQuizRender();
    };
    document.getElementById('fc-unit-select').onchange = (e) => {
      fcUnit = e.target.value;
      setFcDeck(pickSessionDeck(fcUnit));
      setFcIndex(0);
      setFcFlipped(false);
      triggerQuizRender();
    };
    document.getElementById('fc-exit-card').onclick = () => {
      const back = sessionStorage.getItem('dtg_anatomy_flashcard_return');
      if (back) { sessionStorage.removeItem('dtg_anatomy_flashcard_return'); location.href = back; return; }
      returnToLibrary();
    };
    document.getElementById('fc-shuffle-btn').onclick = () => {
      const copy = [...fcDeck];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      setFcDeck(copy);
      setFcIndex(0);
      setFcFlipped(false);
      triggerQuizRender();
    };
  };

  if (viewDeck.length === 0) {
    stage.innerHTML = `
      <div class="fc-tone fc-focus-wrap">
        ${headerHtml}
        <div class="fc-tone fc-empty p-6 rounded-2xl text-center">
          <p class="text-sm font-bold text-crisp">Chưa có thẻ trong unit này.</p>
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
    <div class="fc-tone fc-focus-wrap">
      ${headerHtml}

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
              <span>THUẬT NGỮ</span>
              <span class="fc-card-actions">
                <button type="button" class="fc-speak-btn liquid-pill" title="Phát âm (phím S)" aria-label="Phát âm thẻ hiện tại">🔊</button>
                <button type="button" class="fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp" aria-label="Đánh dấu sao" aria-pressed="${isStarred}">${isStarred ? '★' : '☆'}</button>
              </span>
            </div>
            <div class="my-auto text-center space-y-2 py-2">
              <div class="fc-term font-extrabold fc-math-target">${escapeHtml(card.front)}</div>
              ${card.ipa ? `<div class="fc-ipa text-xs sm:text-sm font-semibold">${escapeHtml(card.ipa)}</div>` : ''}
              ${card.imageUrl ? `<img src="${escapeHtml(card.imageUrl)}" alt="Card" class="fc-card-img max-h-24 mx-auto rounded-2xl object-contain mt-1.5">` : ''}
            </div>
          </div>

          <div class="fc-face fc-face-back p-5 sm:p-6 flex flex-col justify-between" style="${backFaceStyle}">
            <div class="fc-face-head fc-face-head-back flex items-center justify-between gap-2 text-xs">
              <span>NGHĨA</span>
              <span class="fc-card-actions">
                <button type="button" class="fc-speak-btn liquid-pill" title="Phát âm (phím S)" aria-label="Phát âm thẻ hiện tại">🔊</button>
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

      <div class="fc-nav-row flex items-center justify-between gap-3">
        <button type="button" id="fc-prev-btn" class="fc-nav-btn liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white text-crisp">← Thẻ trước</button>
        <button type="button" id="fc-next-btn" class="fc-nav-btn fc-nav-next liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white text-crisp">Thẻ sau →</button>
      </div>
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
          ${cur.imageUrl ? `<img src="${escapeHtml(cur.imageUrl)}" alt="Card" class="fc-card-img max-h-24 mx-auto rounded-2xl object-contain mt-1.5">` : ''}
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
