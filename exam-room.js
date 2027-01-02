import { db, collection, addDoc } from './firebase.js';
import { renderMathIn, showGlassModal } from './ui.js';
import { renderResultReview, bindResultReviewFilters, escapeHtml as escReview } from './result-review.js';
import { recordStudyActivity, saveLastResult, saveExamDraft, clearExamDraft } from './study-core.js';

let pendingExamForSetup = null;
let selectedSessionMode = 'exam';
let activeExam = null;
let userAnswers = {};
let flaggedQuestions = {};
let tabSwitchCount = 0;
let lastLeaveTime = 0;
let timerInterval = null;
let isSubmitted = false;
let examInterrupted = false;
let getContextFn = () => ({ currentUser: null, lastEmailRecipient: '' });
let sessionStartedAt = 0;
let currentQuestionIndex = 0;
let highlightedQuestionIndex = -1;
let questionObserver = null;
const anchorVisibleQuestions = new Set();
let paletteSignatures = [];
let lastProgressSignature = '';
let goToToken = 0;
let warnedFiveMinutes = false;
let lastResultDetail = null;
let reviewFilter = 'all';

export function isListeningQuestion(text) {
  return /you will hear|listen(ing)? (to|and)|nghe (đoạn|bài|audio)|câu nghe/i.test(String(text || ''));
}
function persistDraft() {
  if (!activeExam || isSubmitted || activeExam.isGuestTrial || activeExam.isPreview) return;
  if (Object.keys(userAnswers).length === 0 && Object.keys(flaggedQuestions).length === 0) return;
  saveExamDraft({
    examId: activeExam.id || '',
    title: activeExam.title || '',
    duration: activeExam.duration || 45,
    sessionMode: activeExam.sessionMode,
    questions: activeExam.questions,
    userAnswers,
    flaggedQuestions,
    startedAt: sessionStartedAt
  });
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Dấu * ở đầu/cuối phương án là ký hiệu đánh dấu đáp án đúng khi soạn đề.
// Nó chỉ dùng để nhận diện đáp án, tuyệt đối không được hiện cho người làm bài.
export function hasAnswerMarker(text) {
  const value = String(text ?? '').trim();
  return /^\*+\s*\S/.test(value) || /\S\s*\*+$/.test(value);
}

export function stripAnswerMarker(text) {
  return String(text ?? '')
    .trim()
    .replace(/^\*+\s*/, '')
    .replace(/\s*\*+$/, '')
    .trim();
}

function setStrictExamUi(active) {
  document.body.classList.toggle('dtg-strict-exam', Boolean(active));
  if (active) {
    document.getElementById('gemini-tutor-panel')?.classList.add('hidden');
  }
}

export function buildPreparedQuestions(rawQuestions, doShuffleQ, doShuffleA) {
  let list = (rawQuestions || []).map((q) => {
    const rawOptions = Array.isArray(q.options) ? q.options : [];
    const markedOptions = rawOptions.map(hasAnswerMarker);
    const markedCount = markedOptions.filter(Boolean).length;
    const storedCorrect = [q.correct, q.correctIndex, q.answer]
      .find((value) => Number.isInteger(value));
    let indexedOpts = rawOptions.map((text, oldIdx) => ({
      text: stripAnswerMarker(text),
      // Nếu đề cũ chỉ đánh dấu đúng bằng một dấu * thì tin dấu * đó;
      // còn lại dùng chỉ số đáp án đã lưu.
      isCorrect: markedCount === 1 ? markedOptions[oldIdx] : oldIdx === storedCorrect
    }));
    if (doShuffleA) indexedOpts = shuffleArray(indexedOpts);
    const newCorrect = indexedOpts.findIndex(o => o.isCorrect);
    return {
      text: q.text || q.question || '',
      imageUrl: q.imageUrl || "",
      audioUrl: q.audioUrl || "",
      explanation: q.explanation || "",
      chapter: q.chapter || "",
      topic: q.topic || "",
      difficulty: q.difficulty || "",
      options: indexedOpts.map(o => o.text),
      correct: newCorrect >= 0 ? newCorrect : null // thiếu đáp án: giữ null, không đoán A
    };
  });

  if (doShuffleQ) list = shuffleArray(list);
  return list;
}

function updateModeSelectionUI() {
  const modeExamBtn = document.getElementById('mode-exam-btn');
  const modePracticeBtn = document.getElementById('mode-practice-btn');
  modeExamBtn.className = selectedSessionMode === 'exam'
    ? "liquid-pill liquid-pill-active p-3 rounded-2xl text-left text-crisp"
    : "liquid-pill p-3 rounded-2xl text-left text-crisp";
  modePracticeBtn.className = selectedSessionMode === 'practice'
    ? "liquid-pill liquid-pill-active p-3 rounded-2xl text-left text-crisp"
    : "liquid-pill p-3 rounded-2xl text-left text-crisp";
}

export function moChonCheDoVaTronDe(examId, examData) {
  pendingExamForSetup = { id: examId, ...examData };
  selectedSessionMode = 'exam';
  updateModeSelectionUI();

  document.getElementById('pre-exam-title').innerText = examData.title;
  document.getElementById('pre-exam-meta').innerText = `${examData.duration || 45} phút • ${examData.questions.length} câu hỏi`;
  document.getElementById('pre-shuffle-q').checked = examData.shuffleQuestions !== false;
  document.getElementById('pre-shuffle-a').checked = examData.shuffleAnswers !== false;

  const overlay = document.getElementById('pre-exam-overlay');
  const box = document.getElementById('pre-exam-box');
  box.classList.remove('card-entrance');
  void box.offsetWidth;
  box.classList.add('card-entrance');
  overlay.classList.remove('hidden');
}


const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Nhảy câu trong chính khung cuộn câu hỏi (không cuộn cả trang -> không giật),
// đồng thời đánh dấu câu hiện tại để phím tắt A-D/F luôn trúng câu đang xem.
// Cuộn tay: IntersectionObserver báo câu nào đang ở dải neo 35% khung nhìn.
// Cách cũ đo getBoundingClientRect() của MỌI thẻ ở mỗi khung hình cuộn rồi
// viết lại toàn bộ palette khi đổi câu -> đề dài là giật rõ trên máy yếu.
function highlightCurrentCard() {
  if (highlightedQuestionIndex === currentQuestionIndex) return;
  document.getElementById(`room-q-card-${highlightedQuestionIndex}`)
    ?.classList.remove('room-q-current');
  document.getElementById(`room-q-card-${currentQuestionIndex}`)
    ?.classList.add('room-q-current');
  highlightedQuestionIndex = currentQuestionIndex;
}
function setCurrentQuestion(index, { updateNav = true } = {}) {
  if (!activeExam) return;
  const total = activeExam.questions.length;
  currentQuestionIndex = Math.max(0, Math.min(total - 1, index));
  highlightCurrentCard();
  if (updateNav) capNhatDieuHuongVaTienDo();
}
function observeQuestionCards() {
  const area = document.getElementById('room-questions-area');
  questionObserver?.disconnect();
  questionObserver = null;
  anchorVisibleQuestions.clear();
  if (!area || !('IntersectionObserver' in window)) return;
  questionObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const idx = Number(entry.target.dataset.qIndex);
      if (entry.isIntersecting) anchorVisibleQuestions.add(idx);
      else anchorVisibleQuestions.delete(idx);
    }
    if (!activeExam || anchorVisibleQuestions.size === 0) return;
    const best = Math.min(...anchorVisibleQuestions);
    if (best !== currentQuestionIndex) setCurrentQuestion(best);
  }, { root: area, rootMargin: '-35% 0px -60% 0px', threshold: 0 });
  area.querySelectorAll(':scope > div').forEach((card) => questionObserver.observe(card));
}
function goToQuestion(index, { smooth = true } = {}) {
  if (!activeExam) return;
  const total = activeExam.questions.length;
  const targetIndex = Math.max(0, Math.min(total - 1, index));
  const area = document.getElementById('room-questions-area');
  const card = document.getElementById(`room-q-card-${targetIndex}`);
  setCurrentQuestion(targetIndex);
  if (!area || !card) return;
  // offsetTop dùng chiều cao ước lượng của content-visibility cho thẻ chưa
  // vẽ; nhảy xa có thể lệch, nên sau khi cuộn xong đo ĐÚNG 1 thẻ để chỉnh.
  const centerOffset = Math.max(0, (area.clientHeight - card.offsetHeight) / 2);
  const top = Math.max(0, (card.offsetTop - area.offsetTop) - centerOffset);
  const token = ++goToToken;
  area.scrollTo({ top, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
  // Chỉnh dần tối đa 3 lần: mỗi lần thẻ đích đã vẽ thật nên diff nhỏ dần.
  // Người học tự lăn chuột/chạm thì token bị hủy ở initExamRoomEvents.
  const correct = (attempt) => {
    if (token !== goToToken || !activeExam) return;
    const areaRect = area.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const desiredTop = areaRect.top + Math.max(0, (area.clientHeight - cardRect.height) / 2);
    const diff = cardRect.top - desiredTop;
    if (Math.abs(diff) <= 10) return;
    area.scrollTop += diff;
    if (attempt < 3) setTimeout(() => correct(attempt + 1), 90);
  };
  setTimeout(() => correct(1), smooth && !prefersReducedMotion() ? 420 : 60);
}
function jumpToNextWhere(predicate) {
  if (!activeExam) return false;
  const total = activeExam.questions.length;
  for (let step = 1; step <= total; step++) {
    const i = (currentQuestionIndex + step) % total;
    if (predicate(i)) { goToQuestion(i); return true; }
  }
  return false;
}

function capNhatDieuHuongVaTienDo() {
  if (!activeExam) return;
  const total = activeExam.questions.length;
  const answeredCount = Object.keys(userAnswers).length;
  const pct = total ? Math.round((answeredCount / total) * 100) : 0;
  const flaggedCount = Object.keys(flaggedQuestions).length;
  const progressSignature = `${answeredCount}|${flaggedCount}|${total}|${currentQuestionIndex}`;
  if (progressSignature !== lastProgressSignature) {
    lastProgressSignature = progressSignature;
    document.getElementById('answered-progress').innerText =
      `${answeredCount}/${total} đã làm (${pct}%)${flaggedCount ? ` • 🚩 ${flaggedCount}` : ''}`;
    const bar = document.getElementById('room-progress-bar');
    if (bar) bar.style.width = `${pct}%`;
  }
  const firstBtn = document.getElementById('btn-first-unanswered');
  if (firstBtn) {
    firstBtn.classList.toggle('hidden', answeredCount >= total);
    firstBtn.innerText = `➡ Câu chưa làm tiếp theo (${total - answeredCount})`;
  }
  const flaggedBtn = document.getElementById('btn-next-flagged');
  if (flaggedBtn) {
    flaggedBtn.classList.toggle('hidden', flaggedCount === 0);
    flaggedBtn.innerText = `🚩 Câu phân vân tiếp theo (${flaggedCount})`;
  }
  const prevBtn = document.getElementById('btn-prev-question');
  const nextBtn = document.getElementById('btn-next-question');
  if (prevBtn) prevBtn.disabled = currentQuestionIndex <= 0;
  if (nextBtn) nextBtn.disabled = currentQuestionIndex >= total - 1;

  // Cập nhật palette tại chỗ: dựng lại toàn bộ nút mỗi lần chọn đáp án làm
  // mất focus, giật khung điều hướng và tốn layout với đề dài.
  const palette = document.getElementById('question-palette');
  if (palette.children.length !== total) { palette.innerHTML = ""; paletteSignatures = []; }

  const isPractice = activeExam.sessionMode === 'practice';
  for (let i = 0; i < total; i++) {
    const isAnswered = userAnswers[i] !== undefined;
    const isFlagged = !!flaggedQuestions[i];
    const showFeedback = isAnswered && (isSubmitted || isPractice);
    const isCorrect = showFeedback && userAnswers[i] === activeExam.questions[i].correct;

    let btn = palette.children[i];
    const signature = `${showFeedback ? (isCorrect ? 'ok' : 'bad') : isAnswered ? 'done' : 'todo'}|${isFlagged ? 1 : 0}|${i === currentQuestionIndex ? 1 : 0}`;
    if (btn && paletteSignatures[i] === signature) continue; // không viết lại DOM khi cuộn
    if (!btn) {
      btn = document.createElement('button');
      btn.type = "button";
      btn.onclick = () => goToQuestion(i);
      palette.appendChild(btn);
    }
    paletteSignatures[i] = signature;
    // Chấm 🚩 nhỏ góc nút: câu đã chọn/đã chấm vẫn thấy được dấu phân vân.
    btn.innerHTML = `${i + 1}${isFlagged ? '<span class="palette-flag-dot" aria-hidden="true"></span>' : ''}`;

    let cls = "relative h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ";
    if (showFeedback) {
      cls += isCorrect
        ? "bg-emerald-500/85 text-white border border-emerald-200 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
        : "bg-rose-500/85 text-white border border-rose-200 shadow-[0_0_8px_rgba(244,63,94,0.5)]";
    } else if (isFlagged && !isAnswered) {
      cls += "bg-amber-400/80 text-slate-950 border border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.6)]";
    } else if (isAnswered) {
      cls += "bg-sky-500/80 text-white border border-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.5)]";
    } else {
      cls += "bg-white/10 text-white/80 border border-white/25 hover:bg-white/20";
    }
    if (i === currentQuestionIndex) cls += " ring-2 ring-white ring-offset-1 ring-offset-transparent";
    btn.className = cls;
    const stateText = showFeedback ? (isCorrect ? 'đúng' : 'sai') : isAnswered ? 'đã chọn' : 'chưa làm';
    btn.setAttribute('aria-label', `Câu ${i + 1}, ${stateText}${isFlagged ? ', đang phân vân' : ''}${i === currentQuestionIndex ? ', đang xem' : ''}`);
    btn.title = btn.getAttribute('aria-label');
    if (i === currentQuestionIndex) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  }
}

function renderRoomQuestions() {
  const area = document.getElementById('room-questions-area');
  const savedScrollTop = area.scrollTop; // vẽ lại (luyện tập/nộp bài) không nhảy về đầu
  // Neo theo thẻ đang xem: vẽ lại làm mất chiều cao đã nhớ của
  // content-visibility, giữ nguyên scrollTop vẫn có thể nhảy vị trí.
  const anchorCard = document.getElementById(`room-q-card-${currentQuestionIndex}`);
  const anchorOffset = anchorCard
    ? anchorCard.getBoundingClientRect().top - area.getBoundingClientRect().top
    : null;
  questionObserver?.disconnect();
  anchorVisibleQuestions.clear();
  highlightedQuestionIndex = -1;
  area.innerHTML = "";
  const fragment = document.createDocumentFragment();
  const labels = ['A', 'B', 'C', 'D', 'E'];
  const isPractice = activeExam.sessionMode === 'practice';

  activeExam.questions.forEach((q, qIdx) => {
    const isFlagged = !!flaggedQuestions[qIdx];
    const chosen = userAnswers[qIdx];
    const showFeedbackNow = isSubmitted || (isPractice && chosen !== undefined);

    const qBox = document.createElement('div');
    qBox.id = `room-q-card-${qIdx}`;
    qBox.dataset.qIndex = qIdx;
    qBox.className = `p-4 rounded-2xl bg-slate-950/35 border space-y-3 ${isFlagged ? 'border-amber-300/80' : 'border-white/25'}`;
    const formattedText = escReview(q.text).replace(/\n/g, '<br>');

    let mediaHtml = "";
    if (q.imageUrl) {
      mediaHtml += `<div class="mt-2"><img src="${escReview(q.imageUrl)}" alt="Hình minh họa câu ${qIdx + 1}" loading="lazy" decoding="async" class="max-h-60 rounded-xl border border-white/25 object-contain mx-auto"></div>`;
    }
    if (q.audioUrl) {
      mediaHtml += `<div class="mt-2"><audio controls preload="none" class="w-full h-9 rounded-lg" src="${escReview(q.audioUrl)}">Trình duyệt không hỗ trợ audio.</audio></div>`;
    } else if (isListeningQuestion(q.text)) {
      mediaHtml += `<div class="mt-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-300/40 text-[11px] font-semibold text-rose-200 text-crisp">⚠️ Câu nghe này đang thiếu file audio. Báo người soạn đề gắn audio vào nha.</div>`;
    }

    let explanationHtml = "";
    if (showFeedbackNow && chosen !== undefined) {
      const formattedExp = escReview(q.explanation).replace(/\n/g, '<br>');
      explanationHtml = `
        <div class="mt-3 p-3.5 rounded-xl bg-amber-950/40 border border-amber-300/40 text-xs text-amber-100 leading-relaxed text-crisp">
          <p class="font-bold ${chosen === q.correct ? 'text-emerald-300' : 'text-rose-300'} mb-1">${chosen === undefined ? '○ Chưa làm' : chosen === q.correct ? '✓ Đúng rồi!' : '✕ Chưa đúng'} — đáp án đúng là ${labels[q.correct]}</p>
          ${formattedExp ? `<p class="font-bold text-amber-300 mb-1">💡 Giải thích:</p><div>${formattedExp}</div>` : ''}
        </div>
      `;
    }

    qBox.innerHTML = `
      <div class="room-prompt flex items-start justify-between gap-3">
        <div class="text-sm font-semibold text-white text-crisp leading-relaxed flex-1">
          <span class="text-sky-300">Câu ${qIdx + 1}:</span> ${formattedText}
          ${mediaHtml}
        </div>
        <span class="flex shrink-0 items-center gap-1.5">
          <button type="button" class="btn-read-q liquid-pill px-2.5 py-1 rounded-lg text-[11px] font-semibold text-sky-200" title="Đọc câu hỏi bằng giọng trầm">🔊 Đọc</button>
          <button type="button" aria-pressed="${isFlagged}" title="Đánh dấu phân vân (phím F)" class="btn-flag-q px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${isFlagged ? 'bg-amber-400 text-slate-950' : 'liquid-pill text-amber-200'}">
            ${isFlagged ? '🚩 Phân vân' : '🏳️ Phân vân'}
          </button>
        </span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 options-grid"></div>
      ${explanationHtml}
    `;

    qBox.querySelector('.btn-read-q').onclick = () => {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const plain = String(q.text || '').replace(/\$[^$]*\$/g, ' ').replace(/\s+/g, ' ').trim();
      const isVi = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(plain);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = isVi ? 'vi-VN' : 'en-US';
      utter.pitch = 0.72; // trầm lạnh kiểu Mikasa
      utter.rate = 0.92;
      const voices = window.speechSynthesis.getVoices() || [];
      const prefix = utter.lang.slice(0, 2);
      const femaleHints = ['female', 'woman', 'zira', 'aria', 'jenny', 'samantha', 'linh', 'hoai', 'mai'];
      const pick = voices.find(v => v.lang?.toLowerCase().startsWith(prefix) && femaleHints.some(h => v.name.toLowerCase().includes(h)))
        || voices.find(v => v.lang?.toLowerCase().startsWith(prefix));
      if (pick) utter.voice = pick;
      window.speechSynthesis.speak(utter);
    };
    qBox.querySelector('.btn-flag-q').onclick = (event) => {
      flaggedQuestions[qIdx] = !flaggedQuestions[qIdx];
      if (!flaggedQuestions[qIdx]) delete flaggedQuestions[qIdx];
      currentQuestionIndex = qIdx;
      persistDraft();
      // Cập nhật đúng thẻ này tại chỗ: không vẽ lại cả đề, không mất vị trí cuộn/focus.
      const nowFlagged = !!flaggedQuestions[qIdx];
      qBox.className = `p-4 rounded-2xl bg-slate-950/35 border space-y-3 ${nowFlagged ? 'border-amber-300/80' : 'border-white/25'}${qIdx === currentQuestionIndex ? ' room-q-current' : ''}`;
      const flagBtn = event.currentTarget;
      flagBtn.className = `btn-flag-q px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${nowFlagged ? 'bg-amber-400 text-slate-950' : 'liquid-pill text-amber-200'}`;
      flagBtn.innerText = nowFlagged ? '🚩 Phân vân' : '🏳️ Phân vân';
      flagBtn.setAttribute('aria-pressed', String(nowFlagged));
      highlightCurrentCard();
      capNhatDieuHuongVaTienDo();
    };

    const grid = qBox.querySelector('.options-grid');
    q.options.forEach((optText, oIdx) => {
      const btn = document.createElement('button');
      btn.type = "button";
      const isSelected = chosen === oIdx;
      btn.className = `opt-btn liquid-pill ${isSelected && !showFeedbackNow ? 'liquid-pill-active' : ''} p-3 rounded-xl text-left text-xs text-white flex items-center gap-2.5 text-crisp`;
      btn.dataset.q = qIdx;
      btn.dataset.o = oIdx;
      btn.setAttribute('aria-pressed', String(isSelected));
      const feedbackBadge = showFeedbackNow && oIdx === q.correct
        ? '<span class="ml-auto shrink-0 font-extrabold text-emerald-300">✓ đúng</span>'
        : showFeedbackNow && oIdx === chosen && chosen !== q.correct
          ? '<span class="ml-auto shrink-0 font-extrabold text-rose-300">✕ cậu chọn</span>'
          : '';
      btn.innerHTML = `<span class="w-6 h-6 rounded-lg bg-white/15 border border-white/35 flex items-center justify-center font-bold shrink-0">${labels[oIdx]}</span><span>${escReview(optText)}</span>${feedbackBadge}`;

      if (showFeedbackNow) {
        if (oIdx === q.correct) {
          btn.style.background = "rgba(16, 185, 129, 0.45)";
          btn.style.borderColor = "#6ee7b7";
        } else if (oIdx === chosen && chosen !== q.correct) {
          btn.style.background = "rgba(244, 63, 94, 0.45)";
          btn.style.borderColor = "#fda4af";
        }
      }

      const isLocked = isSubmitted || (isPractice && chosen !== undefined);
      btn.disabled = isLocked;
      if (isLocked) {
        btn.classList.add('cursor-not-allowed');
        btn.setAttribute('aria-disabled', 'true');
        btn.title = isPractice && !isSubmitted
          ? 'Đã khóa lần chọn đầu ở chế độ Luyện tập'
          : 'Bài đã nộp';
      }

      btn.onclick = () => {
        // Luyện tập chỉ ghi nhận lần chọn đầu: đã xem đúng/sai + lời giải
        // thì không được đổi đáp án để làm đẹp điểm nữa.
        if (isSubmitted || (isPractice && userAnswers[qIdx] !== undefined)) return;
        userAnswers[qIdx] = oIdx;
        currentQuestionIndex = qIdx;
        persistDraft();
        if (isPractice) {
          // Cập nhật đúng thẻ này tại chỗ: vẽ lại cả đề làm mất vị trí cuộn
          // (content-visibility mất chiều cao đã nhớ) và giật với đề dài.
          grid.querySelectorAll('.opt-btn').forEach((b) => {
            const oi = Number(b.dataset.o);
            b.disabled = true;
            b.classList.add('cursor-not-allowed');
            b.setAttribute('aria-disabled', 'true');
            b.title = 'Đã khóa lần chọn đầu ở chế độ Luyện tập';
            b.setAttribute('aria-pressed', String(oi === oIdx));
            if (oi === q.correct) {
              b.style.background = "rgba(16, 185, 129, 0.45)";
              b.style.borderColor = "#6ee7b7";
              b.insertAdjacentHTML('beforeend', '<span class="ml-auto shrink-0 font-extrabold text-emerald-300">✓ đúng</span>');
            } else if (oi === oIdx) {
              b.style.background = "rgba(244, 63, 94, 0.45)";
              b.style.borderColor = "#fda4af";
              b.insertAdjacentHTML('beforeend', '<span class="ml-auto shrink-0 font-extrabold text-rose-300">✕ cậu chọn</span>');
            }
          });
          const formattedExp = escReview(q.explanation).replace(/\n/g, '<br>');
          grid.insertAdjacentHTML('afterend', `
            <div class="mt-3 p-3.5 rounded-xl bg-amber-950/40 border border-amber-300/40 text-xs text-amber-100 leading-relaxed text-crisp">
              <p class="font-bold ${oIdx === q.correct ? 'text-emerald-300' : 'text-rose-300'} mb-1">${oIdx === q.correct ? '✓ Đúng rồi!' : '✕ Chưa đúng'} — đáp án đúng là ${labels[q.correct]}</p>
              ${formattedExp ? `<p class="font-bold text-amber-300 mb-1">💡 Giải thích:</p><div>${formattedExp}</div>` : ''}
            </div>`);
          renderMathIn(qBox);
          highlightCurrentCard();
        } else {
          grid.querySelectorAll('.opt-btn').forEach(b => { b.classList.remove('liquid-pill-active'); b.setAttribute('aria-pressed', 'false'); });
          btn.classList.add('liquid-pill-active');
          btn.setAttribute('aria-pressed', 'true');
          highlightCurrentCard();
        }
        capNhatDieuHuongVaTienDo();
      };
      grid.appendChild(btn);
    });

    fragment.appendChild(qBox);
  });

  area.appendChild(fragment);
  area.scrollTop = savedScrollTop;
  if (anchorOffset !== null) {
    const newAnchor = document.getElementById(`room-q-card-${currentQuestionIndex}`);
    if (newAnchor) {
      const diff = (newAnchor.getBoundingClientRect().top - area.getBoundingClientRect().top) - anchorOffset;
      if (Math.abs(diff) > 2) area.scrollTop += diff;
    }
  }
  observeQuestionCards();
  highlightCurrentCard();
  renderMathIn(area);
}

function renderResultDetail() {
  const area = document.getElementById('room-wrong-answers');
  if (!area || !lastResultDetail) return;
  area.innerHTML = renderResultReview(lastResultDetail, reviewFilter);
  bindResultReviewFilters(area, (f) => { reviewFilter = f; renderResultDetail(); });
  renderMathIn(area);
}

export function vaoPhongThiThang(examData, doShuffleQ, doShuffleA, mode = 'exam', customQuestions = null, resume = null) {
  const prepared = customQuestions || buildPreparedQuestions(examData.questions, doShuffleQ, doShuffleA);
  activeExam = {
    ...examData,
    questions: prepared,
    sessionMode: mode,
    lastShuffleQ: doShuffleQ,
    lastShuffleA: doShuffleA
  };
  isSubmitted = false;
  examInterrupted = false;
  tabSwitchCount = 0;
  lastLeaveTime = 0;
  userAnswers = resume?.userAnswers ? { ...resume.userAnswers } : {};
  flaggedQuestions = resume?.flaggedQuestions ? { ...resume.flaggedQuestions } : {};
  sessionStartedAt = resume?.startedAt || Date.now();
  currentQuestionIndex = 0;
  warnedFiveMinutes = false;
  lastResultDetail = null;
  reviewFilter = 'all';

  const isPractice = mode === 'practice';
  document.getElementById('auth-container').classList.add('hidden');
  document.getElementById('dashboard-container').classList.add('hidden');
  document.getElementById('home-container')?.classList.add('hidden');
  document.getElementById('quiz-mode-container')?.classList.add('hidden');
  const roomContainer = document.getElementById('exam-room-container');
  roomContainer.classList.remove('hidden');

  if (isPractice) {
    roomContainer.classList.remove('no-select-exam');
    document.getElementById('timer-box').classList.add('hidden');
    document.getElementById('btn-submit-exam').innerText = "✅ Hoàn thành & Tổng kết";
  } else {
    roomContainer.classList.add('no-select-exam');
    document.getElementById('timer-box').classList.remove('hidden');
    document.getElementById('btn-submit-exam').innerText = "✅ Nộp bài & Xem điểm";
  }

  document.getElementById('room-result-box').classList.add('hidden');
  const questionLayout = document.getElementById('room-question-layout');
  questionLayout.classList.remove('exam-question-layout-hidden');
  questionLayout.removeAttribute('inert');
  questionLayout.removeAttribute('aria-hidden');
  document.getElementById('btn-submit-exam').classList.remove('hidden');
  setStrictExamUi(!isPractice);

  renderRoomQuestions();
  document.getElementById('room-questions-area').scrollTop = 0;
  document.getElementById('question-palette').scrollTop = 0;
  roomContainer.scrollIntoView({ block: 'start' });
  capNhatDieuHuongVaTienDo();

  clearInterval(timerInterval);
  if (!isPractice) {
    const durationMs = (examData.duration || 45) * 60 * 1000;
    const deadline = (resume?.startedAt ? resume.startedAt + durationMs : Date.now() + durationMs);
    let secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const timerEl = document.getElementById('room-timer');
    function capNhatDongHo() {
      secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const m = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
      const s = (secondsLeft % 60).toString().padStart(2, '0');
      timerEl.innerText = `${m}:${s}`;
      const timerBox = document.getElementById('timer-box');
      if (secondsLeft <= 300 && secondsLeft > 0) {
        timerEl.classList.add('text-rose-300');
        timerBox?.classList.add('border-rose-300/70');
        if (!warnedFiveMinutes && secondsLeft <= 300) {
          warnedFiveMinutes = true;
          showGlassModal({ title: '⏰ Sắp hết giờ', message: 'Còn 5 phút nữa là hết giờ làm bài. Kiểm tra các câu chưa làm và câu phân vân nha!', icon: '⏰', confirmText: 'Làm tiếp' });
        }
      }
      secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (secondsLeft <= 0) {
        clearInterval(timerInterval);
        chamDiemBaiThi();
      }
    }
    capNhatDongHo();
    timerInterval = setInterval(capNhatDongHo, 1000);
  }
}

function isStrictExamActive() {
  const inRoom = !document.getElementById('exam-room-container').classList.contains('hidden');
  return inRoom && !isSubmitted && activeExam && activeExam.sessionMode === 'exam';
}

async function chamDiemBaiThi() {
  if (isSubmitted || !activeExam) return;
  isSubmitted = true;
  clearInterval(timerInterval);
  setStrictExamUi(false);

  const { currentUser } = getContextFn();
  let correctCount = 0;
  const wrongQuestionsList = [];
  const wrongQuestionResults = [];
  const total = activeExam.questions.length;

  activeExam.questions.forEach((q, qIdx) => {
    const chosen = userAnswers[qIdx];
    if (chosen === q.correct) {
      correctCount++;
    } else {
      wrongQuestionsList.push(q);
      wrongQuestionResults.push({ question: q, questionNumber: qIdx + 1, selected: chosen });
    }
  });

  // Gửi dữ liệu thật cho Sổ tay câu sai thay vì để nó đoán từ DOM.
  // Chỉ câu đã chọn mà sai mới vào sổ; câu bỏ trống không tính là câu sai.
  const toNotebookQuestion = ({ question, selected }) => ({
    text: question.text,
    question: question.text,
    options: [...question.options],
    correct: question.correct,
    correctIndex: question.correct,
    explanation: question.explanation || '',
    selected,
    userChoice: selected === undefined ? '' : question.options[selected]
  });
  window.dispatchEvent(new CustomEvent('dtgetsinh:exam-submitted', {
    detail: {
      examTitle: activeExam.title,
    folder: activeExam.folder || '',
      mode: activeExam.sessionMode,
      isPreview: Boolean(activeExam.isPreview),
      isGuestTrial: Boolean(activeExam.isGuestTrial),
      wrongQuestions: wrongQuestionResults
        .filter(({ selected }) => selected !== undefined)
        .map(toNotebookQuestion),
      correctQuestions: activeExam.questions
        .map((question, qIdx) => ({ question, selected: userAnswers[qIdx] }))
        .filter(({ question, selected }) => selected === question.correct)
        .map(toNotebookQuestion)
    }
  }));

  const durationSec = sessionStartedAt ? Math.max(0, Math.round((Date.now() - sessionStartedAt) / 1000)) : 0;
  const percent = total ? Math.round((correctCount / total) * 100) : 0;
  lastResultDetail = {
    examId: activeExam.id || '',
    examTitle: activeExam.title,
    folder: activeExam.folder || '',
    mode: activeExam.sessionMode,
    questions: activeExam.questions.map(q => ({
      text: q.text, options: [...q.options], correct: q.correct,
      explanation: q.explanation || '', imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '',
      chapter: q.chapter || '', topic: q.topic || '', difficulty: q.difficulty || ''
    })),
    answers: activeExam.questions.map((_, i) => (userAnswers[i] === undefined ? -1 : userAnswers[i])),
    correctCount,
    wrongCount: wrongQuestionResults.filter(r => r.selected !== undefined).length,
    unansweredCount: wrongQuestionResults.filter(r => r.selected === undefined).length,
    totalQuestions: total,
    score: total ? Math.round((correctCount / total) * 100) / 10 : 0,
    percent,
    durationSec,
    tabSwitches: tabSwitchCount,
    timestampMs: Date.now()
  };
  clearExamDraft();
  if (currentUser && !activeExam.isPreview && !activeExam.isGuestTrial && activeExam.sessionMode !== 'practice') {
    // Thi thật mới cộng EXP; luyện tập/làm lại không cộng (chốt đợt 2).: làm đề cũng cộng như học từ.
    const expGain = Math.min(50, 10 + correctCount * 2);
    recordStudyActivity({ exp: expGain, actions: Math.max(1, Math.round(total / 5)), source: 'exam' });
    saveLastResult(lastResultDetail);
  }
  renderRoomQuestions();
  renderResultDetail();
  const questionLayout = document.getElementById('room-question-layout');
  questionLayout.classList.add('exam-question-layout-hidden');
  questionLayout.setAttribute('inert', '');
  questionLayout.setAttribute('aria-hidden', 'true');
  document.getElementById('timer-box').classList.add('hidden');

  const isPractice = activeExam.sessionMode === 'practice';
  const score = ((correctCount / total) * 10).toFixed(2);

  document.getElementById('room-result-label').innerText = isPractice
    ? "Hoàn thành phiên luyện tập"
    : examInterrupted ? "Bài thi đã kết thúc" : "Kết quả bài thi chính thức";
  document.getElementById('room-score-text').innerText = isPractice ? `Đúng ${correctCount}/${total} câu` : `${score} / 10 điểm`;
  const flaggedTotal = Object.keys(flaggedQuestions).length;
  const mm = Math.floor(durationSec / 60), ss = String(durationSec % 60).padStart(2, '0');
  const summaryLine = `Đúng ${correctCount}/${total} (${percent}%) • Sai ${lastResultDetail.wrongCount} • Chưa làm ${lastResultDetail.unansweredCount}${flaggedTotal ? ` • 🚩 Phân vân ${flaggedTotal}` : ''} • Thời gian ${mm}:${ss}`;
  document.getElementById('room-detail-text').innerText = isPractice
    ? `${summaryLine}. Xem lại từng câu kèm lời giải ở dưới nha.`
    : examInterrupted
      ? `Bài thi đã tự nộp do rời toàn màn hình hoặc chuyển tab. ${summaryLine}.`
      : `${summaryLine}. Xem lại từng câu kèm lời giải ở dưới nha.`;

  const btnRetryWrong = document.getElementById('btn-retry-wrong');
  if (wrongQuestionsList.length > 0) {
    btnRetryWrong.classList.remove('hidden');
    btnRetryWrong.innerText = `🔁 Luyện lại ${wrongQuestionsList.length} câu sai/chưa làm`;
    btnRetryWrong.onclick = async () => {
      if (document.fullscreenElement === document.documentElement) {
        try {
          await document.exitFullscreen();
        } catch (_) {
          showGlassModal({
            title: "Không thể chuyển sang luyện tập",
            message: "Trình duyệt không cho thoát chế độ toàn màn hình. Hãy thử lại.",
            icon: "⚠️"
          });
          return;
        }
      }
      vaoPhongThiThang(activeExam, false, true, 'practice', buildPreparedQuestions(wrongQuestionsList, false, true));
    };
  } else {
    btnRetryWrong.classList.add('hidden');
  }

  const btnRetryAll = document.getElementById('btn-retry-all');
  btnRetryAll.classList.toggle('hidden', examInterrupted);
  btnRetryAll.onclick = async () => {
    if (examInterrupted) return;
    const fullscreenTarget = document.documentElement;
    if (activeExam.sessionMode === 'exam' && document.fullscreenElement !== fullscreenTarget) {
      try {
        await fullscreenTarget.requestFullscreen();
      } catch (_) {
        showGlassModal({
          title: "Không thể bắt đầu lại bài thi",
          message: "Không thể bật toàn màn hình. Hãy cho phép chế độ này trên trình duyệt rồi thử lại.",
          icon: "⚠️"
        });
        return;
      }
    }
    vaoPhongThiThang(activeExam, activeExam.lastShuffleQ, activeExam.lastShuffleA, activeExam.sessionMode);
  };

  document.getElementById('room-result-box').classList.remove('hidden');
  document.getElementById('btn-submit-exam').classList.add('hidden');

  if (currentUser && !activeExam.isGuestTrial && !activeExam.isPreview && activeExam.sessionMode !== 'practice') {
    try {
      await addDoc(collection(db, "results"), {
        ...lastResultDetail,
        score: Number(score),
        userId: currentUser.uid,
        userName: currentUser ? (currentUser.displayName || currentUser.email) : 'Thí sinh khách'
      });
    } catch (_) {}
  }
}

export function initExamRoomEvents(contextGetter) {
  getContextFn = contextGetter;

  document.getElementById('mode-exam-btn').onclick = () => { selectedSessionMode = 'exam'; updateModeSelectionUI(); };
  document.getElementById('mode-practice-btn').onclick = () => { selectedSessionMode = 'practice'; updateModeSelectionUI(); };

  document.getElementById('btn-pre-cancel').onclick = () => {
    pendingExamForSetup = null;
    document.getElementById('pre-exam-overlay').classList.add('hidden');
  };

  document.getElementById('btn-pre-start').onclick = async () => {
    if (!pendingExamForSetup) return;
    const doQ = document.getElementById('pre-shuffle-q').checked;
    const doA = document.getElementById('pre-shuffle-a').checked;
    const examToLaunch = pendingExamForSetup;
    const launchMode = selectedSessionMode;
    const startButton = document.getElementById('btn-pre-start');
    const startExam = () => {
      startButton.disabled = false;
      pendingExamForSetup = null;
      document.getElementById('pre-exam-overlay').classList.add('hidden');
      vaoPhongThiThang(examToLaunch, doQ, doA, launchMode);
    };

    if (launchMode === 'practice') {
      startExam();
      return;
    }

    const fullscreenTarget = document.documentElement;
    startButton.disabled = true;
    if (!document.fullscreenEnabled || !fullscreenTarget.requestFullscreen) {
      startButton.disabled = false;
      showGlassModal({
        title: "Không thể bắt đầu thi thật",
        message: "Trình duyệt này không hỗ trợ chế độ toàn màn hình. Hãy dùng trình duyệt khác để làm bài thi thật.",
        icon: "⚠️"
      });
      return;
    }

    try {
      await fullscreenTarget.requestFullscreen();
    } catch (_) {
      startButton.disabled = false;
      showGlassModal({
        title: "Không thể bắt đầu thi thật",
        message: "Không thể bật toàn màn hình. Hãy cho phép chế độ này trên trình duyệt rồi thử lại.",
        icon: "⚠️"
      });
      return;
    }

    startExam();
  };

  document.addEventListener('contextmenu', (e) => { if (isStrictExamActive()) e.preventDefault(); });
  document.addEventListener('copy', (e) => { if (isStrictExamActive()) e.preventDefault(); });
  document.addEventListener('paste', (e) => { if (isStrictExamActive()) e.preventDefault(); });

  document.getElementById('btn-first-unanswered')?.addEventListener('click', () => {
    jumpToNextWhere((i) => userAnswers[i] === undefined);
  });
  document.getElementById('btn-next-flagged')?.addEventListener('click', () => {
    jumpToNextWhere((i) => !!flaggedQuestions[i]);
  });
  document.getElementById('btn-prev-question')?.addEventListener('click', () => goToQuestion(currentQuestionIndex - 1));
  document.getElementById('btn-next-question')?.addEventListener('click', () => goToQuestion(currentQuestionIndex + 1));

  // Cuộn tay: observeQuestionCards() (IntersectionObserver) cập nhật câu hiện tại,
  // không còn handler scroll đo layout từng khung hình. Lăn/chạm tay hủy
  // việc chỉnh vị trí của lần nhảy câu trước đó.
  const questionsArea = document.getElementById('room-questions-area');
  questionsArea?.addEventListener('wheel', () => { goToToken++; }, { passive: true });
  questionsArea?.addEventListener('touchstart', () => { goToToken++; }, { passive: true });

  document.addEventListener('keydown', (e) => {
    const inRoom = !document.getElementById('exam-room-container').classList.contains('hidden');
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (inRoom && activeExam && !isSubmitted && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const key = e.key.toLowerCase();
      const optIdx = ['a', 'b', 'c', 'd', 'e'].indexOf(key);
      const numIdx = ['1', '2', '3', '4', '5'].indexOf(key);
      const pick = optIdx >= 0 ? optIdx : numIdx;
      if (pick >= 0) {
        const btn = document.querySelector(`.opt-btn[data-q="${currentQuestionIndex}"][data-o="${pick}"]`);
        if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || key === 'j') {
        e.preventDefault(); goToQuestion(currentQuestionIndex + 1); return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || key === 'k') {
        e.preventDefault(); goToQuestion(currentQuestionIndex - 1); return;
      }
      if (e.key === 'Home') { e.preventDefault(); goToQuestion(0); return; }
      if (e.key === 'End') { e.preventDefault(); goToQuestion(activeExam.questions.length - 1); return; }
      if (key === 'u') { jumpToNextWhere((i) => userAnswers[i] === undefined); return; }
      if (key === 'g') { jumpToNextWhere((i) => !!flaggedQuestions[i]); return; }
      if (key === 'f') {
        document.querySelector(`#room-q-card-${currentQuestionIndex} .btn-flag-q`)?.click();
        return;
      }
    }
    if (!isStrictExamActive()) return;
    if (
      e.key === 'F12' ||
      (e.ctrlKey && ['c', 'v', 'x', 'u', 's', 'p'].includes(e.key.toLowerCase())) ||
      (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))
    ) {
      e.preventDefault();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (isStrictExamActive() && document.hidden) {
      const now = Date.now();
      if (now - lastLeaveTime > 1200) {
        lastLeaveTime = now;
        examInterrupted = true;
        tabSwitchCount++;
        chamDiemBaiThi();
      }
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (!isStrictExamActive()) return;
    if (document.fullscreenElement === document.documentElement) return;

    examInterrupted = true;
    tabSwitchCount++;
    chamDiemBaiThi();
  });

  document.getElementById('btn-submit-exam').onclick = async () => {
    const answeredCount = Object.keys(userAnswers).length;
    const totalCount = activeExam ? activeExam.questions.length : 0;
    const unansweredCount = Math.max(0, totalCount - answeredCount);
    const flaggedCount = Object.keys(flaggedQuestions).length;
    const ok = await showGlassModal({
      title: "Hoàn thành bài làm?",
      message: `Bạn đã chọn đáp án cho <strong>${answeredCount}/${totalCount}</strong> câu hỏi, còn <strong>${unansweredCount} câu chưa làm</strong> và <strong>${flaggedCount} câu phân vân</strong>. Xác nhận nộp bài ngay?`,
      icon: "📝",
      isConfirm: true,
      confirmText: "Nộp bài ngay",
      cancelText: "Làm tiếp"
    });
    if (ok) chamDiemBaiThi();
  };

  document.getElementById('btn-exit-room').onclick = async () => {
    if (isStrictExamActive()) {
      examInterrupted = true;
      tabSwitchCount++;
      chamDiemBaiThi();
      return;
    }

    clearInterval(timerInterval);
    setStrictExamUi(false);
    if (document.fullscreenElement === document.documentElement) {
      try {
        await document.exitFullscreen();
      } catch (_) {
        showGlassModal({
          title: "Không thể thoát phòng thi",
          message: "Trình duyệt không cho thoát chế độ toàn màn hình. Hãy thử lại.",
          icon: "⚠️"
        });
        return;
      }
    }
    document.getElementById('exam-room-container').classList.add('hidden');
    window.history.replaceState({}, document.title, window.location.pathname);
    const { currentUser } = getContextFn();
    window.dispatchEvent(new CustomEvent('dtgetsinh:exam-exited', { detail: { submitted: isSubmitted } }));
    if (currentUser && !activeExam?.isGuestTrial) {
      document.getElementById('dashboard-container').classList.remove('hidden');
    } else {
      document.getElementById('auth-container').classList.remove('hidden');
    }
  };
}