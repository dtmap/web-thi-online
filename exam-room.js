import { db, collection, addDoc } from './firebase.js';
import { renderMathIn, showGlassModal } from './ui.js';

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
      options: indexedOpts.map(o => o.text),
      correct: newCorrect >= 0 ? newCorrect : 0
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

function capNhatDieuHuongVaTienDo() {
  if (!activeExam) return;
  const total = activeExam.questions.length;
  const answeredCount = Object.keys(userAnswers).length;
  document.getElementById('answered-progress').innerText = `${answeredCount}/${total} đã làm`;

  const palette = document.getElementById('question-palette');
  palette.innerHTML = "";

  const isPractice = activeExam.sessionMode === 'practice';
  for (let i = 0; i < total; i++) {
    const isAnswered = userAnswers[i] !== undefined;
    const isFlagged = !!flaggedQuestions[i];
    const showFeedback = isAnswered && (isSubmitted || isPractice);
    const isCorrect = showFeedback && userAnswers[i] === activeExam.questions[i].correct;

    const btn = document.createElement('button');
    btn.type = "button";
    btn.innerText = i + 1;

    let cls = "h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ";
    if (showFeedback) {
      cls += isCorrect
        ? "bg-emerald-500/85 text-white border border-emerald-200 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
        : "bg-rose-500/85 text-white border border-rose-200 shadow-[0_0_8px_rgba(244,63,94,0.5)]";
    } else if (isFlagged) {
      cls += "bg-amber-400/80 text-slate-950 border border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.6)]";
    } else if (isAnswered) {
      cls += "bg-sky-500/80 text-white border border-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.5)]";
    } else {
      cls += "bg-white/10 text-white/80 border border-white/25 hover:bg-white/20";
    }
    btn.className = cls;

    btn.onclick = () => {
      const targetCard = document.getElementById(`room-q-card-${i}`);
      if (targetCard) targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    palette.appendChild(btn);
  }
}

function renderRoomQuestions() {
  const area = document.getElementById('room-questions-area');
  area.innerHTML = "";
  const labels = ['A', 'B', 'C', 'D'];
  const isPractice = activeExam.sessionMode === 'practice';

  activeExam.questions.forEach((q, qIdx) => {
    const isFlagged = !!flaggedQuestions[qIdx];
    const chosen = userAnswers[qIdx];
    const showFeedbackNow = isSubmitted || (isPractice && chosen !== undefined);

    const qBox = document.createElement('div');
    qBox.id = `room-q-card-${qIdx}`;
    qBox.className = `p-4 rounded-2xl bg-slate-950/35 border space-y-3 transition-all ${isFlagged ? 'border-amber-300/80 shadow-[0_0_15px_rgba(251,191,36,0.2)]' : 'border-white/25'}`;
    const formattedText = q.text.replace(/\n/g, '<br>');

    let mediaHtml = "";
    if (q.imageUrl) {
      mediaHtml += `<div class="mt-2"><img src="${q.imageUrl}" alt="Hình minh họa câu ${qIdx + 1}" class="max-h-60 rounded-xl border border-white/25 object-contain mx-auto"></div>`;
    }
    if (q.audioUrl) {
      mediaHtml += `<div class="mt-2"><audio controls class="w-full h-9 rounded-lg"><source src="${q.audioUrl}">Trình duyệt không hỗ trợ audio.</audio></div>`;
    }

    let explanationHtml = "";
    if (showFeedbackNow && q.explanation && q.explanation.trim()) {
      const formattedExp = q.explanation.replace(/\n/g, '<br>');
      explanationHtml = `
        <div class="mt-3 p-3.5 rounded-xl bg-amber-950/40 border border-amber-300/40 text-xs text-amber-100 leading-relaxed text-crisp">
          <p class="font-bold text-amber-300 mb-1">💡 Giải thích đáp án (${labels[q.correct]}):</p>
          <div>${formattedExp}</div>
        </div>
      `;
    }

    qBox.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div class="text-sm font-semibold text-white text-crisp leading-relaxed flex-1">
          <span class="text-sky-300">Câu ${qIdx + 1}:</span> ${formattedText}
          ${mediaHtml}
        </div>
        <button type="button" class="btn-flag-q shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${isFlagged ? 'bg-amber-400 text-slate-950' : 'liquid-pill text-amber-200'}">
          ${isFlagged ? '🚩 Phân vân' : '🏳️ Phân vân'}
        </button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 options-grid"></div>
      ${explanationHtml}
    `;

    qBox.querySelector('.btn-flag-q').onclick = () => {
      flaggedQuestions[qIdx] = !flaggedQuestions[qIdx];
      if (!flaggedQuestions[qIdx]) delete flaggedQuestions[qIdx];
      renderRoomQuestions();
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
      btn.innerHTML = `<span class="w-6 h-6 rounded-lg bg-white/15 border border-white/35 flex items-center justify-center font-bold shrink-0">${labels[oIdx]}</span><span>${optText}</span>`;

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
        if (isPractice) {
          renderRoomQuestions();
        } else {
          grid.querySelectorAll('.opt-btn').forEach(b => b.classList.remove('liquid-pill-active'));
          btn.classList.add('liquid-pill-active');
        }
        capNhatDieuHuongVaTienDo();
      };
      grid.appendChild(btn);
    });

    area.appendChild(qBox);
  });

  renderMathIn(area);
}

function renderWrongAnswerSummary(results) {
  const area = document.getElementById('room-wrong-answers');
  area.innerHTML = '';

  if (results.length === 0) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'exam-result-empty';
    emptyMessage.textContent = 'Không có câu sai. Bạn đã trả lời đúng tất cả!';
    area.appendChild(emptyMessage);
    return;
  }

  results.forEach(({ question, questionNumber, selected }) => {
    const card = document.createElement('article');
    card.className = 'exam-wrong-answer';

    const prompt = document.createElement('p');
    prompt.className = 'exam-wrong-question';
    prompt.textContent = `Câu ${questionNumber}: ${question.text}`;

    const selectedAnswer = document.createElement('p');
    selectedAnswer.className = 'exam-wrong-user';
    selectedAnswer.textContent = selected === undefined
      ? 'cậu chưa chọn đáp án.'
      : `cậu chọn: ${String.fromCharCode(65 + selected)}. ${question.options[selected]}`;

    const correctAnswer = document.createElement('p');
    correctAnswer.className = 'exam-wrong-correct';
    correctAnswer.textContent = `Đáp án đúng: ${String.fromCharCode(65 + question.correct)}. ${question.options[question.correct]}`;

    card.append(prompt, selectedAnswer, correctAnswer);
    area.appendChild(card);
  });

  renderMathIn(area);
}

export function vaoPhongThiThang(examData, doShuffleQ, doShuffleA, mode = 'exam', customQuestions = null) {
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
  userAnswers = {};
  flaggedQuestions = {};

  const isPractice = mode === 'practice';
  document.getElementById('auth-container').classList.add('hidden');
  document.getElementById('dashboard-container').classList.add('hidden');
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
    let secondsLeft = (examData.duration || 45) * 60;
    const timerEl = document.getElementById('room-timer');
    function capNhatDongHo() {
      const m = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
      const s = (secondsLeft % 60).toString().padStart(2, '0');
      timerEl.innerText = `${m}:${s}`;
      if (secondsLeft <= 0) {
        clearInterval(timerInterval);
        chamDiemBaiThi();
      }
      secondsLeft--;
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
      mode: activeExam.sessionMode,
      wrongQuestions: wrongQuestionResults
        .filter(({ selected }) => selected !== undefined)
        .map(toNotebookQuestion),
      correctQuestions: activeExam.questions
        .map((question, qIdx) => ({ question, selected: userAnswers[qIdx] }))
        .filter(({ question, selected }) => selected === question.correct)
        .map(toNotebookQuestion)
    }
  }));

  renderRoomQuestions();
  renderWrongAnswerSummary(wrongQuestionResults);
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
  document.getElementById('room-detail-text').innerText = isPractice
    ? `Sai ${wrongQuestionsList.length} trên tổng số ${total} câu.`
    : examInterrupted
      ? "Bài thi đã tự nộp do rời toàn màn hình hoặc chuyển tab."
      : `Bạn trả lời đúng ${correctCount} trên tổng số ${total} câu hỏi`;

  const btnRetryWrong = document.getElementById('btn-retry-wrong');
  if (wrongQuestionsList.length > 0) {
    btnRetryWrong.classList.remove('hidden');
    btnRetryWrong.innerText = `🔁 Luyện lại ${wrongQuestionsList.length} câu làm sai`;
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

  try {
    await addDoc(collection(db, "results"), {
      examId: activeExam.id || '',
      examTitle: activeExam.title,
      userId: currentUser ? currentUser.uid : 'guest',
      userName: currentUser ? (currentUser.displayName || currentUser.email) : 'Thí sinh khách',
      mode: activeExam.sessionMode,
      score,
      correctCount,
      totalQuestions: total,
      tabSwitches: tabSwitchCount,
      timestampMs: Date.now()
    });
  } catch (_) {}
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

  document.addEventListener('keydown', (e) => {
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
    if (currentUser) {
      document.getElementById('dashboard-container').classList.remove('hidden');
    } else {
      document.getElementById('auth-container').classList.remove('hidden');
    }
  };
}