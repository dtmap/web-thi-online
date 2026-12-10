import {
  gameState,
  setGameState,
  gameClockTimer,
  setGameClockTimer,
  setCurrentQuizTab,
  clearTimerRef,
  stopAllQuizTimers,
  resetInteractiveModes,
  setCardMastery,
  renderMathIfReady,
  escapeHtml,
  getActivePlayPool,
  getBestGameScore,
  saveBestGameScore,
  renderEmptyPoolCard,
  returnToLibrary,
  triggerQuizRender,
  triggerSubTabSync
} from '../state.js';

const GAME_CHUNK_SIZE = 12;
const GAME_DURATION_SECONDS = 45;
const BASE_POINTS = 10;
const STREAK_BONUS_STEP = 5;
const STREAK_BONUS_CAP = 20;
const WRONG_PENALTY = 5;

let isDelegationBound = false;
let isKeyboardBound = false;
let isRoundAdvancing = false;

function shuffleArray(arr) {
  const copy = Array.isArray(arr) ? [...arr] : [];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildChunks(items, size = GAME_CHUNK_SIZE) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function normalizeMatchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBigrams(str) {
  const s = normalizeMatchText(str).replace(/\s+/g, '');
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) {
    set.add(s.slice(i, i + 2));
  }
  return set;
}

function computeConfusabilityScore(target, candidate, field = 'back') {
  const tRaw = String(target?.[field] || '').trim();
  const cRaw = String(candidate?.[field] || '').trim();
  const tNorm = normalizeMatchText(tRaw);
  const cNorm = normalizeMatchText(cRaw);
  if (!tNorm || !cNorm) return 0;

  let score = 0;

  // 1. Cùng nhóm / sub-topic nhỏ (nếu có)
  if (target.topic && candidate.topic && target.topic === candidate.topic) {
    score += 3.5;
  }

  // 2. Trùng từ khóa tiếng Việt / tiếng Anh trong nghĩa (vd: cùng bắt đầu bằng "xương...", "cơ...", "viêm...", "sự...")
  const tWords = tNorm.split(' ').filter(w => w.length >= 2);
  const cWords = cNorm.split(' ').filter(w => w.length >= 2);
  const cWordSet = new Set(cWords);
  let sharedWords = 0;
  for (const w of tWords) {
    if (cWordSet.has(w)) sharedWords += 1;
  }
  if (sharedWords > 0) {
    score += (sharedWords / Math.max(tWords.length, cWords.length)) * 6;
  }

  // Trùng từ đầu tiên (rất dễ nhầm loại từ / nhóm giải phẫu: "xương đòn" vs "xương bả vai")
  if (tWords.length > 0 && cWords.length > 0 && tWords[0] === cWords[0]) {
    score += 2.5;
  }

  // 3. Độ tương đồng ký tự (bigram Dice coefficient - bắt từ gần mặt chữ / gần âm)
  const tBi = getBigrams(tNorm);
  const cBi = getBigrams(cNorm);
  if (tBi.size > 0 && cBi.size > 0) {
    let inter = 0;
    for (const bg of tBi) {
      if (cBi.has(bg)) inter += 1;
    }
    score += ((2 * inter) / (tBi.size + cBi.size)) * 4;
  }

  // 4. Độ dài tương đương nhau (tránh 1 đáp án quá dài/quá ngắn lộ liễu)
  const lenRatio = Math.min(tNorm.length, cNorm.length) / Math.max(tNorm.length, cNorm.length);
  score += lenRatio * 2;

  // Thêm chút ngẫu nhiên nhẹ để mỗi lần chơi không bị rập khuôn y hệt 100%
  return score + Math.random() * 1.25;
}

