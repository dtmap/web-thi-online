import { getDueReviews } from '../../study-core.js';
import {
  DECK_STORAGE_KEY,
  STAR_STORAGE_KEY,
  FOLDER_STORAGE_KEY,
  setStorageUid,
  getStorageUid,
  triggerQuizRender,
  triggerSubTabSync,
  currentQuizTab,
  setCurrentQuizTab,
  setIsPlayMenuOpen,
  playPickerConfig,
  setActiveSessionCardIds,
  setRandomGameState,
  quizItems,
  setQuizItems,
  starredIds,
  setStarredIds,
  customFolders,
  activeUnitFolder,
  setActiveUnitFolder,
  setCustomFolders,
  setSelectedDetailCardId,
  setFcIndex,
  setFcFlipped,
  registerQuizRenderer,
  registerQuizSubTabSyncer,
  registerCloudSyncTrigger,
  readJsonStorage,
  sanitizeCard,
  normalizeFolders,
  saveQuizDeck,
  saveStarred,
  saveCustomFolders,
  stopAllQuizTimers,
  resetInteractiveModes,
  escapeHtml,
  getModeLabel,
  getMinWordsForMode,
  getMasteryLabelText,
  returnToLibrary,
  syncQuizViewportLock
} from './state.js';

import {
  renderLibraryView,
  registerLibraryHooks,
  syncFoldersFromExams,
  openCreateEditor,
  openEditEditor
} from './library.js';

import {
  startFlashcardMode,
  renderFlashcardMode
} from './flashcard.js?v=4';

import {
  startLearnMode,
  renderLearnMode
} from './modes/learn.js';

import {
  startSpellMode,
  renderSpellMode
} from './modes/spell.js';

import {
  startMatchMode,
  renderMatchMode
} from './modes/match.js';

import {
  startGameMode,
  renderGameMode
} from './modes/game.js';

// Fallback hiển thị Từ khó ngay trong index.js (tránh lỗi 404 thiếu file hardwords.js làm sập toàn bộ Quiz)
function renderHardWordsView(onStartLearn) {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;
  const hardList = (Array.isArray(quizItems) ? quizItems : []).filter(it => starredIds.has(it.id) || Number(it.mastery || 0) === 0);
  if (statusEl) statusEl.innerText = `⭐ Từ khó (${hardList.length} từ)`;
  if (hardList.length === 0) {
    stage.innerHTML = `
      <div class="p-6 rounded-3xl bg-slate-950/50 border border-white/15 text-center space-y-3">
        <div class="text-3xl">🌟</div>
        <p class="text-sm font-bold text-white">Chưa có từ khó nào được đánh dấu!</p>
        <p class="text-xs text-white/75">Hãy bấm gắn sao ⭐ ở danh sách từ vựng hoặc luyện tập để hệ thống lọc từ chưa thuộc nhé.</p>
        <button type="button" id="hard-back-btn" class="liquid-pill px-4 py-2 rounded-full text-xs font-bold text-white">← Quay lại thư viện</button>
      </div>`;
    document.getElementById('hard-back-btn')?.addEventListener('click', returnToLibrary);
    return;
  }
  stage.innerHTML = `
    <div class="p-4 sm:p-5 rounded-3xl bg-slate-950/55 border border-white/15 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 class="text-base font-extrabold text-white">⭐ Danh sách Từ khó (${hardList.length} từ)</h4>
          <p class="text-xs text-white/75">Gồm các từ đã gắn sao hoặc chưa thuộc (mức 0)</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" id="hard-back-btn" class="liquid-pill px-3.5 py-2 rounded-full text-xs font-bold text-white/85">← Thư viện</button>
          <button type="button" id="hard-learn-btn" class="liquid-btn-primary px-4 py-2 rounded-full text-xs font-extrabold">📚 Luyện nhóm từ này</button>
        </div>
      </div>
      <div class="max-h-72 overflow-y-auto rounded-2xl bg-slate-900/85 border border-white/15 divide-y divide-white/10">
        ${hardList.map(it => `
          <div class="px-4 py-2.5 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-extrabold text-sky-200 truncate fc-math-target">${escapeHtml(it.front)}</div>
              <div class="text-xs text-white/75 truncate fc-math-target">${escapeHtml(it.back)}</div>
            </div>
            <span class="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-white/75 shrink-0">${escapeHtml(getMasteryLabelText(it.mastery || 0))}</span>
          </div>
        `).join('')}
      </div>
    </div>`;
  document.getElementById('hard-back-btn')?.addEventListener('click', returnToLibrary);
  document.getElementById('hard-learn-btn')?.addEventListener('click', () => {
    if (typeof onStartLearn === 'function') onStartLearn(hardList.map(it => it.id));
  });
}

