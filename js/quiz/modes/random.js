import {
  randomGameState,
  setRandomGameState,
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
import { comboLabel, injectQuizFeedbackStyles, bindQuizKeys } from '../feedback.js';

function lockViewportNoScroll(fitRoot) {
  if (!fitRoot) return;
  const htmlEl = document.documentElement;
  const bodyEl = document.body;
  htmlEl.style.overflow = 'hidden';
  bodyEl.style.overflow = 'hidden';
  htmlEl.style.height = '100%';
  bodyEl.style.height = '100%';
  window.scrollTo(0, 0);

  const sync = () => {
    if (!fitRoot || !fitRoot.isConnected) {
      htmlEl.style.overflow = '';
      bodyEl.style.overflow = '';
      htmlEl.style.height = '';
      bodyEl.style.height = '';
      window.removeEventListener('resize', sync);
      return;
    }
    window.scrollTo(0, 0);
    const parentCard = fitRoot.closest('.liquid-card, .glass-panel, section, main') || fitRoot.parentElement;
    let bottomPad = 24;
    if (parentCard && parentCard !== bodyEl) {
      const cs = getComputedStyle(parentCard);
      bottomPad = Math.max(16, (parseFloat(cs.paddingBottom) || 16) + 12);
    }
    const topOffset = fitRoot.getBoundingClientRect().top;
    const avail = Math.max(300, Math.floor(window.innerHeight - topOffset - bottomPad));
    fitRoot.style.height = `${avail}px`;
    fitRoot.style.maxHeight = `${avail}px`;
  };
  sync();
  window.addEventListener('resize', sync);
}

const ALL_GAME_TYPES = ['meaning_mcq', 'term_mcq', 'ipa_spell', 'true_false'];

function buildRandomRound(pool, forcedGameType = null, forcedTarget = null) {
  const gameType = forcedGameType || ALL_GAME_TYPES[Math.floor(Math.random() * ALL_GAME_TYPES.length)];
  const target = forcedTarget || pool[Math.floor(Math.random() * pool.length)];
  const others = pool.filter(it => it.id !== target.id && String(it.back || '').trim() !== String(target.back || '').trim());

  let promptMain = '';
  let promptSub = '';
  let ipaHint = '';
  let options = [];
  let correctAnswer = '';
  let isTrueStatement = false;
  let shownBack = '';
  let falseSource = null;

  if (gameType === 'term_mcq') {
    promptMain = target.back;
    const distractors = [...others].sort(() => Math.random() - 0.5).slice(0, 3);
    options = [target, ...distractors].sort(() => Math.random() - 0.5).map(it => it.front);
    correctAnswer = target.front;
  } else if (gameType === 'ipa_spell') {
    promptMain = target.back;
    ipaHint = target.ipa || '';
    correctAnswer = target.front;
  } else if (gameType === 'true_false') {
    promptMain = target.front;
    isTrueStatement = others.length === 0 || Math.random() < 0.5;
    if (isTrueStatement) {
      shownBack = target.back;
    } else {
      falseSource = others[Math.floor(Math.random() * others.length)];
      shownBack = falseSource.back;
    }
    promptSub = `"${shownBack}"`;
    correctAnswer = isTrueStatement ? 'ĐÚNG' : 'SAI';
  } else {
    promptMain = target.front;
    ipaHint = target.ipa || '';
    const distractors = [...others].sort(() => Math.random() - 0.5).slice(0, 3);
    options = [target, ...distractors].sort(() => Math.random() - 0.5).map(it => it.back);
    correctAnswer = target.back;
  }

  return {
    gameType,
    target,
    promptMain,
    promptSub,
    ipaHint,
    showIpaHint: false,
    options,
    correctAnswer,
    isTrueStatement,
    shownBack,
    falseSource,
    showReason: false,
    answered: false,
    userPick: '',
    isCorrect: false
  };
}

function buildTrueFalseExplanationHtml(r) {
  const targetFront = escapeHtml(r.target.front);
  const targetBack = escapeHtml(r.target.back);
  const shownBack = escapeHtml(r.shownBack || '');
  const noteText = r.target.note ? `<div class="text-xs sm:text-sm text-white/75 pt-1.5 border-t border-white/10">💡 Ghi chú: ${escapeHtml(r.target.note)}</div>` : '';

  if (r.isTrueStatement) {
    return `
      <div class="space-y-1.5">
        <div>• Mệnh đề này <strong>ĐÚNG</strong> vì thuật ngữ <strong class="text-emerald-200">${targetFront}</strong> có nghĩa chính xác là <strong class="text-emerald-200">"${targetBack}"</strong>.</div>
        ${noteText}
      </div>
    `;
  }

  const falseOwner = r.falseSource
    ? ` (đây thực chất là nghĩa của thuật ngữ <strong class="text-amber-200">${escapeHtml(r.falseSource.front)}</strong>)`
    : '';

  return `
    <div class="space-y-1.5">
      <div>• Nghĩa được đưa ra là <strong class="text-rose-200">"${shownBack}"</strong> không khớp với <strong class="text-white">${targetFront}</strong>${falseOwner}.</div>
      <div>• Nghĩa đúng của <strong class="text-emerald-200">${targetFront}</strong> phải là: <strong class="text-emerald-200">"${targetBack}"</strong>.</div>
      ${noteText}
    </div>
  `;
}

// Tạo danh sách đầy đủ cặp (từ × tất cả 4 mini-game) và xáo trộn để 1 từ có thể chơi hết mọi trò
function buildFullCoverageQueue(pool) {
  const tasks = [];
  for (const item of pool) {
    for (const gameType of ALL_GAME_TYPES) {
      tasks.push({ target: item, gameType });
    }
  }
  for (let i = tasks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tasks[i], tasks[j]] = [tasks[j], tasks[i]];
  }
  if (pool.length > 1) {
    for (let i = 1; i < tasks.length; i++) {
      if (tasks[i].target.id === tasks[i - 1].target.id) {
        const swapIdx = tasks.findIndex((t, idx) => idx > i && t.target.id !== tasks[i - 1].target.id);
        if (swapIdx !== -1) {
          [tasks[i], tasks[swapIdx]] = [tasks[swapIdx], tasks[i]];
        }
      }
    }
  }
  return tasks;
}

