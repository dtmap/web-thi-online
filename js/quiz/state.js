import { recordStudyActivity, scheduleReview, buyStreakFreeze as buyFreezeCore, getStudyStats } from '../../study-core.js';

export const DECK_STORAGE_KEY = 'dtgetsinh_quiz_deck_v1';
export const STAR_STORAGE_KEY = 'dtgetsinh_quiz_starred_v1';
export const FOLDER_STORAGE_KEY = 'dtgetsinh_quiz_folders_v1';
export const STREAK_STORAGE_KEY = 'dtgetsinh_quiz_streak_v1';
export const GAME_BEST_KEY = 'dtgetsinh_quiz_game_best_v1';
export const DAILY_LOG_KEY = 'dtgetsinh_quiz_daily_log_v1';
export const DAILY_GOAL_KEY = 'dtgetsinh_quiz_daily_goal_v1';

let currentStorageUid = null;
export function getStorageUid() {
  return currentStorageUid;
}
export function scopedStorageKey(baseKey, uid = currentStorageUid) {
  const cleanUid = String(uid || '').trim();
  return cleanUid ? `${baseKey}_${cleanUid}` : `${baseKey}_guest`;
}

let quizRenderer = () => {};
let quizSubTabSyncer = () => {};
let cloudSyncTrigger = () => {};

export function registerQuizRenderer(fn) {
  if (typeof fn === 'function') quizRenderer = fn;
}

export function triggerQuizRender() {
  syncQuizViewportLock(currentQuizTab);
  return quizRenderer();
}

export function registerQuizSubTabSyncer(fn) {
  if (typeof fn === 'function') quizSubTabSyncer = fn;
}

export function triggerSubTabSync() {
  syncQuizViewportLock(currentQuizTab);
  return quizSubTabSyncer();
}

export function registerCloudSyncTrigger(fn) {
  if (typeof fn === 'function') cloudSyncTrigger = fn;
}

// 'library' | 'flashcard' | 'learn' | 'spell' | 'match' | 'game' | 'random' | 'starred'
export let currentQuizTab = 'library';
window.__currentQuizTab = currentQuizTab;
window.__isQuizPlayLocked = false;
export function setCurrentQuizTab(val) {
  currentQuizTab = val;
  syncQuizViewportLock(val);
}
const PLAY_LOCK_TABS = new Set(['flashcard', 'learn', 'spell', 'match', 'game', 'random', 'blast']);
export function syncQuizViewportLock(tabName = currentQuizTab) {
  const isPickingWords = Boolean(typeof playPickerConfig !== 'undefined' && playPickerConfig && playPickerConfig.mode);
  const isPlaying = PLAY_LOCK_TABS.has(tabName) && !isPickingWords;
  window.__isQuizPlayLocked = isPlaying;
  window.__currentQuizTab = isPlaying ? tabName : 'library';
  window.__syncAppFocusUI?.(window.__currentQuizTab);
}


const SCOPED_BASE_KEYS = new Set([
  DECK_STORAGE_KEY,
  STAR_STORAGE_KEY,
  FOLDER_STORAGE_KEY,
  STREAK_STORAGE_KEY,
  GAME_BEST_KEY,
  DAILY_LOG_KEY,
  DAILY_GOAL_KEY
]);

function resolveStorageKey(key) {
  return SCOPED_BASE_KEYS.has(key) ? scopedStorageKey(key) : key;
}

export function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(resolveStorageKey(key));
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

export function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(resolveStorageKey(key), JSON.stringify(value));
    return true;
  } catch (_) {
    return false;
  }
}

export function clearLegacySharedQuizStorage() {
  try {
    SCOPED_BASE_KEYS.forEach(k => localStorage.removeItem(k));
  } catch (_) {}
}

let idSeq = 0;

export function nextCardId() {
  idSeq += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `qcard_${crypto.randomUUID()}`;
  }
  return `qcard_${Date.now()}_${idSeq}_${Math.random().toString(36).slice(2, 7)}`;
}