// Block Blast nạp riêng khi cần: thiếu file này cũng không làm hỏng cả Quiz
let blastModPromise = null;
function loadBlastModule() {
  if (!blastModPromise) {
    blastModPromise = import('./modes/blast.js').catch((err) => {
      blastModPromise = null;
      console.error('Không nạp được ./modes/blast.js:', err);
      const stage = document.getElementById('quiz-stage');
      if (stage) {
        stage.innerHTML = `<div class="p-6 rounded-3xl bg-slate-950/50 border border-rose-300/40 text-center space-y-3">
          <div class="text-3xl">😵</div>
          <p class="text-sm font-bold text-white text-crisp">Block Blast chưa nạp được, cậu tải lại trang giúp tớ nha.</p>
          <button type="button" onclick="location.reload()" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-sky-200 text-slate-950">↻ Tải lại trang</button>
        </div>`;
      }
      return null;
    });
  }
  return blastModPromise;
}
export function startBlastMode() {
  return loadBlastModule().then(m => { if (m) m.startBlastMode(); });
}

import {
  startRandomMiniGame,
  renderRandomMiniGame
} from './modes/random.js';

import {
  configureQuizCloudBridge,
  syncQuizDataToCloud,
  generateQuizShareLink,
  showShareResultModal
} from './share-cloud.js';
import * as shareCloud from './share-cloud.js';

export function markQuizCloudLoaded() {
  if (typeof shareCloud.markQuizCloudLoaded === 'function') shareCloud.markQuizCloudLoaded();
}
export function resetQuizCloudLoaded() {
  if (typeof shareCloud.resetQuizCloudLoaded === 'function') shareCloud.resetQuizCloudLoaded();
}

const PICKER_CHUNK = 80;
let pickerLimit = PICKER_CHUNK;
let pickerSig = '';
let isPickerUnitDropdownOpen = false;
let pickerUnitSearch = '';

export function switchQuizAccountContext(uid) {
  const cleanUid = String(uid || '').trim() || null;
  setStorageUid(cleanUid);
  if (!cleanUid) {
    resetQuizCloudLoaded();
  }
  if (currentQuizTab !== 'library' && currentQuizTab !== 'starred') {
    setCurrentQuizTab('library');
  }
  syncQuizSubTabs();
  renderQuizSection();
}

export function applyCloudQuizSnapshot(cloudData, expectedUid = null) {
  const activeUid = getStorageUid();
  if (!activeUid) return;
  if (expectedUid && String(expectedUid).trim() !== activeUid) return;

  if (!cloudData || typeof cloudData !== 'object') {
    markQuizCloudLoaded();
    syncQuizSubTabs();
    renderQuizSection();
    return;
  }

  const hasItems = Array.isArray(cloudData.items);
  const hasStarred = Array.isArray(cloudData.starred);
  const hasFolders = Array.isArray(cloudData.folders);

  if (hasItems) {
    const cleaned = cloudData.items.map(sanitizeCard);
    setQuizItems(cleaned);
    saveQuizDeck(false);
  }
  if (hasStarred) {
    setStarredIds(new Set(cloudData.starred));
    saveStarred(false);
  }
  if (hasFolders || hasItems) {
    setCustomFolders(normalizeFolders(hasFolders ? cloudData.folders : customFolders, quizItems));
    saveCustomFolders(false);
  }

  markQuizCloudLoaded();
  setFcIndex(0);
  setFcFlipped(false);
  setSelectedDetailCardId(null);
  resetInteractiveModes();
  if (currentQuizTab !== 'library' && currentQuizTab !== 'starred') {
    setCurrentQuizTab('library');
  }
  syncQuizSubTabs();
  renderQuizSection();
}

export function getQuizExportPayload() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    items: quizItems,
    starred: [...starredIds],
    folders: normalizeFolders(customFolders, quizItems)
  };
}

export function importQuizPayload(payload, { merge = true } = {}) {
  if (!payload || !Array.isArray(payload.items)) return 0;
  const incoming = payload.items.map(sanitizeCard);

  if (!merge) {
    setQuizItems(incoming);
    setStarredIds(new Set(Array.isArray(payload.starred) ? payload.starred : []));
    setCustomFolders(normalizeFolders(payload.folders || [], incoming));
  } else {
    const mapById = new Map(quizItems.map(it => [it.id, it]));
    let addedOrUpdated = 0;
    incoming.forEach(item => {
      mapById.set(item.id, item);
      addedOrUpdated += 1;
    });
    setQuizItems([...mapById.values()]);
    if (Array.isArray(payload.starred)) {
      setStarredIds(new Set([...starredIds, ...payload.starred]));
    }
    setCustomFolders(normalizeFolders([...customFolders, ...(payload.folders || [])], quizItems));
    if (addedOrUpdated === 0) return 0;
  }

  saveQuizDeck(false);
  saveStarred(false);
  saveCustomFolders(true);
  setFcIndex(0);
  setFcFlipped(false);
  setSelectedDetailCardId(null);
  resetInteractiveModes();
  renderQuizSection();
  return incoming.length;
}

function launchPlayModeDirectly(mode, chosenIds = null) {
  stopAllQuizTimers();
  closePlayMenu();
  isPickerUnitDropdownOpen = false;
  playPickerConfig.mode = null;
  playPickerConfig.errorMsg = '';
  setActiveSessionCardIds(Array.isArray(chosenIds) && chosenIds.length > 0 ? [...chosenIds] : null);
  syncQuizViewportLock(mode);

  if (mode === 'learn') startLearnMode();
  else if (mode === 'spell') startSpellMode();
  else if (mode === 'match') startMatchMode();
  else if (mode === 'game') startGameMode();
  else if (mode === 'random') startRandomMiniGame();
  else if (mode === 'blast') startBlastMode();
}

