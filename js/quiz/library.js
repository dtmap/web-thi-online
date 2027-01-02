import {
  activeUnitFolder,
  splitIpa,
  setActiveUnitFolder,
  isAllCreateExpanded,
  setIsAllCreateExpanded,
  expandedDeleteUnit,
  setExpandedDeleteUnit,
  masteryFilter,
  setMasteryFilter,
  sortOrder,
  setSortOrder,
  librarySearchQuery,
  setLibrarySearchQuery,
  isMainWordDropdownOpen,
  setIsMainWordDropdownOpen,
  isCreateFolderModalOpen,
  setIsCreateFolderModalOpen,
  isEditZoneOpen,
  setIsEditZoneOpen,
  isMultiSelectMode,
  setIsMultiSelectMode,
  selectedCardIds,
  editorMode,
  setEditorMode,
  editingCardId,
  setEditingCardId,
  selectedDetailCardId,
  setSelectedDetailCardId,
  draftImageData,
  setDraftImageData,
  setLastEditDropdownScrollTop,
  editSearchQuery,
  setEditSearchQuery,
  editUnitFilter,
  setEditUnitFilter,
  editSortOrder,
  setEditSortOrder,
  isEditWordDropdownOpen,
  setIsEditWordDropdownOpen,
  isEditUnitDropdownOpen,
  setIsEditUnitDropdownOpen,
  quizItems,
  setQuizItems,
  starredIds,
  customFolders,
  setCustomFolders,
  currentQuizTab,
  setCurrentQuizTab,
  fcSpeechRate,
  setFcIndex,
  setFcFlipped,
  captureLibraryScroll,
  captureEditDropdownScroll,
  restoreEditDropdownScroll,
  restoreLibraryScroll,
  nextCardId,
  normalizeFolders,
  getDailyStreak,
  saveQuizDeck,
  showLibraryToast,
  saveStarred,
  saveCustomFolders,
  stopAllQuizTimers,
  resetInteractiveModes,
  getAllUnits,
  speakText,
  renderMathIfReady,
  escapeHtml,
  getFilteredSourceList,
  getSearchedLibraryList,
  getMasteryLabelText,
  triggerQuizRender,
  triggerSubTabSync
} from './state.js';
import { showReceiveAndBackupModal } from './share-cloud.js';
import { openQuizImportModal } from '../quiz-import/index.js';
import { showGlassModal } from '../../ui.js';

let isUnitExplorerOpen = false;
let unitExplorerQuery = '';
let isMoreToolsOpen = false;

const unitOfItem = it => String(it.topic || 'Unit 1').trim() || 'Unit 1';

export function renameUnitFolder(oldName, rawNew) {
  const from = String(oldName || '').trim();
  const to = String(rawNew || '').trim();
  if (!from || !to || to === 'ALL' || from === to) return false;
  const order = normalizeFolders(customFolders, quizItems);
  if (order.includes(to)) {
    showGlassModal({ title: "Trùng tên nhóm", message: `Đã có nhóm tên <strong>"${to}"</strong> rồi nha cậu!`, icon: "⚠️" });
    return false;
  }
  quizItems.forEach(it => { if (unitOfItem(it) === from) it.topic = to; });
  setCustomFolders(order.map(f => (f === from ? to : f)));
  if (activeUnitFolder === from) setActiveUnitFolder(to);
  saveQuizDeck(false);
  saveCustomFolders(true);
  triggerQuizRender();
  return true;
}

export function moveUnitFolder(name, dir) {
  const order = normalizeFolders(customFolders, quizItems);
  const i = order.indexOf(name);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  setCustomFolders(order);
  saveCustomFolders(true);
  triggerQuizRender();
}

let flashcardStarter = () => {};
let shareLinkGenerator = async () => null;
let shareModalShower = () => {};

export function registerLibraryHooks({ startFlashcard, generateShareLink, showShareModal }) {
  if (typeof startFlashcard === 'function') flashcardStarter = startFlashcard;
  if (typeof generateShareLink === 'function') shareLinkGenerator = generateShareLink;
  if (typeof showShareModal === 'function') shareModalShower = showShareModal;
}

export function createUnitFolder(rawName) {
  const folderName = String(rawName || '').trim();
  if (!folderName || folderName === 'ALL') return false;
  if (!customFolders.includes(folderName)) {
    customFolders.push(folderName);
    saveCustomFolders();
  }
  setIsCreateFolderModalOpen(false);
  setIsAllCreateExpanded(false);
  setExpandedDeleteUnit(null);
  setActiveUnitFolder(folderName);
  setFcIndex(0);
  setFcFlipped(false);
  setSelectedDetailCardId(null);
  selectedCardIds.clear();
  setIsEditZoneOpen(true);
  setEditorMode('create');
  setEditingCardId(null);
  setDraftImageData('');
  resetInteractiveModes();
  triggerQuizRender();
  return true;
}

export function deleteUnitFolderAndCards(folderName) {
  const target = String(folderName || '').trim();
  if (!target || target === 'ALL') return;

  const removedIds = new Set(
    quizItems
      .filter(it => (String(it.topic || 'Unit 1').trim() || 'Unit 1') === target)
      .map(it => it.id)
  );

  setQuizItems(quizItems.filter(it => !removedIds.has(it.id)));
  setCustomFolders(customFolders.filter(f => f !== target));

  let starChanged = false;
  removedIds.forEach(id => {
    if (starredIds.delete(id)) starChanged = true;
    selectedCardIds.delete(id);
  });

  if (selectedDetailCardId && removedIds.has(selectedDetailCardId)) {
    setSelectedDetailCardId(null);
  }
  if (editingCardId && removedIds.has(editingCardId)) {
    setEditorMode(null);
    setEditingCardId(null);
    setDraftImageData('');
  }

  setActiveUnitFolder('ALL');
  setExpandedDeleteUnit(null);
  setIsAllCreateExpanded(false);
  setFcIndex(0);
  setFcFlipped(false);

  if (starChanged) saveStarred(false);
  saveCustomFolders(false);
  saveQuizDeck(true);
  resetInteractiveModes();
  triggerQuizRender();
}

export function deleteSelectedCards(idsSet) {
  if (!idsSet || idsSet.size === 0) return 0;
  const targetIds = new Set(idsSet);
  const beforeLen = quizItems.length;

  setQuizItems(quizItems.filter(it => !targetIds.has(it.id)));
  const deletedCount = beforeLen - quizItems.length;

  let starChanged = false;
  targetIds.forEach(id => {
    if (starredIds.delete(id)) starChanged = true;
  });

  if (selectedDetailCardId && targetIds.has(selectedDetailCardId)) {
    setSelectedDetailCardId(null);
  }
  if (editingCardId && targetIds.has(editingCardId)) {
    setEditorMode(null);
    setEditingCardId(null);
    setDraftImageData('');
  }

  selectedCardIds.clear();
  setIsMultiSelectMode(false);

  if (deletedCount > 0) {
    if (starChanged) saveStarred(false);
    saveQuizDeck(true);
    resetInteractiveModes();
    triggerQuizRender();
  }
  return deletedCount;
}

function updateStarButtonsInPlace(id, isStarred) {
  document.querySelectorAll('[data-row-star]').forEach(btn => {
    if (btn.dataset.rowStar !== id) return;
    btn.textContent = isStarred ? '★' : '☆';
    btn.className = `w-8 h-8 rounded-full flex items-center justify-center text-base leading-none transition shrink-0 ${isStarred ? 'text-amber-300 bg-amber-300/15' : 'text-white/60 hover:text-amber-200'}`;
  });
}

export function toggleStarItem(id) {
  if (!id) return;
  const nowStarred = !starredIds.has(id);
  if (nowStarred) starredIds.add(id);
  else starredIds.delete(id);
  saveStarred();

  if (currentQuizTab === 'library' && !selectedDetailCardId) {
    updateStarButtonsInPlace(id, nowStarred);
    return;
  }
  if (currentQuizTab === 'flashcard') {
    document.querySelectorAll('.fc-star-btn').forEach(btn => {
      btn.textContent = nowStarred ? '★' : '☆';
      btn.classList.toggle('is-starred', nowStarred);
      btn.setAttribute('aria-pressed', String(nowStarred));
    });
    return;
  }
  triggerQuizRender();
}

export function openCreateEditor() {
  captureLibraryScroll();
  stopAllQuizTimers();
  setCurrentQuizTab('library');
  setIsMultiSelectMode(false);
  selectedCardIds.clear();
  setIsEditZoneOpen(true);
  setEditorMode('create');
  setEditingCardId(null);
  setDraftImageData('');
  setIsEditWordDropdownOpen(false);
  setIsEditUnitDropdownOpen(false);
  triggerSubTabSync();
  triggerQuizRender();
  restoreLibraryScroll(true);
}

