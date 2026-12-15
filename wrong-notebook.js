// Sổ tay câu sai — tự động lưu các câu làm sai, hỗ trợ lọc theo đề/môn, làm lại & xóa từng câu đã thuộc
import { moChonCheDoVaTronDe } from './exam-room.js';

const STORAGE_KEY_BASE = 'dtgetsinh_wrong_notebook_v1';
let activeAccountUid = null;
let notebookCache = [];
let activeSourceFilter = 'ALL';
let searchKeyword = '';

function getScopedStorageKey() {
  return activeAccountUid ? `${STORAGE_KEY_BASE}_${activeAccountUid}` : STORAGE_KEY_BASE;
}

function normalizeQuestionFingerprint(q) {
  const prompt = String(q?.question || q?.prompt || q?.text || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const opts = Array.isArray(q?.options)
    ? q.options.map(o => String(o || '').trim().toLowerCase().replace(/\s+/g, ' ')).join('|')
    : '';
  return `${prompt}::${opts}`;
}

function loadNotebookFromStorage() {
  try {
    const raw = localStorage.getItem(getScopedStorageKey());
    const parsed = JSON.parse(raw || '[]');
    notebookCache = Array.isArray(parsed) ? parsed : [];
  } catch {
    notebookCache = [];
  }
  return notebookCache;
}

function persistNotebookToStorage() {
  try {
    localStorage.setItem(getScopedStorageKey(), JSON.stringify(notebookCache));
  } catch {}
  updateWrongBadgeCount();
}

export function setWrongNotebookAccount(uid) {
  activeAccountUid = uid || null;
  loadNotebookFromStorage();
  updateWrongBadgeCount();
}

export function updateWrongBadgeCount() {
  const badge = document.getElementById('nav-wrong-count');
  if (!badge) return;
  const count = notebookCache.length;
  badge.textContent = String(count);
  badge.classList.toggle('hidden', count === 0);
}

// Parse câu hỏi bị đánh dấu sai từ DOM phòng thi ngay sau khi nộp bài (không cần sửa exam-room.js)
function captureWrongQuestionsFromExamRoomDOM() {
  const area = document.getElementById('room-questions-area');
  if (!area) return 0;

  const examTitle = (document.getElementById('room-exam-title')?.innerText || 'Đề luyện tập').trim();
  // Bỏ qua nếu đang làm chính Sổ tay câu sai để tránh nhân bản trùng lặp
  if (examTitle.startsWith('📕 Sổ tay câu sai')) return 0;

  const cards = Array.from(area.children);
  let addedOrUpdated = 0;

  cards.forEach((card) => {
    // Nhận diện câu sai qua class/màu đỏ/rose hoặc icon ✗ / Sai trên thẻ câu hỏi sau khi chấm
    const cls = (card.className || '').toLowerCase();
    const html = card.innerHTML || '';
    const isMarkedWrong =
      cls.includes('rose') ||
      cls.includes('red') ||
      html.includes('border-rose') ||
      html.includes('border-red') ||
      html.includes('bg-rose') ||
      html.includes('bg-red') ||
      /✗|✘|sai rồi|chưa đúng/i.test(card.innerText || '');

    if (!isMarkedWrong) return;

    // Trích xuất đề bài
    const qHeader =
      card.querySelector('h3, h4, .question-text, [data-question-text], p.font-bold, p.font-semibold') ||
      card.querySelector('p');
    let questionText = (qHeader?.innerText || '').trim();
    questionText = questionText.replace(/^Câu\s*\d+\s*[:.)\-]\s*/i, '').trim();
    if (!questionText) return;

    // Trích xuất 4 đáp án A/B/C/D và tìm đáp án đúng
    const optionEls = Array.from(card.querySelectorAll('label, [data-option-idx], .option-item, button[data-opt]'));
    const options = [];
    let correctIndex = 0;
    let userPickedText = '';

    optionEls.forEach((optEl) => {
      const optCls = (optEl.className || '').toLowerCase();
      const optHtml = optEl.innerHTML || '';
      let txt = (optEl.innerText || '').trim();
      txt = txt.replace(/^[A-D]\s*[:.)\-]\s*/i, '').replace(/✓|✔|✗|✘/g, '').trim();
      if (!txt || options.includes(txt)) return;

      const idx = options.length;
      options.push(txt);

      if (
        optCls.includes('emerald') ||
        optCls.includes('green') ||
        optHtml.includes('emerald') ||
        optHtml.includes('green') ||
        /✓|✔/.test(optEl.innerText || '')
      ) {
        correctIndex = idx;
      }

      const radio = optEl.querySelector('input[type="radio"], input[type="checkbox"]');
      if (
        radio?.checked ||
        optCls.includes('rose') ||
        optCls.includes('red') ||
        optHtml.includes('rose') ||
        optHtml.includes('red')
      ) {
        userPickedText = txt;
      }
    });

    if (options.length < 2) return;

    // Trích xuất lời giải thích (nếu có)
    const expEl = card.querySelector('[class*="explanation"], [class*="sky-950"], [class*="amber-950"]');
    let explanation = (expEl?.innerText || '').replace(/^💡\s*(Giải thích|Lời giải)\s*[:\-]?\s*/i, '').trim();

    const item = {
      id: `wn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      examTitle,
      question: questionText,
      options,
      correctIndex,
      answer: correctIndex,
      explanation,
      lastWrongChoice: userPickedText,
      wrongCount: 1,
      updatedAt: Date.now()
    };

    const fp = normalizeQuestionFingerprint(item);
    const existingIdx = notebookCache.findIndex(x => normalizeQuestionFingerprint(x) === fp);
    if (existingIdx >= 0) {
      notebookCache[existingIdx] = {
        ...notebookCache[existingIdx],
        wrongCount: (notebookCache[existingIdx].wrongCount || 1) + 1,
        lastWrongChoice: userPickedText || notebookCache[existingIdx].lastWrongChoice,
        explanation: explanation || notebookCache[existingIdx].explanation,
        updatedAt: Date.now()
      };
    } else {
      notebookCache.unshift(item);
    }
    addedOrUpdated++;
  });

  if (addedOrUpdated > 0) {
    persistNotebookToStorage();
  }
  return addedOrUpdated;
}

export function addWrongQuestionsManual(examTitle, wrongList) {
  if (!Array.isArray(wrongList) || wrongList.length === 0) return 0;
  let count = 0;
  wrongList.forEach(q => {
    const qText = String(q?.question || q?.text || '').trim();
    const opts = Array.isArray(q?.options) ? q.options.map(o => String(o || '').trim()).filter(Boolean) : [];
    if (!qText || opts.length < 2) return;
    const correctIdx = typeof q.correctIndex === 'number' ? q.correctIndex : (typeof q.answer === 'number' ? q.answer : 0);
    const entry = {
      id: `wn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      examTitle: String(examTitle || 'Đề luyện tập').trim(),
      question: qText,
      options: opts,
      correctIndex: correctIdx,
      answer: correctIdx,
      explanation: String(q?.explanation || '').trim(),
      lastWrongChoice: String(q?.userChoice || '').trim(),
      wrongCount: 1,
      updatedAt: Date.now()
    };
    const fp = normalizeQuestionFingerprint(entry);
    const idx = notebookCache.findIndex(x => normalizeQuestionFingerprint(x) === fp);
    if (idx >= 0) {
      notebookCache[idx].wrongCount = (notebookCache[idx].wrongCount || 1) + 1;
      notebookCache[idx].updatedAt = Date.now();
    } else {
      notebookCache.unshift(entry);
    }
    count++;
  });
  if (count > 0) persistNotebookToStorage();
  return count;
}