function prioritizeCards(pool) {
  const dueIds = new Set(getDueReviews('word').map(e => String(e.id).replace(/^word:/, '')));
  return [...pool].sort((a, b) => {
    const score = it => (dueIds.has(it.id) ? 100 : 0)
      + (starredIds.has(it.id) ? 20 : 0)
      + (2 - (it.mastery || 0)) * 10;
    return score(b) - score(a);
  });
}

function openPlayModePicker(mode) {
  const allUnits = getPickerUnitNames();
  isPickerUnitDropdownOpen = false;
  pickerUnitSearch = '';
  playPickerConfig.units = new Set(
    activeUnitFolder !== 'ALL' && allUnits.includes(activeUnitFolder) ? [activeUnitFolder] : allUnits
  );
  const basePool = getPickerPool();
  const minRequired = mode === 'blast' ? 4 : getMinWordsForMode(mode);
  if (basePool.length < minRequired) {
    closePlayMenu();
    playPickerConfig.mode = null;
    setActiveSessionCardIds(null);
    setCurrentQuizTab(mode);
    syncQuizSubTabs();
    renderQuizSection();
    return;
  }

  stopAllQuizTimers();
  closePlayMenu();
  setCurrentQuizTab(mode);
  setRandomGameState(null);
  playPickerConfig.mode = mode;
  // Mặc định phiên ngắn 20 từ ưu tiên đến hạn/khó, tránh bắt học cả nghìn từ.
  playPickerConfig.selectedIds = new Set(prioritizeCards(basePool).slice(0, 20).map(it => it.id));
  playPickerConfig.search = '';
  playPickerConfig.mastery = 'ALL';
  playPickerConfig.errorMsg = '';
  syncQuizSubTabs();
  renderQuizSection();
}

function unitOfCard(it) {
  return String(it.topic || 'Unit 1').trim() || 'Unit 1';
}

function getPickerUnitNames() {
  const ordered = [];
  const seen = new Set();

  normalizeFolders(customFolders, quizItems).forEach(u => {
    const clean = String(u || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      ordered.push(clean);
    }
  });

  quizItems.forEach(it => {
    const u = unitOfCard(it);
    if (!seen.has(u)) {
      seen.add(u);
      ordered.push(u);
    }
  });

  return ordered.filter(u => quizItems.some(it => unitOfCard(it) === u));
}

function getPickerPool() {
  const units = playPickerConfig.units instanceof Set ? playPickerConfig.units : new Set(getPickerUnitNames());
  if (units.size === 0) return [];
  return quizItems.filter(it => units.has(unitOfCard(it)));
}