export function openEditEditor(card = null) {
  captureLibraryScroll();
  stopAllQuizTimers();
  setCurrentQuizTab('library');
  setIsMultiSelectMode(false);
  selectedCardIds.clear();
  setIsEditZoneOpen(true);
  setEditorMode('edit');
  setIsEditWordDropdownOpen(false);
  setIsEditUnitDropdownOpen(false);

  const fallbackCard = card
    || (selectedDetailCardId ? quizItems.find(it => it.id === selectedDetailCardId) : null)
    || (activeUnitFolder !== 'ALL'
      ? quizItems.find(it => (String(it.topic || 'Unit 1').trim() || 'Unit 1') === activeUnitFolder)
      : quizItems[0])
    || null;

  if (fallbackCard) {
    setEditingCardId(fallbackCard.id);
    setDraftImageData(fallbackCard.imageUrl || '');
  } else {
    setEditingCardId(null);
    setDraftImageData('');
    setIsEditWordDropdownOpen(true);
  }

  setEditUnitFilter(activeUnitFolder !== 'ALL' ? activeUnitFolder : 'ALL');
  setEditSearchQuery('');
  triggerSubTabSync();
  triggerQuizRender();
  restoreLibraryScroll(true);
}

export function closeEditorForm() {
  setIsEditZoneOpen(false);
  setEditorMode(null);
  setEditingCardId(null);
  setDraftImageData('');
  setIsEditWordDropdownOpen(false);
  setIsEditUnitDropdownOpen(false);
  triggerQuizRender();
}