// Tách IPA khỏi phần chữ dính sau nó, vd "//'rek.təs/ - Sợi cơ.../" -> ipa "/'rek.təs/", rest "Sợi cơ..."
export function splitIpa(raw) {
  const s = String(raw || '').trim();
  if (!s) return { ipa: '', rest: '' };
  let m = s.match(/^\/{1,2}([^\/]+)\/(.*)$/);
  let open = '/', close = '/';
  if (!m) {
    m = s.match(/^\[([^\]]+)\](.*)$/);
    open = '['; close = ']';
  }
  if (!m) return { ipa: s, rest: '' };
  let rest = m[2].replace(/^[\s\-–—:;,|]+/, '').trim();
  if (rest.endsWith('/') && !rest.slice(0, -1).includes('/')) rest = rest.slice(0, -1).trim();
  return { ipa: `${open}${m[1].trim()}${close}`, rest };
}

export function sanitizeCard(it) {
  const sp = splitIpa(it.ipa);
  const explanation = String(it.explanation || '') || sp.rest;
  return {
    id: it.id || nextCardId(),
    front: String(it.front || ''),
    back: String(it.back || ''),
    ipa: sp.ipa,
    explanation,
    sourceLabel: String(it.sourceLabel || 'Được thêm thủ công'),
    topic: String(it.topic || 'Unit 1').trim() || 'Unit 1',
    imageUrl: String(it.imageUrl || ''),
    deckKind: String(it.deckKind || (String(it.topic || '').startsWith('Giải phẫu · ') ? 'anatomy' : '')),
    anatomyRegion: String(it.anatomyRegion || ''),
    mastery: Number.isFinite(it.mastery) ? Math.max(0, Math.min(2, it.mastery)) : 0
  };
}

export function normalizeFolders(folders, items = []) {
  const set = new Set();
  if (Array.isArray(folders)) {
    folders.forEach(f => {
      const clean = String(f || '').trim();
      if (clean && clean !== 'ALL') set.add(clean);
    });
  }
  if (Array.isArray(items)) {
    items.forEach(it => {
      const topic = String(it?.topic || 'Unit 1').trim() || 'Unit 1';
      if (topic !== 'ALL') set.add(topic);
    });
  }
  return [...set];
}

export function dedupeQuizCards(cards) {
  const byKey = new Map();
  (cards || []).forEach(card => {
    const key = [card.front, card.back, card.topic]
      .map(v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ')).join('||');
    if (!key.replace(/\|/g, '')) return;
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, card); return; }
    const score = c => (c.mastery || 0) * 10 + (c.ipa ? 2 : 0) + (c.explanation ? 1 : 0) + (c.imageUrl ? 1 : 0);
    if (score(card) > score(prev)) byKey.set(key, { ...card, id: prev.id });
  });
  return [...byKey.values()];
}

export function loadQuizDeck() {
  const raw = readJsonStorage(DECK_STORAGE_KEY, []);
  if (Array.isArray(raw) && raw.length > 0) {
    return dedupeQuizCards(raw.map(sanitizeCard));
  }
  return [];
}

export let quizItems = loadQuizDeck();
export function setQuizItems(val) {
  quizItems = Array.isArray(val) ? val : [];
}

export let starredIds = new Set(readJsonStorage(STAR_STORAGE_KEY, []));
export function setStarredIds(val) {
  starredIds = val instanceof Set ? val : new Set(val || []);
}

export let customFolders = normalizeFolders(readJsonStorage(FOLDER_STORAGE_KEY, []), quizItems);
export function setCustomFolders(val) {
  customFolders = Array.isArray(val) ? val : [];
}