function getPickerFilteredCards(basePool) {
  const q = String(playPickerConfig.search || '').trim().toLowerCase();
  const m = playPickerConfig.mastery || 'ALL';
  return basePool.filter(it => {
    if (m !== 'ALL' && String(it.mastery || 0) !== m) return false;
    if (!q) return true;
    const hay = `${it.front || ''} ${it.back || ''} ${it.ipa || ''} ${it.topic || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

function capturePickerScroll() {
  const unitsDropEl = document.getElementById('picker-unit-dropdown-list');
  const listEl = document.getElementById('picker-words-list');
  const stageEl = document.getElementById('quiz-stage');
  return {
    unitsDropScrollTop: unitsDropEl ? unitsDropEl.scrollTop : 0,
    listScrollTop: listEl ? listEl.scrollTop : 0,
    stageScrollTop: stageEl ? stageEl.scrollTop : 0,
    stageHeight: stageEl ? stageEl.offsetHeight : 0,
    pageScrollY: window.scrollY || window.pageYOffset || 0,
    pageScrollX: window.scrollX || window.pageXOffset || 0
  };
}

function applyPickerScroll(saved) {
  const unitsDropEl = document.getElementById('picker-unit-dropdown-list');
  if (unitsDropEl) unitsDropEl.scrollTop = saved.unitsDropScrollTop;
  const listEl = document.getElementById('picker-words-list');
  if (listEl) listEl.scrollTop = saved.listScrollTop;
  const stageEl = document.getElementById('quiz-stage');
  if (stageEl) stageEl.scrollTop = saved.stageScrollTop;

  const html = document.documentElement;
  const body = document.body;
  const prevHtml = html ? html.style.scrollBehavior : '';
  const prevBody = body ? body.style.scrollBehavior : '';
  if (html) html.style.scrollBehavior = 'auto';
  if (body) body.style.scrollBehavior = 'auto';
  window.scrollTo(saved.pageScrollX, saved.pageScrollY);
  if (html) {
    html.scrollTop = saved.pageScrollY;
    html.scrollLeft = saved.pageScrollX;
  }
  if (body) {
    body.scrollTop = saved.pageScrollY;
    body.scrollLeft = saved.pageScrollX;
  }
  if (html) html.style.scrollBehavior = prevHtml;
  if (body) body.style.scrollBehavior = prevBody;
}

function restorePickerScroll(saved) {
  if (!saved) return;
  applyPickerScroll(saved);
  requestAnimationFrame(() => {
    applyPickerScroll(saved);
    const stageEl = document.getElementById('quiz-stage');
    if (stageEl) stageEl.style.minHeight = '';
  });
}

function syncPickerSelectionSummary(basePoolLength) {
  const count = playPickerConfig.selectedIds instanceof Set ? playPickerConfig.selectedIds.size : 0;
  const badge = document.getElementById('picker-selected-badge');
  if (badge) {
    badge.textContent = `Đã chọn: ${count} / ${basePoolLength} từ`;
  }
  const startBtn = document.getElementById('picker-start-selected-btn');
  if (startBtn) {
    startBtn.textContent = `▶ Bắt đầu với ${count} từ đã chọn`;
  }
}

function formatUnitDropdownSummary(allUnitNames, selectedUnits) {
  if (!allUnitNames.length) return 'Chưa có Unit nào';
  if (selectedUnits.size === 0) return 'Chưa chọn Unit nào (bấm để xổ)';
  if (selectedUnits.size === allUnitNames.length) return `Tất cả Unit (${allUnitNames.length})`;
  const picked = allUnitNames.filter(u => selectedUnits.has(u));
  if (picked.length <= 2) return picked.join(', ');
  return `${picked[0]} + ${picked.length - 1} Unit khác`;
}

function renderPlayWordPickerView(savedScroll = null) {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  const snap = savedScroll || capturePickerScroll();
  const mode = playPickerConfig.mode;
  const modeLabel = mode === 'blast' ? 'Block Blast' : getModeLabel(mode);
  const minRequired = mode === 'blast' ? 4 : getMinWordsForMode(mode);
  const allUnitNames = getPickerUnitNames();
  if (!(playPickerConfig.units instanceof Set)) {
    playPickerConfig.units = new Set(allUnitNames);
  }
  const basePool = getPickerPool();
  const poolIdSet = new Set(basePool.map(it => it.id));
  if (!(playPickerConfig.selectedIds instanceof Set)) {
    playPickerConfig.selectedIds = new Set(basePool.map(it => it.id));
  } else {
    playPickerConfig.selectedIds = new Set(
      [...playPickerConfig.selectedIds].filter(id => poolIdSet.has(id))
    );
  }
  const visibleCards = getPickerFilteredCards(basePool);
  const selectedCount = playPickerConfig.selectedIds.size;

  if (statusEl) {
    statusEl.innerText = `${modeLabel} • Chọn từ (${selectedCount} đã chọn)`;
  }

  const allVisibleChecked = visibleCards.length > 0 && visibleCards.every(it => playPickerConfig.selectedIds.has(it.id));
  const unitQuery = String(pickerUnitSearch || '').trim().toLowerCase();
  const filteredUnits = unitQuery
    ? allUnitNames.filter(u => u.toLowerCase().includes(unitQuery))
    : allUnitNames;

  const unitDropdownItemsHtml = filteredUnits.length > 0
    ? filteredUnits.map(u => {
      const on = playPickerConfig.units.has(u);
      const n = quizItems.filter(it => unitOfCard(it) === u).length;
      return `
        <label data-picker-unit-row class="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 last:border-b-0 cursor-pointer transition ${on ? 'bg-sky-400/15 text-sky-100' : 'hover:bg-white/[0.06] text-white/80'}">
          <div class="flex items-center gap-2 min-w-0">
            <input type="checkbox" data-picker-unit-cb="${escapeHtml(u)}" ${on ? 'checked' : ''} class="w-4 h-4 rounded accent-sky-300 cursor-pointer shrink-0">
            <span class="text-xs font-bold truncate">${escapeHtml(u)}</span>
          </div>
          <span class="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-white/75 shrink-0">${n}</span>
        </label>
      `;
    }).join('')
    : `<div class="px-3 py-4 text-center text-xs text-white/60">Hongg tìm thấy Unit khớp.</div>`;

  const sig = `${[...playPickerConfig.units].join('|')}#${playPickerConfig.search}#${playPickerConfig.mastery}#${visibleCards.length}`;
  if (sig !== pickerSig) {
    pickerSig = sig;
    pickerLimit = PICKER_CHUNK;
  }
  const pickerRowHtml = (it) => {
      const checked = playPickerConfig.selectedIds.has(it.id);
      return `
        <label data-picker-row class="flex items-start justify-between gap-3 px-4 py-2.5 border-b border-white/10 last:border-b-0 cursor-pointer transition ${checked ? 'bg-sky-400/15' : 'hover:bg-white/[0.06]'}">
          <div class="flex items-start gap-3 min-w-0">
            <input type="checkbox" data-picker-card="${escapeHtml(it.id)}" ${checked ? 'checked' : ''} class="mt-1 w-4 h-4 rounded accent-sky-300 cursor-pointer shrink-0">
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-extrabold text-sky-200 truncate fc-math-target">${escapeHtml(it.front)}</div>
              <div class="text-xs text-white/75 line-clamp-1 fc-math-target">${escapeHtml(it.back)}</div>
            </div>
          </div>
          <span class="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-white/75 shrink-0">${escapeHtml(getMasteryLabelText(it.mastery || 0))}</span>
        </label>
      `;
  };
  const pickerSentinel = (shown) => shown >= visibleCards.length ? '' : `<div data-lazy-sentinel class="px-4 py-2.5 text-center text-[11px] text-white/55">Cuộn xuống để xem thêm (${shown}/${visibleCards.length})</div>`;
  const shownRows = Math.min(visibleCards.length, pickerLimit);
  const rowsHtml = visibleCards.length > 0
    ? visibleCards.slice(0, shownRows).map(pickerRowHtml).join('') + pickerSentinel(shownRows)
    : `<div class="px-4 py-6 text-center text-xs text-white/60">Hongg có từ nào khớp Unit hoặc bộ lọc hiện tại.</div>`;

  stage.innerHTML = `
    <div class="p-4 sm:p-5 rounded-3xl bg-slate-950/60 border border-sky-300/35 space-y-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-sky-200">Tùy chọn bộ từ trước khi chơi</span>
          <h4 class="text-base sm:text-lg font-extrabold text-white text-crisp">🎮 ${escapeHtml(modeLabel)} — Chọn từ muốn luyện</h4>
        </div>
        <span id="picker-selected-badge" class="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-300/20 border border-amber-200/35 text-amber-200">
          Đã chọn: ${selectedCount} / ${basePool.length} từ
        </span>
      </div>

      <div class="relative space-y-1.5 max-w-md">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-sky-200">① Chọn Unit (xổ danh sách)</span>
          <span class="text-[11px] text-white/65">Đang bật ${playPickerConfig.units.size}/${allUnitNames.length}</span>
        </div>
        <button type="button" id="picker-unit-dropdown-btn" class="w-full px-3.5 py-2.5 rounded-2xl bg-slate-900/90 border border-white/15 hover:border-sky-300/50 transition flex items-center justify-between gap-2 text-left">
          <span class="text-xs sm:text-sm font-bold text-white truncate">${escapeHtml(formatUnitDropdownSummary(allUnitNames, playPickerConfig.units))}</span>
          <span id="picker-unit-arrow" class="text-xs text-sky-200 shrink-0">${isPickerUnitDropdownOpen ? '▲ Thu gọn' : '▼ Mở list'}</span>
        </button>

        <div id="picker-unit-panel" class="${isPickerUnitDropdownOpen ? '' : 'hidden'} absolute left-0 right-0 top-full mt-1 z-30 p-2.5 rounded-2xl bg-slate-900 border border-sky-300/45 shadow-2xl space-y-2">
          <div class="flex items-center gap-1.5">
            <input
              type="text"
              id="picker-unit-search-input"
              value="${escapeHtml(pickerUnitSearch)}"
              autocomplete="off"
              placeholder="Tìm nhanh Unit..."
              class="liquid-input flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs font-semibold text-white placeholder-white/45 outline-none"
            >
            <button type="button" id="picker-units-all-btn" class="liquid-pill px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-emerald-200 text-crisp shrink-0">Tất cả</button>
            <button type="button" id="picker-units-none-btn" class="liquid-pill px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-white/75 text-crisp shrink-0">Bỏ chọn</button>
          </div>
          <div id="picker-unit-dropdown-list" class="max-h-56 overflow-y-auto rounded-xl bg-slate-950/75 border border-white/10">
            ${unitDropdownItemsHtml}
          </div>
          <button type="button" id="picker-unit-close-btn" class="w-full px-3 py-1.5 rounded-xl text-xs font-extrabold bg-sky-200 text-slate-950">Xong</button>
        </div>
      </div>

      <div class="space-y-1.5">
        <span class="block text-xs font-bold text-sky-200">② Chọn từ</span>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="text"
            id="picker-search-input"
            value="${escapeHtml(playPickerConfig.search)}"
            autocomplete="off"
            placeholder="🔍 Lọc nhanh từ hoặc nghĩa..."
            class="liquid-input flex-1 min-w-[170px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300"
          >
          <select id="picker-mastery-select" class="liquid-input px-3 py-2 rounded-2xl text-xs font-bold text-white outline-none cursor-pointer">
            <option value="ALL" class="bg-slate-900" ${playPickerConfig.mastery === 'ALL' ? 'selected' : ''}>Mọi mức độ</option>
            <option value="0" class="bg-slate-900" ${playPickerConfig.mastery === '0' ? 'selected' : ''}>★ Chưa học</option>
            <option value="1" class="bg-slate-900" ${playPickerConfig.mastery === '1' ? 'selected' : ''}>◐ Đang nhớ</option>
            <option value="2" class="bg-slate-900" ${playPickerConfig.mastery === '2' ? 'selected' : ''}>✓ Đã thuộc</option>
          </select>
          <button type="button" id="picker-toggle-visible-btn" class="liquid-pill px-3.5 py-2 rounded-2xl text-xs font-bold text-sky-200 text-crisp">
            ${allVisibleChecked ? '☐ Bỏ chọn list này' : `☑ Chọn list này (${visibleCards.length})`}
          </button>
          <button type="button" data-picker-quick="10" class="liquid-pill px-3.5 py-2 rounded-2xl text-xs font-bold text-amber-200 text-crisp">⚡ Phiên 10 từ</button>
          <button type="button" data-picker-quick="20" class="liquid-pill px-3.5 py-2 rounded-2xl text-xs font-bold text-amber-200 text-crisp">⚡ Phiên 20 từ</button>
          <button type="button" id="picker-select-all-pool-btn" class="liquid-pill px-3.5 py-2 rounded-2xl text-xs font-bold text-emerald-200 text-crisp">
            ✦ Chọn tất cả (${basePool.length})
          </button>
        </div>
      </div>

      <div id="picker-words-list" class="max-h-64 overflow-y-auto rounded-2xl bg-slate-900/90 border border-white/15">
        ${rowsHtml}
      </div>

      ${playPickerConfig.errorMsg ? `
        <div class="px-3.5 py-2 rounded-2xl bg-rose-500/20 border border-rose-300/45 text-xs font-bold text-rose-200">
          ${escapeHtml(playPickerConfig.errorMsg)}
        </div>
      ` : ''}

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" id="picker-back-lib-btn" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-white/80 text-crisp">
          ← Quay lại
        </button>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="picker-play-all-btn" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-sky-200 text-crisp">
            Chơi toàn bộ (${basePool.length} từ)
          </button>
          <button type="button" id="picker-start-selected-btn" class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-sky-300 to-emerald-200 text-slate-950 hover:opacity-95 transition shadow-sm">
            ▶ Bắt đầu với ${selectedCount} từ đã chọn
          </button>
        </div>
      </div>
    </div>
  `;

  restorePickerScroll(snap);

  const setUnitPanelOpen = (open) => {
    isPickerUnitDropdownOpen = open;
    document.getElementById('picker-unit-panel')?.classList.toggle('hidden', !open);
    const arrow = document.getElementById('picker-unit-arrow');
    if (arrow) arrow.textContent = open ? '▲ Thu gọn' : '▼ Mở list';
  };
  const unitDropBtn = document.getElementById('picker-unit-dropdown-btn');
  if (unitDropBtn) {
    unitDropBtn.onclick = (e) => {
      e.stopPropagation();
      setUnitPanelOpen(!isPickerUnitDropdownOpen);
    };
  }
  document.getElementById('picker-unit-close-btn')?.addEventListener('click', () => setUnitPanelOpen(false));
  stage.onclick = (e) => {
    if (!isPickerUnitDropdownOpen) return;
    if (e.target.closest('#picker-unit-panel') || e.target.closest('#picker-unit-dropdown-btn')) return;
    setUnitPanelOpen(false);
  };

  const unitSearchInp = document.getElementById('picker-unit-search-input');
  if (unitSearchInp) {
    unitSearchInp.oninput = () => {
      const s = capturePickerScroll();
      pickerUnitSearch = unitSearchInp.value;
      renderPlayWordPickerView(s);
      const nextUnitInp = document.getElementById('picker-unit-search-input');
      if (nextUnitInp) {
        nextUnitInp.focus();
        nextUnitInp.setSelectionRange(nextUnitInp.value.length, nextUnitInp.value.length);
      }
    };
  }

  const searchInp = document.getElementById('picker-search-input');
  if (searchInp) {
    searchInp.oninput = () => {
      const s = capturePickerScroll();
      playPickerConfig.search = searchInp.value;
      renderPlayWordPickerView(s);
      const nextInp = document.getElementById('picker-search-input');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
      }
    };
  }

  const masterySel = document.getElementById('picker-mastery-select');
  if (masterySel) {
    masterySel.onchange = () => {
      const s = capturePickerScroll();
      playPickerConfig.mastery = masterySel.value;
      renderPlayWordPickerView(s);
    };
  }

  const bindPickerRows = () => {
    document.querySelectorAll('[data-picker-card]').forEach(cb => {
      cb.onchange = (e) => {
        e.stopPropagation();
        const id = cb.dataset.pickerCard;
        if (!id) return;
        if (cb.checked) playPickerConfig.selectedIds.add(id);
        else playPickerConfig.selectedIds.delete(id);
        playPickerConfig.errorMsg = '';

        const row = cb.closest('[data-picker-row]');
        if (row) {
          row.classList.toggle('bg-sky-400/15', cb.checked);
          row.classList.toggle('hover:bg-white/[0.06]', !cb.checked);
        }
        syncPickerSelectionSummary(basePool.length);
        if (statusEl) {
          statusEl.innerText = `${modeLabel} • Chọn từ (${playPickerConfig.selectedIds.size} đã chọn)`;
        }
      };
    });

  };
  bindPickerRows();

  const wordsListEl = document.getElementById('picker-words-list');
  if (wordsListEl) {
    wordsListEl.onscroll = () => {
      if (wordsListEl.scrollTop + wordsListEl.clientHeight < wordsListEl.scrollHeight - 160) return;
      if (pickerLimit >= visibleCards.length) return;
      const from = pickerLimit;
      pickerLimit = Math.min(visibleCards.length, pickerLimit + PICKER_CHUNK);
      wordsListEl.querySelector('[data-lazy-sentinel]')?.remove();
      wordsListEl.insertAdjacentHTML('beforeend', visibleCards.slice(from, pickerLimit).map(pickerRowHtml).join('') + pickerSentinel(pickerLimit));
      bindPickerRows();
    };
  }

  const applyUnitSet = (nextUnits) => {
    const s = capturePickerScroll();
    playPickerConfig.units = nextUnits;
    const nextPool = getPickerPool();
    playPickerConfig.selectedIds = new Set(nextPool.map(it => it.id));
    playPickerConfig.errorMsg = '';
    renderPlayWordPickerView(s);
  };

  document.querySelectorAll('[data-picker-unit-cb]').forEach(cb => {
    cb.onchange = (e) => {
      e.stopPropagation();
      const u = cb.dataset.pickerUnitCb;
      if (!u) return;
      const nextSet = new Set(playPickerConfig.units);
      if (cb.checked) nextSet.add(u);
      else nextSet.delete(u);
      applyUnitSet(nextSet);
    };
  });

  document.getElementById('picker-units-all-btn')?.addEventListener('click', () => {
    applyUnitSet(new Set(allUnitNames));
  });
  document.getElementById('picker-units-none-btn')?.addEventListener('click', () => {
    applyUnitSet(new Set());
  });

  document.getElementById('picker-toggle-visible-btn').onclick = () => {
    const s = capturePickerScroll();
    if (allVisibleChecked) {
      visibleCards.forEach(it => playPickerConfig.selectedIds.delete(it.id));
    } else {
      visibleCards.forEach(it => playPickerConfig.selectedIds.add(it.id));
    }
    playPickerConfig.errorMsg = '';
    renderPlayWordPickerView(s);
  };

  document.querySelectorAll('[data-picker-quick]').forEach(btn => {
    btn.onclick = () => {
      const n = parseInt(btn.dataset.pickerQuick, 10) || 20;
      const s = capturePickerScroll();
      playPickerConfig.selectedIds = new Set(prioritizeCards(basePool).slice(0, n).map(it => it.id));
      playPickerConfig.errorMsg = '';
      renderPlayWordPickerView(s);
    };
  });

  document.getElementById('picker-select-all-pool-btn').onclick = () => {
    const s = capturePickerScroll();
    playPickerConfig.selectedIds = new Set(basePool.map(it => it.id));
    playPickerConfig.errorMsg = '';
    renderPlayWordPickerView(s);
  };

  document.getElementById('picker-back-lib-btn').onclick = returnToLibrary;
  document.getElementById('picker-play-all-btn').onclick = () => {
    if (basePool.length < minRequired) {
      const s = capturePickerScroll();
      playPickerConfig.errorMsg = `Chế độ ${modeLabel} cần ít nhất ${minRequired} từ, hãy chọn thêm Unit nha cậu!`;
      renderPlayWordPickerView(s);
      return;
    }
    launchPlayModeDirectly(mode, basePool.map(it => it.id));
  };
  document.getElementById('picker-start-selected-btn').onclick = () => {
    const ids = [...playPickerConfig.selectedIds].filter(id => basePool.some(it => it.id === id));
    if (ids.length < minRequired) {
      const s = capturePickerScroll();
      playPickerConfig.errorMsg = `Chế độ ${modeLabel} cần chọn ít nhất ${minRequired} từ nha cậu!`;
      renderPlayWordPickerView(s);
      return;
    }
    launchPlayModeDirectly(mode, ids);
  };
}

export function openAnatomyDeck(topic, action = 'study', cardId = '') {
  const cleanTopic = String(topic || '').trim();
  playPickerConfig.mode = null;
  if (cleanTopic && cleanTopic !== '__ANATOMY_ALL__' && !customFolders.includes(cleanTopic)) {
    customFolders.push(cleanTopic);
    saveCustomFolders(false);
  }
  if (action === 'add') {
    setActiveUnitFolder(cleanTopic || 'ALL');
    openCreateEditor();
    return;
  }
  if (action === 'edit') {
    const card = quizItems.find(it => it.id === cardId) || quizItems.find(it => it.topic === cleanTopic);
    if (card) { setActiveUnitFolder(card.topic); openEditEditor(card); return; }
    setActiveUnitFolder(cleanTopic || 'ALL');
    openCreateEditor();
    return;
  }
  if (cleanTopic === '__ANATOMY_ALL__') {
    setActiveUnitFolder('ALL');
    startFlashcardMode(cardId || null, '__ANATOMY_ALL__');
    return;
  }
  setActiveUnitFolder(cleanTopic || 'ALL');
  startFlashcardMode(cardId || null, cleanTopic || 'ALL');
}

export function renderQuizSection() {
  syncQuizViewportLock(currentQuizTab);
  if (playPickerConfig.mode) {
    renderPlayWordPickerView();
    return;
  }

  if (currentQuizTab === 'library') renderLibraryView(false);
  else if (currentQuizTab === 'starred') renderLibraryView(true);
  else if (currentQuizTab === 'flashcard') renderFlashcardMode();
  else if (currentQuizTab === 'learn') renderLearnMode();
  else if (currentQuizTab === 'spell') renderSpellMode();
  else if (currentQuizTab === 'match') renderMatchMode();
  else if (currentQuizTab === 'game') renderGameMode();
  else if (currentQuizTab === 'random') renderRandomMiniGame();
  else if (currentQuizTab === 'blast') {
    loadBlastModule().then(m => {
      if (!m) {
        const stage = document.getElementById('quiz-stage');
        if (stage) stage.innerHTML = '<div class="p-6 text-center text-sm font-bold text-amber-200">Chưa tìm thấy file js/quiz/modes/blast.js. Hãy chép file này vào đúng thư mục rồi tải lại trang.</div>';
        return;
      }
      if (currentQuizTab === 'blast') m.renderBlastMode();
    });
  }
  else if (currentQuizTab === 'hard') renderHardWordsView(ids => launchPlayModeDirectly('learn', ids));
  else renderLibraryView(false);
}

export function syncQuizSubTabs() {
  const activeClass = 'px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950 shadow-sm transition cursor-pointer';
  const inactiveClass = 'liquid-pill px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-white/80 text-crisp transition cursor-pointer';
  const playModes = ['learn', 'spell', 'match', 'game', 'random', 'blast'];
  const hasPlayMenu = Boolean(document.getElementById('quiz-play-menu'));

  document.querySelectorAll('[data-quiz-tab]').forEach(btn => {
    btn.classList.remove('hidden');
    btn.style.pointerEvents = 'auto';
    const tab = btn.dataset.quizTab;
    const isMatch = (tab === 'game' && hasPlayMenu)
      ? playModes.includes(currentQuizTab)
      : tab === currentQuizTab;
    btn.className = `quiz-subtab ${isMatch ? activeClass : inactiveClass}`;
  });
}

function closePlayMenu() {
  setIsPlayMenuOpen(false);
  const menu = document.getElementById('quiz-play-menu');
  if (menu) menu.classList.add('hidden');
}

function togglePlayMenu(e) {
  e.preventDefault();
  e.stopPropagation();
  const menu = document.getElementById('quiz-play-menu');
  if (!menu) {
    openPlayModePicker('game');
    return;
  }
  const willOpen = menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !willOpen);
  setIsPlayMenuOpen(willOpen);
}

