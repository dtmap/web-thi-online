// Phản hồi tức thì dùng chung cho các mode Quiz (Learn / Random):
// combo chuỗi đúng, hiệu ứng đúng/sai, phím tắt desktop.
// Chỉ thêm trạng thái + chuyển động nhẹ, không decor màn học.

export function comboLabel(streak) {
  if (!streak || streak < 2) return '';
  if (streak >= 10) return `🔥 Combo x${streak} — cháy quá cậu ơi!`;
  if (streak >= 5) return `🔥 Combo x${streak} — giữ nhịp này nha!`;
  if (streak >= 3) return `🔥 Combo x${streak}!`;
  return `🔥 x${streak} liên tiếp`;
}

export function injectQuizFeedbackStyles() {
  if (document.getElementById('dtg-quiz-feedback-style')) return;
  const style = document.createElement('style');
  style.id = 'dtg-quiz-feedback-style';
  style.textContent = `
    @keyframes dtg-quiz-pop { 0% { transform: scale(1); } 40% { transform: scale(1.025); } 100% { transform: scale(1); } }
    @keyframes dtg-quiz-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
    @keyframes dtg-quiz-combo { 0% { transform: scale(1); } 45% { transform: scale(1.14); } 100% { transform: scale(1); } }
    .dtg-quiz-pop { animation: dtg-quiz-pop .32s ease; }
    .dtg-quiz-shake { animation: dtg-quiz-shake .3s ease; }
    .dtg-quiz-combo-chip { display:inline-flex; align-items:center; gap:4px; padding:4px 12px; border-radius:999px;
      background:rgba(251,191,36,.18); border:1px solid rgba(252,211,77,.55); color:#fde68a; font-weight:800; }
    .dtg-quiz-combo-chip.dtg-quiz-combo-hot { animation: dtg-quiz-combo .35s ease; }
    .dtg-quiz-feedback { border-radius:16px; padding:10px 16px; display:flex; align-items:center;
      justify-content:space-between; gap:12px; border:1px solid; }
    .dtg-quiz-feedback.is-right { background:rgba(52,211,153,.16); border-color:rgba(110,231,183,.55); color:#d1fae5; }
    .dtg-quiz-feedback.is-wrong { background:rgba(244,63,94,.16); border-color:rgba(253,164,175,.55); color:#ffe4e6; }
    .dtg-quiz-key-hint { opacity:.65; font-size:11px; font-weight:700; white-space:nowrap; }
    @media (prefers-reduced-motion: reduce) {
      .dtg-quiz-pop, .dtg-quiz-shake, .dtg-quiz-combo-chip.dtg-quiz-combo-hot { animation: none; }
    }
  `;
  document.head.appendChild(style);
}

// Phím tắt desktop: 1–4 / A–D chọn đáp án, Enter hoặc Space qua câu khi đã trả lời.
// Mỗi mode đăng ký 1 handler; render lại thì handler cũ bị gỡ, không chồng phím.
const keyHandlers = new Map();
export function bindQuizKeys(mode, { onPick, onNext, isAnswered, isActive }) {
  unbindQuizKeys(mode);
  const handler = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    // Chỉ nhận phím khi sân Quiz đang hiện trên màn hình
    const stage = document.getElementById('quiz-stage');
    if (!stage || !stage.offsetParent) return;
    if (isActive && !isActive()) return;
    if (isAnswered()) {
      if (e.key === 'Enter' || e.key === ' ') {
        // Để nút đang focus tự nhận Enter/Space, tránh qua 2 câu
        if (tag === 'BUTTON') return;
        e.preventDefault();
        onNext();
      }
      return;
    }
    const k = e.key.toLowerCase();
    let idx = -1;
    if (k >= '1' && k <= '4') idx = Number(k) - 1;
    else if (k >= 'a' && k <= 'd') idx = k.charCodeAt(0) - 97;
    if (idx >= 0 && onPick) {
      e.preventDefault();
      onPick(idx);
    }
  };
  keyHandlers.set(mode, handler);
  document.addEventListener('keydown', handler);
}
export function unbindQuizKeys(mode) {
  const handler = keyHandlers.get(mode);
  if (handler) {
    document.removeEventListener('keydown', handler);
    keyHandlers.delete(mode);
  }
}
