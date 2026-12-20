// result-review.js — màn xem lại bài làm dùng chung cho phòng thi và lịch sử.
// detail: { questions: [{text, options, correct, explanation, imageUrl, audioUrl}],
//           answers: [chỉ số đã chọn hoặc -1], correctCount, totalQuestions,
//           score, percent, durationSec, mode, examTitle }

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return '';
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m} phút ${String(r).padStart(2, '0')} giây` : `${r} giây`;
}

export function reviewCounts(detail) {
  const questions = detail?.questions || [];
  const answers = detail?.answers || [];
  let correct = 0, wrong = 0, unanswered = 0;
  questions.forEach((q, i) => {
    const a = answers[i];
    if (a === undefined || a === null || a < 0) unanswered += 1;
    else if (a === q.correct) correct += 1;
    else wrong += 1;
  });
  return { correct, wrong, unanswered, total: questions.length };
}

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'correct', label: '✓ Đúng' },
  { key: 'wrong', label: '✕ Sai' },
  { key: 'unanswered', label: '○ Chưa làm' }
];

export function renderResultReview(detail, filter = 'all') {
  const questions = detail?.questions || [];
  const answers = detail?.answers || [];
  if (!questions.length) {
    return `<p class="text-xs text-white/80 text-crisp">Bài làm cũ này chưa lưu chi tiết từng câu. Làm lại đề một lần nữa là từ nay xem lại được đầy đủ nha.</p>`;
  }
  const counts = reviewCounts(detail);
  const percent = detail.percent ?? (counts.total ? Math.round((counts.correct / counts.total) * 100) : 0);
  const score10 = detail.score ?? (counts.total ? Math.round((counts.correct / counts.total) * 100) / 10 : 0);
  const duration = formatDuration(detail.durationSec);

  const filterHtml = FILTERS.map(f => {
    const n = f.key === 'all' ? counts.total : counts[f.key];
    const active = filter === f.key;
    return `<button type="button" data-review-filter="${f.key}" aria-pressed="${active}" class="liquid-pill px-3 py-1.5 rounded-xl text-[11px] font-bold text-crisp ${active ? 'liquid-pill-active text-white' : 'text-white/85'}">${f.label} (${n})</button>`;
  }).join('');

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const rows = questions.map((q, i) => {
    const chosen = answers[i];
    const state = (chosen === undefined || chosen === null || chosen < 0)
      ? 'unanswered' : (chosen === q.correct ? 'correct' : 'wrong');
    if (filter !== 'all' && filter !== state) return '';
    const badge = state === 'correct'
      ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/50 text-emerald-200 text-[10px] font-extrabold">✓ Đúng</span>'
      : state === 'wrong'
        ? '<span class="px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-300/50 text-rose-200 text-[10px] font-extrabold">✕ Sai</span>'
        : '<span class="px-2 py-0.5 rounded-full bg-white/10 border border-white/30 text-white/80 text-[10px] font-extrabold">○ Chưa làm</span>';
    const optionsHtml = (q.options || []).map((opt, oi) => {
      const isCorrect = oi === q.correct;
      const isChosen = oi === chosen;
      const cls = isCorrect
        ? 'border-emerald-300/70 bg-emerald-500/20 text-emerald-100'
        : isChosen
          ? 'border-rose-300/70 bg-rose-500/20 text-rose-100'
          : 'border-white/15 bg-white/[0.04] text-white/85';
      const tag = isCorrect ? ' ✓ đáp án đúng' : isChosen ? ' ← cậu chọn' : '';
      return `<div class="px-3 py-2 rounded-xl border text-xs leading-relaxed ${cls}"><strong>${letters[oi] || oi + 1}.</strong> ${escapeHtml(opt)}<span class="font-bold">${tag}</span></div>`;
    }).join('');
    return `
      <article class="p-4 rounded-2xl bg-slate-950/35 border border-white/15 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-sky-200 text-crisp">Câu ${i + 1}${(q.topic || q.chapter) ? ` • ${escapeHtml(q.topic || q.chapter)}` : ''}${q.difficulty ? ` • ${q.difficulty === 'easy' ? 'Dễ' : q.difficulty === 'hard' ? 'Khó' : 'Trung bình'}` : ''}</span>
          ${badge}
        </div>
        <p class="text-xs sm:text-sm font-semibold text-white leading-relaxed text-crisp">${escapeHtml(q.text || q.question || '')}</p>
        ${q.imageUrl ? `<img src="${escapeHtml(q.imageUrl)}" alt="Hình minh họa câu ${i + 1}" class="max-h-56 rounded-2xl border border-white/20 object-contain">` : ''}
        ${q.audioUrl ? `<audio controls preload="none" src="${escapeHtml(q.audioUrl)}" class="w-full max-w-md"></audio>` : ''}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${optionsHtml}</div>
        ${q.explanation ? `<div class="p-3 rounded-xl bg-amber-400/10 border border-amber-300/30 text-xs leading-relaxed text-amber-100 text-crisp">💡 <strong>Giải thích:</strong> ${escapeHtml(q.explanation)}</div>` : ''}
      </article>`;
  }).join('');

  return `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold text-white/90 text-crisp">
        <span class="px-2.5 py-1 rounded-full bg-sky-400/20 border border-sky-300/40">Điểm ${score10}/10</span>
        <span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/25">${percent}% đúng</span>
        <span class="px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/35 text-emerald-200">✓ ${counts.correct}</span>
        <span class="px-2.5 py-1 rounded-full bg-rose-400/15 border border-rose-300/35 text-rose-200">✕ ${counts.wrong}</span>
        <span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/25">○ ${counts.unanswered} chưa làm</span>
        ${duration ? `<span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/25">⏱ ${duration}</span>` : ''}
      </div>
      <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc câu xem lại">${filterHtml}</div>
      <div class="space-y-3">${rows || '<p class="text-xs text-white/80 text-crisp">Không có câu nào thuộc nhóm này.</p>'}</div>
    </div>`;
}

/** Gắn sự kiện lọc vào container đã render; onFilter(filter) để render lại. */
export function bindResultReviewFilters(container, onFilter) {
  if (!container) return;
  container.querySelectorAll('[data-review-filter]').forEach(btn => {
    btn.onclick = () => onFilter(btn.dataset.reviewFilter);
  });
}