export function switchQuizSubTab(tabName) {
  if (!tabName) return;
  if (tabName === 'learn' || tabName === 'spell' || tabName === 'match' || tabName === 'game' || tabName === 'random' || tabName === 'blast') {
    openPlayModePicker(tabName);
    return;
  }
  stopAllQuizTimers();
  closePlayMenu();
  playPickerConfig.mode = null;
  playPickerConfig.errorMsg = '';
  setActiveSessionCardIds(null);
  setRandomGameState(null);
  setCurrentQuizTab(tabName);
  resetInteractiveModes();
  syncQuizSubTabs();
  renderQuizSection();
}

function handleSubTabClick(e) {
  const btn = e.target.closest('[data-quiz-tab]');
  if (!btn) return;
  const tab = btn.dataset.quizTab;
  if (!tab) return;
  e.preventDefault();
  e.stopPropagation();
  if (tab === 'game' && document.getElementById('quiz-play-menu')) {
    togglePlayMenu(e);
  } else {
    switchQuizSubTab(tab);
  }
}

function handlePlayMenuClick(e) {
  const playMap = {
    'play-mode-learn': 'learn',
    'play-mode-spell': 'spell',
    'play-mode-match': 'match',
    'play-mode-game': 'game',
    'play-mode-random': 'random'
  };
  const item = e.target.closest('[id^="play-mode-"]');
  if (item && playMap[item.id]) {
    e.preventDefault();
    e.stopPropagation();
    openPlayModePicker(playMap[item.id]);
    return;
  }

  const menu = document.getElementById('quiz-play-menu');
  const gameBtn = document.querySelector('[data-quiz-tab="game"]');
  if (menu && !menu.classList.contains('hidden')) {
    if (!menu.contains(e.target) && (!gameBtn || !gameBtn.contains(e.target))) {
      closePlayMenu();
    }
  }
}

