import {
  quizItems,
  starredIds,
  customFolders,
  normalizeFolders,
  escapeHtml,
  getFilteredSourceList,
  triggerQuizRender
} from './state.js';

let cloudBridge = {
  isLoggedIn: () => false,
  getUid: () => null,
  saveDeckToCloud: async () => {},
  createShareLink: async () => null
};

export function configureQuizCloudBridge(bridge) {
  if (bridge && typeof bridge === 'object') {
    cloudBridge = { ...cloudBridge, ...bridge };
  }
}

export async function syncQuizDataToCloud() {
  try {
    if (!cloudBridge.isLoggedIn() || !cloudBridge.getUid()) return;
    let streakSnapshot = null;
    try {
      const st = await import('./state.js');
      if (typeof st.getStreakMeta === 'function') {
        streakSnapshot = {
          ...st.getStreakMeta(),
          localDate: new Date().toLocaleDateString('en-CA')
        };
      }
    } catch (_) {}

    await cloudBridge.saveDeckToCloud({
      items: quizItems,
      starred: [...starredIds],
      folders: normalizeFolders(customFolders, quizItems),
      streakMeta: streakSnapshot,
      updatedAt: Date.now()
    });
  } catch (err) {
    console.warn('Quiz cloud sync failed:', err);
  }
}

export async function generateQuizShareLink() {
  const pool = getFilteredSourceList(false);
  const itemsToShare = pool.length > 0 ? pool : quizItems;
  if (!itemsToShare || itemsToShare.length === 0) {
    alert('chưa có từ vựng nào để tạo link chia sẻ nha chọng!');
    return null;
  }
  const payload = {
    title: 'Bộ thẻ từ vựng',
    items: itemsToShare,
    folders: normalizeFolders(customFolders, itemsToShare),
    createdAt: Date.now()
  };
  return await cloudBridge.createShareLink(payload);
}

export function showShareResultModal({ url, count }) {
  document.getElementById('fc-share-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'fc-share-modal';
  modal.className = 'fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="w-full max-w-md rounded-3xl bg-slate-900 border border-white/25 shadow-2xl p-6 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h4 class="text-base font-extrabold text-white text-crisp">🔗 Link chia sẻ bộ thẻ (${count} từ)</h4>
        <button type="button" id="fc-close-share-modal" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold flex items-center justify-center">✕</button>
      </div>
      <p class="text-xs text-white/70">gửi link này cho bạn bè để mở nhanh bộ thẻ từ vựng:</p>
      <input type="text" id="fc-share-url-input" readonly value="${escapeHtml(url)}" class="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-sky-200 outline-none">
      <div class="flex items-center justify-end gap-2">
        <button type="button" id="fc-copy-share-url" class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-emerald-300 text-slate-950 hover:opacity-95 transition">Sao chép link</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeModal = () => modal.remove();
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
  document.getElementById('fc-close-share-modal').onclick = closeModal;
  document.getElementById('fc-copy-share-url').onclick = async () => {
    const inp = document.getElementById('fc-share-url-input');
    try {
      await navigator.clipboard.writeText(url);
    } catch (_) {
      inp?.select();
      document.execCommand('copy');
    }
    const btn = document.getElementById('fc-copy-share-url');
    if (btn) btn.textContent = '✓ Đã sao chép!';
  };
  triggerQuizRender();
}
