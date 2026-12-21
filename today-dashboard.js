// today-dashboard.js — thẻ "Hôm nay học gì" ở trang chủ và Azota.
import { getStudyStats, getReviewStats, getLastResult, getExamDraft } from './study-core.js';
import { getWrongNotebookStats } from './wrong-notebook.js';
import { escapeHtml, formatDuration } from './result-review.js';

function dueWordCount(uid) {
  try {
    const key = `dtgetsinh_quiz_deck_v1_${uid || 'guest'}`;
    const deck = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(deck)) return { total: 0, hard: 0 };
    return {
      total: deck.length,
      hard: deck.filter(it => (it.mastery || 0) < 2).length
    };
  } catch (_) { return { total: 0, hard: 0 }; }
}

export function renderTodayDashboard(container) {
  if (!container) return;
  const stats = getStudyStats();
  const reviews = getReviewStats();
  const wrong = getWrongNotebookStats();
  const words = dueWordCount(stats.uid);
  const last = getLastResult();
  const draft = getExamDraft();
  const goalPct = stats.goal ? Math.min(100, Math.round((stats.todayActions / stats.goal) * 100)) : 0;
  const dueTotal = wrong.due + reviews.dueWords;

  const draftAnswered = draft ? Object.keys(draft.userAnswers || {}).length : 0;
  const nextAction = draft
    ? { action: 'continue-draft', label: `▶ Làm tiếp đề dở (${draftAnswered}/${draft.questions.length} câu)` }
    : wrong.due > 0
      ? { action: 'review-wrong', label: `📕 Ôn ${Math.min(20, wrong.due)} câu sai đến hạn` }
      : reviews.dueWords > 0
        ? { action: 'review-words', label: `🧠 Ôn ${Math.min(20, reviews.dueWords)} từ đến hạn` }
        : { action: 'open-exams', label: '📚 Chọn một đề để học hôm nay' };

  const dueText = dueTotal > 0
    ? `${wrong.due ? `${wrong.due} câu sai` : ''}${wrong.due && reviews.dueWords ? ' • ' : ''}${reviews.dueWords ? `${reviews.dueWords} từ` : ''} đến hạn`
    : 'không có mục đến hạn';
  container.innerHTML = `
    <div class="px-4 py-3 rounded-2xl panel-glass border border-white/20 flex flex-wrap items-center gap-x-4 gap-y-2 text-left">
      <span class="text-xs font-extrabold text-white text-crisp">☀️ Hôm nay</span>
      <span class="text-[11px] font-bold text-white/85 text-crisp">Mục tiêu ${stats.todayActions}/${stats.goal} lượt (${goalPct}%)</span>
      <span class="hidden sm:inline-block w-24 h-1.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuenow="${goalPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ mục tiêu ngày">
        <span class="block h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300" style="width:${goalPct}%"></span>
      </span>
      <span class="text-[11px] font-bold ${dueTotal ? 'text-amber-200' : 'text-white/70'} text-crisp">${dueText}</span>
      ${last ? `<span class="text-[11px] text-white/70 text-crisp">Bài gần nhất ${last.score ?? ''}/10</span>` : ''}
      <span class="flex items-center gap-2 ml-auto">
        <button type="button" data-today-action="${nextAction.action}" class="liquid-btn-primary px-4 py-2 rounded-xl text-xs font-extrabold text-white text-crisp">${nextAction.label}</button>
        <button type="button" data-today-action="open-history" class="text-[11px] font-bold text-sky-200 hover:underline text-crisp">Kết quả</button>
      </span>
    </div>`;
}