export function setStorageUid(uid) {
  const nextUid = String(uid || '').trim() || null;
  if (cloudSyncDebounceTimer) {
    clearTimeout(cloudSyncDebounceTimer);
    cloudSyncDebounceTimer = null;
  }
  currentStorageUid = nextUid;
  // Xóa key cũ không gắn uid để tránh rò rỉ dữ liệu chung giữa các tài khoản
  clearLegacySharedQuizStorage();

  if (!nextUid) {
    quizItems = loadQuizDeck();
    starredIds = new Set(readJsonStorage(STAR_STORAGE_KEY, []));
    customFolders = normalizeFolders(readJsonStorage(FOLDER_STORAGE_KEY, []), quizItems);
    activeUnitFolder = 'ALL';
    selectedDetailCardId = null;
    fcIndex = 0;
    fcFlipped = false;
    resetInteractiveModes();
    return;
  }

  quizItems = loadQuizDeck();
  starredIds = new Set(readJsonStorage(STAR_STORAGE_KEY, []));
  customFolders = normalizeFolders(readJsonStorage(FOLDER_STORAGE_KEY, []), quizItems);
  activeUnitFolder = 'ALL';
  selectedDetailCardId = null;
  fcIndex = 0;
  fcFlipped = false;
  resetInteractiveModes();
}

export let activeUnitFolder = 'ALL';
export function setActiveUnitFolder(val) {
  activeUnitFolder = val;
}

export let isAllCreateExpanded = false;
export function setIsAllCreateExpanded(val) {
  isAllCreateExpanded = Boolean(val);
}

export let expandedDeleteUnit = null;
export function setExpandedDeleteUnit(val) {
  expandedDeleteUnit = val;
}

export let masteryFilter = 'ALL'; // 'ALL' | '0' | '1' | '2'
export function setMasteryFilter(val) {
  masteryFilter = val;
}

export let sortOrder = 'DEFAULT'; // 'DEFAULT' | 'AZ'
export function setSortOrder(val) {
  sortOrder = val;
}

export let librarySearchQuery = '';
export function setLibrarySearchQuery(val) {
  librarySearchQuery = val;
}

export let isMainWordDropdownOpen = false;
export function setIsMainWordDropdownOpen(val) {
  isMainWordDropdownOpen = Boolean(val);
}

export let isPlayMenuOpen = false;
export function setIsPlayMenuOpen(val) {
  isPlayMenuOpen = Boolean(val);
}

export let isCreateFolderModalOpen = false;
export function setIsCreateFolderModalOpen(val) {
  isCreateFolderModalOpen = Boolean(val);
}

export let isEditZoneOpen = false;
export function setIsEditZoneOpen(val) {
  isEditZoneOpen = Boolean(val);
}

export let isMultiSelectMode = false;
export function setIsMultiSelectMode(val) {
  isMultiSelectMode = Boolean(val);
}

export let selectedCardIds = new Set();
export let editorMode = null; // null | 'create' | 'edit'
export function setEditorMode(val) {
  editorMode = val;
}

export let editingCardId = null;
export function setEditingCardId(val) {
  editingCardId = val;
}

export let selectedDetailCardId = null;
export function setSelectedDetailCardId(val) {
  selectedDetailCardId = val;
}

export let draftImageData = '';
export function setDraftImageData(val) {
  draftImageData = val;
}

export let lastWordListScrollTop = 0;
export let lastEditDropdownScrollTop = 0;
export function setLastEditDropdownScrollTop(val) {
  lastEditDropdownScrollTop = val;
}

export let editSearchQuery = '';
export function setEditSearchQuery(val) {
  editSearchQuery = val;
}

export let editUnitFilter = 'ALL';
export function setEditUnitFilter(val) {
  editUnitFilter = val;
}

export let editSortOrder = 'DEFAULT'; // 'DEFAULT' | 'AZ'
export function setEditSortOrder(val) {
  editSortOrder = val;
}

export let isEditWordDropdownOpen = false;
export function setIsEditWordDropdownOpen(val) {
  isEditWordDropdownOpen = Boolean(val);
}

export let isEditUnitDropdownOpen = false;
export function setIsEditUnitDropdownOpen(val) {
  isEditUnitDropdownOpen = Boolean(val);
}