export function removeWrongQuestionById(id) {
  notebookCache = notebookCache.filter(item => item.id !== id);
  persistNotebookToStorage();
  renderWrongNotebook();
}

export function clearAllWrongQuestions(filterExam = 'ALL') {
  if (filterExam === 'ALL') {
    notebookCache = [];
  } else {
    notebookCache = notebookCache.filter(item => item.examTitle !== filterExam);
  }
  persistNotebookToStorage();
  renderWrongNotebook();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFilteredWrongItems() {
  const kw = searchKeyword.trim().toLowerCase();
  return notebookCache.filter(item => {
    if (activeSourceFilter !== 'ALL' && item.examTitle !== activeSourceFilter) return false;
    if (!kw) return true;
    const hay = `${item.question} ${(item.options || []).join(' ')} ${item.explanation || ''} ${item.examTitle || ''}`.toLowerCase();
    return hay.includes(kw);
  });
}

function startPracticeWrongQuestions(itemsToPractice, labelTitle) {
  if (!itemsToPractice || itemsToPractice.length === 0) return;

  const syntheticExam = {
    title: `📕 Sổ tay câu sai (${labelTitle})`,
    folder: 'Sổ tay câu sai',
    duration: Math.max(5, Math.ceil(itemsToPractice.length * 1.2)),
    shuffleQuestions: true,
    shuffleAnswers: true,
    questions: itemsToPractice.map(it => ({
      question: it.question,
      options: [...it.options],
      correctIndex: typeof it.correctIndex === 'number' ? it.correctIndex : (typeof it.answer === 'number' ? it.answer : 0),
      answer: typeof it.correctIndex === 'number' ? it.correctIndex : (typeof it.answer === 'number' ? it.answer : 0),
      explanation: it.explanation || ''
    }))
  };

  moChonCheDoVaTronDe(`wrong_notebook_${Date.now()}`, syntheticExam);
}

export function renderWrongNotebook() {
  loadNotebookFromStorage();
  const container = document.getElementById('wrong-notebook-list');
  const filterSelect = document.getElementById('wrong-filter-exam');
  const summaryEl = document.getElementById('wrong-notebook-summary');
  const btnPracticeAll = document.getElementById('btn-practice-wrong-notebook');
  const btnClearAll = document.getElementById('btn-clear-wrong-notebook');

  if (!container) return;

  const examTitles = Array.from(new Set(notebookCache.map(it => it.examTitle).filter(Boolean)));
  if (activeSourceFilter !== 'ALL' && !examTitles.includes(activeSourceFilter)) {
    activeSourceFilter = 'ALL';
  }
  if (filterSelect) {
    filterSelect.innerHTML = `<option value="ALL" class="bg-slate-900">📚 Tất cả đề (${notebookCache.length} câu)</option>` +
      examTitles.map(t => {
        const c = notebookCache.filter(x => x.examTitle === t).length;
        return `<option value="${escapeHtml(t)}" class="bg-slate-900" ${activeSourceFilter === t ? 'selected' : ''}>${escapeHtml(t)} (${c})</option>`;
      }).join('');
  }

  const filtered = getFilteredWrongItems();
  if (summaryEl) {
    summaryEl.textContent = notebookCache.length === 0
      ? 'Chưa có câu sai nào được lưu — làm đề xong hệ thống sẽ tự gom câu sai vào đây!'
      : `Đang hiển thị ${filtered.length}/${notebookCache.length} câu cần ôn lại`;
  }

  if (btnPracticeAll) {
    btnPracticeAll.disabled = filtered.length === 0;
    btnPracticeAll.classList.toggle('opacity-40', filtered.length === 0);
    btnPracticeAll.classList.toggle('cursor-not-allowed', filtered.length === 0);
  }
  if (btnClearAll) {
    btnClearAll.disabled = filtered.length === 0;
    btnClearAll.classList.toggle('opacity-40', filtered.length === 0);
    btnClearAll.classList.toggle('cursor-not-allowed', filtered.length === 0);
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="p-8 rounded-2xl panel-glass text-center space-y-2">
        <div class="text-3xl">🎉</div>
        <p class="text-sm font-bold text-white text-crisp">
          ${notebookCache.length === 0 ? 'Sổ tay câu sai đang trống trơn!' : 'Không có câu sai nào khớp bộ lọc hiện tại.'}
        </p>
        <p class="text-xs text-white/75 text-crisp">
          ${notebookCache.length === 0 ? 'Khi cậu nộp bài thi trong Azota, các câu làm sai sẽ tự động được lưu vào đây để luyện lại và xóa dần khi đã thuộc.' : 'Thử chọn "Tất cả đề" hoặc xóa từ khóa tìm kiếm nhé!'}
        </p>
      </div>
    `;
    return;
  }

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  container.innerHTML = filtered.map((item, idx) => {
    const correctIdx = typeof item.correctIndex === 'number' ? item.correctIndex : (typeof item.answer === 'number' ? item.answer : 0);
    const optionsHtml = (item.options || []).map((opt, oIdx) => {
      const isCorrect = oIdx === correctIdx;
      const isLastWrong = item.lastWrongChoice && opt === item.lastWrongChoice && !isCorrect;
      return `
        <div class="px-3 py-2 rounded-xl text-xs flex items-start gap-2 ${
          isCorrect
            ? 'bg-emerald-500/20 border border-emerald-300/60 text-emerald-100 font-bold'
            : isLastWrong
              ? 'bg-rose-500/20 border border-rose-300/50 text-rose-200 line-through opacity-85'
              : 'bg-white/5 border border-white/10 text-white/85'
        }">
          <span class="shrink-0 font-extrabold">${letters[oIdx] || (oIdx + 1)}.</span>
          <span class="flex-1">${escapeHtml(opt)}</span>
          ${isCorrect ? '<span class="shrink-0 text-[11px] text-emerald-300">✓ Đáp án đúng</span>' : ''}
          ${isLastWrong ? '<span class="shrink-0 text-[11px] text-rose-300">✗ Đã chọn nhầm</span>' : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="p-4 sm:p-5 rounded-2xl panel-glass border border-white/20 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500/25 border border-rose-300/50 text-rose-100">
                Câu #${idx + 1} • Sai ${item.wrongCount || 1} lần
              </span>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/20 border border-sky-300/35 text-sky-200">
                📄 ${escapeHtml(item.examTitle || 'Đề luyện tập')}
              </span>
            </div>
            <p class="text-sm font-bold text-white leading-relaxed pt-1 text-crisp">${escapeHtml(item.question)}</p>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button type="button" data-wn-retry="${escapeHtml(item.id)}" class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-amber-200 border-amber-300/50 hover:bg-amber-400/20 transition text-crisp" title="Làm lại riêng câu này">
              🔁 Làm lại câu này
            </button>
            <button type="button" data-wn-done="${escapeHtml(item.id)}" class="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-400/25 hover:bg-emerald-400/40 border border-emerald-300/60 text-emerald-100 transition text-crisp" title="Đánh dấu đã thuộc và xóa khỏi sổ tay">
              ✅ Đã thuộc & Xóa
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${optionsHtml}
        </div>

        ${item.explanation ? `
          <div class="p-3 rounded-xl bg-sky-950/45 border border-sky-300/30 text-xs text-sky-100 leading-relaxed">
            💡 <strong>Giải thích:</strong> ${escapeHtml(item.explanation)}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  if (window.renderMathInElement) {
    try {
      window.renderMathInElement(container, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false
      });
    } catch {}
  }

  container.querySelectorAll('[data-wn-retry]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-wn-retry');
      const found = notebookCache.find(x => x.id === id);
      if (found) startPracticeWrongQuestions([found], 'Ôn 1 câu');
    };
  });

  container.querySelectorAll('[data-wn-done]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-wn-done');
      removeWrongQuestionById(id);
    };
  });
}

export function initWrongNotebook() {
  loadNotebookFromStorage();
  updateWrongBadgeCount();

  const filterSelect = document.getElementById('wrong-filter-exam');
  if (filterSelect) {
    filterSelect.onchange = () => {
      activeSourceFilter = filterSelect.value || 'ALL';
      renderWrongNotebook();
    };
  }

  const searchInput = document.getElementById('wrong-search-input');
  if (searchInput) {
    searchInput.oninput = () => {
      searchKeyword = searchInput.value || '';
      renderWrongNotebook();
    };
  }

  const btnPracticeAll = document.getElementById('btn-practice-wrong-notebook');
  if (btnPracticeAll) {
    btnPracticeAll.onclick = () => {
      const items = getFilteredWrongItems();
      if (items.length === 0) return;
      const label = activeSourceFilter === 'ALL' ? `${items.length} câu` : activeSourceFilter;
      startPracticeWrongQuestions(items, label);
    };
  }

  const btnClearAll = document.getElementById('btn-clear-wrong-notebook');
  if (btnClearAll) {
    btnClearAll.onclick = () => {
      const items = getFilteredWrongItems();
      if (items.length === 0) return;
      const msg = activeSourceFilter === 'ALL'
        ? `Xóa toàn bộ ${notebookCache.length} câu đã học xong khỏi Sổ tay câu sai nha cậu?`
        : `Xóa ${items.length} câu thuộc đề "${activeSourceFilter}" khỏi Sổ tay câu sai nha cậu?`;
      if (window.confirm(msg)) {
        clearAllWrongQuestions(activeSourceFilter);
      }
    };
  }

  // Tự động bắt câu sai mỗi khi hộp kết quả #room-result-box hiện ra sau khi nộp bài
  const resultBox = document.getElementById('room-result-box');
  if (resultBox) {
    let wasHidden = resultBox.classList.contains('hidden');
    new MutationObserver(() => {
      const isHiddenNow = resultBox.classList.contains('hidden');
      if (wasHidden && !isHiddenNow) {
        setTimeout(() => {
          const savedCount = captureWrongQuestionsFromExamRoomDOM();
          if (savedCount > 0) {
            const detailEl = document.getElementById('room-detail-text');
            if (detailEl && !detailEl.innerHTML.includes('Sổ tay câu sai')) {
              detailEl.innerHTML += ` <span class="inline-block ml-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[11px] font-bold">📕 Đã lưu ${savedCount} câu sai vào Sổ tay</span>`;
            }
          }
        }, 120);
      }
      wasHidden = isHiddenNow;
    }).observe(resultBox, { attributes: true, attributeFilter: ['class'] });
  }
}