let listenersBound = false;

export function initQuizSection() {
  registerQuizRenderer(renderQuizSection);
  registerQuizSubTabSyncer(syncQuizSubTabs);
  registerCloudSyncTrigger(syncQuizDataToCloud);
  registerLibraryHooks({
    startFlashcard: startFlashcardMode,
    generateShareLink: generateQuizShareLink,
    showShareModal: showShareResultModal
  });

  if (!listenersBound) {
    listenersBound = true;
    document.addEventListener('click', handleSubTabClick);
    document.addEventListener('click', handlePlayMenuClick);

    document.addEventListener('keydown', (e) => {
      const quizSec = document.getElementById('quiz-stage');
      if (!quizSec || quizSec.offsetParent === null) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (currentQuizTab === 'flashcard') {
        if (e.code === 'Space') {
          e.preventDefault();
          document.getElementById('fc-card-stage')?.click();
        } else if (e.key === 'ArrowRight') {
          document.getElementById('fc-next-btn')?.click();
        } else if (e.key === 'ArrowLeft') {
          document.getElementById('fc-prev-btn')?.click();
        } else if (e.key.toLowerCase() === 's') {
          document.querySelector('.fc-speak-btn')?.click();
        }
      }
    });
  }

  syncQuizSubTabs();
  renderQuizSection();
}

export {
  DECK_STORAGE_KEY,
  STAR_STORAGE_KEY,
  FOLDER_STORAGE_KEY,
  quizItems,
  starredIds,
  customFolders,
  readJsonStorage,
  saveQuizDeck,
  saveStarred,
  saveCustomFolders,
  configureQuizCloudBridge,
  startFlashcardMode,
  startLearnMode,
  startSpellMode,
  startMatchMode,
  startGameMode,
  startRandomMiniGame,
  syncFoldersFromExams,
  stopAllQuizTimers
};