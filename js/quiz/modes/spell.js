import {
  spellState,
  setSpellState,
  fcSpeechRate,
  setCurrentQuizTab,
  stopAllQuizTimers,
  resetInteractiveModes,
  setCardMastery,
  speakText,
  renderMathIfReady,
  escapeHtml,
  getActivePlayPool,
  renderEmptyPoolCard,
  returnToLibrary,
  triggerQuizRender,
  triggerSubTabSync
} from '../state.js';

let tileSeq = 0;

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeSpellText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F\u1E00-\u1EFF]/g, '')
    .trim();
}

function prepareSpellWord() {
  if (!spellState || spellState.queue.length === 0) return;
  const card = spellState.queue[0];
  if (!card) return;
  const target = String(card.front || '').trim();
  const letters = target.replace(/\s+/g, '').split('');
  spellState.letterBank = shuffleArray(
    letters.map((ch, idx) => ({
      id: `${idx}_${tileSeq++}_${Math.random().toString(36).slice(2, 5)}`,
      ch,
      used: false
    }))
  );
  spellState.pickedLetters = [];
  spellState.typedText = '';
  spellState.checked = false;
  spellState.isCorrect = false;
}

export function startSpellMode() {
  stopAllQuizTimers();
  setCurrentQuizTab('spell');
  resetInteractiveModes();
  const pool = getActivePlayPool();
  if (!pool || pool.length === 0) {
    triggerSubTabSync();
    triggerQuizRender();
    return;
  }

  const shuffled = shuffleArray(pool);
  setSpellState({
    queue: shuffled,
    completed: 0,
    total: shuffled.length,
    pickedLetters: [],
    letterBank: [],
    freeTextMode: false,
    typedText: '',
    checked: false,
    isCorrect: false
  });
  prepareSpellWord();
  triggerSubTabSync();
  triggerQuizRender();
}