// Kiểm tra ảnh mới trước khi ghi. Kích thước JSON chỉ là ước lượng cho Firestore.
const MAX_DECK_BYTES = 1024 * 1024;
export function saveEditorCard(front, back, explanation, topic, imageUrlInput, ipaInput = '') {
  const f = String(front || '').trim();
  const b = String(back || '').trim();
  const finalUnit = String(topic || (activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Unit 1')).trim() || 'Unit 1';
  const finalImg = String(imageUrlInput || draftImageData || '').trim();
  if (!f || !b) return false;

  const editing = editorMode === 'edit' && editingCardId;
  const idx = editing ? quizItems.findIndex(it => it.id === editingCardId) : -1;
  if (editing && idx < 0) {
    showLibraryToast('Không tìm thấy thẻ cần sửa. Hãy kiểm tra lại bộ thẻ.');
    return false;
  }
  const old = quizItems[idx];
  const anatomy = finalUnit.startsWith('Giải phẫu · ');
  const card = {
    ...(old || { id: nextCardId(), mastery: 0, sourceLabel: anatomy ? 'Flashcard Giải phẫu' : 'Được thêm thủ công' }),
    front: f, back: b, ipa: String(ipaInput ?? '').trim(),
    explanation: String(explanation || '').trim(), topic: finalUnit, imageUrl: finalImg,
    deckKind: anatomy ? 'anatomy' : (old?.deckKind || ''),
    anatomyRegion: anatomy ? finalUnit.slice('Giải phẫu · '.length) : (old?.anatomyRegion || '')
  };
  const previous = quizItems;
  const next = [...previous];
  next[old ? idx : next.length] = card;
  if (finalImg.startsWith('data:') && finalImg.length > (old?.imageUrl?.length || 0)) {
    const payload = { items: next, folders: normalizeFolders(customFolders, next), starred: [...starredIds] };
    if (new TextEncoder().encode(JSON.stringify(payload)).length >= MAX_DECK_BYTES) {
      showLibraryToast('Ảnh làm bộ thẻ vượt dung lượng đồng bộ. Hãy dùng ảnh nhỏ hơn hoặc dán liên kết ảnh.', 7000);
      return false;
    }
  }

  setQuizItems(next);
  if (!saveQuizDeck(false)) {
    setQuizItems(previous);
    return false;
  }
  // Chỉ cập nhật thư mục và xếp lịch đồng bộ sau khi ghi được bộ thẻ.
  saveCustomFolders(true);
  setActiveUnitFolder(finalUnit);
  setSelectedDetailCardId(null);
  if (old) {
    setEditUnitFilter(finalUnit);
    setDraftImageData(finalImg);
    resetInteractiveModes();
    return true;
  }
  setDraftImageData('');
  resetInteractiveModes();
  return true;
}

function looksLikeIpa(val) {
  const s = String(val || '').trim();
  if (!s) return false;
  if (/^\/.*\/$/.test(s) || /^\[.*\]$/.test(s)) return true;
  return /[ˈˌːəæɑɔɛɜɪʊθðʃʒŋɡɹɾ]/.test(s);
}

function normalizeIpa(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^\/.*\/$/.test(s) || /^\[.*\]$/.test(s)) return s;
  return `/${s}/`;
}

function parseBulkLine(line) {
  const parts = String(line || '').split('|').map(p => p.trim());
  const front = parts[0] || '';
  const back = parts[1] || '';
  if (!front || !back) return null;

  const isUrl = v => /^(https?:|data:image)/i.test(v || '');
  let imageUrl = '';
  if (parts.length > 2 && isUrl(parts[parts.length - 1])) imageUrl = parts.pop();

  let ipa = '';
  let explanation = '';
  if (parts.length >= 4) {
    ipa = normalizeIpa(parts[2]);
    explanation = parts[3];
  } else if (parts.length === 3) {
    if (looksLikeIpa(parts[2])) ipa = normalizeIpa(parts[2]);
    else explanation = parts[2];
  }
  if (ipa) {
    const sp = splitIpa(ipa);
    ipa = sp.ipa;
    if (!explanation) explanation = sp.rest;
  }
  return { front, back, ipa, explanation, imageUrl };
}

export function bulkImportQuizCards(rawText) {
  const defaultUnit = activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Unit 1';
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let added = 0;
  let folderChanged = false;
  let lastUnit = defaultUnit;

  const existingKeys = new Set(quizItems.map(it =>
    [it.front, it.back, it.topic].map(v => String(v || '').trim().toLowerCase()).join('||')));
  lines.forEach(line => {
    const c = parseBulkLine(line);
    if (!c) return;
    const dupKey = [c.front, c.back, defaultUnit].map(v => String(v || '').trim().toLowerCase()).join('||');
    if (existingKeys.has(dupKey)) return; // gộp từ trùng, không nhân bản
    existingKeys.add(dupKey);
    const uName = defaultUnit;
    if (!customFolders.includes(uName)) {
      customFolders.push(uName);
      folderChanged = true;
    }
    quizItems.push({
      id: nextCardId(),
      front: c.front,
      back: c.back,
      ipa: c.ipa,
      explanation: c.explanation,
      sourceLabel: 'Được thêm thủ công',
      topic: uName,
      imageUrl: c.imageUrl,
      mastery: 0
    });
    lastUnit = uName;
    added++;
  });

  if (added > 0) {
    if (folderChanged) saveCustomFolders(false);
    saveQuizDeck();
    setActiveUnitFolder(lastUnit);
    setSelectedDetailCardId(null);
    setDraftImageData('');
    resetInteractiveModes();
  }
  return added;
}

export function deleteQuizCard(id) {
  if (!id) return;
  setQuizItems(quizItems.filter(it => it.id !== id));
  const hadStar = starredIds.delete(id);
  selectedCardIds.delete(id);
  if (selectedDetailCardId === id) setSelectedDetailCardId(null);
  if (editingCardId === id) {
    setEditingCardId(null);
    setDraftImageData('');
  }
  if (hadStar) saveStarred(false);
  saveQuizDeck();
  resetInteractiveModes();
  triggerQuizRender();
}

function renderMainDropdownRows(items) {
  if (!items || items.length === 0) {
    return `<div class="px-4 py-3.5 text-center text-xs sm:text-sm text-white/60">Không tìm thấy từ nào khớp.</div>`;
  }
  const headingLabel = activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Tất cả từ';
  const headingHtml = `
    <div class="px-4 py-2.5 bg-amber-300/15 border-b border-white/10 text-xs sm:text-sm font-extrabold text-amber-200 tracking-wide flex items-center justify-between">
      <span>${escapeHtml(headingLabel)}</span>
      <span class="text-xs font-bold text-white/65">${items.length} từ</span>
    </div>
  `;
  const RENDER_LIMIT = 120;
  const shownItems = items.slice(0, RENDER_LIMIT);
  const rowsHtml = shownItems.map(it => {
    const isStarred = starredIds.has(it.id);
    const isChecked = selectedCardIds.has(it.id);
    const isSelectedDetail = !isMultiSelectMode && selectedDetailCardId === it.id;
    return `
      <div data-main-pick-card="${escapeHtml(it.id)}" class="px-4 py-3 border-b border-white/10 last:border-b-0 transition flex items-center justify-between gap-3 cursor-pointer ${isSelectedDetail ? 'bg-sky-400/20' : 'hover:bg-white/10'}">
        <div class="flex items-center gap-3 min-w-0">
          ${isMultiSelectMode ? `
            <input type="checkbox" data-select-card="${escapeHtml(it.id)}" ${isChecked ? 'checked' : ''} class="fc-card-checkbox w-4 h-4 rounded accent-rose-400 cursor-pointer shrink-0">
          ` : ''}
          <span class="text-sm sm:text-base font-bold text-sky-200 truncate fc-math-target">${escapeHtml(it.front)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-row-edit="${escapeHtml(it.id)}" title="Sửa từ này" aria-label="Sửa từ" class="w-8 h-8 rounded-full flex items-center justify-center text-xs leading-none text-sky-200/80 hover:text-amber-200 hover:bg-white/10 transition">
            ✏️
          </button>
          <button type="button" data-row-star="${escapeHtml(it.id)}" aria-label="Gắn sao" class="w-8 h-8 rounded-full flex items-center justify-center text-base leading-none transition ${isStarred ? 'text-amber-300 bg-amber-300/15' : 'text-white/60 hover:text-amber-200'}">
            ${isStarred ? '★' : '☆'}
          </button>
        </div>
      </div>
    `;
  }).join('');
  const moreHtml = items.length > RENDER_LIMIT
    ? `<div class="px-4 py-3 text-center text-xs text-white/70">Đang hiện ${RENDER_LIMIT}/${items.length} từ cho nhẹ máy — gõ tìm kiếm để lọc tiếp nha.</div>`
    : '';
  return headingHtml + rowsHtml + moreHtml;
}

function renderCreateFolderModal() {
  if (!isCreateFolderModalOpen) return '';
  return `
    <div id="fc-folder-modal-backdrop" class="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
      <div id="fc-folder-modal-card" class="w-full max-w-md rounded-3xl bg-slate-900 border border-white/25 shadow-2xl p-6 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-3">
            <span class="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-300/25 to-sky-300/20 border border-emerald-200/40 flex items-center justify-center text-lg">📁</span>
            <div>
              <h4 class="text-base font-extrabold text-white text-crisp">Tạo nhóm / unit mới</h4>
              <p class="text-xs text-white/60">VD: HỆ XƯƠNG hoặc UNIT 20 DIABETES</p>
            </div>
          </div>
          <button type="button" id="fc-close-folder-modal" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold flex items-center justify-center transition">✕</button>
        </div>

        <form id="fc-folder-modal-form" class="space-y-3.5">
          <input
            type="text"
            id="fc-new-folder-input"
            autocomplete="off"
            placeholder="Nhập tên nhóm hoặc unit..."
            class="liquid-input w-full px-4 py-3 rounded-2xl text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300"
          >
          <div class="flex items-center justify-end gap-2.5 pt-1">
            <button type="button" id="fc-cancel-folder-modal" class="liquid-pill px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white/80">
              Huỷ
            </button>
            <button type="submit" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-emerald-300 to-teal-200 text-slate-950 hover:opacity-95 transition shadow-sm">
              + Tạo nhóm
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderLibraryView(onlyStarred = false) {
  captureLibraryScroll();
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  const baseList = getFilteredSourceList(onlyStarred);
  const list = getSearchedLibraryList(baseList);
  const streak = getDailyStreak();
  const mastered = baseList.filter(it => (it.mastery || 0) === 2).length;
  const masteryPct = baseList.length > 0 ? Math.round((mastered / baseList.length) * 100) : 0;
  const counts = getAllUnits();
  const units = Object.keys(counts);
  if (activeUnitFolder !== 'ALL' && !Object.prototype.hasOwnProperty.call(counts, activeUnitFolder)) {
    setActiveUnitFolder('ALL');
    setExpandedDeleteUnit(null);
  }

  const validIds = new Set(quizItems.map(it => it.id));
  [...selectedCardIds].forEach(id => {
    if (!validIds.has(id)) selectedCardIds.delete(id);
  });

  if (statusEl) {
    statusEl.innerText = onlyStarred
      ? `Từ gắn sao (${list.length})`
      : `Từ của tuii • ${activeUnitFolder === 'ALL' ? 'Tất cả' : activeUnitFolder}`;
  }

  const detailCard = !isMultiSelectMode ? (list.find(it => it.id === selectedDetailCardId) || null) : null;

  const uq = unitExplorerQuery.trim().toLowerCase();
  const shownUnits = uq ? units.filter(u => u.toLowerCase().includes(uq)) : units;
  const totalAll = quizItems.length;
  const activeLabel = activeUnitFolder === 'ALL' ? 'Tất cả' : activeUnitFolder;
  const activeCountLabel = activeUnitFolder === 'ALL' ? totalAll : (counts[activeUnitFolder] || 0);

  const unitRowHtml = (u, i) => {
    const isSel = activeUnitFolder === u;
    const n = counts[u] || 0;
    return `
      <div class="group flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-xl transition ${isSel ? 'bg-sky-400/25 border border-sky-300/60' : 'border border-transparent hover:bg-white/[0.07]'}">
        <button type="button" data-unit-pick="${escapeHtml(u)}" class="flex-1 min-w-0 flex items-center gap-2 py-1.5 text-left text-xs sm:text-sm font-semibold text-white text-crisp">
          <span>📁</span><span class="truncate">${escapeHtml(u)}</span><span class="text-white/55 shrink-0">(${n})</span>
        </button>
        <div class="flex items-center gap-0.5 shrink-0 text-[11px]">
          <button type="button" data-unit-up="${escapeHtml(u)}" ${i === 0 || uq ? 'disabled' : ''} title="Lên" class="w-6 h-6 rounded-lg hover:bg-white/15 text-white/70 disabled:opacity-25 disabled:cursor-not-allowed">▲</button>
          <button type="button" data-unit-down="${escapeHtml(u)}" ${i === units.length - 1 || uq ? 'disabled' : ''} title="Xuống" class="w-6 h-6 rounded-lg hover:bg-white/15 text-white/70 disabled:opacity-25 disabled:cursor-not-allowed">▼</button>
          <button type="button" data-unit-rename="${escapeHtml(u)}" title="Đổi tên" class="w-6 h-6 rounded-lg hover:bg-white/15 text-sky-200">✎</button>
          <button type="button" data-unit-del="${escapeHtml(u)}" title="Xoá nhóm" class="w-6 h-6 rounded-lg hover:bg-rose-500/30 text-rose-300">🗑</button>
        </div>
      </div>`;
  };

  const unitListHtml = isUnitExplorerOpen ? `
      <div class="mt-2.5 space-y-2">
        ${units.length > 6 ? `<input type="text" id="fc-unit-search" value="${escapeHtml(unitExplorerQuery)}" autocomplete="off" placeholder="🔍 Tìm unit..." class="liquid-input w-full px-3 py-2 rounded-xl text-xs font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300">` : ''}
        <div class="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
          <div class="flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-xl transition ${activeUnitFolder === 'ALL' ? 'bg-sky-400/25 border border-sky-300/60' : 'border border-transparent hover:bg-white/[0.07]'}">
            <button type="button" data-unit-pick="ALL" class="flex-1 flex items-center gap-2 py-1.5 text-left text-xs sm:text-sm font-semibold text-white text-crisp">
              <span>✦</span><span>Tất cả</span><span class="text-white/55">(${totalAll})</span>
            </button>
          </div>
          ${shownUnits.length > 0 ? shownUnits.map(u => unitRowHtml(u, units.indexOf(u))).join('') : '<div class="px-3 py-3 text-xs text-white/55">Không có unit nào khớp.</div>'}
        </div>
      </div>` : '';

  const chipsHtml = `
    <div class="p-3 rounded-2xl bg-slate-950/55 border border-white/15">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button type="button" id="fc-unit-explorer-toggle" class="flex items-center gap-2 px-3.5 py-2 rounded-xl liquid-pill text-xs sm:text-sm font-bold text-white text-crisp">
          <span>📂</span><span class="truncate max-w-[200px]">${escapeHtml(activeLabel)}</span><span class="text-white/60">(${activeCountLabel})</span><span>${isUnitExplorerOpen ? '▴' : '▾'}</span>
        </button>
        <button type="button" id="fc-create-folder-btn" class="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold bg-emerald-300/20 hover:bg-emerald-300/30 border border-emerald-300/50 text-emerald-200 text-crisp transition">
          + Tạo nhóm
        </button>
      </div>
      ${unitListHtml}
    </div>`;

  const allVisibleSelected = list.length > 0 && list.every(it => selectedCardIds.has(it.id));

  const batchBarHtml = isMultiSelectMode ? `
    <div class="mt-3 p-3.5 rounded-2xl bg-rose-950/45 border border-rose-300/35 flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex items-center gap-2.5">
        <button type="button" id="fc-select-all-btn" class="liquid-pill px-3.5 py-2 rounded-xl text-xs font-bold text-sky-200 text-crisp">
          ${allVisibleSelected ? '☐ Bỏ chọn tất cả' : `☑ Chọn tất cả (${list.length})`}
        </button>
        <span class="text-xs sm:text-sm font-bold text-amber-200 text-crisp">Đã chọn: ${selectedCardIds.size} từ</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" id="fc-delete-selected-btn" ${selectedCardIds.size === 0 ? 'disabled' : ''} class="px-4 py-2 rounded-xl text-xs font-extrabold transition ${selectedCardIds.size === 0 ? 'bg-white/10 text-white/35 cursor-not-allowed' : 'bg-rose-500/80 hover:bg-rose-500 text-white shadow-sm'}">
          🗑️ Xoá (${selectedCardIds.size})
        </button>
        <button type="button" id="fc-cancel-multi-btn" class="liquid-pill px-3.5 py-2 rounded-xl text-xs font-semibold text-white/80 text-crisp">
          Huỷ
        </button>
      </div>
    </div>
  ` : '';

  const dropdownPickerHtml = `
    <div class="mt-3 p-3.5 rounded-3xl bg-slate-950/75 border border-white/15 space-y-2.5">
      <div class="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          id="fc-main-search-input"
          value="${escapeHtml(librarySearchQuery)}"
          autocomplete="off"
          placeholder="🔍 Tìm từ, nghĩa, IPA hoặc ghi chú..."
          class="liquid-input flex-1 min-w-[190px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300"
        >
        <button type="button" id="fc-toggle-main-dropdown" class="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition shrink-0 ${isMainWordDropdownOpen ? 'bg-sky-400/25 border border-sky-300 text-sky-200' : 'bg-sky-500/20 hover:bg-sky-500/30 border border-sky-300/45 text-sky-200'}">
          List từ (<span id="fc-main-match-count">${list.length}</span>) ▾
        </button>
        <select id="fc-mastery-filter" class="liquid-input px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white outline-none cursor-pointer shrink-0">
          <option value="ALL" class="bg-slate-900" ${masteryFilter === 'ALL' ? 'selected' : ''}>Tất cả ▾</option>
          <option value="0" class="bg-slate-900" ${masteryFilter === '0' ? 'selected' : ''}>Chưa học</option>
          <option value="1" class="bg-slate-900" ${masteryFilter === '1' ? 'selected' : ''}>Đang nhớ</option>
          <option value="2" class="bg-slate-900" ${masteryFilter === '2' ? 'selected' : ''}>Đã thuộc</option>
        </select>
        <button type="button" id="fc-sort-az-btn" class="liquid-pill px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold shrink-0 ${sortOrder === 'AZ' ? 'liquid-pill-active text-white' : 'text-sky-200'} text-crisp">
          A↕Z
        </button>
      </div>
      <div id="fc-main-word-dropdown-list" class="${isMainWordDropdownOpen ? '' : 'hidden'} max-h-64 overflow-y-auto rounded-2xl bg-slate-900 border border-sky-300/35 shadow-lg">
        ${isMainWordDropdownOpen ? renderMainDropdownRows(list) : ''}
      </div>
    </div>
  `;

  const emptyHintHtml = list.length === 0 ? `
    <div class="mt-3.5 py-9 px-5 rounded-3xl bg-gradient-to-b from-white/[0.06] to-slate-950/45 border border-white/15 text-center space-y-2.5">
      <div class="inline-flex flex-col items-center justify-center px-4 py-2 rounded-2xl bg-amber-300/15 border border-amber-200/35">
        <span class="text-2xl">>⩊<</span>
      </div>
      <p class="text-xs sm:text-sm text-white/75">hongg có từ nào ở đây. Bấm "🛠️ Công cụ" → "📂 Nhập từ file / AI" hoặc "Quản lý" để thêm mới nhenn. ✦ ݁˖.</p>
    </div>
  ` : '';

  stage.innerHTML = `
    <div class="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-white/[0.08] via-sky-300/[0.06] to-amber-200/[0.07] border border-white/20 space-y-3 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span class="w-11 h-11 rounded-2xl bg-amber-300/20 border border-amber-200/45 flex items-center justify-center text-lg shadow-inner">🦆</span>
          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-base sm:text-lg font-extrabold text-white text-crisp">${onlyStarred ? 'Từ gắn sao' : 'Từ của tuii'}</h3>
              <span class="text-xs px-2.5 py-0.5 rounded-full bg-amber-300/15 border border-amber-200/30 text-amber-200 font-bold text-crisp">🔥 ${streak} ngày</span>
              <span class="text-xs px-2.5 py-0.5 rounded-full bg-sky-300/15 border border-sky-200/30 text-sky-200 font-bold text-crisp">✨ ${(window.__dtgStudyStats?.exp ?? 0)} EXP</span>
            </div>
            <p class="text-xs sm:text-sm text-white/75 text-crisp">Đã thuộc ${mastered}/${baseList.length} từ (${masteryPct}%) • ⭐ ${starredIds.size} gắn sao</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="fc-toggle-multiselect" class="liquid-pill px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold ${isMultiSelectMode ? 'text-rose-200 border-rose-300/60' : 'text-amber-200'} text-crisp">
            ${isMultiSelectMode ? '✕ Thoát chọn' : '☑️ Chọn nhiều'}
          </button>
          <div class="relative">
            <button type="button" id="fc-toggle-more-tools" aria-expanded="${isMoreToolsOpen}" class="liquid-pill px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold ${isEditZoneOpen ? 'text-amber-200 border-amber-300/60' : 'text-sky-200'} text-crisp flex items-center gap-1.5">
              <span>${isEditZoneOpen ? '✓ Xong quản lý' : '🛠️ Công cụ'}</span>
              <span class="text-[11px]">${isMoreToolsOpen ? '▴' : '▾'}</span>
            </button>
            <div id="fc-more-tools-menu" class="${isMoreToolsOpen ? '' : 'hidden'} absolute right-0 mt-2 w-52 p-1.5 rounded-2xl bg-slate-900 border border-white/25 shadow-2xl space-y-1 z-40">
              <button type="button" id="fc-menu-import-file-btn" class="w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-amber-200 hover:bg-white/10 transition flex items-center gap-2">
                <span>📂</span><span>Nhập từ file / AI</span>
              </button>
              <button type="button" id="fc-receive-backup-btn" title="Dán mã nhận từ chia sẻ hoặc sao lưu / khôi phục dữ liệu" class="w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-sky-200 hover:bg-white/10 transition flex items-center gap-2">
                <span>📥</span><span>Nhận / Sao lưu</span>
              </button>
              <button type="button" id="fc-share-deck-btn" title="Tạo mã & link chia sẻ bộ thẻ đang chọn" class="w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-emerald-200 hover:bg-white/10 transition flex items-center gap-2">
                <span>🔗</span><span>Chia sẻ</span>
              </button>
              <button type="button" id="fc-toggle-edit-zone" class="w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm font-bold ${isEditZoneOpen ? 'text-amber-200 bg-amber-300/15' : 'text-sky-200'} hover:bg-white/10 transition flex items-center gap-2">
                <span>🛠️</span><span>${isEditZoneOpen ? '✓ Xong' : 'Quản lý'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="h-2 rounded-full bg-white/10 overflow-hidden">
        <div class="h-full rounded-full bg-gradient-to-r from-sky-300 via-teal-200 to-emerald-300 transition-all duration-300" style="width: ${masteryPct}%"></div>
      </div>
    </div>

    <div class="mt-3">
      ${chipsHtml}
    </div>

    ${dropdownPickerHtml}
    ${batchBarHtml}
    ${emptyHintHtml}
    ${renderWordDetailSheet(detailCard)}
    ${renderEditZonePanel(detailCard)}
    ${renderCreateFolderModal()}
  `;

  if (window.renderMathInElement) {
    renderMathIfReady(stage);
  }
  bindLibraryEvents(detailCard, list, baseList);
  restoreLibraryScroll(false);
}

export function renderWordDetailSheet(card) {
  if (!card) return '';
  const isStarred = starredIds.has(card.id);
  return `
    <div class="mt-3.5 p-5 rounded-3xl bg-slate-950/90 border border-white/25 space-y-3.5 shadow-xl">
      <div class="w-10 h-1 rounded-full bg-white/30 mx-auto"></div>

      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3">
          ${card.imageUrl ? `
            <img src="${escapeHtml(card.imageUrl)}" alt="Card" class="w-16 h-16 rounded-2xl object-cover border border-white/20 shrink-0">
          ` : `
            <div class="w-16 h-16 rounded-2xl bg-white/5 border border-dashed border-white/25 flex flex-col items-center justify-center text-[10px] text-white/60 text-center px-1 shrink-0">
              <span>🖼️</span>
              <span>Ảnh thẻ</span>
            </div>
          `}
          <div>
            <h4 class="text-lg font-extrabold text-sky-200 text-crisp fc-math-target">${escapeHtml(card.front)}</h4>
            <p class="text-xs text-white/60 mt-0.5">Nguồn: ${escapeHtml(card.sourceLabel || 'Được thêm thủ công')}</p>
          </div>
        </div>

        <button type="button" id="detail-star-btn" class="liquid-pill px-3.5 py-2 rounded-full text-xs font-bold ${isStarred ? 'text-amber-300 border-amber-300/70' : 'text-white/85'} text-crisp shrink-0">
          ${isStarred ? '★' : '☆'} ${getMasteryLabelText(card.mastery || 0)}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs px-3 py-1 rounded-xl bg-white/10 border border-white/15 font-semibold text-white/90">
          📚 ${escapeHtml(card.topic || 'Unit 1')}
        </span>
        <button type="button" id="detail-speak-us" class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-sky-200 text-crisp">
          🔊 US ${card.ipa ? escapeHtml(card.ipa) : ''}
        </button>
        <button type="button" id="detail-speak-uk" class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-amber-200 text-crisp">
          🔊 UK
        </button>
      </div>

      <div class="p-4 rounded-2xl bg-white/[0.06] border border-white/15 space-y-1">
        <p class="text-xs sm:text-sm font-bold text-white text-crisp">Nghĩa của từ</p>
        <p class="text-xs sm:text-sm text-white/90 leading-relaxed fc-math-target">${escapeHtml(card.back).replace(/\n/g, '<br>')}</p>
        ${card.explanation ? `
          <p class="text-xs text-amber-200/90 pt-1 fc-math-target">💡 Ghi chú / Ví dụ: ${escapeHtml(card.explanation)}</p>
        ` : ''}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" id="detail-practice-btn" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950 hover:bg-sky-100 transition">
          Học ngay
        </button>
        <div class="flex items-center gap-2">
          <button type="button" id="detail-edit-btn" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-amber-200">
            ✏️ Sửa từ
          </button>
          <button type="button" id="detail-del-btn" class="px-4 py-2 rounded-full text-xs sm:text-sm font-bold bg-rose-500/25 border border-rose-300/45 text-rose-200 hover:bg-rose-500/35 transition">
            🗑️ Xoá
          </button>
          <button type="button" id="detail-close-btn" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-white/75">
            Đóng
          </button>
        </div>
      </div>
    </div>
  `;
}

function getFilteredEditDropdownItems() {
  const q = String(editSearchQuery || '').trim().toLowerCase();
  const filtered = quizItems.filter(it => {
    const topic = String(it.topic || 'Unit 1').trim() || 'Unit 1';
    if (editUnitFilter !== 'ALL' && topic !== editUnitFilter) return false;
    if (!q) return true;
    const hay = `${it.front || ''} ${it.back || ''} ${it.ipa || ''} ${it.explanation || ''}`.toLowerCase();
    return hay.includes(q);
  });
  if (editSortOrder === 'AZ') {
    filtered.sort((a, b) => (a.front || '').localeCompare(b.front || '', 'vi', { sensitivity: 'base' }));
  }
  return filtered;
}

function renderEditWordDropdownRows(items, selectedId) {
  if (!items || items.length === 0) {
    return `<div class="px-3.5 py-2.5 text-center text-xs text-white/60">Không tìm thấy từ khớp trong nhóm đã chọn.</div>`;
  }
  return items.map(it => {
    const isSel = it.id === selectedId;
    return `
      <button type="button" data-pick-edit-card="${escapeHtml(it.id)}" class="w-full px-3.5 py-2 text-left text-xs sm:text-sm font-bold truncate border-b border-white/10 last:border-b-0 ${isSel ? 'bg-amber-300/20 text-amber-200' : 'hover:bg-white/10 text-sky-200'}">
        ${escapeHtml(it.front)}
      </button>
    `;
  }).join('');
}

function renderImagePreviewBoxHtml(imgUrl) {
  if (!imgUrl) return '';
  return `
    <div class="flex items-center justify-between gap-2">
      <img src="${escapeHtml(imgUrl)}" alt="Preview" class="h-14 rounded-xl object-contain border border-white/20 bg-black/40 p-1">
      <button type="button" id="fc-clear-img" class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-300 text-crisp">Gỡ ảnh</button>
    </div>
  `;
}

export function renderEditZonePanel(currentCard) {
  if (!isEditZoneOpen) return '';

  const activeMode = editorMode || 'create';
  const counts = getAllUnits();
  const units = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'vi'));
  if (editUnitFilter !== 'ALL' && !Object.prototype.hasOwnProperty.call(counts, editUnitFilter)) {
    setEditUnitFilter('ALL');
  }

  const target = activeMode === 'edit' ? (quizItems.find(it => it.id === editingCardId) || null) : null;
  const initFront = target ? target.front : '';
  const initBack = target ? target.back : '';
  const initIpa = target ? (target.ipa || '') : '';
  const initNote = target ? target.explanation : '';
  const initTopic = target ? target.topic : (activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Unit 1');
  const initImg = draftImageData || '';
  const filteredEditList = activeMode === 'edit' ? getFilteredEditDropdownItems() : [];

  return `
    <div id="fc-inline-editor" class="mt-3.5 p-5 rounded-3xl bg-slate-900 border border-sky-300/45 shadow-xl space-y-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-xs sm:text-sm font-bold text-sky-200 text-crisp">🛠️ Quản lý & chỉnh sửa từ</span>
          ${target ? `<span id="fc-editing-badge" class="text-xs px-2.5 py-0.5 rounded-full bg-amber-300/15 border border-amber-200/30 text-amber-200 font-bold truncate max-w-[180px]">${escapeHtml(target.front)}</span>` : ''}
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="fc-open-create" class="${activeMode === 'create' ? 'liquid-pill liquid-pill-active text-emerald-200 border-emerald-300/60' : 'liquid-btn-primary text-white'} px-3.5 py-1.5 rounded-xl text-xs font-bold text-crisp">
            ➕ Thêm từ mới
          </button>
          <button type="button" id="fc-open-edit-mode" class="${activeMode === 'edit' ? 'liquid-pill liquid-pill-active text-amber-200 border-amber-300/60' : 'liquid-pill text-sky-200'} px-3.5 py-1.5 rounded-xl text-xs font-bold text-crisp">
            ✏️ Chỉnh sửa từ
          </button>
          ${(target || currentCard) ? `
            <button type="button" id="fc-del-card-btn" class="liquid-pill px-3.5 py-1.5 rounded-xl text-xs font-semibold text-rose-300 text-crisp">
              🗑️ Xoá
            </button>
          ` : ''}
        </div>
      </div>

      ${activeMode === 'create' ? `
        <div class="p-4 rounded-2xl bg-white/[0.06] border border-emerald-300/25 space-y-3">
          <div class="flex items-center justify-between">
            <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-300/20 text-emerald-200 border border-emerald-200/35 text-crisp">
              ➕ Tạo từ mới
            </span>
            <button type="button" id="fc-close-editor-form" title="Đóng khung chỉnh sửa" aria-label="Đóng" class="w-8 h-8 shrink-0 rounded-full bg-white/10 hover:bg-rose-500/30 text-xs font-bold text-white/85 hover:text-rose-200 flex items-center justify-center transition cursor-pointer">✕</button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="text-xs font-bold text-white/65 px-1">Từ / thuật ngữ</label>
              <input type="text" id="fc-edit-front" value="" placeholder="VD: frontal bone..." class="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300">
            </div>
            <div class="space-y-1">
              <label class="text-xs font-bold text-white/65 px-1">Nghĩa / đáp án</label>
              <input type="text" id="fc-edit-back" value="" placeholder="VD: Xương trán..." class="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300">
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input type="text" id="fc-edit-topic" value="${escapeHtml(initTopic)}" placeholder="Nhóm / Unit..." class="liquid-input px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
            <input type="text" id="fc-edit-ipa" value="" placeholder="Phiên âm IPA (tùy chọn)..." class="liquid-input px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
            <input type="text" id="fc-edit-note" value="" placeholder="Ghi chú / ví dụ..." class="liquid-input px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
          </div>

          <div class="p-3 rounded-2xl bg-black/30 border border-white/15 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-semibold text-sky-200 text-crisp">🖼️ Hình ảnh minh hoạ (tùy chọn):</span>
              <label class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer text-crisp">
                📁 Chọn ảnh từ máy
                <input type="file" id="fc-img-file" accept="image/*" class="hidden">
              </label>
            </div>
            <input type="text" id="fc-edit-img-url" value="${escapeHtml(initImg)}" placeholder="Dán link ảnh hoặc chọn file từ máy..." class="liquid-input w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
            <div id="fc-img-preview-wrap">${renderImagePreviewBoxHtml(initImg)}</div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-0.5">
            <span id="fc-save-feedback" class="text-xs font-bold text-emerald-300 hidden">✓ Đã lưu từ!</span>
            <button type="button" id="fc-cancel-editor" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-white/80 text-crisp">Huỷ</button>
            <button type="button" id="fc-save-editor" class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-emerald-300 to-teal-200 text-slate-950 hover:opacity-95 transition shadow-sm">
              + Lưu từ
            </button>
          </div>

          <div class="pt-3 border-t border-white/15 space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-white/75 text-crisp">Nhập nhanh nhiều dòng: <code class="text-sky-200">Từ | Nghĩa | IPA | Ghi chú</code></p>
              <button type="button" id="fc-editor-open-import-btn" class="liquid-pill px-3 py-1 rounded-xl text-xs font-bold text-amber-200 border-amber-300/45">
                📂 Nhập từ file Word / PDF / MD...
              </button>
            </div>
            <textarea id="fc-bulk-input" rows="2" placeholder="frontal bone | Xương trán | /ˈfrʌn.təl boʊn/ | Xương dẹt" class="liquid-input w-full px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none"></textarea>
            <div class="flex justify-end">
              <button type="button" id="fc-save-bulk" class="liquid-pill px-4 py-2 rounded-xl text-xs font-bold text-sky-200 text-crisp">+ Thêm hàng loạt</button>
            </div>
          </div>
        </div>
      ` : `
        <div class="p-4 rounded-2xl bg-white/[0.06] border border-amber-300/30 space-y-3">
          <div class="flex items-center justify-between">
            <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-300/20 text-amber-200 border border-amber-200/35 text-crisp">
              ✏️ Chế độ chỉnh sửa từ
            </span>
            <button type="button" id="fc-close-editor-form" title="Đóng khung chỉnh sửa" aria-label="Đóng" class="w-8 h-8 shrink-0 rounded-full bg-white/10 hover:bg-rose-500/30 text-xs font-bold text-white/85 hover:text-rose-200 flex items-center justify-center transition cursor-pointer">✕</button>
          </div>

          <div class="p-3 rounded-2xl bg-slate-950/75 border border-white/15 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative flex-1 min-w-[180px]">
                <input
                  type="text"
                  id="fc-edit-search-input"
                  value="${escapeHtml(editSearchQuery)}"
                  autocomplete="off"
                  placeholder="🔍 Tìm từ, nghĩa, IPA hoặc ghi chú..."
                  class="liquid-input w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-amber-300"
                >
              </div>

              <button type="button" id="fc-toggle-word-dropdown" class="liquid-pill px-3.5 py-2 rounded-xl text-xs font-bold ${isEditWordDropdownOpen ? 'liquid-pill-active text-amber-200 border-amber-300/60' : 'text-sky-200'} text-crisp shrink-0">
                List từ (<span id="fc-edit-match-count">${filteredEditList.length}</span>) ▾
              </button>

              <button type="button" id="fc-toggle-unit-dropdown" class="liquid-pill px-3.5 py-2 rounded-xl text-xs font-bold ${isEditUnitDropdownOpen ? 'liquid-pill-active text-emerald-200 border-emerald-300/60' : 'text-amber-200'} text-crisp shrink-0">
                📚 ${editUnitFilter === 'ALL' ? `Tất cả Unit (${quizItems.length})` : `${escapeHtml(editUnitFilter)} (${counts[editUnitFilter] || 0})`} ▾
              </button>

              <button type="button" id="fc-edit-sort-az-btn" class="liquid-pill px-3 py-2 rounded-xl text-xs font-bold shrink-0 ${editSortOrder === 'AZ' ? 'liquid-pill-active text-white border-sky-300/60' : 'text-sky-200'} text-crisp">
                A↕Z
              </button>
            </div>

            <div id="fc-edit-unit-dropdown-list" class="${isEditUnitDropdownOpen ? '' : 'hidden'} max-h-44 overflow-y-auto rounded-xl bg-slate-900 border border-emerald-300/35 divide-y divide-white/10 shadow-lg">
              <button type="button" data-pick-edit-unit="ALL" class="w-full px-3.5 py-2 text-left text-xs flex items-center justify-between transition ${editUnitFilter === 'ALL' ? 'bg-emerald-300/20 text-emerald-200 font-extrabold' : 'hover:bg-white/10 text-white/85 font-semibold'}">
                <span>✦ Tất cả Unit</span>
                <span class="text-xs text-white/60">${quizItems.length} từ</span>
              </button>
              ${units.map(u => `
                <button type="button" data-pick-edit-unit="${escapeHtml(u)}" class="w-full px-3.5 py-2 text-left text-xs flex items-center justify-between transition ${editUnitFilter === u ? 'bg-emerald-300/20 text-emerald-200 font-extrabold' : 'hover:bg-white/10 text-white/85 font-semibold'}">
                  <span>📚 ${escapeHtml(u)}</span>
                  <span class="text-xs text-white/60">${counts[u] || 0} từ</span>
                </button>
              `).join('')}
            </div>

            <div id="fc-edit-word-dropdown-list" class="${isEditWordDropdownOpen ? '' : 'hidden'} max-h-52 overflow-y-auto rounded-xl bg-slate-900 border border-sky-300/35 shadow-lg">
              ${renderEditWordDropdownRows(filteredEditList, target ? target.id : null)}
            </div>
          </div>

          ${target ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label class="text-xs font-bold text-white/65 px-1">Từ / thuật ngữ</label>
                <input type="text" id="fc-edit-front" value="${escapeHtml(initFront)}" placeholder="VD: frontal bone..." class="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300">
              </div>
              <div class="space-y-1">
                <label class="text-xs font-bold text-white/65 px-1">Nghĩa / đáp án</label>
                <input type="text" id="fc-edit-back" value="${escapeHtml(initBack)}" placeholder="VD: Xương trán..." class="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white placeholder-white/45 outline-none focus:border-sky-300">
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input type="text" id="fc-edit-topic" value="${escapeHtml(initTopic)}" placeholder="Nhóm / Unit..." class="liquid-input px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
              <input type="text" id="fc-edit-ipa" value="${escapeHtml(initIpa)}" placeholder="Phiên âm IPA (tùy chọn)..." class="liquid-input px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
              <input type="text" id="fc-edit-note" value="${escapeHtml(initNote)}" placeholder="Ghi chú / ví dụ..." class="liquid-input px-3.5 py-2 rounded-2xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
            </div>

            <div class="p-3 rounded-2xl bg-black/30 border border-white/15 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-semibold text-sky-200 text-crisp">🖼️ Hình ảnh minh hoạ (tùy chọn):</span>
                <label class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer text-crisp">
                  📁 Chọn ảnh từ máy
                  <input type="file" id="fc-img-file" accept="image/*" class="hidden">
                </label>
              </div>
              <input type="text" id="fc-edit-img-url" value="${escapeHtml(initImg)}" placeholder="Dán link ảnh hoặc chọn file từ máy..." class="liquid-input w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm text-white placeholder-white/45 outline-none">
              <div id="fc-img-preview-wrap">${renderImagePreviewBoxHtml(initImg)}</div>
            </div>

            <div class="flex items-center justify-end gap-2 pt-0.5">
              <span id="fc-save-feedback" class="text-xs font-bold text-emerald-300 hidden">✓ Đã lưu thay đổi!</span>
              <button type="button" id="fc-cancel-editor" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-white/80 text-crisp">Huỷ</button>
              <button type="button" id="fc-save-editor" class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-sky-300 to-teal-200 text-slate-950 hover:opacity-95 transition shadow-sm">
                💾 Lưu thay đổi
              </button>
            </div>
          ` : `
            <div class="p-4 rounded-2xl bg-black/25 border border-white/10 text-center text-xs sm:text-sm text-white/70">
              Chọn một từ trong <strong class="text-sky-200">List từ ▾</strong> hoặc gõ vào ô tìm kiếm phía trên để chỉnh sửa nha cậu!
            </div>
          `}
        </div>
      `}
    </div>
  `;
}

export function bindLibraryEvents(detailCard, list, baseList) {
  const afterUnitChange = () => {
    setFcIndex(0);
    setFcFlipped(false);
    setSelectedDetailCardId(null);
    selectedCardIds.clear();
    resetInteractiveModes();
    triggerQuizRender();
  };

  document.getElementById('fc-unit-explorer-toggle')?.addEventListener('click', () => {
    isUnitExplorerOpen = !isUnitExplorerOpen;
    triggerQuizRender();
  });

  document.getElementById('fc-menu-import-file-btn')?.addEventListener('click', () => {
    isMoreToolsOpen = false;
    openQuizImportModal();
  });

  document.getElementById('fc-editor-open-import-btn')?.addEventListener('click', () => {
    openQuizImportModal();
  });

  const unitSearchInp = document.getElementById('fc-unit-search');
  if (unitSearchInp) {
    unitSearchInp.oninput = () => {
      unitExplorerQuery = unitSearchInp.value;
      triggerQuizRender();
      const el = document.getElementById('fc-unit-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    };
  }

  document.querySelectorAll('[data-unit-pick]').forEach(btn => {
    btn.onclick = () => {
      setActiveUnitFolder(btn.dataset.unitPick || 'ALL');
      setExpandedDeleteUnit(null);
      setIsAllCreateExpanded(false);
      isUnitExplorerOpen = false;
      unitExplorerQuery = '';
      afterUnitChange();
    };
  });
  document.querySelectorAll('[data-unit-up]').forEach(btn => {
    btn.onclick = () => moveUnitFolder(btn.dataset.unitUp, -1);
  });
  document.querySelectorAll('[data-unit-down]').forEach(btn => {
    btn.onclick = () => moveUnitFolder(btn.dataset.unitDown, 1);
  });
  document.querySelectorAll('[data-unit-rename]').forEach(btn => {
    btn.onclick = () => {
      const oldName = btn.dataset.unitRename;
      const next = window.prompt('Đổi tên nhóm thành:', oldName);
      if (next !== null) renameUnitFolder(oldName, next);
    };
  });
  document.querySelectorAll('[data-unit-del]').forEach(btn => {
    btn.onclick = async () => {
      const name = btn.dataset.unitDel;
      const n = quizItems.filter(it => unitOfItem(it) === name).length;
      const ok = await showGlassModal({
        title: 'Xóa nhóm từ vựng?',
        message: `Xóa nhóm <strong>"${name}"</strong> và toàn bộ <strong>${n} từ vựng</strong> bên trong hả cậu? Không khôi phục được nha.`,
        icon: '🗑️', isConfirm: true, confirmText: 'Xóa luôn', cancelText: 'Giữ lại'
      });
      if (ok) deleteUnitFolderAndCards(name);
    };
  });

  const bindMainDropdownInteractions = () => {
    document.querySelectorAll('[data-main-pick-card]').forEach(row => {
      row.onclick = () => {
        const id = row.dataset.mainPickCard;
        if (!id) return;
        if (isMultiSelectMode) {
          if (selectedCardIds.has(id)) selectedCardIds.delete(id);
          else selectedCardIds.add(id);
          triggerQuizRender();
          return;
        }
        setIsMainWordDropdownOpen(false);
        setSelectedDetailCardId(id);
        triggerQuizRender();
      };
    });

    document.querySelectorAll('[data-row-edit]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const card = quizItems.find(it => it.id === btn.dataset.rowEdit);
        if (card) openEditEditor(card);
      };
    });

    document.querySelectorAll('[data-row-star]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        toggleStarItem(btn.dataset.rowStar);
      };
    });

    document.querySelectorAll('.fc-card-checkbox').forEach(cb => {
      cb.onclick = (e) => {
        e.stopPropagation();
        const id = cb.dataset.selectCard;
        if (!id) return;
        if (cb.checked) selectedCardIds.add(id);
        else selectedCardIds.delete(id);
        triggerQuizRender();
      };
    });
  };
  bindMainDropdownInteractions();

  const mainSearchInp = document.getElementById('fc-main-search-input');
  if (mainSearchInp) {
    mainSearchInp.onfocus = () => {
      if (!isMainWordDropdownOpen) {
        setIsMainWordDropdownOpen(true);
        const dropEl = document.getElementById('fc-main-word-dropdown-list');
        if (dropEl) {
          dropEl.classList.remove('hidden');
          if (!dropEl.innerHTML.trim()) {
            dropEl.innerHTML = renderMainDropdownRows(getSearchedLibraryList(baseList));
            bindMainDropdownInteractions();
          }
        }
      }
    };
    mainSearchInp.oninput = () => {
      setLibrarySearchQuery(mainSearchInp.value);
      setIsMainWordDropdownOpen(true);
      const matches = getSearchedLibraryList(baseList);
      const countSpan = document.getElementById('fc-main-match-count');
      if (countSpan) countSpan.textContent = String(matches.length);
      const dropEl = document.getElementById('fc-main-word-dropdown-list');
      if (dropEl) {
        dropEl.classList.remove('hidden');
        dropEl.innerHTML = renderMainDropdownRows(matches);
        bindMainDropdownInteractions();
      }
    };
  }

  const toggleMainDropBtn = document.getElementById('fc-toggle-main-dropdown');
  if (toggleMainDropBtn) {
    toggleMainDropBtn.onclick = () => {
      setIsMainWordDropdownOpen(!isMainWordDropdownOpen);
      const dropEl = document.getElementById('fc-main-word-dropdown-list');
      if (dropEl) {
        if (isMainWordDropdownOpen) {
          dropEl.classList.remove('hidden');
          dropEl.innerHTML = renderMainDropdownRows(getSearchedLibraryList(baseList));
          bindMainDropdownInteractions();
        } else {
          dropEl.classList.add('hidden');
        }
      }
    };
  }

  const toggleMultiBtn = document.getElementById('fc-toggle-multiselect');
  if (toggleMultiBtn) {
    toggleMultiBtn.onclick = () => {
      const nextMulti = !isMultiSelectMode;
      setIsMultiSelectMode(nextMulti);
      setSelectedDetailCardId(null);
      if (!nextMulti) {
        selectedCardIds.clear();
      } else {
        setIsEditZoneOpen(false);
        setEditorMode(null);
        setIsMainWordDropdownOpen(true);
      }
      triggerQuizRender();
    };
  }

  const cancelMultiBtn = document.getElementById('fc-cancel-multi-btn');
  if (cancelMultiBtn) {
    cancelMultiBtn.onclick = () => {
      setIsMultiSelectMode(false);
      selectedCardIds.clear();
      triggerQuizRender();
    };
  }

  const selectAllBtn = document.getElementById('fc-select-all-btn');
  if (selectAllBtn) {
    selectAllBtn.onclick = () => {
      const allSelected = list.length > 0 && list.every(it => selectedCardIds.has(it.id));
      if (allSelected) {
        list.forEach(it => selectedCardIds.delete(it.id));
      } else {
        list.forEach(it => selectedCardIds.add(it.id));
      }
      triggerQuizRender();
    };
  }

  const deleteSelectedBtn = document.getElementById('fc-delete-selected-btn');
  if (deleteSelectedBtn) {
    deleteSelectedBtn.onclick = async () => {
      if (selectedCardIds.size === 0) return;
      const count = selectedCardIds.size;
      const ok = await showGlassModal({
        title: 'Xóa các từ đã chọn?',
        message: `Xóa <strong>${count} từ</strong> đã chọn một lần luôn nha cậu? Không khôi phục được nha.`,
        icon: '🗑️', isConfirm: true, confirmText: 'Xóa luôn', cancelText: 'Giữ lại'
      });
      if (ok) deleteSelectedCards(selectedCardIds);
    };
  }

  const toggleMoreToolsBtn = document.getElementById('fc-toggle-more-tools');
  if (toggleMoreToolsBtn) {
    toggleMoreToolsBtn.onclick = (e) => {
      e.stopPropagation();
      isMoreToolsOpen = !isMoreToolsOpen;
      triggerQuizRender();
    };
  }

  const receiveBackupBtn = document.getElementById('fc-receive-backup-btn');
  if (receiveBackupBtn) {
    receiveBackupBtn.onclick = () => {
      isMoreToolsOpen = false;
      showReceiveAndBackupModal();
    };
  }

  const shareBtn = document.getElementById('fc-share-deck-btn');
  if (shareBtn) {
    shareBtn.onclick = async () => {
      isMoreToolsOpen = false;
      shareBtn.disabled = true;
      const prevHtml = shareBtn.innerHTML;
      shareBtn.textContent = '⏳ Đang tạo...';
      try {
        const result = await shareLinkGenerator();
        if (result) shareModalShower(result);
      } finally {
        shareBtn.disabled = false;
        shareBtn.innerHTML = prevHtml;
      }
    };
  }

  const createFolderBtn = document.getElementById('fc-create-folder-btn');
  if (createFolderBtn) {
    createFolderBtn.onclick = () => {
      setIsCreateFolderModalOpen(true);
      triggerQuizRender();
      document.getElementById('fc-new-folder-input')?.focus();
    };
  }

  const closeFolderModal = () => {
    setIsCreateFolderModalOpen(false);
    triggerQuizRender();
  };

  const backdrop = document.getElementById('fc-folder-modal-backdrop');
  if (backdrop) {
    backdrop.onclick = (e) => {
      if (e.target === backdrop) closeFolderModal();
    };
  }
  const closeModalBtn = document.getElementById('fc-close-folder-modal');
  if (closeModalBtn) closeModalBtn.onclick = closeFolderModal;
  const cancelModalBtn = document.getElementById('fc-cancel-folder-modal');
  if (cancelModalBtn) cancelModalBtn.onclick = closeFolderModal;

  const folderForm = document.getElementById('fc-folder-modal-form');
  if (folderForm) {
    folderForm.onsubmit = (e) => {
      e.preventDefault();
      const val = document.getElementById('fc-new-folder-input')?.value || '';
      if (val.trim()) createUnitFolder(val);
    };
  }

  const masterySel = document.getElementById('fc-mastery-filter');
  if (masterySel) {
    masterySel.onchange = () => {
      setMasteryFilter(masterySel.value);
      setFcIndex(0);
      setSelectedDetailCardId(null);
      triggerQuizRender();
    };
  }

  const sortBtn = document.getElementById('fc-sort-az-btn');
  if (sortBtn) {
    sortBtn.onclick = () => {
      setSortOrder(sortOrder === 'AZ' ? 'DEFAULT' : 'AZ');
      setFcIndex(0);
      triggerQuizRender();
    };
  }

  const toggleEditBtn = document.getElementById('fc-toggle-edit-zone');
  if (toggleEditBtn) {
    toggleEditBtn.onclick = () => {
      isMoreToolsOpen = false;
      const nextOpen = !isEditZoneOpen;
      const singleCheckedId = selectedCardIds.size === 1 ? [...selectedCardIds][0] : null;
      const singleCheckedCard = singleCheckedId ? quizItems.find(it => it.id === singleCheckedId) : null;
      const targetCard = detailCard || singleCheckedCard;

      setIsEditZoneOpen(nextOpen);
      if (nextOpen) {
        setIsMultiSelectMode(false);
        selectedCardIds.clear();
        if (targetCard) {
          setEditorMode('edit');
          setEditingCardId(targetCard.id);
          setDraftImageData(targetCard.imageUrl || '');
          setEditUnitFilter(activeUnitFolder !== 'ALL' ? activeUnitFolder : 'ALL');
        } else {
          setEditorMode('create');
          setEditingCardId(null);
          setDraftImageData('');
        }
        triggerQuizRender();
        requestAnimationFrame(() => {
          document.getElementById('fc-inline-editor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      } else {
        setEditorMode(null);
        setEditingCardId(null);
        setDraftImageData('');
        triggerQuizRender();
      }
    };
  }

  if (detailCard) {
    document.getElementById('detail-star-btn').onclick = () => toggleStarItem(detailCard.id);
    document.getElementById('detail-speak-us').onclick = () => speakText(detailCard.front, 'en-US', fcSpeechRate);
    document.getElementById('detail-speak-uk').onclick = () => speakText(detailCard.front, 'en-GB', fcSpeechRate);
    document.getElementById('detail-practice-btn').onclick = () => flashcardStarter(detailCard.id);
    const detailEditBtn = document.getElementById('detail-edit-btn');
    if (detailEditBtn) detailEditBtn.onclick = () => openEditEditor(detailCard);
    document.getElementById('detail-del-btn').onclick = () => deleteQuizCard(detailCard.id);
    document.getElementById('detail-close-btn').onclick = () => {
      setSelectedDetailCardId(null);
      triggerQuizRender();
    };
  }

  const openCreateBtn = document.getElementById('fc-open-create');
  if (openCreateBtn) openCreateBtn.onclick = openCreateEditor;

  const openEditModeBtn = document.getElementById('fc-open-edit-mode');
  if (openEditModeBtn) openEditModeBtn.onclick = () => openEditEditor(detailCard);

  const delBtn = document.getElementById('fc-del-card-btn');
  if (delBtn) {
    const delId = (editorMode === 'edit' && editingCardId) ? editingCardId : detailCard?.id;
    if (delId) delBtn.onclick = () => deleteQuizCard(delId);
  }

  const bindEditWordPickerRows = () => {
    document.querySelectorAll('[data-pick-edit-card]').forEach(btn => {
      btn.onclick = () => {
        captureEditDropdownScroll();
        const picked = quizItems.find(it => it.id === btn.dataset.pickEditCard);
        if (!picked) return;
        setEditingCardId(picked.id);
        setSelectedDetailCardId(null);
        setDraftImageData(picked.imageUrl || '');
        setIsEditWordDropdownOpen(false);
        triggerQuizRender();
        restoreEditDropdownScroll();
        restoreLibraryScroll(true);
      };
    });
  };
  bindEditWordPickerRows();

  const editSearchInp = document.getElementById('fc-edit-search-input');
  if (editSearchInp) {
    editSearchInp.onfocus = () => {
      if (!isEditWordDropdownOpen) {
        setIsEditWordDropdownOpen(true);
        setIsEditUnitDropdownOpen(false);
        const wordDrop = document.getElementById('fc-edit-word-dropdown-list');
        const unitDrop = document.getElementById('fc-edit-unit-dropdown-list');
        if (wordDrop) wordDrop.classList.remove('hidden');
        if (unitDrop) unitDrop.classList.add('hidden');
        restoreEditDropdownScroll();
      }
    };
    editSearchInp.oninput = () => {
      setEditSearchQuery(editSearchInp.value);
      setLastEditDropdownScrollTop(0);
      setIsEditWordDropdownOpen(true);
      setIsEditUnitDropdownOpen(false);
      const matches = getFilteredEditDropdownItems();
      const countSpan = document.getElementById('fc-edit-match-count');
      if (countSpan) countSpan.textContent = String(matches.length);
      const wordDrop = document.getElementById('fc-edit-word-dropdown-list');
      const unitDrop = document.getElementById('fc-edit-unit-dropdown-list');
      if (unitDrop) unitDrop.classList.add('hidden');
      if (wordDrop) {
        wordDrop.classList.remove('hidden');
        wordDrop.innerHTML = renderEditWordDropdownRows(matches, editingCardId);
        wordDrop.scrollTop = 0;
        bindEditWordPickerRows();
      }
    };
  }

  const toggleWordDropBtn = document.getElementById('fc-toggle-word-dropdown');
  if (toggleWordDropBtn) {
    toggleWordDropBtn.onclick = () => {
      if (isEditWordDropdownOpen) {
        captureEditDropdownScroll();
        setIsEditWordDropdownOpen(false);
      } else {
        setIsEditWordDropdownOpen(true);
        setIsEditUnitDropdownOpen(false);
      }
      triggerQuizRender();
      if (isEditWordDropdownOpen) {
        restoreEditDropdownScroll();
      }
    };
  }

  const editSortAzBtn = document.getElementById('fc-edit-sort-az-btn');
  if (editSortAzBtn) {
    editSortAzBtn.onclick = () => {
      captureEditDropdownScroll();
      setEditSortOrder(editSortOrder === 'AZ' ? 'DEFAULT' : 'AZ');
      setIsEditWordDropdownOpen(true);
      setIsEditUnitDropdownOpen(false);
      triggerQuizRender();
      restoreEditDropdownScroll();
    };
  }

  const toggleUnitDropBtn = document.getElementById('fc-toggle-unit-dropdown');
  if (toggleUnitDropBtn) {
    toggleUnitDropBtn.onclick = () => {
      if (isEditWordDropdownOpen) captureEditDropdownScroll();
      setIsEditUnitDropdownOpen(!isEditUnitDropdownOpen);
      if (isEditUnitDropdownOpen) setIsEditWordDropdownOpen(false);
      triggerQuizRender();
    };
  }

  document.querySelectorAll('[data-pick-edit-unit]').forEach(btn => {
    btn.onclick = () => {
      setEditUnitFilter(btn.dataset.pickEditUnit || 'ALL');
      setLastEditDropdownScrollTop(0);
      setIsEditUnitDropdownOpen(false);
      setIsEditWordDropdownOpen(true);
      const matches = getFilteredEditDropdownItems();
      if (matches.length > 0 && !matches.some(it => it.id === editingCardId)) {
        setEditingCardId(matches[0].id);
        setSelectedDetailCardId(null);
        setDraftImageData(matches[0].imageUrl || '');
      }
      triggerQuizRender();
      const wordDrop = document.getElementById('fc-edit-word-dropdown-list');
      if (wordDrop) wordDrop.scrollTop = 0;
    };
  });

  document.querySelectorAll('#fc-close-editor-form, #fc-cancel-editor').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeEditorForm();
    };
  });

  const syncImagePreviewInPlace = (nextImgUrl) => {
    setDraftImageData(nextImgUrl);
    const urlInput = document.getElementById('fc-edit-img-url');
    if (urlInput && urlInput.value !== nextImgUrl) {
      urlInput.value = nextImgUrl;
    }
    const previewWrap = document.getElementById('fc-img-preview-wrap');
    if (previewWrap) {
      previewWrap.innerHTML = renderImagePreviewBoxHtml(nextImgUrl);
      const clearBtn = document.getElementById('fc-clear-img');
      if (clearBtn) {
        clearBtn.onclick = () => syncImagePreviewInPlace('');
      }
    }
  };

  const fileInput = document.getElementById('fc-img-file');
  if (fileInput) {
    fileInput.onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (Math.ceil(file.size / 3) * 4 >= MAX_DECK_BYTES) {
        fileInput.value = '';
        showLibraryToast('Ảnh quá lớn để đồng bộ. Hãy dùng ảnh nhỏ hơn hoặc dán liên kết ảnh.', 7000);
        return;
      }
      const save = document.getElementById('fc-save-editor');
      const reader = new FileReader();
      if (save) save.disabled = true;
      fileInput.disabled = true;
      reader.onload = () => {
        if (fileInput.isConnected && typeof reader.result === 'string') syncImagePreviewInPlace(reader.result);
      };
      reader.onerror = () => showLibraryToast('Không đọc được ảnh. Hãy chọn lại ảnh.');
      reader.onloadend = () => {
        if (save) save.disabled = false;
        fileInput.disabled = false;
        fileInput.value = '';
      };
      reader.readAsDataURL(file);
    };
  }

  const urlInput = document.getElementById('fc-edit-img-url');
  if (urlInput) {
    urlInput.oninput = () => {
      const val = urlInput.value.trim();
      setDraftImageData(val);
      const previewWrap = document.getElementById('fc-img-preview-wrap');
      if (previewWrap) {
        previewWrap.innerHTML = renderImagePreviewBoxHtml(val);
        const clearBtn = document.getElementById('fc-clear-img');
        if (clearBtn) {
          clearBtn.onclick = () => syncImagePreviewInPlace('');
        }
      }
    };
  }

  const clearImgBtn = document.getElementById('fc-clear-img');
  if (clearImgBtn) {
    clearImgBtn.onclick = () => syncImagePreviewInPlace('');
  }

  const saveBtn = document.getElementById('fc-save-editor');
  if (saveBtn) {
    saveBtn.onclick = () => {
      const f = document.getElementById('fc-edit-front')?.value || '';
      const b = document.getElementById('fc-edit-back')?.value || '';
      const t = document.getElementById('fc-edit-topic')?.value || 'Unit 1';
      const ipa = document.getElementById('fc-edit-ipa')?.value || '';
      const n = document.getElementById('fc-edit-note')?.value || '';
      const u = document.getElementById('fc-edit-img-url')?.value || '';
      const wasCreate = (editorMode || 'create') === 'create';
      if (!wasCreate) {
        captureEditDropdownScroll();
      }
      if (saveEditorCard(f, b, n, t, u, ipa)) {
        triggerQuizRender();
        restoreEditDropdownScroll();
        restoreLibraryScroll(true);
        const fb = document.getElementById('fc-save-feedback');
        if (fb) {
          fb.textContent = wasCreate ? 'Đã thêm thẻ trên máy.' : 'Đã lưu thay đổi trên máy.';
          fb.classList.remove('hidden');
          setTimeout(() => fb.classList.add('hidden'), 1800);
        }
      }
    };
  }

  const saveBulkBtn = document.getElementById('fc-save-bulk');
  if (saveBulkBtn) {
    saveBulkBtn.onclick = () => {
      const raw = document.getElementById('fc-bulk-input')?.value || '';
      if (bulkImportQuizCards(raw) > 0) {
        triggerQuizRender();
        restoreLibraryScroll(true);
      }
    };
  }
}

export function syncFoldersFromExams() {
  setCustomFolders(normalizeFolders(customFolders, quizItems));
  triggerQuizRender();
}
