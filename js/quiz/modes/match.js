import {
  matchState,
  setMatchState,
  matchClockTimer,
  setMatchClockTimer,
  quizItems,
  setCurrentQuizTab,
  clearTimerRef,
  stopAllQuizTimers,
  resetInteractiveModes,
  setCardMastery,
  renderMathIfReady,
  escapeHtml,
  getActivePlayPool,
  renderEmptyPoolCard,
  returnToLibrary,
  triggerQuizRender,
  triggerSubTabSync
} from '../state.js';

const MATCH_CHUNK_SIZE = 6;

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildChunks(items, size = MATCH_CHUNK_SIZE) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function startMatchClock() {
  clearTimerRef('matchClockTimer');
  const timer = setInterval(() => {
    if (!matchState || matchState.completed) return;
    matchState.seconds += 1;
    const secEl = document.getElementById('match-timer-label');
    if (secEl) secEl.textContent = `${matchState.seconds}s`;
  }, 1000);
  setMatchClockTimer(timer);
}

function initMatchChunk(chunkIndex) {
  if (!matchState || !Array.isArray(matchState.chunks) || matchState.chunks.length === 0) return;
  const safeIdx = Math.max(0, Math.min(chunkIndex, matchState.chunks.length - 1));
  const picked = matchState.chunks[safeIdx] || [];
  const tiles = [];
  picked.forEach(item => {
    tiles.push({
      uid: `front_${item.id}`,
      pairId: item.id,
      kind: 'front',
      text: item.front,
      matched: false
    });
    tiles.push({
      uid: `back_${item.id}`,
      pairId: item.id,
      kind: 'back',
      text: item.back,
      matched: false
    });
  });

  matchState.chunkIndex = safeIdx;
  matchState.tiles = shuffleArray(tiles);
  matchState.selectedUid = null;
  matchState.wrongPair = null;
  matchState.missedPairIds = new Set();
  matchState.matchedCount = 0;
  matchState.totalPairs = picked.length;
  matchState.seconds = 0;
  matchState.completed = false;
  startMatchClock();
}

export function startMatchMode(chunkIdx = 0) {
  stopAllQuizTimers();
  setCurrentQuizTab('match');
  resetInteractiveModes();
  const pool = getActivePlayPool();
  if (!pool || pool.length < 2) {
    triggerSubTabSync();
    triggerQuizRender();
    return;
  }

  const chunks = buildChunks(pool, MATCH_CHUNK_SIZE);
  setMatchState({
    fullPool: pool,
    chunks,
    chunkIndex: 0,
    tiles: [],
    selectedUid: null,
    wrongPair: null,
    missedPairIds: new Set(),
    matchedCount: 0,
    totalPairs: 0,
    seconds: 0,
    completed: false
  });
  initMatchChunk(chunkIdx);

  triggerSubTabSync();
  triggerQuizRender();
}

