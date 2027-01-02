import {
  quizItems,
  setQuizItems,
  starredIds,
  setStarredIds,
  customFolders,
  setCustomFolders,
  activeUnitFolder,
  setActiveUnitFolder,
  nextCardId,
  sanitizeCard,
  normalizeFolders,
  saveQuizDeck,
  saveStarred,
  saveCustomFolders,
  resetInteractiveModes,
  escapeHtml,
  getFilteredSourceList,
  triggerQuizRender,
  showLibraryToast,
  getStorageUid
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
  const uid = getStorageUid();
  if (!uid || !cloudBridge.isLoggedIn() || cloudBridge.getUid() !== uid) return;
  try {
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

    if (uid !== getStorageUid() || uid !== cloudBridge.getUid()) return;
    const saved = await cloudBridge.saveDeckToCloud({
      items: quizItems,
      starred: [...starredIds],
      folders: normalizeFolders(customFolders, quizItems),
      streakMeta: streakSnapshot,
      updatedAt: Date.now()
    });
    if (saved === false) throw new Error('Quiz cloud not ready');
    return true;
  } catch (err) {
    if (uid === getStorageUid()) {
      showLibraryToast('Chưa đồng bộ được bộ thẻ. Hãy kiểm tra mạng, dung lượng ảnh và sao lưu trước khi đổi máy.', 8000);
    }
    console.warn('Quiz cloud sync failed:', err);
    return false;
  }
}