// Cấu hình chọn từ chủ động cho từng chế độ chơi
export let playPickerConfig = {
  mode: null, // 'learn' | 'spell' | 'match' | 'game' | 'random'
  selectedIds: new Set(),
  search: '',
  mastery: 'ALL',
  errorMsg: ''
};
export let activeSessionCardIds = null; // null = dùng toàn bộ pool lọc hiện tại; Array = chỉ dùng danh sách từ đã chọn
export function setActiveSessionCardIds(val) {
  activeSessionCardIds = val;
}

export let randomGameState = null;
export function setRandomGameState(val) {
  randomGameState = val;
}

// Trạng thái phòng học Flashcard
export let fcDeck = [];
export function setFcDeck(val) {
  fcDeck = Array.isArray(val) ? val : [];
}

export let fcIndex = 0;
export function setFcIndex(val) {
  fcIndex = val;
}

export let fcFlipped = false;
export function setFcFlipped(val) {
  fcFlipped = Boolean(val);
}

export let fcVoiceLang = 'en-US';
export function setFcVoiceLang(val) {
  fcVoiceLang = val;
}

export let fcSpeechRate = 1.0;
export function setFcSpeechRate(val) {
  fcSpeechRate = val;
}

export let fcAutoPlayTimer = null;
export function setFcAutoPlayTimer(val) {
  fcAutoPlayTimer = val;
}

// Trạng thái Learn / Spell / Match / Game
export let learnState = null;
export function setLearnState(val) {
  learnState = val;
}

export let spellState = null;
export function setSpellState(val) {
  spellState = val;
}

export let matchState = null;
export function setMatchState(val) {
  matchState = val;
}

export let matchClockTimer = null;
export function setMatchClockTimer(val) {
  matchClockTimer = val;
}

export let gameState = null;
export function setGameState(val) {
  gameState = val;
}

export let gameClockTimer = null;
export function setGameClockTimer(val) {
  gameClockTimer = val;
}

let cloudSyncDebounceTimer = null;

export function captureLibraryScroll() {
  const stageEl = document.getElementById('quiz-stage');
  if (stageEl) {
    lastWordListScrollTop = stageEl.scrollTop;
  }
  const editDropEl = document.getElementById('fc-edit-word-dropdown-list');
  if (editDropEl) {
    lastEditDropdownScrollTop = editDropEl.scrollTop;
  }
}

export function captureEditDropdownScroll() {
  const editDropEl = document.getElementById('fc-edit-word-dropdown-list');
  if (editDropEl) {
    lastEditDropdownScrollTop = editDropEl.scrollTop;
  }
}

export function restoreEditDropdownScroll() {
  requestAnimationFrame(() => {
    const editDropEl = document.getElementById('fc-edit-word-dropdown-list');
    if (editDropEl && lastEditDropdownScrollTop > 0) {
      editDropEl.scrollTop = lastEditDropdownScrollTop;
    }
  });
}

