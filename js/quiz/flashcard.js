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

// Unit đang học ('ALL' hoặc tên unit) và mục đang xem (0 chưa học, 1 đang nhớ, 2 đã thuộc)
let fcUnit = 'ALL';
let fcView = 0;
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

const VIEW_META = [
  { lvl: 0, icon: '★', label: 'Chưa học', on: 'bg-rose-400/25 border-rose-300 text-rose-100' },
  { lvl: 1, icon: '◐', label: 'Đang nhớ', on: 'bg-amber-300/25 border-amber-200 text-amber-100' },
  { lvl: 2, icon: '✓', label: 'Đã thuộc', on: 'bg-emerald-300/25 border-emerald-200 text-emerald-100' }
];

function unitOf(it) {
  return String(it.topic || 'Unit 1').trim() || 'Unit 1';
}

function buildUnitDeck(unit) {
  return quizItems.filter(it => unit === 'ALL' || unitOf(it) === unit);
}

function getViewDeck() {
  return fcDeck.filter(it => (it.mastery || 0) === fcView);
}

export function startFlashcardMode(focusCardId = null) {
  stopAllQuizTimers();
  setCurrentQuizTab('flashcard');
  resetInteractiveModes();
  fcUnit = activeUnitFolder;
  setFcDeck(pickSessionDeck(fcUnit));
  fcView = 0;
  setFcIndex(0);
  if (focusCardId) {
    const focus = fcDeck.find(it => it.id === focusCardId);
    if (focus) {
      fcView = focus.mastery || 0;
      setFcIndex(getViewDeck().findIndex(it => it.id === focusCardId));
    }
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
      <div class="p-6 rounded-2xl bg-slate-950/35 border border-white/15 text-center space-y-3">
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
  const unitOptions = [`<option value="ALL" ${fcUnit === 'ALL' ? 'selected' : ''}>Tất cả Unit (${quizItems.length})</option>`]
    .concat(unitNames.map(u => {
      const n = quizItems.filter(it => unitOf(it) === u).length;
      return `<option value="${escapeHtml(u)}" ${u === fcUnit ? 'selected' : ''}>${escapeHtml(u)} (${n})</option>`;
    })).join('');

  const counts = [0, 0, 0];
  fcDeck.forEach(it => { counts[Math.max(0, Math.min(2, it.mastery || 0))] += 1; });
  const viewTabsHtml = VIEW_META.map(v => `
    <button type="button" data-fc-view="${v.lvl}" class="py-2 px-2 rounded-2xl text-xs font-bold border transition ${fcView === v.lvl ? v.on : 'bg-white/[0.05] border-white/15 text-white/75 hover:bg-white/10'}">
      ${v.icon} ${v.label} (${counts[v.lvl]})
    </button>`).join('');

  const viewDeck = getViewDeck();
  const headerHtml = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <select id="fc-unit-select" class="liquid-input px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-slate-900/90 border border-white/35 outline-none cursor-pointer max-w-[60%]">${unitOptions}</select>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="fc-voice-toggle" title="Đổi giọng US / UK" class="liquid-pill px-2.5 py-1 rounded-xl text-xs font-bold ${fcVoiceLang === 'en-GB' ? 'text-amber-200' : 'text-sky-200'} text-crisp">${fcVoiceLang === 'en-GB' ? 'UK' : 'US'}</button>
          <button type="button" id="fc-rate-btn" class="liquid-pill px-2.5 py-1 rounded-xl text-xs font-bold text-emerald-200 text-crisp">${fcSpeechRate}x</button>
          <button type="button" id="fc-speak-btn" title="Phát âm (phím S)" aria-label="Phát âm thẻ hiện tại" class="liquid-pill px-3 py-1 rounded-xl text-xs font-bold text-sky-200 text-crisp">🔊 Nghe</button>
          <select id="fc-session-size" aria-label="Số thẻ mỗi phiên" class="liquid-input px-2 py-1 rounded-xl text-xs font-bold text-white bg-slate-900/90 border border-white/35 outline-none cursor-pointer">
            <option value="10" ${fcSessionSize === 10 ? 'selected' : ''}>Phiên 10</option>
            <option value="20" ${fcSessionSize === 20 ? 'selected' : ''}>Phiên 20</option>
            <option value="0" ${fcSessionSize === 0 ? 'selected' : ''}>Tất cả</option>
          </select>
          <button type="button" id="fc-shuffle-btn" class="liquid-pill px-3 py-1 rounded-xl text-xs font-bold text-white/85 text-crisp">🔀 Trộn</button>
          <button type="button" id="fc-exit-card" title="Thoát flashcard" aria-label="Thoát flashcard" class="w-7 h-7 rounded-full bg-slate-900/75 hover:bg-rose-500/35 border border-white/25 text-rose-300 text-xs font-extrabold flex items-center justify-center transition cursor-pointer">✕</button>
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2">${viewTabsHtml}</div>`;

  const bindHeader = () => {
    document.getElementById('fc-session-size').onchange = (e) => {
      fcSessionSize = parseInt(e.target.value, 10) || 0;
      setFcDeck(pickSessionDeck(fcUnit));
      setFcIndex(0);
      setFcFlipped(false);
      triggerQuizRender();
    };
    const speakBtn = document.getElementById('fc-speak-btn');
    if (speakBtn) speakBtn.onclick = (e) => {
      e.stopPropagation();
      const cur = getViewDeck()[fcIndex];
      if (cur) speakText(cur.front, fcVoiceLang, fcSpeechRate);
    };
    document.getElementById('fc-unit-select').onchange = (e) => {
      fcUnit = e.target.value;
      setFcDeck(pickSessionDeck(fcUnit));
      setFcIndex(0);
      setFcFlipped(false);
      triggerQuizRender();
    };
    document.querySelectorAll('[data-fc-view]').forEach(btn => {
      btn.onclick = () => {
        fcView = parseInt(btn.dataset.fcView, 10);
        setFcIndex(0);
        setFcFlipped(false);
        triggerQuizRender();
      };
    });
    document.getElementById('fc-exit-card').onclick = () => returnToLibrary();
    document.getElementById('fc-voice-toggle').onclick = (e) => {
      e.stopPropagation();
      const next = fcVoiceLang === 'en-GB' ? 'en-US' : 'en-GB';
      setFcVoiceLang(next);
      const cur = getViewDeck()[fcIndex];
      if (cur) speakText(cur.front, next, fcSpeechRate);
      triggerQuizRender();
    };
    document.getElementById('fc-rate-btn').onclick = () => {
      const rates = [0.75, 1.0, 1.25];
      setFcSpeechRate(rates[(rates.indexOf(fcSpeechRate) + 1) % rates.length] || 1.0);
      triggerQuizRender();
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

  // Mục đang xem hết thẻ
  if (viewDeck.length === 0) {
    const nextView = VIEW_META.find(v => v.lvl !== fcView && counts[v.lvl] > 0);
    stage.innerHTML = `
      <div class="space-y-3 max-w-2xl mx-auto">
        ${headerHtml}
        <div class="p-6 rounded-2xl bg-slate-950/35 border border-white/15 text-center space-y-3">
          <p class="text-sm font-bold text-amber-200 text-crisp">${fcView === 0 ? '🎉 Đã học hết các từ chưa học trong mục này!' : 'Chưa có từ nào ở mục này.'}</p>
          ${nextView ? `<button type="button" id="fc-goto-next-view" class="px-5 py-2 rounded-full text-xs font-extrabold bg-sky-200 text-slate-950">Chuyển sang ${nextView.label} (${counts[nextView.lvl]}) →</button>` : ''}
        </div>
      </div>
    `;
    bindHeader();
    const goBtn = document.getElementById('fc-goto-next-view');
    if (goBtn) goBtn.onclick = () => {
      fcView = nextView.lvl;
      setFcIndex(0);
      setFcFlipped(false);
      triggerQuizRender();
    };
    return;
  }

  if (fcIndex >= viewDeck.length || fcIndex < 0) setFcIndex(0);
  const card = viewDeck[fcIndex];
  const isStarred = starredIds.has(card.id);
  const pct = Math.round(((fcIndex + 1) / viewDeck.length) * 100);
  const masteryLvl = card.mastery || 0;

  const innerTransform = fcFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
  const faceBaseStyle = 'position:absolute;inset:0;width:100%;height:100%;overflow-y:auto;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:24px;background:linear-gradient(145deg,rgba(15,23,42,0.58),rgba(30,41,59,0.42));border:1px solid rgba(255,255,255,0.36);box-shadow:0 18px 36px -10px rgba(0,0,0,0.42),inset 0 1px 1px rgba(255,255,255,0.5);';
  const backFaceStyle = `${faceBaseStyle}transform:rotateY(180deg);`;

  stage.innerHTML = `
    <div class="space-y-3 max-w-2xl mx-auto">
      ${headerHtml}

      <div class="flex items-center gap-2.5">
        <div class="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full rounded-full bg-gradient-to-r from-sky-300 via-teal-200 to-emerald-300 transition-all duration-300" style="width: ${pct}%"></div>
        </div>
        <span class="text-[11px] font-bold text-white/70 shrink-0">${fcIndex + 1} / ${viewDeck.length}</span>
      </div>

      <div id="fc-card-stage" class="fc-scene relative cursor-pointer select-none" style="perspective:1200px;height:340px;width:100%;">
        <div id="fc-card-inner" class="fc-card-inner ${fcFlipped ? 'is-flipped' : ''}" style="position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform 0.85s cubic-bezier(0.22,1,0.36,1);will-change:transform;transform:${innerTransform};">
          <div class="fc-face p-5 sm:p-6 flex flex-col justify-between" style="${faceBaseStyle}">
            <div class="flex items-center justify-between gap-2 text-xs text-white/65">
              <span>MẶT TRƯỚC • THUẬT NGỮ</span>
              <button type="button" class="fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp" aria-label="Đánh dấu sao">${isStarred ? '★' : '☆'}</button>
            </div>
            <div class="my-auto text-center space-y-2 py-2">
              <div class="text-xl sm:text-2xl font-extrabold text-white text-crisp fc-math-target">${escapeHtml(card.front)}</div>
              ${card.ipa ? `<div class="text-xs sm:text-sm font-semibold text-sky-200/90">${escapeHtml(card.ipa)}</div>` : ''}
              ${card.imageUrl ? `<img src="${escapeHtml(card.imageUrl)}" alt="Card" class="max-h-24 mx-auto rounded-2xl object-contain border border-white/15 mt-1.5">` : ''}
            </div>
          </div>

          <div class="fc-face fc-face-back p-5 sm:p-6 flex flex-col justify-between" style="${backFaceStyle}">
            <div class="flex items-center justify-between gap-2 text-xs text-amber-200/85">
              <span>MẶT SAU • NGHĨA & GIẢI THÍCH</span>
              <button type="button" class="fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp" aria-label="Đánh dấu sao">${isStarred ? '★' : '☆'}</button>
            </div>
            <div class="my-auto text-center space-y-2.5 py-2">
              <div class="text-lg sm:text-xl font-extrabold text-amber-200 text-crisp fc-math-target">${escapeHtml(card.back).replace(/\n/g, '<br>')}</div>
              ${card.explanation ? `<div class="text-xs sm:text-sm text-white/85 bg-white/[0.06] border border-white/15 rounded-2xl p-3 fc-math-target">${escapeHtml(card.explanation)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <button type="button" id="fc-rate-0" class="py-2 px-3 rounded-2xl text-xs font-bold border transition ${masteryLvl === 0 ? 'bg-rose-400/25 border-rose-300 text-rose-200' : 'bg-white/[0.05] border-white/15 text-white/75 hover:bg-white/10'}">
          ★ Chưa học
        </button>
        <button type="button" id="fc-rate-1" class="py-2 px-3 rounded-2xl text-xs font-bold border transition ${masteryLvl === 1 ? 'bg-amber-300/25 border-amber-200 text-amber-200' : 'bg-white/[0.05] border-white/15 text-white/75 hover:bg-white/10'}">
          ◐ Đang nhớ
        </button>
        <button type="button" id="fc-rate-2" class="py-2 px-3 rounded-2xl text-xs font-bold border transition ${masteryLvl === 2 ? 'bg-emerald-300/25 border-emerald-200 text-emerald-200' : 'bg-white/[0.05] border-white/15 text-white/75 hover:bg-white/10'}">
          ✓ Đã thuộc
        </button>
      </div>

      <p class="text-center text-[11px] text-white/65 text-crisp">Bấm vào thẻ hoặc phím Space để lật • ←/→ chuyển thẻ • 1/2/3 chấm mức • S phát âm</p>
      <div class="flex items-center justify-between gap-3 pt-1">
        <button type="button" id="fc-prev-btn" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white text-crisp">← Thẻ trước</button>
        <button type="button" id="fc-next-btn" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white text-crisp">Thẻ sau →</button>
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
      innerEl.style.transition = 'transform 0.85s cubic-bezier(0.22,1,0.36,1)';
      innerEl.classList.toggle('is-flipped', nextFlipped);
      innerEl.style.transform = nextFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
    }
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
      const bar = wrapper.querySelector('div.h-full.rounded-full');
      const counter = wrapper.querySelector('span.shrink-0');
      if (bar) bar.style.width = `${nextPct}%`;
      if (counter) counter.textContent = `${normalizedIdx + 1} / ${list.length}`;
    }

    const starredNow = starredIds.has(cur.id);
    const faces = innerEl.querySelectorAll('.fc-face');
    if (faces[0]) {
      const sBtn = faces[0].querySelector('.fc-star-btn');
      if (sBtn) {
        sBtn.textContent = starredNow ? '★' : '☆';
        sBtn.className = `fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${starredNow ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp`;
        sBtn.onclick = (e) => { e.stopPropagation(); toggleStarItem(cur.id); };
      }
      const center0 = faces[0].querySelector('.my-auto');
      if (center0) {
        center0.innerHTML = `
          <div class="text-xl sm:text-2xl font-extrabold text-white text-crisp fc-math-target">${escapeHtml(cur.front)}</div>
          ${cur.ipa ? `<div class="text-xs sm:text-sm font-semibold text-sky-200/90">${escapeHtml(cur.ipa)}</div>` : ''}
          ${cur.imageUrl ? `<img src="${escapeHtml(cur.imageUrl)}" alt="Card" class="max-h-24 mx-auto rounded-2xl object-contain border border-white/15 mt-1.5">` : ''}
        `;
      }
    }
    if (faces[1]) {
      const sBtn = faces[1].querySelector('.fc-star-btn');
      if (sBtn) {
        sBtn.textContent = starredNow ? '★' : '☆';
        sBtn.className = `fc-star-btn liquid-pill px-3 py-1 rounded-xl text-sm font-bold ${starredNow ? 'text-amber-300 border-amber-300/70' : 'text-white/80'} text-crisp`;
        sBtn.onclick = (e) => { e.stopPropagation(); toggleStarItem(cur.id); };
      }
      const center1 = faces[1].querySelector('.my-auto');
      if (center1) {
        center1.innerHTML = `
          <div class="text-lg sm:text-xl font-extrabold text-amber-200 text-crisp fc-math-target">${escapeHtml(cur.back).replace(/\n/g, '<br>')}</div>
          ${cur.explanation ? `<div class="text-xs sm:text-sm text-white/85 bg-white/[0.06] border border-white/15 rounded-2xl p-3 fc-math-target">${escapeHtml(cur.explanation)}</div>` : ''}
        `;
      }
    }

    if (window.renderMathInElement) {
      innerEl.querySelectorAll('.fc-math-target').forEach((el) => {
        const raw = el.textContent || '';
        if (raw.includes('$') || raw.includes('\\')) {
          renderMathIfReady(el);
        }
      });
    }

    requestAnimationFrame(() => {
      innerEl.style.transition = 'transform 0.85s cubic-bezier(0.22,1,0.36,1)';
    });
  };

  const goPrev = () => {
    renderCardFacesInPlace(fcIndex - 1);
  };

  const goNext = () => {
    renderCardFacesInPlace(fcIndex + 1);
  };

  bindHeader();
  document.getElementById('fc-card-stage').onclick = flipCard;
  document.getElementById('fc-prev-btn').onclick = goPrev;
  document.getElementById('fc-next-btn').onclick = goNext;

  document.querySelectorAll('.fc-star-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      toggleStarItem(card.id);
    };
  });

  // Chấm mức: thẻ chuyển sang mục tương ứng, tự sang thẻ kế
  [0, 1, 2].forEach(lvl => {
    document.getElementById(`fc-rate-${lvl}`).onclick = (e) => {
      e.stopPropagation();
      setCardMastery(card.id, lvl);
      // Thẻ rời khỏi mục hiện tại -> thẻ kế trượt vào đúng vị trí fcIndex; cùng mục -> sang thẻ kế
      if (lvl === fcView) setFcIndex(fcIndex + 1);
      setFcFlipped(false);
      triggerQuizRender();
    };
  });
}
