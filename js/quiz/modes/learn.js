import { getExp, recordStudyActivity, scheduleReview } from '../../../study-core.js';
import {
  learnState,
  setLearnState,
  quizItems,
  fcVoiceLang,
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
import { comboLabel, injectQuizFeedbackStyles, bindQuizKeys } from '../feedback.js';

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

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

const GROUP_SIZES = [5, 7, 10, 15, 20];
const GROUP_KEY = 'dtgetsinh_learn_group';

function loadGroupPref() {
  try {
    const v = JSON.parse(localStorage.getItem(GROUP_KEY) || 'null');
    if (v && GROUP_SIZES.includes(v.size) && (v.mode === 'group' || v.mode === 'all')) return v;
  } catch (e) {}
  return { mode: 'group', size: 7 };
}
function saveGroupPref(mode, size) {
  try { localStorage.setItem(GROUP_KEY, JSON.stringify({ mode, size })); } catch (e) {}
}

// ---- EXP & nhật ký kết quả (một nguồn chung ở study-core) ----
const EXP_FIRST_TRY = 10;
const EXP_RETRY = 5;

function getTotalExp() {
  return getExp();
}
function addTotalExp(n) {
  recordStudyActivity({ exp: n, actions: 1, source: 'learn' });
}

function logAnswer(card, isRight) {
  const log = learnState.log;
  const row = log[card.id] || (log[card.id] = { card, wrongs: 0, correct: false, exp: 0 });
  if (isRight) {
    const gain = row.wrongs === 0 ? EXP_FIRST_TRY : EXP_RETRY;
    row.correct = true;
    row.exp = gain;
    learnState.sessionExp += gain;
    addTotalExp(gain);
  } else {
    row.wrongs += 1;
    scheduleReview(`word:${card.id}`, { type: 'word', correct: false, title: card.front });
  }
  if (isRight) scheduleReview(`word:${card.id}`, { type: 'word', correct: row.wrongs === 0, title: card.front });
}

// Tổng kết: danh sách từ đúng / từ sai + EXP cho các id đã chọn
function buildSummaryHtml(ids) {
  const rows = ids.map(id => learnState.log[id]).filter(Boolean);
  const good = rows.filter(r => r.correct && r.wrongs === 0);
  const retried = rows.filter(r => r.correct && r.wrongs > 0);
  const missed = rows.filter(r => !r.correct);
  const exp = rows.reduce((a, r) => a + r.exp, 0);

  const line = (r, tag) => `
    <li style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)">
      <span class="text-xs sm:text-sm text-white"><strong>${escapeHtml(r.card.front)}</strong> <span class="text-white/65">— ${escapeHtml(r.card.back)}</span></span>
      <span class="text-xs font-extrabold shrink-0 ${tag.cls}">${tag.text}</span>
    </li>`;

  const block = (title, color, list, tagFn) => list.length ? `
    <div class="text-left">
      <div class="text-xs font-extrabold uppercase tracking-wider ${color} mb-1">${title} (${list.length})</div>
      <ul style="list-style:none;margin:0;padding:0;max-height:180px;overflow-y:auto">${list.map(r => line(r, tagFn(r))).join('')}</ul>
    </div>` : '';

  return `
    <div class="space-y-3 text-left">
      <div class="p-3.5 rounded-2xl bg-amber-400/15 border border-amber-300/40 text-center">
        <div class="text-[11px] font-bold uppercase tracking-wider text-amber-200">EXP nhận được</div>
        <div class="text-2xl font-extrabold text-amber-100">+${exp} EXP</div>
        <div class="text-[11px] text-white/70">Tổng EXP của bạn: <strong class="text-amber-200">${getTotalExp()}</strong></div>
      </div>
      ${block('✓ Đúng ngay lần đầu', 'text-emerald-300', good, r => ({ text: '+' + r.exp + ' EXP', cls: 'text-emerald-300' }))}
      ${block('↻ Sai rồi làm đúng lại', 'text-amber-300', retried, r => ({ text: 'sai ' + r.wrongs + ' lần • +' + r.exp + ' EXP', cls: 'text-amber-300' }))}
      ${block('✕ Chưa làm đúng', 'text-rose-300', missed, r => ({ text: 'sai ' + r.wrongs + ' lần', cls: 'text-rose-300' }))}
    </div>`;
}

function prepareLearnQuestion() {
  if (!learnState || learnState.index >= learnState.queue.length) return;
  const target = learnState.queue[learnState.index];
  const poolIds = new Set(learnState.pool.map(it => it.id));
  const samePoolDistractors = learnState.pool.filter(it => it.id !== target.id && it.back);
  const fallbackDistractors = quizItems.filter(it => it.id !== target.id && !poolIds.has(it.id) && it.back);
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const score = (c) => {
    let sc = Math.random() * 2;
    const tb = norm(target.back), cb = norm(c.back);
    sc -= Math.abs(tb.length - cb.length) * 0.35;
    const tw = new Set(tb.split(/\W+/).filter(w => w.length > 2));
    cb.split(/\W+/).forEach(w => { if (tw.has(w)) sc += 6; });
    if (norm(c.front)[0] === norm(target.front)[0]) sc += 2;
    if (c.unit && target.unit && c.unit === target.unit) sc += 5;
    if (c.folder && target.folder && c.folder === target.folder) sc += 3;
    return sc;
  };
  const ranked = [...samePoolDistractors, ...fallbackDistractors]
    .map(c => ({ c, sc: score(c) })).sort((a, b) => b.sc - a.sc).map(x => x.c);
  const distractors = ranked.slice(0, 3);
  learnState.options = shuffleArray([target, ...distractors]);
  learnState.answered = false;
  learnState.chosenIndex = -1;
  learnState.showIpaHint = false;
}

// Bắt đầu 1 cụm: trả lời sai thì từ đó bị xếp lại cuối cụm, tới khi đúng hết mới qua cụm khác
function beginGroup() {
  const group = learnState.groups[learnState.groupIdx];
  learnState.pool = group;
  learnState.queue = [...group];
  learnState.index = 0;
  learnState.learnedIds = new Set();
  learnState.groupWrong = 0;
  learnState.phase = 'play';
  prepareLearnQuestion();
}

// Làm lại cụm vừa hoàn thành
function retryCurrentGroup() {
  const currentGroup = learnState.groups[learnState.groupIdx];
  if (!currentGroup || currentGroup.length === 0) return;
  learnState.groups[learnState.groupIdx] = shuffleArray(currentGroup);
  currentGroup.forEach(card => {
    delete learnState.log[card.id];
  });
  beginGroup();
  triggerSubTabSync();
  triggerQuizRender();
}

function beginSession(mode, size) {
  const pool = getActivePlayPool();
  if (!pool || pool.length === 0) return;
  saveGroupPref(mode, size);
  const shuffled = shuffleArray(pool);
  const groups = [];
  if (mode === 'all') {
    groups.push(shuffled);
  } else {
    for (let i = 0; i < shuffled.length; i += size) groups.push(shuffled.slice(i, i + size));
  }
  setLearnState({
    phase: 'play',
    mode,
    groupSize: size,
    groups,
    groupIdx: 0,
    pool: [],
    queue: [],
    index: 0,
    learnedIds: new Set(),
    groupWrong: 0,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    bestStreak: 0,
    log: {},
    sessionExp: 0,
    answered: false,
    chosenIndex: -1,
    showIpaHint: false,
    options: []
  });
  beginGroup();
  triggerSubTabSync();
  triggerQuizRender();
}

export function startLearnMode() {
  stopAllQuizTimers();
  setCurrentQuizTab('learn');
  resetInteractiveModes();
  const pool = getActivePlayPool();
  if (!pool || pool.length === 0) {
    triggerSubTabSync();
    triggerQuizRender();
    return;
  }
  const pref = loadGroupPref();
  setLearnState({
    phase: 'setup',
    mode: pref.mode,
    groupSize: pref.size,
    groups: [],
    pool: [],
    queue: pool.slice(),
    index: 0,
    learnedIds: new Set(),
    groupWrong: 0,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    bestStreak: 0,
    answered: false,
    chosenIndex: -1,
    showIpaHint: false,
    options: [],
    log: {},
    sessionExp: 0,
    setupTotal: pool.length
  });
  triggerSubTabSync();
  triggerQuizRender();
}

function renderSetup(stage, statusEl) {
  const total = learnState.setupTotal || learnState.queue.length;
  const mode = learnState.mode;
  const size = learnState.groupSize;
  const groupCount = Math.max(1, Math.ceil(total / size));
  if (statusEl) statusEl.innerText = '';

  const modeBtn = (id, active, title, desc) => `
    <button type="button" id="${id}" class="text-left p-4 rounded-2xl border transition ${active ? 'bg-sky-200 text-slate-950 border-sky-200' : 'bg-white/[0.06] border-white/15 text-white hover:bg-white/12'}">
      <div class="text-sm font-extrabold">${title}</div>
      <div class="text-xs mt-1 ${active ? 'text-slate-700' : 'text-white/70'}">${desc}</div>
    </button>`;

  const sizeChips = GROUP_SIZES.map(n => `
    <button type="button" data-learn-size="${n}" class="px-4 py-2 rounded-full text-xs font-extrabold border transition ${n === size ? 'bg-sky-200 text-slate-950 border-sky-200' : 'bg-white/[0.06] border-white/15 text-white hover:bg-white/12'}">${n} từ</button>
  `).join('');

  stage.innerHTML = `
    <div class="p-5 sm:p-6 rounded-3xl bg-slate-950/45 border border-white/15 space-y-4">
      <div class="text-center space-y-1">
        <div class="text-3xl">🧠</div>
        <h4 class="text-lg font-extrabold text-white text-crisp">Chọn cách học</h4>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
        ${modeBtn('learn-mode-group', mode === 'group', '📦 Theo cụm (kiểu Quizlet)', 'Chia nhỏ thành từng cụm. Làm đúng hết cụm này mới sang cụm khác, câu sai sẽ lặp lại tới khi đúng.')}
        ${modeBtn('learn-mode-all', mode === 'all', '🚀 Làm hết', `Làm cả ${total} từ trong một lượt liền, không chia cụm.`)}
      </div>
      ${mode === 'group' ? `
        <div class="space-y-2">
          <div class="text-[11px] font-bold uppercase tracking-wider " style="color:#c2185b">Số từ mỗi cụm</div>
          <div class="flex flex-wrap gap-2">${sizeChips}</div>
          <div class="text-xs font-semibold" style="color:#8a4a63">→ ${total} từ sẽ chia thành <strong style="color:#c2185b">${groupCount}</strong> cụm.</div>
        </div>` : ''}
      <div class="text-center pt-1">
        <button type="button" id="learn-begin" class="px-7 py-3 rounded-full text-sm font-extrabold bg-sky-200 text-slate-950">Bắt đầu học →</button>
      </div>
    </div>
  `;

  document.getElementById('learn-mode-group').onclick = () => { learnState.mode = 'group'; triggerQuizRender(); };
  document.getElementById('learn-mode-all').onclick = () => { learnState.mode = 'all'; triggerQuizRender(); };
  document.querySelectorAll('[data-learn-size]').forEach(btn => {
    btn.onclick = () => { learnState.groupSize = parseInt(btn.dataset.learnSize, 10); triggerQuizRender(); };
  });
  document.getElementById('learn-begin').onclick = () => beginSession(learnState.mode, learnState.groupSize);
}

function unlockAfterFinish() {
  document.getElementById('quiz-mode-container')?.classList.remove('quiz-focus');
  document.getElementById('quiz-mode-container')?.classList.add('quiz-summary');
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
  document.documentElement.style.height = '';
  document.body.style.height = '';
}
function renderGroupDone(stage, statusEl) {
  unlockAfterFinish();
  const g = learnState.groupIdx + 1;
  const G = learnState.groups.length;
  const n = learnState.pool.length;
  if (statusEl) statusEl.innerText = '';
  stage.innerHTML = `
    <div class="p-6 rounded-3xl bg-slate-950/50 border border-white/20 text-center space-y-4">
      <div class="text-3xl">✅</div>
      <h4 class="text-lg font-extrabold text-white text-crisp">Xong cụm ${g}/${G}!</h4>
      <p class="text-xs sm:text-sm text-white/80">Đã thuộc <strong class="text-emerald-300">${n}/${n}</strong> từ • Số lần trả lời sai: <strong class="text-rose-300">${learnState.groupWrong}</strong></p>
      ${buildSummaryHtml(learnState.pool.map(c => c.id))}
      <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button type="button" id="learn-next-group" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950">Cụm tiếp theo →</button>
        <button type="button" id="learn-retry-group" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">↻ Làm lại cụm này</button>
        <button type="button" id="learn-go-lib" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">← Từ của tuii</button>
      </div>
    </div>
  `;
  document.getElementById('learn-next-group').onclick = () => {
    learnState.groupIdx += 1;
    beginGroup();
    triggerSubTabSync();
    triggerQuizRender();
  };
  document.getElementById('learn-retry-group').onclick = retryCurrentGroup;
  document.getElementById('learn-go-lib').onclick = returnToLibrary;
}

export function renderLearnMode() {
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  if (!learnState || learnState.queue.length === 0) {
    if (statusEl) statusEl.innerText = '';
    stage.innerHTML = renderEmptyPoolCard(
      'Chưa có từ vựng nào để bắt đầu chế độ Learn.',
      'learn-back-lib'
    );
    document.getElementById('learn-back-lib').onclick = returnToLibrary;
    return;
  }

  if (learnState.phase === 'setup') {
    renderSetup(stage, statusEl);
    return;
  }

  if (learnState.index >= learnState.queue.length && learnState.mode === 'group' && learnState.groupIdx < learnState.groups.length - 1) {
    renderGroupDone(stage, statusEl);
    return;
  }

  if (learnState.index >= learnState.queue.length) {
    unlockAfterFinish();
    const total = learnState.correctCount + learnState.wrongCount;
    const acc = total > 0 ? Math.round((learnState.correctCount / total) * 100) : 0;
    const isGroup = learnState.mode === 'group';
    if (statusEl) statusEl.innerText = '';
    stage.innerHTML = `
      <div class="p-6 rounded-3xl bg-slate-950/50 border border-white/20 text-center space-y-4">
        <div class="text-3xl">🧸</div>
        <h4 class="text-lg font-extrabold text-white text-crisp">xong ùi, cậu giỏi lắm݁ ˖Ი𐑼⋆</h4>
        <p class="text-xs sm:text-sm text-white/80">Đúng: <strong class="text-emerald-300">${learnState.correctCount}</strong> • Sai: <strong class="text-rose-300">${learnState.wrongCount}</strong> • Độ chính xác: <strong class="text-sky-200">${acc}%</strong></p>
        ${learnState.bestStreak >= 2 ? `<p class="text-xs sm:text-sm text-amber-200 font-bold">${comboLabel(learnState.bestStreak)} là chuỗi dài nhất lượt này</p>` : ''}
        ${buildSummaryHtml(Object.keys(learnState.log))}
        <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button type="button" id="learn-restart" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950">Luyện lại lượt mới</button>
          ${isGroup ? `<button type="button" id="learn-retry-last-group" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">↻ Làm lại cụm ${learnState.groupIdx + 1}</button>` : ''}
          <button type="button" id="learn-go-lib" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">← Từ của tuii</button>
        </div>
      </div>
    `;
    document.getElementById('learn-restart').onclick = startLearnMode;
    if (isGroup) {
      document.getElementById('learn-retry-last-group').onclick = retryCurrentGroup;
    }
    document.getElementById('learn-go-lib').onclick = returnToLibrary;
    return;
  }

  const card = learnState.queue[learnState.index];
  const isGroup = learnState.mode === 'group';
  const poolN = learnState.pool.length;
  const learnedN = learnState.learnedIds.size;
  const groupTag = isGroup ? `${learnState.groupIdx + 1}/${learnState.groups.length} • ` : '';
  const progressText = isGroup
    ? `${learnedN}/${poolN}`
    : `${learnState.index + 1}/${learnState.queue.length}`;
  const pct = isGroup
    ? Math.round((learnedN / Math.max(1, poolN)) * 100)
    : Math.round(((learnState.index + 1) / learnState.queue.length) * 100);
  if (statusEl) {
    statusEl.innerText = '';
  }

  const hasIpaHint = Boolean(card.ipa);
  const showIpaNow = hasIpaHint && (learnState.showIpaHint || learnState.answered);

  const optionsHtml = learnState.options.map((opt, idx) => {
    const isTarget = opt.id === card.id;
    const isChosen = idx === learnState.chosenIndex;
    let btnClass = 'bg-white/[0.06] border-white/15 hover:bg-white/12 text-white';
    if (learnState.answered) {
      if (isTarget) {
        btnClass = 'bg-emerald-400/25 border-emerald-300 text-emerald-100';
      } else if (isChosen) {
        btnClass = 'bg-rose-500/25 border-rose-300 text-rose-100';
      } else {
        btnClass = 'bg-white/[0.03] border-white/10 text-white/50';
      }
    }
    return `
      <button type="button" data-learn-opt="${idx}" ${learnState.answered ? 'disabled' : ''} class="w-full h-full text-left px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl border transition flex items-center gap-3 ${btnClass} ${learnState.answered && isTarget ? 'dtg-quiz-pop' : ''} ${learnState.answered && isChosen && !isTarget ? 'dtg-quiz-shake' : ''}">
        <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/10 border border-white/15 text-xs sm:text-sm font-extrabold flex items-center justify-center shrink-0">${learnState.answered && isTarget ? '✓' : learnState.answered && isChosen ? '✕' : String.fromCharCode(65 + idx)}</span>
        <span class="text-sm sm:text-base font-bold leading-snug line-clamp-2 fc-math-target">${escapeHtml(opt.back)}</span>
      </button>
    `;
  }).join('');

  stage.innerHTML = `
    <div id="learn-fit-root" class="flex flex-col justify-between gap-2.5 sm:gap-3.5 overflow-hidden">
      <div class="shrink-0 space-y-2">
        <div class="flex items-center justify-between text-xs sm:text-sm text-white/80 font-bold">
          <div class="flex items-center gap-2">
            <span class="px-3.5 py-1 rounded-full bg-white/10 border border-white/15">${groupTag}${progressText}</span>
            <button type="button" id="learn-back-lib-top" class="liquid-pill px-3.5 py-1 rounded-full font-bold text-white/85 text-crisp">← Ôn lại</button>
          </div>
          <span class="flex items-center gap-2">${learnState.streak >= 2 ? `<span class="dtg-quiz-combo-chip ${learnState.answered ? 'dtg-quiz-combo-hot' : ''}">🔥 x${learnState.streak}</span>` : ''}<span>✓ ${learnState.correctCount} • ✕ ${learnState.wrongCount}</span></span>
        </div>
        <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full rounded-full bg-gradient-to-r from-sky-300 to-emerald-300 transition-all duration-300" style="width: ${pct}%"></div>
        </div>
      </div>

      <div class="relative flex-1 min-h-[120px] p-5 sm:p-7 rounded-3xl bg-slate-950/45 border border-white/15 flex flex-col items-center justify-center text-center gap-2 overflow-hidden">
        <div class="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2">
          ${hasIpaHint && !showIpaNow ? `
            <button type="button" id="learn-ipa-hint-btn" class="liquid-pill px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl text-xs sm:text-sm font-bold text-amber-200 text-crisp">💡 Gợi ý IPA</button>
          ` : ''}
          <button type="button" id="learn-speak-btn" class="liquid-pill px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl text-xs sm:text-sm font-bold text-sky-200 text-crisp">🔊 Đọc</button>
        </div>
        <div class="text-xl sm:text-3xl lg:text-4xl font-extrabold text-white text-crisp fc-math-target leading-snug max-w-3xl pt-5 sm:pt-2">${escapeHtml(card.front)}</div>
        ${showIpaNow ? `<div class="text-sm sm:text-lg font-semibold text-pink-300 fc-math-target">${escapeHtml(card.ipa)}</div>` : ''}
      </div>

      <div class="shrink-0 grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">${optionsHtml}</div>

      ${learnState.answered ? `
        <div class="dtg-quiz-feedback shrink-0 ${learnState.options[learnState.chosenIndex]?.id === card.id ? 'is-right' : 'is-wrong'}" role="status" aria-live="polite">
          <div class="text-xs sm:text-sm min-w-0">
            ${learnState.options[learnState.chosenIndex]?.id === card.id
              ? `<span class="font-extrabold">✓ Chính xác!</span>${learnState.streak >= 2 ? ` <span class="font-bold text-amber-200">${comboLabel(learnState.streak)}</span>` : ''} <span class="dtg-quiz-key-hint">tự qua câu…</span>`
              : `<span class="font-extrabold">✕ Chưa đúng.</span> Đáp án: <strong>${escapeHtml(card.back)}</strong>${isGroup ? ' <span class="opacity-80">— câu này quay lại cuối cụm.</span>' : ''} <span class="dtg-quiz-key-hint">Enter: câu tiếp</span>`}
          </div>
          <button type="button" id="learn-next-btn" class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950 shrink-0">
            ${learnState.index + 1 >= learnState.queue.length ? (isGroup && learnState.groupIdx < learnState.groups.length - 1 ? 'Xong cụm →' : 'Xem kết quả') : 'Câu tiếp →'}
          </button>
        </div>
      ` : ''}
    </div>
  `;

  injectQuizFeedbackStyles();
  lockViewportNoScroll(document.getElementById('learn-fit-root'));

  renderMathIfReady(stage);

  document.getElementById('learn-back-lib-top').onclick = returnToLibrary;
  document.getElementById('learn-speak-btn').onclick = () => speakText(card.front, fcVoiceLang, fcSpeechRate);

  const hintBtn = document.getElementById('learn-ipa-hint-btn');
  if (hintBtn) {
    hintBtn.onclick = () => {
      learnState.showIpaHint = true;
      triggerQuizRender();
    };
  }

  document.querySelectorAll('[data-learn-opt]').forEach(btn => {
    btn.onclick = () => {
      if (learnState.answered) return;
      const idx = parseInt(btn.dataset.learnOpt, 10);
      const picked = learnState.options[idx];
      learnState.answered = true;
      learnState.chosenIndex = idx;
      if (picked && picked.id === card.id) {
        learnState.correctCount += 1;
        learnState.streak = (learnState.streak || 0) + 1;
        learnState.bestStreak = Math.max(learnState.bestStreak || 0, learnState.streak);
        learnState.learnedIds.add(card.id);
        logAnswer(card, true);
        setCardMastery(card.id, Math.max(card.mastery || 0, 2));
      } else {
        learnState.wrongCount += 1;
        learnState.streak = 0;
        learnState.groupWrong += 1;
        logAnswer(card, false);
        setCardMastery(card.id, 1);
        // Chế độ cụm: câu sai xếp lại cuối cụm, làm tới khi đúng
        if (learnState.mode === 'group') learnState.queue.push(card);
      }
      triggerQuizRender();
    };
  });

  bindQuizKeys('learn', {
    isActive: () => Boolean(document.getElementById('learn-fit-root')),
    isAnswered: () => Boolean(learnState && learnState.answered),
    onPick: (idx) => document.querySelector(`[data-learn-opt="${idx}"]`)?.click(),
    onNext: () => document.getElementById('learn-next-btn')?.click()
  });

  const nextBtn = document.getElementById('learn-next-btn');
  if (nextBtn) {
    nextBtn.onclick = () => {
      learnState.index += 1;
      prepareLearnQuestion();
      triggerQuizRender();
    };
    // Tự chuyển câu sau khi trả lời đúng
    if (learnState.options[learnState.chosenIndex]?.id === card.id) {
      setTimeout(() => { if (nextBtn.isConnected) nextBtn.click(); }, 900);
    }
  }
}