export function restoreLibraryScroll(scrollEditorIntoView = false) {
  requestAnimationFrame(() => {
    const stageEl = document.getElementById('quiz-stage');
    if (stageEl && lastWordListScrollTop > 0) {
      stageEl.scrollTop = lastWordListScrollTop;
    }
    const editDropEl = document.getElementById('fc-edit-word-dropdown-list');
    if (editDropEl && lastEditDropdownScrollTop > 0) {
      editDropEl.scrollTop = lastEditDropdownScrollTop;
    }
    if (scrollEditorIntoView && editorMode && !isEditWordDropdownOpen) {
      const editorEl = document.getElementById('fc-inline-editor');
      if (editorEl) {
        editorEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  });
}

function localDateKey(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDailyGoalTarget() {
  const n = parseInt(localStorage.getItem(scopedStorageKey(DAILY_GOAL_KEY)) || '15', 10);
  return Number.isFinite(n) && n > 0 ? n : 15;
}

export function setDailyGoalTarget(val) {
  const n = Math.max(5, Math.min(200, parseInt(val, 10) || 15));
  try { localStorage.setItem(scopedStorageKey(DAILY_GOAL_KEY), String(n)); } catch (_) {}
  return n;
}

export function getDailyLogMap() {
  const raw = readJsonStorage(DAILY_LOG_KEY, {});
  return raw && typeof raw === 'object' ? raw : {};
}

function bumpDailyLog(actionsDelta = 1, expDelta = 0) {
  const today = localDateKey(0);
  const log = getDailyLogMap();
  const cur = log[today] || { actions: 0, exp: 0 };
  log[today] = {
    actions: (cur.actions || 0) + actionsDelta,
    exp: (cur.exp || 0) + expDelta
  };
  // Giữ gọn 45 ngày gần nhất để localStorage luôn nhẹ
  const keys = Object.keys(log).sort();
  if (keys.length > 45) {
    keys.slice(0, keys.length - 45).forEach(k => { delete log[k]; });
  }
  writeJsonStorage(DAILY_LOG_KEY, log);
  return log[today];
}

export function getStreakMeta() {
  const today = localDateKey(0);
  const yesterday = localDateKey(-1);
  const raw = readJsonStorage(STREAK_STORAGE_KEY, {});
  const active = raw.lastDate === today || raw.lastDate === yesterday;
  const count = active ? (raw.count || 1) : 0;
  const best = Math.max(count, raw.best || 0);
  const freezes = Math.max(0, Math.min(2, raw.freezes || 0));
  const log = getDailyLogMap();
  const todayEntry = log[today] || { actions: 0, exp: 0 };
  const goal = getDailyGoalTarget();
  return {
    count,
    best,
    freezes,
    lastDate: raw.lastDate || null,
    learnedToday: raw.lastDate === today,
    todayActions: todayEntry.actions || 0,
    todayExp: todayEntry.exp || 0,
    goal
  };
}

export function buyStreakFreeze() {
  return buyFreezeCore();
}

export function getRecent7DaysActivity() {
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const log = getDailyLogMap();
  const streakRaw = readJsonStorage(STREAK_STORAGE_KEY, {});
  const goal = getDailyGoalTarget();
  const days = [];
  for (let i = -6; i <= 0; i++) {
    const key = localDateKey(i);
    const d = new Date(Date.now() + i * 86400000);
    const entry = log[key] || { actions: 0, exp: 0 };
    const active = (entry.actions || 0) > 0 || (i === 0 && streakRaw.lastDate === key);
    days.push({
      date: key,
      label: i === 0 ? 'Nay' : labels[d.getDay()],
      isToday: i === 0,
      actions: entry.actions || 0,
      exp: entry.exp || 0,
      active,
      goalMet: (entry.actions || 0) >= goal
    });
  }
  return days;
}

export function recordDailyActivity(expGained = 5) {
  // Ủy quyền cho study-core để Azota/Quiz/Hồ sơ dùng chung một streak/EXP.
  // expGained ở đây chỉ là EXP hiển thị trong nhật ký ngày; EXP tổng do
  // nơi gọi cộng riêng (Learn) hoặc mặc định +5 khi chấm thẻ.
  const stats = recordStudyActivity({ exp: 0, actions: 1, source: 'quiz' });
  return stats.streak;
}

export function getUnifiedStudyStats() {
  return getStudyStats();
}

export function getDailyStreak() {
  return getStreakMeta().count;
}

export function getBestGameScore() {
  const val = parseInt(localStorage.getItem(scopedStorageKey(GAME_BEST_KEY)) || '0', 10);
  return Number.isFinite(val) ? val : 0;
}

export function saveBestGameScore(score) {
  const prev = getBestGameScore();
  if (score > prev) {
    try {
      localStorage.setItem(scopedStorageKey(GAME_BEST_KEY), String(score));
    } catch (_) {}
    return score;
  }
  return prev;
}

export function scheduleCloudSync(delayMs = 250) {
  if (cloudSyncDebounceTimer) clearTimeout(cloudSyncDebounceTimer);
  cloudSyncDebounceTimer = setTimeout(() => {
    cloudSyncDebounceTimer = null;
    cloudSyncTrigger();
  }, delayMs);
}

export function saveQuizDeck(sync = true) {
  const saved = writeJsonStorage(DECK_STORAGE_KEY, quizItems);
  if (!saved) showLibraryToast('Không lưu được bộ thẻ trên máy. Hãy kiểm tra dung lượng hoặc sao lưu dữ liệu.', 7000);
  if (sync) scheduleCloudSync();
  return saved;
}

export function saveStarred(sync = true) {
  writeJsonStorage(STAR_STORAGE_KEY, [...starredIds]);
  if (sync) scheduleCloudSync();
}

export function saveCustomFolders(sync = true) {
  customFolders = normalizeFolders(customFolders, quizItems);
  writeJsonStorage(FOLDER_STORAGE_KEY, customFolders);
  if (sync) scheduleCloudSync();
}

export function clearTimerRef(refName) {
  if (refName === 'fcAutoPlayTimer' && fcAutoPlayTimer) {
    clearInterval(fcAutoPlayTimer);
    fcAutoPlayTimer = null;
  } else if (refName === 'matchClockTimer' && matchClockTimer) {
    clearInterval(matchClockTimer);
    matchClockTimer = null;
  } else if (refName === 'gameClockTimer' && gameClockTimer) {
    clearInterval(gameClockTimer);
    gameClockTimer = null;
  }
}

export function stopAllQuizTimers() {
  clearTimerRef('fcAutoPlayTimer');
  clearTimerRef('matchClockTimer');
  clearTimerRef('gameClockTimer');
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function resetInteractiveModes() {
  learnState = null;
  spellState = null;
  matchState = null;
  gameState = null;
  randomGameState = null;
  playPickerConfig.mode = null;
  playPickerConfig.errorMsg = '';
  clearTimerRef('matchClockTimer');
  clearTimerRef('gameClockTimer');
}

export function getAllUnits() {
  const counts = {};
  normalizeFolders(customFolders, quizItems).forEach(u => {
    counts[u] = 0;
  });
  quizItems.forEach(it => {
    const u = String(it.topic || 'Unit 1').trim() || 'Unit 1';
    counts[u] = (counts[u] || 0) + 1;
  });
  return counts;
}

export function setCardMastery(id, level, { source = 'quiz', exp = 0 } = {}) {
  const idx = quizItems.findIndex(it => it.id === id);
  if (idx < 0) return;
  const lvl = Math.max(0, Math.min(2, level));
  quizItems[idx].mastery = lvl;
  saveQuizDeck();
  recordStudyActivity({ exp, actions: 1, source });
  // SRS cho từ khó: chưa học/đang nhớ -> mai ôn lại; đã thuộc -> giãn dần.
  scheduleReview(`word:${id}`, { type: 'word', correct: lvl === 2, title: quizItems[idx].front });
}

export function speakText(text, lang = 'en-US', rate = fcSpeechRate) {
  if (!('speechSynthesis' in window) || !text) return;
  window.speechSynthesis.cancel();
  const cleanText = String(text).replace(/\s+/g, ' ').trim();
  if (!cleanText) return;
  const utter = new SpeechSynthesisUtterance(cleanText);
  utter.lang = lang;
  // Giọng trầm, lạnh, đều kiểu Mikasa: giọng nữ + hạ cao độ + chậm lại một chút.
  utter.pitch = 0.72;
  utter.rate = Math.max(0.6, rate * 0.92);
  const voices = window.speechSynthesis.getVoices() || [];
  const langPrefix = String(lang).slice(0, 2).toLowerCase();
  const femaleHints = ['female', 'woman', 'zira', 'aria', 'jenny', 'samantha', 'google uk english female', 'linh', 'hoai', 'mai'];
  const pick = voices.find(v => v.lang?.toLowerCase().startsWith(langPrefix) && femaleHints.some(h => v.name.toLowerCase().includes(h)))
    || voices.find(v => v.lang?.toLowerCase() === String(lang).toLowerCase())
    || voices.find(v => v.lang?.toLowerCase().startsWith(langPrefix));
  if (pick) utter.voice = pick;
  window.speechSynthesis.speak(utter);
}

export function renderMathIfReady(container) {
  if (window.renderMathInElement && container) {
    window.renderMathInElement(container, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getFilteredSourceList(onlyStarred = false) {
  let list = [...quizItems];
  if (activeUnitFolder !== 'ALL') {
    list = list.filter(it => (String(it.topic || 'Unit 1').trim() || 'Unit 1') === activeUnitFolder);
  }
  if (onlyStarred || currentQuizTab === 'starred') {
    list = list.filter(it => starredIds.has(it.id));
  }
  if (masteryFilter !== 'ALL') {
    const targetLvl = parseInt(masteryFilter, 10);
    list = list.filter(it => (it.mastery || 0) === targetLvl);
  }
  if (sortOrder === 'AZ') {
    list.sort((a, b) => (a.front || '').localeCompare(b.front || '', 'vi', { sensitivity: 'base' }));
  }
  return list;
}

export function getSearchedLibraryList(sourceList) {
  const q = String(librarySearchQuery || '').trim().toLowerCase();
  if (!q) return sourceList;
  return sourceList.filter(it => {
    const hay = `${it.front || ''} ${it.back || ''} ${it.ipa || ''} ${it.explanation || ''} ${it.topic || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function showLibraryToast(msg, duration = 2400) {
  if (!msg) return;
  const existing = document.getElementById('fc-library-toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.id = 'fc-library-toast';
  toast.setAttribute('role', 'status');
  toast.className = 'fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-sky-300/45 text-xs font-bold text-white shadow-2xl';
  toast.style.cssText = 'z-index:1001;max-width:min(26rem,90vw);background:#253833;color:#fff;font-size:14px';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, duration);
}

export function getActivePlayPool() {
  const base = getFilteredSourceList(false);
  if (Array.isArray(activeSessionCardIds) && activeSessionCardIds.length > 0) {
    const pickedSet = new Set(activeSessionCardIds);
    const chosen = quizItems.filter(it => pickedSet.has(it.id));
    if (chosen.length > 0) return chosen;
  }
  return base;
}

export function getModeLabel(mode) {
  if (mode === 'learn') return 'Learn';
  if (mode === 'spell') return 'Spell';
  if (mode === 'match') return 'Match';
  if (mode === 'game') return 'Chơi game';
  if (mode === 'random') return 'Random trò chơi';
  return 'Chơi';
}

export function getMinWordsForMode(mode) {
  if (mode === 'match' || mode === 'game') return 2;
  return 1;
}

export function getMasteryLabelText(level) {
  if (level === 2) return '✓ Đã thuộc';
  if (level === 1) return '◐ Đang nhớ';
  return '★ Chưa học';
}

export function renderEmptyPoolCard(message, backBtnId, backLabel = '← Quay lại Từ của tôi') {
  return `
    <div class="p-6 rounded-2xl bg-slate-950/35 border border-white/15 text-center space-y-3">
      <p class="text-sm font-bold text-amber-200 text-crisp">${escapeHtml(message)}</p>
      <button type="button" id="${escapeHtml(backBtnId)}" class="px-5 py-2 rounded-full text-xs font-extrabold bg-sky-200 text-slate-950">${escapeHtml(backLabel)}</button>
    </div>
  `;
}

export function returnToLibrary() {
  stopAllQuizTimers();
  document.getElementById('quiz-mode-container')?.classList.remove('quiz-focus', 'quiz-summary');
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
  document.documentElement.style.height = '';
  document.body.style.height = '';
  currentQuizTab = 'library';
  isPlayMenuOpen = false;
  playPickerConfig.mode = null;
  playPickerConfig.errorMsg = '';
  syncQuizViewportLock('library');
  playPickerConfig.mode = null;
  playPickerConfig.errorMsg = '';
  activeSessionCardIds = null;
  randomGameState = null;
  learnState = null;
  spellState = null;
  matchState = null;
  gameState = null;
  triggerSubTabSync();
  triggerQuizRender();
}