function encodeUtf8Base64Url(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeUtf8Base64Url(b64) {
  try {
    let norm = String(b64 || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4) norm += '=';
    const bin = atob(norm);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (_) {
    return null;
  }
}

export function buildPortableShareCode(itemsToShare, title = 'Bộ thẻ từ vựng') {
  const list = Array.isArray(itemsToShare) ? itemsToShare : [];
  const compactItems = list.map(it => [
    it.front || '',
    it.back || '',
    it.ipa || '',
    it.explanation || '',
    it.topic || 'Unit 1',
    it.imageUrl && String(it.imageUrl).length <= 600 ? it.imageUrl : ''
  ]);
  const packed = encodeUtf8Base64Url({
    v: 1,
    t: title,
    i: compactItems
  });
  return `DTGETSINH_SHARE:${packed}`;
}

export function parseIncomingShareInput(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  // 1. Dán mã trực tiếp DTGETSINH_SHARE:...
  const codeMatch = raw.match(/DTGETSINH_SHARE:([A-Za-z0-9\-_]+)/);
  if (codeMatch) {
    const decoded = decodeUtf8Base64Url(codeMatch[1]);
    if (decoded && Array.isArray(decoded.i)) {
      return {
        title: decoded.t || 'Bộ thẻ chia sẻ',
        items: decoded.i.map(arr => ({
          front: arr[0] || '',
          back: arr[1] || '',
          ipa: arr[2] || '',
          explanation: arr[3] || '',
          topic: arr[4] || 'Unit 1',
          imageUrl: arr[5] || ''
        }))
      };
    }
  }

  // 2. Dán link có chứa #d=...
  const hashMatch = raw.match(/(?:^|[#?&])d=([A-Za-z0-9\-_]+)/);
  if (hashMatch) {
    const decoded = decodeUtf8Base64Url(hashMatch[1]);
    if (decoded && Array.isArray(decoded.i)) {
      return {
        title: decoded.t || 'Bộ thẻ chia sẻ',
        items: decoded.i.map(arr => ({
          front: arr[0] || '',
          back: arr[1] || '',
          ipa: arr[2] || '',
          explanation: arr[3] || '',
          topic: arr[4] || 'Unit 1',
          imageUrl: arr[5] || ''
        }))
      };
    }
  }

  // 3. Dán JSON trực tiếp (file backup hoặc object export)
  if (raw.startsWith('{') || raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return { title: 'Bộ thẻ JSON', items: parsed };
      }
      if (parsed && Array.isArray(parsed.items)) {
        return {
          title: parsed.title || 'Bộ thẻ sao lưu',
          items: parsed.items,
          starred: Array.isArray(parsed.starred) ? parsed.starred : [],
          folders: Array.isArray(parsed.folders) ? parsed.folders : []
        };
      }
    } catch (_) {}
  }

  // 4. Dán danh sách dòng Từ | Nghĩa | IPA | Ghi chú
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const parsedLines = [];
  for (const line of lines) {
    if (!line.includes('|')) continue;
    const parts = line.split('|').map(p => p.trim());
    if (parts[0] && parts[1]) {
      parsedLines.push({
        front: parts[0],
        back: parts[1],
        ipa: parts[2] || '',
        explanation: parts[3] || '',
        topic: activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Unit 1',
        imageUrl: ''
      });
    }
  }
  if (parsedLines.length > 0) {
    return { title: 'Danh sách dán thủ công', items: parsedLines };
  }

  return null;
}

export function importSharedItemsToDeck(parsedPayload, targetUnitOverride = '') {
  if (!parsedPayload || !Array.isArray(parsedPayload.items) || parsedPayload.items.length === 0) {
    return { added: 0, skipped: 0, total: 0 };
  }

  const existingKeys = new Set(
    quizItems.map(it => `${String(it.front || '').trim().toLowerCase()}||${String(it.back || '').trim().toLowerCase()}`)
  );

  const cleanUnit = String(targetUnitOverride || '').trim();
  const nextItems = [...quizItems];
  const nextFolders = new Set(normalizeFolders(customFolders, quizItems));
  let added = 0;
  let skipped = 0;
  let lastUnit = activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Unit 1';

  for (const raw of parsedPayload.items) {
    const card = sanitizeCard({
      ...raw,
      id: nextCardId(),
      topic: cleanUnit || raw.topic || 'Unit 1',
      sourceLabel: `Nhận từ: ${parsedPayload.title || 'Chia sẻ'}`,
      mastery: Number.isFinite(raw.mastery) ? raw.mastery : 0
    });
    if (!card.front.trim() || !card.back.trim()) continue;

    const dedupKey = `${card.front.trim().toLowerCase()}||${card.back.trim().toLowerCase()}`;
    if (existingKeys.has(dedupKey)) {
      skipped += 1;
      continue;
    }
    existingKeys.add(dedupKey);
    nextItems.push(card);
    nextFolders.add(card.topic);
    lastUnit = card.topic;
    added += 1;
  }

  if (added > 0) {
    setQuizItems(nextItems);
    setCustomFolders([...nextFolders]);
    saveQuizDeck(false);
    saveCustomFolders(true);
    setActiveUnitFolder(cleanUnit || lastUnit);
    resetInteractiveModes();
    triggerQuizRender();
  }

  return { added, skipped, total: added + skipped };
}

export async function generateQuizShareLink() {
  const pool = getFilteredSourceList(false);
  const itemsToShare = pool.length > 0 ? pool : quizItems;
  if (!itemsToShare || itemsToShare.length === 0) {
    alert('chưa có từ vựng nào để tạo mã/link chia sẻ nha chọng!');
    return null;
  }
  const title = activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Bộ thẻ từ vựng';
  const shareCode = buildPortableShareCode(itemsToShare, title);

  const u = new URL(window.location.origin + window.location.pathname);
  const b64 = shareCode.replace(/^DTGETSINH_SHARE:/, '');
  u.hash = `d=${b64}`;
  const cloudUrl = u.toString();

  return {
    url: cloudUrl,
    code: shareCode,
    count: itemsToShare.length,
    title
  };
}

export function showShareResultModal({ url, code, count, title }) {
  document.getElementById('fc-share-modal')?.remove();
  const shareCode = code || '';
  const modal = document.createElement('div');
  modal.id = 'fc-share-modal';
  modal.className = 'fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/25 shadow-2xl p-6 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h4 class="text-base font-extrabold text-white text-crisp">🔗 Chia sẻ bộ thẻ (${count} từ)</h4>
        <button type="button" id="fc-close-share-modal" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold flex items-center justify-center">✕</button>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-emerald-200">Cách 1: Copy mã chia sẻ (dán vào nút "📥 Nhận từ" là nhận 100%)</span>
        </div>
        <textarea id="fc-share-code-input" readonly rows="3" class="liquid-input w-full px-3.5 py-2 rounded-2xl text-[11px] font-mono text-emerald-200 outline-none">${escapeHtml(shareCode)}</textarea>
        <div class="flex justify-end">
          <button type="button" id="fc-copy-share-code" class="px-4 py-2 rounded-full text-xs font-extrabold bg-emerald-300 text-slate-950 hover:opacity-95 transition">📋 Sao chép mã chia sẻ</button>
        </div>
      </div>

      <div class="pt-2 border-t border-white/15 space-y-1.5">
        <span class="text-xs font-bold text-sky-200">Cách 2: Link mở trực tiếp (${escapeHtml(title || 'Bộ thẻ')})</span>
        <input type="text" id="fc-share-url-input" readonly value="${escapeHtml(url || '')}" class="liquid-input w-full px-3.5 py-2 rounded-2xl text-xs font-semibold text-sky-200 outline-none">
        <div class="flex justify-end">
          <button type="button" id="fc-copy-share-url" class="liquid-pill px-4 py-2 rounded-full text-xs font-bold text-sky-200 hover:bg-white/15 transition">🔗 Sao chép link</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeModal = () => modal.remove();
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
  document.getElementById('fc-close-share-modal').onclick = closeModal;

  document.getElementById('fc-copy-share-code').onclick = async () => {
    const inp = document.getElementById('fc-share-code-input');
    try {
      await navigator.clipboard.writeText(shareCode);
    } catch (_) {
      inp?.select();
      document.execCommand('copy');
    }
    const btn = document.getElementById('fc-copy-share-code');
    if (btn) btn.textContent = '✓ Đã copy mã!';
  };

  document.getElementById('fc-copy-share-url').onclick = async () => {
    const inp = document.getElementById('fc-share-url-input');
    try {
      await navigator.clipboard.writeText(url || '');
    } catch (_) {
      inp?.select();
      document.execCommand('copy');
    }
    const btn = document.getElementById('fc-copy-share-url');
    if (btn) btn.textContent = '✓ Đã copy link!';
  };
}

export function showReceiveAndBackupModal() {
  document.getElementById('fc-receive-backup-modal')?.remove();
  const defaultUnit = activeUnitFolder !== 'ALL' ? activeUnitFolder : '';
  const modal = document.createElement('div');
  modal.id = 'fc-receive-backup-modal';
  modal.className = 'fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/25 shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h4 class="text-base font-extrabold text-white text-crisp">📥 Nhận từ & Sao lưu / Khôi phục</h4>
        </div>
        <button type="button" id="fc-close-rb-modal" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold flex items-center justify-center">✕</button>
      </div>

      <!-- PHẦN 1: NHẬN TỪ CHIA SẺ -->
      <div class="p-4 rounded-2xl bg-white/[0.05] border border-sky-300/30 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-xs sm:text-sm font-extrabold text-sky-200">1. Nhận bộ từ chia sẻ</span>
        </div>
        <textarea id="fc-receive-paste-input" rows="3" placeholder="Dán mã DTGETSINH_SHARE:... hoặc link chia sẻ vào đây..." class="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs text-white placeholder-white/45 outline-none focus:border-sky-300"></textarea>
        <div class="flex flex-wrap items-center gap-2">
          <input type="text" id="fc-receive-target-unit" value="${escapeHtml(defaultUnit)}" placeholder="Lưu vào Unit (để trống = giữ nguyên Unit gốc)" class="liquid-input flex-1 min-w-[180px] px-3.5 py-2 rounded-xl text-xs text-white placeholder-white/45 outline-none">
          <button type="button" id="fc-btn-confirm-receive" class="px-4 py-2 rounded-full text-xs font-extrabold bg-gradient-to-r from-sky-300 to-emerald-200 text-slate-950 hover:opacity-95 transition shrink-0">
            📥 Nạp toàn bộ từ
          </button>
        </div>
        <p id="fc-receive-status" class="text-xs font-bold hidden"></p>
      </div>

      <!-- PHẦN 2: SAO LƯU & KHÔI PHỤC -->
      <div class="p-4 rounded-2xl bg-white/[0.05] border border-amber-300/30 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-xs sm:text-sm font-extrabold text-amber-200">2. Sao lưu & Khôi phục toàn bộ kho (${quizItems.length} từ)</span>
        </div>
        <p class="text-xs text-white/70 leading-relaxed">Xuất toàn bộ từ vựng, thư mục Unit, từ gắn sao và tiến độ học ra file <code class="text-amber-200">.json</code> để cất giữ hoặc chuyển sang máy/tài khoản khác.</p>

        <div class="flex flex-wrap items-center gap-2.5">
          <button type="button" id="fc-btn-export-backup" class="px-4 py-2 rounded-full text-xs font-extrabold bg-amber-300 text-slate-950 hover:opacity-95 transition">
            💾 Tải file sao lưu (.json)
          </button>

          <label class="liquid-pill px-4 py-2 rounded-full text-xs font-bold text-emerald-200 border-emerald-300/45 cursor-pointer hover:bg-white/15 transition">
            📂 Chọn file khôi phục
            <input type="file" id="fc-backup-file-input" accept=".json,application/json" class="hidden">
          </label>
        </div>

        <div id="fc-restore-options-box" class="hidden p-3 rounded-xl bg-slate-950/70 border border-white/15 space-y-2.5">
          <p id="fc-restore-file-info" class="text-xs font-bold text-sky-200"></p>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="fc-btn-restore-merge" class="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-emerald-300 text-slate-950">
              ➕ Gộp thêm vào kho hiện tại
            </button>
            <button type="button" id="fc-btn-restore-replace" class="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-rose-500/85 text-white">
              ♻️ Thay thế toàn bộ kho
            </button>
          </div>
        </div>
        <p id="fc-backup-status" class="text-xs font-bold hidden"></p>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeModal = () => modal.remove();
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
  document.getElementById('fc-close-rb-modal').onclick = closeModal;

  // Xử lý nút Nạp từ chia sẻ
  const receiveBtn = document.getElementById('fc-btn-confirm-receive');
  const receiveStatus = document.getElementById('fc-receive-status');
  receiveBtn.onclick = () => {
    const raw = document.getElementById('fc-receive-paste-input')?.value || '';
    const unitOverride = document.getElementById('fc-receive-target-unit')?.value || '';
    const parsed = parseIncomingShareInput(raw);
    receiveStatus.classList.remove('hidden');

    if (!parsed || !parsed.items || parsed.items.length === 0) {
      receiveStatus.className = 'text-xs font-bold text-rose-300';
      receiveStatus.textContent = '⚠️ Không nhận diện được dữ liệu từ! Chọng kiểm tra lại mã hoặc link vừa dán nha.';
      return;
    }

    const res = importSharedItemsToDeck(parsed, unitOverride);
    receiveStatus.className = 'text-xs font-bold text-emerald-300';
    if (res.added > 0) {
      receiveStatus.textContent = `🎉 Đã nhận thành công ${res.added} từ mới${res.skipped > 0 ? ` (bỏ qua ${res.skipped} từ trùng)` : ''}!`;
      document.getElementById('fc-receive-paste-input').value = '';
    } else {
      receiveStatus.textContent = `ℹ️ Tất cả ${res.total} từ trong mã này đều đã có sẵn trong kho của chọng rồi nha!`;
    }
  };

  // Xử lý tải file sao lưu JSON
  const exportBtn = document.getElementById('fc-btn-export-backup');
  const backupStatus = document.getElementById('fc-backup-status');
  exportBtn.onclick = () => {
    const backupPayload = {
      app: 'dtgetSinh',
      version: 1,
      exportedAt: new Date().toISOString(),
      items: quizItems,
      starred: [...starredIds],
      folders: normalizeFolders(customFolders, quizItems)
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = dlUrl;
    a.download = `dtgetsinh_backup_${dateTag}_${quizItems.length}tu.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(dlUrl);

    backupStatus.classList.remove('hidden');
    backupStatus.className = 'text-xs font-bold text-emerald-300';
    backupStatus.textContent = `✓ Đã tải xuống file sao lưu gồm ${quizItems.length} từ vựng!`;
  };

  // Xử lý đọc file khôi phục JSON
  let pendingBackupData = null;
  const fileInput = document.getElementById('fc-backup-file-input');
  const optionsBox = document.getElementById('fc-restore-options-box');
  const fileInfoEl = document.getElementById('fc-restore-file-info');

  fileInput.onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !Array.isArray(parsed.items)) {
          throw new Error('File không đúng định dạng sao lưu dtgetSinh.');
        }
        pendingBackupData = parsed;
        optionsBox.classList.remove('hidden');
        fileInfoEl.textContent = `📄 File "${file.name}" chứa ${parsed.items.length} từ vựng. Chọng muốn khôi phục kiểu nào?`;
        backupStatus.classList.add('hidden');
      } catch (err) {
        pendingBackupData = null;
        optionsBox.classList.add('hidden');
        backupStatus.classList.remove('hidden');
        backupStatus.className = 'text-xs font-bold text-rose-300';
        backupStatus.textContent = `❌ Lỗi đọc file: ${err.message}`;
      }
    };
    reader.readAsText(file);
  };

  document.getElementById('fc-btn-restore-merge').onclick = () => {
    if (!pendingBackupData) return;
    const mapById = new Map(quizItems.map(it => [it.id, it]));
    const existingKeys = new Set(
      quizItems.map(it => `${String(it.front || '').trim().toLowerCase()}||${String(it.back || '').trim().toLowerCase()}`)
    );
    let added = 0;
    pendingBackupData.items.forEach(raw => {
      const card = sanitizeCard(raw);
      const k = `${card.front.trim().toLowerCase()}||${card.back.trim().toLowerCase()}`;
      if (!mapById.has(card.id) && !existingKeys.has(k)) {
        mapById.set(card.id, card);
        existingKeys.add(k);
        added += 1;
      }
    });
    const mergedItems = [...mapById.values()];
    setQuizItems(mergedItems);
    if (Array.isArray(pendingBackupData.starred)) {
      setStarredIds(new Set([...starredIds, ...pendingBackupData.starred]));
    }
    setCustomFolders(normalizeFolders([...customFolders, ...(pendingBackupData.folders || [])], mergedItems));
    saveQuizDeck(false);
    saveStarred(false);
    saveCustomFolders(true);
    resetInteractiveModes();
    triggerQuizRender();

    optionsBox.classList.add('hidden');
    backupStatus.classList.remove('hidden');
    backupStatus.className = 'text-xs font-bold text-emerald-300';
    backupStatus.textContent = `✓ Đã gộp thêm ${added} từ mới từ bản sao lưu (tổng cộng ${mergedItems.length} từ)!`;
  };

  document.getElementById('fc-btn-restore-replace').onclick = () => {
    if (!pendingBackupData) return;
    const ok = window.confirm(`Thay thế toàn bộ ${quizItems.length} từ hiện tại bằng ${pendingBackupData.items.length} từ trong file sao lưu nha chọng?`);
    if (!ok) return;

    const restoredItems = pendingBackupData.items.map(sanitizeCard);
    setQuizItems(restoredItems);
    setStarredIds(new Set(Array.isArray(pendingBackupData.starred) ? pendingBackupData.starred : []));
    setCustomFolders(normalizeFolders(pendingBackupData.folders || [], restoredItems));
    setActiveUnitFolder('ALL');
    saveQuizDeck(false);
    saveStarred(false);
    saveCustomFolders(true);
    resetInteractiveModes();
    triggerQuizRender();

    optionsBox.classList.add('hidden');
    backupStatus.classList.remove('hidden');
    backupStatus.className = 'text-xs font-bold text-emerald-300';
    backupStatus.textContent = `✓ Đã khôi phục toàn bộ ${restoredItems.length} từ vựng thành công!`;
  };
}