export function startRandomMiniGame() {
  stopAllQuizTimers();
  setCurrentQuizTab('random');
  resetInteractiveModes();
  const pool = getActivePlayPool();
  if (!pool || pool.length === 0) {
    triggerSubTabSync();
    triggerQuizRender();
    return;
  }
  const queue = buildFullCoverageQueue(pool);
  const firstTask = queue[0];
  const round = buildRandomRound(pool, firstTask.gameType, firstTask.target);
  setRandomGameState({
    pool,
    queue,
    wordCount: pool.length,
    total: queue.length,
    score: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    roundNum: 1,
    finished: false,
    round
  });
  triggerSubTabSync();
  triggerQuizRender();
}

export function renderRandomMiniGame() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  const pool = getActivePlayPool();
  if (!pool || pool.length === 0) {
    if (statusEl) statusEl.innerText = '';
    stage.innerHTML = renderEmptyPoolCard(
      'Chưa có từ vựng nào để mở trò chơi.',
      'rnd-empty-back'
    );
    document.getElementById('rnd-empty-back').onclick = returnToLibrary;
    return;
  }

  if (!randomGameState || !randomGameState.round) {
    startRandomMiniGame();
    return;
  }

  const st = randomGameState;
  const wordCount = st.wordCount || st.pool?.length || pool.length;

  if (st.finished) {
    if (statusEl) statusEl.innerText = '';
    const pct = st.total ? Math.round((st.correct / st.total) * 100) : 0;
    stage.innerHTML = `
      <div class="p-8 sm:p-10 rounded-3xl bg-slate-950/50 border border-white/15 text-center space-y-4">
        <p class="text-xl sm:text-2xl font-extrabold text-amber-200 text-crisp">🎉 Đã hoàn thành ${wordCount} từ (${st.total} lượt)!</p>
        <p class="text-base text-white/90">Đúng <strong class="text-emerald-300">${st.correct}/${st.total}</strong> (${pct}%) • ⭐ ${st.score} điểm${st.bestStreak >= 2 ? ` • <span class="text-amber-200 font-bold">${comboLabel(st.bestStreak)} dài nhất</span>` : ''}</p>
        <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button type="button" id="rnd-replay-btn" class="px-6 py-2.5 rounded-full text-sm font-extrabold bg-sky-200 text-slate-950">🔁 Chơi lại</button>
          <button type="button" id="rnd-finish-back" class="liquid-pill px-6 py-2.5 rounded-full text-sm font-bold text-white text-crisp">← Ôn lại</button>
        </div>
      </div>
    `;
    document.getElementById('rnd-replay-btn').onclick = startRandomMiniGame;
    document.getElementById('rnd-finish-back').onclick = returnToLibrary;
    return;
  }

  const r = st.round;
  if (statusEl) {
    statusEl.innerText = '';
  }

  let bodyHtml = '';
  if (r.gameType === 'ipa_spell') {
    bodyHtml = `
      <div class="shrink-0 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          id="rnd-spell-input"
          value="${escapeHtml(r.userPick)}"
          ${r.answered ? 'disabled' : ''}
          autocomplete="off"
          placeholder="Gõ thuật ngữ tiếng Anh..."
          class="liquid-input flex-1 px-5 py-3.5 rounded-2xl text-base sm:text-lg font-bold text-white placeholder-white/45 outline-none focus:border-sky-300"
        >
        ${!r.answered ? `
          <button type="button" id="rnd-spell-submit" class="px-7 py-3.5 rounded-2xl text-sm sm:text-base font-extrabold bg-amber-300 text-slate-950 hover:bg-amber-200 transition shrink-0">Trả lời</button>
        ` : ''}
      </div>
    `;
  } else if (r.gameType === 'true_false') {
    bodyHtml = `
      <div class="shrink-0 grid grid-cols-2 gap-3">
        ${['ĐÚNG', 'SAI'].map(choice => {
          let cls = 'bg-white/[0.07] border-white/20 hover:bg-white/15 text-white';
          if (r.answered) {
            if (choice === r.correctAnswer) cls = 'bg-emerald-400/25 border-emerald-300 text-emerald-100';
            else if (choice === r.userPick) cls = 'bg-rose-500/25 border-rose-300 text-rose-100';
            else cls = 'bg-white/[0.03] border-white/10 text-white/45';
          }
          return `<button type="button" data-rnd-choice="${choice}" ${r.answered ? 'disabled' : ''} class="py-4 rounded-2xl border text-base sm:text-lg font-extrabold transition ${cls}">${choice === 'ĐÚNG' ? '✓ ĐÚNG' : '✕ SAI'}</button>`;
        }).join('')}
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="shrink-0 grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
        ${r.options.map((opt, idx) => {
          let cls = 'bg-white/[0.07] border-white/15 hover:bg-sky-400/20 text-white';
          if (r.answered) {
            if (opt === r.correctAnswer) cls = 'bg-emerald-400/25 border-emerald-300 text-emerald-100';
            else if (opt === r.userPick) cls = 'bg-rose-500/25 border-rose-300 text-rose-100';
            else cls = 'bg-white/[0.03] border-white/10 text-white/45';
          }
          return `
            <button type="button" data-rnd-opt="${idx}" ${r.answered ? 'disabled' : ''} class="px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl border text-left text-sm sm:text-base font-bold transition fc-math-target flex items-center gap-3 ${cls} ${r.answered && opt === r.correctAnswer ? 'dtg-quiz-pop' : ''} ${r.answered && opt === r.userPick && opt !== r.correctAnswer ? 'dtg-quiz-shake' : ''}">
              <span class="w-7 h-7 rounded-full bg-white/10 border border-white/15 text-xs font-extrabold flex items-center justify-center shrink-0">${r.answered && opt === r.correctAnswer ? '✓' : r.answered && opt === r.userPick ? '✕' : String.fromCharCode(65 + idx)}</span>
              <span class="line-clamp-2">${escapeHtml(opt)}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  const isTrueFalse = r.gameType === 'true_false';
  const hasIpaHint = Boolean(r.ipaHint);
  const showIpaNow = hasIpaHint && (r.showIpaHint || r.answered);

  const feedbackSummary = r.isCorrect
    ? (isTrueFalse
        ? `✓ Chuẩn đét! Đáp án là <strong class="text-white">${escapeHtml(r.correctAnswer)}</strong>.`
        : '✓ Chuẩn đét! Cộng điểm cho cậu.')
    : (isTrueFalse
        ? `✕ Chưa đúng! Mệnh đề này là <strong class="text-white">${escapeHtml(r.correctAnswer)}</strong>.`
        : `✕ Đáp án đúng: <strong class="text-white">${escapeHtml(r.correctAnswer)}</strong> (${escapeHtml(r.target.front)} — ${escapeHtml(r.target.back)})`);

  stage.innerHTML = `
    <div id="rnd-fit-root" class="flex flex-col justify-between gap-2.5 sm:gap-3.5 overflow-hidden">
      <div class="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <span class="px-3.5 py-1 rounded-full bg-amber-300/15 border border-amber-200/35 font-extrabold text-amber-200">${st.roundNum}/${st.total}</span>
        <span class="flex items-center gap-2"><span class="px-3.5 py-1 rounded-full bg-white/10 border border-white/15 font-bold text-sky-200">⭐ ${st.score}</span>${st.streak >= 2 ? `<span class="dtg-quiz-combo-chip ${r.answered ? 'dtg-quiz-combo-hot' : ''}">🔥 x${st.streak}</span>` : ''}</span>
        <button type="button" id="rnd-back-lib-top" class="liquid-pill px-4 py-1 rounded-full font-bold text-white/80 text-crisp">← Ôn lại</button>
      </div>

      <div class="shrink-0 h-1.5 rounded-full bg-white/10 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-all duration-300" style="width:${Math.round(((st.roundNum - (r.answered ? 0 : 1)) / Math.max(1, st.total)) * 100)}%"></div></div>

      <div class="relative flex-1 min-h-[120px] p-5 sm:p-8 rounded-3xl bg-slate-950/50 border border-white/15 flex flex-col items-center justify-center text-center gap-2 overflow-hidden">
        <div class="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2">
          ${hasIpaHint && !showIpaNow ? `
            <button type="button" id="rnd-ipa-hint-btn" class="liquid-pill px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl text-xs sm:text-sm font-bold text-amber-200 text-crisp">💡 Gợi ý IPA</button>
          ` : ''}
          <button type="button" id="rnd-speak-btn" class="liquid-pill px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl text-xs sm:text-sm font-bold text-sky-200 text-crisp">🔊 Đọc</button>
        </div>
        <div class="text-xl sm:text-3xl lg:text-4xl font-extrabold text-white text-crisp fc-math-target leading-snug max-w-3xl pt-5 sm:pt-2">${escapeHtml(r.promptMain)}</div>
        ${r.promptSub ? `<div class="text-sm sm:text-lg font-semibold text-sky-200/90 fc-math-target max-w-2xl">${escapeHtml(r.promptSub)}</div>` : ''}
        ${showIpaNow ? `<div class="text-sm sm:text-lg font-semibold text-pink-300 fc-math-target">${escapeHtml(r.ipaHint)}</div>` : ''}
      </div>

      ${bodyHtml}

      ${r.answered ? `
        <div class="shrink-0 px-4 py-2.5 sm:py-3 rounded-2xl border ${r.isCorrect ? 'bg-emerald-400/15 border-emerald-300/40 text-emerald-200' : 'bg-rose-500/15 border-rose-300/40 text-rose-200'} space-y-2" role="status" aria-live="polite">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs sm:text-sm font-semibold">
              ${feedbackSummary}${r.isCorrect && st.streak >= 2 ? ` <span class="font-bold text-amber-200">${comboLabel(st.streak)}</span>` : ''} <span class="dtg-quiz-key-hint">${r.isCorrect && !r.showReason ? 'tự qua câu…' : 'Enter: tiếp'}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${isTrueFalse ? `
                <button type="button" id="rnd-toggle-reason-btn" class="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition">
                  ${r.showReason ? '▲ Ẩn giải thích' : '🔍 Xem lý do'}
                </button>
              ` : ''}
              <button type="button" id="rnd-next-btn" class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950">
                ${st.roundNum >= st.total ? 'Xem kết quả →' : 'Tiếp theo →'}
              </button>
            </div>
          </div>
          ${isTrueFalse && r.showReason ? `
            <div class="p-3 rounded-xl bg-slate-950/65 border border-white/15 text-xs sm:text-sm text-white/90 leading-relaxed fc-math-target">
              ${buildTrueFalseExplanationHtml(r)}
            </div>
          ` : ''}
        </div>
      ` : ''}
    </div>
  `;

  injectQuizFeedbackStyles();
  lockViewportNoScroll(document.getElementById('rnd-fit-root'));

  renderMathIfReady(stage);

  document.getElementById('rnd-back-lib-top').onclick = returnToLibrary;
  document.getElementById('rnd-speak-btn').onclick = () => speakText(r.target.front);

  const hintBtn = document.getElementById('rnd-ipa-hint-btn');
  if (hintBtn) {
    hintBtn.onclick = () => {
      r.showIpaHint = true;
      triggerQuizRender();
    };
  }

  const finalizeRound = (pickedVal, isRight) => {
    if (r.answered) return;
    r.answered = true;
    r.userPick = pickedVal;
    r.isCorrect = isRight;
    if (r.gameType === 'true_false' && !isRight) {
      r.showReason = true;
    }
    if (isRight) {
      st.correct += 1;
      st.streak += 1;
      st.bestStreak = Math.max(st.bestStreak || 0, st.streak);
      st.score += 10 + Math.min(20, (st.streak - 1) * 5);
      setCardMastery(r.target.id, Math.max(r.target.mastery || 0, 1));
    } else {
      st.streak = 0;
    }
    triggerQuizRender();
  };

  document.querySelectorAll('[data-rnd-opt]').forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.rndOpt, 10);
      const chosen = r.options[idx];
      finalizeRound(chosen, chosen === r.correctAnswer);
    };
  });

  document.querySelectorAll('[data-rnd-choice]').forEach(btn => {
    btn.onclick = () => {
      const chosen = btn.dataset.rndChoice;
      finalizeRound(chosen, chosen === r.correctAnswer);
    };
  });

  const spellInp = document.getElementById('rnd-spell-input');
  const spellBtn = document.getElementById('rnd-spell-submit');
  const checkSpellRnd = () => {
    const val = (spellInp?.value || '').trim();
    if (!val) return;
    const normA = val.toLowerCase().replace(/\s+/g, ' ');
    const normB = String(r.correctAnswer || '').trim().toLowerCase().replace(/\s+/g, ' ');
    finalizeRound(val, normA === normB);
  };
  if (spellInp && !r.answered) {
    spellInp.focus();
    spellInp.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        checkSpellRnd();
      }
    };
  }
  if (spellBtn) spellBtn.onclick = checkSpellRnd;

  const reasonBtn = document.getElementById('rnd-toggle-reason-btn');
  if (reasonBtn) {
    reasonBtn.onclick = () => {
      r.showReason = !r.showReason;
      triggerQuizRender();
    };
  }

  bindQuizKeys('random', {
    isActive: () => Boolean(document.getElementById('rnd-fit-root')),
    isAnswered: () => Boolean(r.answered),
    onPick: (idx) => {
      if (r.gameType === 'true_false') document.querySelectorAll('[data-rnd-choice]')[idx]?.click();
      else document.querySelector(`[data-rnd-opt="${idx}"]`)?.click();
    },
    onNext: () => document.getElementById('rnd-next-btn')?.click()
  });

  const nextBtn = document.getElementById('rnd-next-btn');
  if (nextBtn) {
    nextBtn.onclick = () => {
      if (st.roundNum >= st.total) {
        st.finished = true;
      } else {
        st.roundNum += 1;
        const nextTask = st.queue[st.roundNum - 1];
        st.round = buildRandomRound(st.pool, nextTask.gameType, nextTask.target);
      }
      triggerQuizRender();
    };
    if (r.isCorrect && !r.showReason) {
      setTimeout(() => {
        if (nextBtn.isConnected && !r.showReason) nextBtn.click();
      }, 900);
    }
  }
}