export function renderSpellMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  const sourceList = getActivePlayPool();
  if (!sourceList || sourceList.length === 0) {
    if (statusEl) statusEl.innerText = 'Spell • Trống';
    stage.innerHTML = renderEmptyPoolCard(
      'Hongg có từ nào trong nhóm này để luyện Spell•ﻌ•',
      'spell-back-lib'
    );
    document.getElementById('spell-back-lib').onclick = returnToLibrary;
    return;
  }

  if (!spellState) {
    startSpellMode();
    return;
  }

  if (spellState.queue.length === 0) {
    if (statusEl) statusEl.innerText = 'Spell • Hoàn thành!';
    stage.innerHTML = `
      <div class="p-6 rounded-3xl bg-slate-950/60 border border-emerald-300/40 text-center space-y-3">
        <div class="text-3xl">🐥✨</div>
        <h3 class="text-base font-extrabold text-white text-crisp">Đã hoàn thành lượt ghép từ / chính tả!</h3>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <button type="button" id="spell-restart-btn" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-sky-200 text-slate-950">Chơi lại</button>
          <button type="button" id="spell-done-back-btn" class="liquid-pill px-4 py-2.5 rounded-full text-xs font-bold text-white">Về Từ của tuii</button>
        </div>
      </div>
    `;
    document.getElementById('spell-restart-btn').onclick = startSpellMode;
    document.getElementById('spell-done-back-btn').onclick = returnToLibrary;
    return;
  }

  const card = spellState.queue[0];
  const targetWord = String(card.front || '').trim();
  const compactTarget = targetWord.replace(/\s+/g, '');
  const pct = Math.max(8, Math.round((spellState.completed / Math.max(1, spellState.total)) * 100));

  const currentAttempt = spellState.freeTextMode
    ? spellState.typedText
    : spellState.pickedLetters.map(x => x.ch).join('');

  const canCheck = currentAttempt.trim().length > 0 && !spellState.checked;
  if (statusEl) statusEl.innerText = `Spell • ${spellState.completed}/${spellState.total}`;

  stage.innerHTML = `
    <div class="space-y-4">
      <div class="flex items-center gap-3">
        <button type="button" id="spell-exit-btn" class="text-white/80 hover:text-white text-base font-bold px-1">✕</button>
        <div class="flex-1 h-2.5 rounded-full bg-white/15 overflow-hidden">
          <div class="h-full rounded-full bg-gradient-to-r from-sky-200 to-indigo-200 transition-all duration-300" style="width: ${pct}%"></div>
        </div>
        <span class="text-xs font-bold text-white/85 tabular-nums">${spellState.completed}/${spellState.total}</span>
      </div>

      <div class="text-center space-y-1">
        <p class="text-xs sm:text-sm font-bold text-white/90 fc-math-target">${escapeHtml((card.back || '').split('\n')[0])}</p>
        <div class="flex items-center justify-center gap-3 text-xs text-white/80">
          <button type="button" id="spell-audio-us" class="inline-flex items-center gap-1 hover:text-sky-200">
            <span>US ${escapeHtml(card.ipa || '')}</span>
            <span>🔊</span>
          </button>
          <span>•</span>
          <button type="button" id="spell-audio-uk" class="inline-flex items-center gap-1 hover:text-amber-200">
            <span>UK</span>
            <span>🔊</span>
          </button>
        </div>
      </div>

      <div class="p-4 rounded-2xl bg-slate-900/75 border border-white/20 min-h-[76px] flex flex-col items-center justify-center gap-2">
        ${spellState.freeTextMode ? `
          <input type="text" id="spell-free-input" value="${escapeHtml(spellState.typedText)}" placeholder="Gõ từ đầy đủ..." ${spellState.checked ? 'disabled' : ''} class="w-full bg-transparent text-center text-lg font-extrabold text-white outline-none tracking-wider">
        ` : `
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            ${compactTarget.split('').map((_, idx) => {
              const ch = spellState.pickedLetters[idx]?.ch || '';
              return `
                <span class="w-7 h-9 rounded-lg border-b-2 ${ch ? 'border-sky-300 text-white bg-white/10' : 'border-white/35 text-white/35'} flex items-center justify-center text-base font-extrabold">
                  ${escapeHtml(ch)}
                </span>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <div class="flex items-center justify-end gap-2">
        <button type="button" id="spell-mode-toggle" class="liquid-pill px-2.5 py-1.5 rounded-xl text-xs font-bold text-white/85" title="Chuyển gõ bàn phím">⌨️</button>
        <button type="button" id="spell-hint-btn" class="liquid-pill px-2.5 py-1.5 rounded-xl text-xs font-bold text-amber-200" title="Gợi ý chữ cái">💡</button>
        <button type="button" id="spell-clear-btn" class="liquid-pill px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-200" title="Xóa hết">🗑️</button>
      </div>

      ${!spellState.freeTextMode ? `
        <div class="flex flex-wrap items-center justify-center gap-2 py-1">
          ${spellState.letterBank.map(item => `
            <button type="button" data-letter-id="${escapeHtml(item.id)}" ${item.used || spellState.checked ? 'disabled' : ''} class="w-10 h-11 rounded-xl text-sm font-extrabold transition ${item.used ? 'bg-white/5 text-white/20 border border-white/10' : 'bg-slate-800/90 hover:bg-slate-700 text-white border border-white/20'}">
              ${escapeHtml(item.ch)}
            </button>
          `).join('')}
        </div>
      ` : ''}

      ${spellState.checked ? `
        <div class="p-3 rounded-2xl ${spellState.isCorrect ? 'bg-emerald-950/75 border border-emerald-400/35 text-emerald-200' : 'bg-rose-950/75 border border-rose-400/35 text-rose-200'} text-xs font-bold flex items-center gap-2.5">
          <span class="text-xl">${spellState.isCorrect ? '🐥🎉' : '🐥💦'}</span>
          <span>
            ${spellState.isCorrect
              ? `Chính xác! Từ đúng là "${escapeHtml(targetWord)}".`
              : `Chưa đúng rồi! Đáp án là "${escapeHtml(targetWord)}".`}
          </span>
        </div>
      ` : ''}

      <div class="pt-1">
        ${!spellState.checked ? `
          <button type="button" id="spell-check-btn" ${!canCheck ? 'disabled' : ''} class="w-full py-3 rounded-full text-xs font-extrabold tracking-wider uppercase transition ${!canCheck ? 'bg-white/15 text-white/40 cursor-not-allowed' : 'bg-sky-200 text-slate-950 hover:bg-sky-100'}">
            KIỂM TRA
          </button>
        ` : `
          <button type="button" id="spell-next-btn" class="w-full py-3 rounded-full text-xs font-extrabold tracking-wider uppercase bg-sky-200 text-slate-950 hover:bg-sky-100 transition">
            TIẾP TỤC
          </button>
        `}
      </div>
    </div>
  `;

  stage.querySelectorAll('.fc-math-target').forEach(el => renderMathIfReady(el));

  document.getElementById('spell-exit-btn').onclick = returnToLibrary;
  document.getElementById('spell-audio-us').onclick = () => speakText(card.front, 'en-US', fcSpeechRate);
  document.getElementById('spell-audio-uk').onclick = () => speakText(card.front, 'en-GB', fcSpeechRate);

  document.getElementById('spell-mode-toggle').onclick = () => {
    spellState.freeTextMode = !spellState.freeTextMode;
    triggerQuizRender();
  };

  const freeInp = document.getElementById('spell-free-input');
  if (freeInp) {
    if (!spellState.checked) {
      freeInp.focus();
      freeInp.setSelectionRange(freeInp.value.length, freeInp.value.length);
    }
    freeInp.oninput = () => {
      spellState.typedText = freeInp.value;
      const chk = document.getElementById('spell-check-btn');
      if (chk) {
        const ok = spellState.typedText.trim().length > 0;
        chk.disabled = !ok;
        chk.className = `w-full py-3 rounded-full text-xs font-extrabold tracking-wider uppercase transition ${!ok ? 'bg-white/15 text-white/40 cursor-not-allowed' : 'bg-sky-200 text-slate-950 hover:bg-sky-100'}`;
      }
    };
    freeInp.onkeydown = (e) => {
      if (e.key === 'Enter' && !spellState.checked) {
        e.preventDefault();
        document.getElementById('spell-check-btn')?.click();
      }
    };
  }

  document.querySelectorAll('[data-letter-id]').forEach(btn => {
    btn.onclick = () => {
      if (spellState.checked) return;
      const tile = spellState.letterBank.find(x => x.id === btn.dataset.letterId);
      if (!tile || tile.used) return;
      tile.used = true;
      spellState.pickedLetters.push(tile);
      triggerQuizRender();
    };
  });

  document.getElementById('spell-hint-btn').onclick = () => {
    if (spellState.checked) return;
    if (spellState.freeTextMode) {
      spellState.typedText = targetWord.slice(0, Math.min(targetWord.length, spellState.typedText.length + 1));
      triggerQuizRender();
      return;
    }
    const nextIdx = spellState.pickedLetters.length;
    const neededChar = compactTarget[nextIdx];
    if (!neededChar) return;
    const candidate = spellState.letterBank.find(x => !x.used && x.ch.toLowerCase() === neededChar.toLowerCase());
    if (candidate) {
      candidate.used = true;
      spellState.pickedLetters.push(candidate);
    }
    triggerQuizRender();
  };

  document.getElementById('spell-clear-btn').onclick = () => {
    if (spellState.checked) return;
    spellState.letterBank.forEach(x => { x.used = false; });
    spellState.pickedLetters = [];
    spellState.typedText = '';
    triggerQuizRender();
  };

  const checkBtn = document.getElementById('spell-check-btn');
  if (checkBtn) {
    checkBtn.onclick = () => {
      if (spellState.checked) return;
      const ans = spellState.freeTextMode
        ? spellState.typedText
        : spellState.pickedLetters.map(x => x.ch).join('');
      spellState.checked = true;
      spellState.isCorrect = normalizeSpellText(ans) === normalizeSpellText(compactTarget);
      if (spellState.isCorrect) {
        spellState.completed += 1;
        setCardMastery(card.id, Math.max(card.mastery || 0, 2));
        speakText(card.front, 'en-US', 1.0);
      } else {
        setCardMastery(card.id, 1);
      }
      triggerQuizRender();
    };
  }

  const nextBtn = document.getElementById('spell-next-btn');
  if (nextBtn) {
    nextBtn.onclick = () => {
      const doneCard = spellState.queue.shift();
      if (!spellState.isCorrect && doneCard) {
        spellState.queue.splice(Math.min(2, spellState.queue.length), 0, doneCard);
      }
      prepareSpellWord();
      triggerQuizRender();
    };
    // Tự chuyển từ sau khi viết đúng
    if (spellState.isCorrect) {
      setTimeout(() => { if (nextBtn.isConnected) nextBtn.click(); }, 1100);
    }
  }
}