export function renderMatchMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  if (!matchState || !Array.isArray(matchState.chunks) || matchState.chunks.length === 0 || matchState.tiles.length === 0) {
    if (statusEl) statusEl.innerText = 'Match • Cần ít nhất 2 từ';
    stage.innerHTML = renderEmptyPoolCard(
      'Cần ít nhất 2 từ vựng trong nhóm để chơi ghép cặp Match.',
      'match-back-lib'
    );
    document.getElementById('match-back-lib').onclick = returnToLibrary;
    return;
  }

  const totalChunks = matchState.chunks.length;
  const curChunk = matchState.chunkIndex;
  const hasNextChunk = curChunk + 1 < totalChunks;

  if (statusEl) {
    statusEl.innerText = `Match • Cụm ${curChunk + 1}/${totalChunks} • Đã ghép ${matchState.matchedCount}/${matchState.totalPairs} cặp • ${matchState.seconds}s`;
  }

  if (matchState.completed) {
    clearTimerRef('matchClockTimer');
    stage.innerHTML = `
      <div class="space-y-3">
        <div class="p-6 rounded-3xl bg-slate-950/50 border border-white/20 text-center space-y-4">
          <div class="text-3xl">⚡</div>
          <h4 class="text-lg font-extrabold text-white text-crisp">Xong Cụm ${curChunk + 1}/${totalChunks} trong ${matchState.seconds} giây!</h4>
          <p class="text-xs sm:text-sm text-white/80">Đã ghép đúng toàn bộ <strong class="text-emerald-300">${matchState.totalPairs}</strong> cặp từ vựng.</p>
          <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
            ${hasNextChunk ? `<button type="button" id="match-next-chunk" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-sky-300 to-emerald-200 text-slate-950">Sang Cụm ${curChunk + 2}/${totalChunks} →</button>` : ''}
            <button type="button" id="match-restart" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">Ghép lại cụm này</button>
            <button type="button" id="match-go-lib" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white/80">← Từ của tuii</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('match-next-chunk')?.addEventListener('click', () => {
      initMatchChunk(curChunk + 1);
      triggerQuizRender();
    });
    document.getElementById('match-restart').onclick = () => {
      initMatchChunk(curChunk);
      triggerQuizRender();
    };
    document.getElementById('match-go-lib').onclick = returnToLibrary;
    return;
  }

  const tilesHtml = matchState.tiles.map(tile => {
    if (tile.matched) {
      return `
        <div class="p-3.5 rounded-2xl bg-emerald-400/15 border border-emerald-300/30 text-emerald-200/70 text-xs font-bold flex items-center justify-center min-h-[76px] text-center">
          ✓ Đã ghép
        </div>
      `;
    }
    const isSelected = matchState.selectedUid === tile.uid;
    const isWrong = matchState.wrongPair && (matchState.wrongPair[0] === tile.uid || matchState.wrongPair[1] === tile.uid);
    const wasMissed = matchState.missedPairIds && matchState.missedPairIds.has(tile.pairId);
    let cls = wasMissed
      ? 'bg-amber-400/10 border-amber-300/45 hover:bg-amber-400/20 text-white'
      : 'bg-white/[0.07] border-white/20 hover:bg-white/14 text-white';
    if (isWrong) cls = 'bg-rose-500/25 border-rose-300 text-rose-100';
    else if (isSelected) cls = 'bg-sky-400/25 border-sky-300 text-sky-100 ring-2 ring-sky-300/40';

    return `
      <button type="button" data-match-uid="${escapeHtml(tile.uid)}" class="p-3.5 rounded-2xl border transition text-xs sm:text-sm font-bold flex items-center justify-center min-h-[76px] text-center leading-snug fc-math-target ${cls}">
        ${escapeHtml(tile.text)}
      </button>
    `;
  }).join('');

  stage.innerHTML = `
    <div class="space-y-3.5">
      <div class="flex items-center justify-between text-xs text-white/80">
        <span>Cụm ${curChunk + 1}/${totalChunks} • Đã ghép: <strong class="text-emerald-300">${matchState.matchedCount} / ${matchState.totalPairs}</strong></span>
        <span class="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-bold text-amber-200">⏱ <span id="match-timer-label">${matchState.seconds}s</span></span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">${tilesHtml}</div>
    </div>
  `;

  if (window.renderMathInElement) {
    renderMathIfReady(stage);
  }

  document.querySelectorAll('[data-match-uid]').forEach(btn => {
    btn.onclick = () => {
      if (matchState.wrongPair) return;
      const uid = btn.dataset.matchUid;
      const clickedTile = matchState.tiles.find(t => t.uid === uid);
      if (!clickedTile || clickedTile.matched) return;

      if (!matchState.selectedUid) {
        matchState.selectedUid = uid;
        triggerQuizRender();
        return;
      }

      if (matchState.selectedUid === uid) {
        matchState.selectedUid = null;
        triggerQuizRender();
        return;
      }

      const firstTile = matchState.tiles.find(t => t.uid === matchState.selectedUid);
      matchState.selectedUid = null;

      if (firstTile && firstTile.pairId === clickedTile.pairId && firstTile.kind !== clickedTile.kind) {
        firstTile.matched = true;
        clickedTile.matched = true;
        matchState.matchedCount += 1;
        setCardMastery(clickedTile.pairId, Math.max(1, quizItems.find(i => i.id === clickedTile.pairId)?.mastery || 0));
        if (matchState.matchedCount >= matchState.totalPairs) {
          matchState.completed = true;
          clearTimerRef('matchClockTimer');
        }
        triggerQuizRender();
      } else {
        if (firstTile) matchState.missedPairIds.add(firstTile.pairId);
        matchState.missedPairIds.add(clickedTile.pairId);
        matchState.wrongPair = [firstTile.uid, clickedTile.uid];
        triggerQuizRender();
        setTimeout(() => {
          if (!matchState) return;
          matchState.wrongPair = null;
          triggerQuizRender();
        }, 450);
      }
    };
  });
}