function pickConfusingDistractors(target, unitPool, count = 3, field = 'back') {
  const safePool = Array.isArray(unitPool) ? unitPool : [];
  const targetVal = String(target?.[field] || '').trim().toLowerCase();
  const seen = new Set([targetVal]);

  const candidates = safePool.filter(it => {
    if (!it || it.id === target.id) return false;
    const val = String(it[field] || '').trim().toLowerCase();
    return Boolean(val) && val !== targetVal;
  });

  const ranked = candidates
    .map(cand => ({ cand, score: computeConfusabilityScore(target, cand, field) }))
    .sort((a, b) => b.score - a.score);

  const picked = [];
  for (const { cand } of ranked) {
    const key = String(cand[field] || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picked.push(cand);
    if (picked.length >= count) break;
  }

  // Fallback nếu unit ít hơn 4 từ khác nghĩa nhau: vẫn chỉ lấy trong unitPool đó
  if (picked.length < count) {
    for (const cand of shuffleArray(safePool.filter(it => it && it.id !== target.id && it[field]))) {
      if (picked.length >= count) break;
      if (!picked.some(d => d.id === cand.id)) {
        picked.push(cand);
      }
    }
  }

  return picked;
}

function buildGameOptions(target, unitPool) {
  const distractors = pickConfusingDistractors(target, unitPool, 3, 'back');
  return shuffleArray([target, ...distractors]);
}

function pickNextGameRound() {
  if (!gameState || !Array.isArray(gameState.pool) || gameState.pool.length === 0) return;

  let target = null;
  if (Array.isArray(gameState.retryQueue) && gameState.retryQueue.length > 0) {
    if (gameState.retryQueue.length > 1 && gameState.current && gameState.retryQueue[0].id === gameState.current.id) {
      const first = gameState.retryQueue.shift();
      gameState.retryQueue.push(first);
    }
    target = gameState.retryQueue[0];
  } else {
    const recentSet = gameState.recentIds || new Set();
    const candidates = gameState.pool.filter((it) => it && !recentSet.has(it.id));
    const sourceList = candidates.length > 0 ? candidates : gameState.pool;
    target = sourceList[Math.floor(Math.random() * sourceList.length)];
  }

  if (!gameState.recentIds) gameState.recentIds = new Set();
  gameState.recentIds.add(target.id);
  if (gameState.recentIds.size >= Math.max(2, gameState.pool.length - 1)) {
    gameState.recentIds.clear();
    gameState.recentIds.add(target.id);
  }

  const unitPool = Array.isArray(gameState.fullPool) && gameState.fullPool.length > 0
    ? gameState.fullPool
    : gameState.pool;

  gameState.current = target;
  gameState.options = buildGameOptions(target, unitPool);
  isRoundAdvancing = false;
}

function finishGameSession() {
  if (!gameState) return;
  gameState.timeLeft = 0;
  gameState.gameOver = true;
  clearTimerRef('gameClockTimer');
  saveBestGameScore(gameState.score);
  triggerQuizRender();
}

function startGameClock() {
  clearTimerRef('gameClockTimer');
  const timer = setInterval(() => {
    if (!gameState || gameState.gameOver) {
      clearTimerRef('gameClockTimer');
      return;
    }
    gameState.timeLeft -= 1;
    const tEl = document.getElementById('game-time-label');
    if (tEl) tEl.textContent = `${Math.max(0, gameState.timeLeft)}s`;

    const statusEl = document.getElementById('quiz-status-text');
    if (statusEl && !gameState.gameOver) {
      const bestScore = getBestGameScore();
      statusEl.innerText = `Chơi game • Cụm ${gameState.chunkIndex + 1}/${gameState.chunks.length} • Điểm ${gameState.score} • Kỷ lục ${bestScore} • ${Math.max(0, gameState.timeLeft)}s`;
    }

    if (gameState.timeLeft <= 0) {
      finishGameSession();
    }
  }, 1000);
  setGameClockTimer(timer);
}

function initGameChunk(chunkIndex) {
  if (!gameState || !Array.isArray(gameState.chunks) || gameState.chunks.length === 0) return;
  const safeIdx = Math.max(0, Math.min(chunkIndex, gameState.chunks.length - 1));
  const chunkCards = gameState.chunks[safeIdx] || [];
  gameState.chunkIndex = safeIdx;
  gameState.pool = shuffleArray(chunkCards);
  gameState.retryQueue = [];
  gameState.missedIds = new Set();
  gameState.score = 0;
  gameState.streak = 0;
  gameState.correctRounds = 0;
  gameState.wrongRounds = 0;
  gameState.timeLeft = GAME_DURATION_SECONDS;
  gameState.gameOver = false;
  gameState.current = null;
  gameState.options = [];
  gameState.feedback = '';
  gameState.recentIds = new Set();
  isRoundAdvancing = false;
  pickNextGameRound();
  startGameClock();
}

function handleGameOptionPick(optionIndex) {
  if (!gameState || gameState.gameOver || isRoundAdvancing) return;
  const idx = Number(optionIndex);
  if (Number.isNaN(idx) || idx < 0 || idx >= gameState.options.length) return;

  const current = gameState.current;
  const picked = gameState.options[idx];
  if (!current || !picked) return;

  isRoundAdvancing = true;
  if (picked.id === current.id) {
    gameState.streak += 1;
    const bonus = Math.min(STREAK_BONUS_CAP, Math.max(0, (gameState.streak - 1) * STREAK_BONUS_STEP));
    const gained = BASE_POINTS + bonus;
    gameState.score += gained;
    gameState.correctRounds = (gameState.correctRounds || 0) + 1;
    gameState.feedback = `✓ +${gained} điểm!`;
    gameState.retryQueue = (gameState.retryQueue || []).filter(it => it.id !== current.id);
    setCardMastery(current.id, Math.max(Number(current.mastery || 0), 1));
  } else {
    gameState.streak = 0;
    gameState.score = Math.max(0, gameState.score - WRONG_PENALTY);
    gameState.wrongRounds = (gameState.wrongRounds || 0) + 1;
    gameState.missedIds.add(current.id);
    if (!gameState.retryQueue.some(it => it.id === current.id)) {
      gameState.retryQueue.push(current);
    }
    gameState.feedback = `✕ Đáp án: ${current.back} (sẽ lặp lại tới khi đúng)`;
  }

  saveBestGameScore(gameState.score);
  pickNextGameRound();
  triggerQuizRender();
  setTimeout(() => {
    isRoundAdvancing = false;
  }, 60);
}

function bindGameInteractionsOnce() {
  if (!isDelegationBound) {
    isDelegationBound = true;
    document.addEventListener('click', (event) => {
      const stage = document.getElementById('quiz-stage');
      if (!stage || !stage.contains(event.target)) return;

      const optBtn = event.target.closest('[data-game-opt]');
      if (optBtn) {
        event.preventDefault();
        handleGameOptionPick(optBtn.getAttribute('data-game-opt'));
        return;
      }

      if (event.target.closest('#game-next-chunk')) {
        event.preventDefault();
        if (gameState) {
          initGameChunk(gameState.chunkIndex + 1);
          triggerQuizRender();
        }
        return;
      }

      if (event.target.closest('#game-restart')) {
        event.preventDefault();
        if (gameState) {
          initGameChunk(gameState.chunkIndex);
          triggerQuizRender();
        } else {
          startGameMode();
        }
        return;
      }

      if (event.target.closest('#game-go-lib') || event.target.closest('#game-back-lib')) {
        event.preventDefault();
        returnToLibrary();
      }
    });
  }

  if (!isKeyboardBound) {
    isKeyboardBound = true;
    document.addEventListener('keydown', (event) => {
      if (!gameState || gameState.gameOver || !Array.isArray(gameState.options) || gameState.options.length === 0) return;
      const stage = document.getElementById('quiz-stage');
      if (!stage || stage.offsetParent === null) return;

      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      if (['1', '2', '3', '4'].includes(event.key)) {
        const idx = parseInt(event.key, 10) - 1;
        if (idx >= 0 && idx < gameState.options.length) {
          event.preventDefault();
          handleGameOptionPick(idx);
        }
      }
    });
  }
}

export function startGameMode(chunkIdx = 0) {
  stopAllQuizTimers();
  setCurrentQuizTab('game');
  resetInteractiveModes();
  bindGameInteractionsOnce();
  isRoundAdvancing = false;

  const pool = getActivePlayPool();
  if (!pool || pool.length < 2) {
    triggerSubTabSync();
    triggerQuizRender();
    return;
  }

  const chunks = buildChunks(pool, GAME_CHUNK_SIZE);
  setGameState({
    fullPool: pool,
    chunks,
    chunkIndex: 0,
    pool: [],
    retryQueue: [],
    missedIds: new Set(),
    score: 0,
    streak: 0,
    correctRounds: 0,
    wrongRounds: 0,
    timeLeft: GAME_DURATION_SECONDS,
    gameOver: false,
    current: null,
    options: [],
    feedback: '',
    recentIds: new Set()
  });
  initGameChunk(chunkIdx);

  triggerSubTabSync();
  triggerQuizRender();
}

export function renderGameMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  bindGameInteractionsOnce();

  if (!gameState || !Array.isArray(gameState.chunks) || gameState.chunks.length === 0 || gameState.pool.length < 2) {
    if (statusEl) statusEl.innerText = 'Chơi game • Cần ít nhất 2 từ';
    stage.innerHTML = renderEmptyPoolCard(
      'Cần ít nhất 2 từ vựng để bắt đầu Chơi game tốc độ.',
      'game-back-lib'
    );
    return;
  }

  const totalChunks = gameState.chunks.length;
  const curChunk = gameState.chunkIndex;
  const hasNextChunk = curChunk + 1 < totalChunks;

  const bestScore = getBestGameScore();
  if (statusEl) {
    statusEl.innerText = `Chơi game • Cụm ${curChunk + 1}/${totalChunks} • Điểm ${gameState.score} • Kỷ lục ${bestScore} • ${gameState.timeLeft}s`;
  }

  if (gameState.gameOver) {
    clearTimerRef('gameClockTimer');
    const isNewRecord = gameState.score > 0 && gameState.score >= bestScore;

    stage.innerHTML = `
      <div class="space-y-3">
        <div class="p-6 rounded-3xl bg-slate-950/55 border border-white/20 text-center space-y-4">
          <div class="text-3xl">${isNewRecord ? '👑' : '🏆'}</div>
          <h4 class="text-lg font-extrabold text-white text-crisp">Hết giờ Cụm ${curChunk + 1}/${totalChunks}! Điểm của chọng: <span class="text-amber-300">${gameState.score}</span></h4>
          <p class="text-xs sm:text-sm text-white/80">
            Kỷ lục cá nhân: <strong class="text-emerald-300">${bestScore} điểm</strong>
            ${(gameState.correctRounds || gameState.wrongRounds)
              ? ` • Đúng: <strong class="text-sky-200">${gameState.correctRounds || 0}</strong> • Sai: <strong class="text-rose-300">${gameState.wrongRounds || 0}</strong>`
              : ''}
          </p>
          <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
            ${hasNextChunk ? `<button type="button" id="game-next-chunk" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-sky-300 to-emerald-200 text-slate-950">Sang Cụm ${curChunk + 2}/${totalChunks} →</button>` : ''}
            <button type="button" id="game-restart" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">Chơi lại cụm này</button>
            <button type="button" id="game-go-lib" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white/80">← Từ của tuii</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const current = gameState.current;
  if (!current) {
    pickNextGameRound();
  }
  const activeCard = gameState.current;
  if (!activeCard) return;

  const isLowTime = gameState.timeLeft <= 10;
  const isRetryCard = Array.isArray(gameState.retryQueue) && gameState.retryQueue.some(it => it.id === activeCard.id);

  stage.innerHTML = `
    <div class="space-y-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-bold text-amber-200">⭐ Điểm: ${gameState.score} (🔥 ${gameState.streak})</span>
        <span class="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-bold text-emerald-200">🏆 Kỷ lục: ${bestScore}</span>
        <span class="px-3 py-1 rounded-full ${isLowTime ? 'bg-rose-600/35 border-rose-300 animate-pulse' : 'bg-rose-500/20 border-rose-300/35'} border font-extrabold text-rose-200">⏱ <span id="game-time-label">${gameState.timeLeft}s</span></span>
      </div>

      <div class="p-5 rounded-3xl bg-slate-950/50 border border-white/15 text-center space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-200/80">
          <span>Cụm ${curChunk + 1}/${totalChunks} • ${escapeHtml(activeCard.topic || 'Tốc độ')}</span>
          <span>${isRetryCard ? '↻ Từ sai lặp lại' : 'Chọn nhanh nghĩa đúng'}</span>
        </div>
        <div class="text-xl sm:text-2xl font-extrabold text-white text-crisp fc-math-target">${escapeHtml(activeCard.front)}</div>
        ${activeCard.ipa ? `<div class="text-xs text-sky-200/85">${escapeHtml(activeCard.ipa)}</div>` : ''}
        ${gameState.feedback ? `<div class="text-xs font-bold pt-1 ${gameState.feedback.startsWith('✓') ? 'text-emerald-300' : 'text-rose-300'}">${escapeHtml(gameState.feedback)}</div>` : ''}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        ${gameState.options.map((opt, i) => `
          <button type="button" data-game-opt="${i}" class="p-3.5 rounded-2xl bg-white/[0.07] hover:bg-sky-400/20 border border-white/15 hover:border-sky-300/60 transition text-left text-xs sm:text-sm font-bold text-white fc-math-target flex items-center gap-2.5">
            <span class="w-6 h-6 rounded-full bg-white/10 border border-white/15 text-[11px] font-extrabold flex items-center justify-center shrink-0">${i + 1}</span>
            <span class="min-w-0 break-words">${escapeHtml(opt.back)}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;

  if (window.renderMathInElement) {
    renderMathIfReady(stage);
  }
}
