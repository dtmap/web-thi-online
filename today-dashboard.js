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

  container.innerHTML = `
    <div class="p-4 sm:p-5 rounded-3xl panel-glass border border-sky-300/30 space-y-3.5 text-left">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm sm:text-base font-extrabold text-white text-crisp">☀️ Hôm nay học gì?</h3>
        <span class="text-[11px] font-bold text-white/80 text-crisp">🔥 ${stats.streak} ngày streak • ✨ ${stats.exp} EXP</span>
      </div>
      <div>
        <div class="flex items-center justify-between text-[11px] font-bold text-white/85 text-crisp">
          <span>Mục tiêu ngày: ${stats.todayActions}/${stats.goal} lượt học</span>
          <span>${goalPct}%${goalPct >= 100 ? ' 🎉' : ''}</span>
        </div>
        <div class="mt-1.5 h-2 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuenow="${goalPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ mục tiêu ngày">
          <div class="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-all" style="width:${goalPct}%"></div>
        </div>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div class="p-2.5 rounded-2xl bg-white/[0.06] border border-white/15">
          <p class="text-lg font-extrabold ${wrong.due ? 'text-amber-200' : 'text-white'} text-crisp">${wrong.due}</p>
          <p class="text-[10px] font-bold text-white/75 text-crisp">câu sai đến hạn<br>(tổng ${wrong.total} trong sổ)</p>
        </div>
        <div class="p-2.5 rounded-2xl bg-white/[0.06] border border-white/15">
          <p class="text-lg font-extrabold ${reviews.dueWords ? 'text-amber-200' : 'text-white'} text-crisp">${reviews.dueWords}</p>
          <p class="text-[10px] font-bold text-white/75 text-crisp">từ đến hạn ôn<br>(${words.hard}/${words.total} từ chưa thuộc)</p>
        </div>
        <div class="p-2.5 rounded-2xl bg-white/[0.06] border border-white/15">
          <p class="text-lg font-extrabold text-white text-crisp">${last ? `${last.score ?? ''}/10` : '—'}</p>
          <p class="text-[10px] font-bold text-white/75 text-crisp">điểm gần nhất${last?.durationSec ? `<br>⏱ ${formatDuration(last.durationSec)}` : ''}</p>
        </div>
        <div class="p-2.5 rounded-2xl bg-white/[0.06] border border-white/15">
          <p class="text-lg font-extrabold text-white text-crisp">${draft ? `${draftAnswered}/${draft.questions.length}` : '—'}</p>
          <p class="text-[10px] font-bold text-white/75 text-crisp">đề đang làm dở</p>
        </div>
      </div>
      ${last ? `<p class="text-[11px] text-white/75 text-crisp">Bài gần nhất: <strong class="text-sky-200">${escapeHtml(last.examTitle || '')}</strong> • đúng ${last.correctCount}/${last.totalQuestions} câu (${last.percent ?? ''}%)</p>` : ''}
      ${draft ? `<p class="text-[11px] text-amber-200 text-crisp">📌 Đề dở: <strong>${escapeHtml(draft.title || '')}</strong> — bấm làm tiếp là khôi phục đúng các câu đã chọn.</p>` : ''}
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-today-action="${nextAction.action}" class="liquid-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold text-white text-crisp">${nextAction.label}</button>
        ${dueTotal > 0 && nextAction.action !== 'review-wrong' ? '<button type="button" data-today-action="review-wrong" class="liquid-pill px-4 py-2.5 rounded-2xl text-xs font-bold text-amber-200 text-crisp">📕 Sổ tay câu sai</button>' : ''}
        <button type="button" data-today-action="review-words" class="liquid-pill px-4 py-2.5 rounded-2xl text-xs font-bold text-sky-200 text-crisp">🧠 Ôn từ vựng</button>
        <button type="button" data-today-action="open-history" class="liquid-pill px-4 py-2.5 rounded-2xl text-xs font-bold text-white/90 text-crisp">📊 Xem lại kết quả</button>
      </div>
    </div>`;
}
