// js/quiz-import/import-modal.js
// Giao diện hộp thoại kéo thả file (.docx, .pdf, .md, .txt, .csv), dán nhanh & bảng xem trước

import {
  activeUnitFolder,
  customFolders,
  quizItems,
  nextCardId,
  saveQuizDeck,
  saveCustomFolders,
  setActiveUnitFolder,
  setSelectedDetailCardId,
  resetInteractiveModes,
  triggerQuizRender,
  escapeHtml
} from '../quiz/state.js';

import { extractTextFromFile } from './file-extractor.js';
import { parseVocabularyText } from './text-parser.js';
import { enrichDraftCardsWithAI, extractVocabFromPassageWithAI } from './ai-enricher.js';

const MODAL_ID = 'dt-quiz-import-modal';

export function renderAndOpenImportModal() {
  document.getElementById(MODAL_ID)?.remove();

  const defaultUnit = activeUnitFolder !== 'ALL' ? activeUnitFolder : 'Unit 1';
  const existingUnits = [...new Set([
    defaultUnit,
    ...customFolders,
    ...quizItems.map((it) => String(it.topic || 'Unit 1').trim()).filter(Boolean)
  ])];

  let draftCards = [];
  let rawSourceText = '';
  let duplicatePolicy = 'skip'; // 'skip' | 'overwrite' | 'keep_both'

  const existingFrontMap = new Map(
    quizItems.map((it) => [String(it.front || '').trim().toLowerCase(), it])
  );

  const wrapper = document.createElement('div');
  wrapper.id = MODAL_ID;
  wrapper.className = 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5';

  wrapper.innerHTML = `
    <div class="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-slate-900 border border-sky-300/35 shadow-2xl overflow-hidden">
      <!-- Header -->
      <div class="px-5 py-4 bg-gradient-to-r from-sky-400/15 via-teal-300/10 to-amber-300/15 border-b border-white/15 flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-2xl bg-sky-300/20 border border-sky-200/40 flex items-center justify-center text-lg">📂</span>
          <div>
            <h3 class="text-base sm:text-lg font-extrabold text-white text-crisp">Nhập Flashcard ở đây ná𐔌՞ ܸ.ˬ.ܸ՞𐦯</h3>
            <p class="text-xs text-white/70">Hỗ trợ <span class="text-sky-200 font-bold">.docx (cả bảng & chữ), .pdf, .md, .txt, .csv</span> hoặc dán trực tiếp</p>
          </div>
        </div>
        <button type="button" id="qi-close-btn" class="w-9 h-9 rounded-full bg-white/10 hover:bg-rose-500/30 text-white/80 hover:text-rose-200 font-bold text-sm flex items-center justify-center transition">✕</button>
      </div>

      <!-- Body -->
      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
        <!-- Khu vực thả file & dán chữ -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <label id="qi-dropzone" class="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed border-sky-300/45 bg-sky-400/[0.06] hover:bg-sky-400/[0.12] hover:border-sky-300 transition cursor-pointer text-center space-y-2">
            <span class="text-3xl">📄</span>
            <span class="text-xs sm:text-sm font-extrabold text-sky-200">Kéo thả file vào đây hoặc bấm để chọn file</span>
            <span class="text-[11px] text-white/65">Nhận diện tự động bảng Word, Markdown, danh sách <code>Từ | Nghĩa | IPA | Ghi chú</code></span>
            <input type="file" id="qi-file-input" accept=".docx,.pdf,.md,.txt,.csv,.tsv" class="hidden">
          </label>

          <div class="flex flex-col space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-amber-200">📋 Hoặc dán danh sách / đoạn văn vào đây:</span>
              <button type="button" id="qi-parse-paste-btn" class="px-3 py-1 rounded-xl text-xs font-extrabold bg-sky-300/20 hover:bg-sky-300/30 border border-sky-300/45 text-sky-200 transition">
                ⚡ Phân tích chữ
              </button>
            </div>
            <textarea id="qi-paste-area" rows="4" placeholder="Dán bảng từ Excel/Word, Markdown (- Term: Nghĩa), hoặc danh sách từ tiếng Anh mỗi dòng 1 từ..." class="liquid-input w-full flex-1 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm text-white placeholder-white/40 outline-none focus:border-sky-300"></textarea>
          </div>
        </div>

        <!-- Thanh trạng thái & Công cụ AI -->
        <div id="qi-status-bar" class="hidden px-4 py-2.5 rounded-2xl bg-white/[0.06] border border-white/15 flex flex-wrap items-center justify-between gap-2">
          <span id="qi-status-text" class="text-xs font-semibold text-sky-200"></span>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="qi-ai-enrich-btn" class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-amber-300 to-orange-200 text-slate-950 hover:opacity-95 transition shadow-sm">
              ✨ AI điền Nghĩa & IPA còn thiếu
            </button>
            <button type="button" id="qi-ai-extract-btn" class="liquid-pill px-3.5 py-1.5 rounded-xl text-xs font-bold text-emerald-200 border-emerald-300/45">
              🧠 AI lọc từ từ bài đọc
            </button>
          </div>
        </div>

        <!-- Cấu hình Unit đích & Xử lý trùng -->
        <div class="p-3.5 rounded-2xl bg-slate-950/70 border border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-bold text-white/75">📁 Lưu vào nhóm / Unit:</span>
            <input type="text" id="qi-target-unit" list="qi-unit-datalist" value="${escapeHtml(defaultUnit)}" placeholder="Nhập hoặc chọn Unit..." class="liquid-input px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold text-sky-200 outline-none focus:border-sky-300">
            <datalist id="qi-unit-datalist">
              ${existingUnits.map((u) => `<option value="${escapeHtml(u)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-bold text-white/75">Khi trùng từ đã có:</span>
            <select id="qi-dup-policy" class="liquid-input px-3 py-1.5 rounded-xl text-xs font-bold text-white outline-none cursor-pointer">
              <option value="skip" class="bg-slate-900">Bỏ qua từ trùng</option>
              <option value="overwrite" class="bg-slate-900">Cập nhật đè nghĩa mới</option>
              <option value="keep_both" class="bg-slate-900">Vẫn thêm cả hai</option>
            </select>
          </div>
        </div>

        <!-- Bảng xem trước & chỉnh sửa trực tiếp -->
        <div id="qi-preview-section" class="hidden space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <button type="button" id="qi-toggle-all-btn" class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-sky-200">
                ☑ Chọn / Bỏ chọn tất cả
              </button>
              <span id="qi-preview-summary" class="text-xs font-bold text-white/80"></span>
            </div>
            <button type="button" id="qi-add-empty-row-btn" class="liquid-pill px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-200">
              + Thêm 1 dòng trống
            </button>
          </div>

          <div class="max-h-72 overflow-auto rounded-2xl border border-white/15 bg-slate-950/85">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="sticky top-0 bg-slate-900 border-b border-white/15 text-white/75 z-10">
                <tr>
                  <th class="p-2.5 w-9 text-center">✓</th>
                  <th class="p-2.5 min-w-[140px]">Từ / Thuật ngữ</th>
                  <th class="p-2.5 min-w-[160px]">Nghĩa tiếng Việt</th>
                  <th class="p-2.5 min-w-[115px]">Phiên âm IPA</th>
                  <th class="p-2.5 min-w-[140px]">Ghi chú / Ví dụ</th>
                  <th class="p-2.5 w-10 text-center">Xoá</th>
                </tr>
              </thead>
              <tbody id="qi-preview-tbody" class="divide-y divide-white/10"></tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-5 py-3.5 bg-slate-950/90 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <span id="qi-footer-hint" class="text-xs text-white/60">Mẹo: Có thể sửa trực tiếp từng ô trong bảng trước khi bấm Lưu.</span>
        <div class="flex items-center gap-2.5">
          <button type="button" id="qi-cancel-btn" class="liquid-pill px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-white/80">Huỷ</button>
          <button type="button" id="qi-commit-btn" disabled class="px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-emerald-300 to-teal-200 text-slate-950 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm">
            📥 Nhập 0 thẻ vào kho
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(wrapper);

  const closeModal = () => wrapper.remove();
  wrapper.addEventListener('click', (e) => {
    if (e.target === wrapper) closeModal();
  });
  document.getElementById('qi-close-btn').onclick = closeModal;
  document.getElementById('qi-cancel-btn').onclick = closeModal;

  const statusBar = document.getElementById('qi-status-bar');
  const statusText = document.getElementById('qi-status-text');
  const previewSection = document.getElementById('qi-preview-section');
  const previewTbody = document.getElementById('qi-preview-tbody');
  const previewSummary = document.getElementById('qi-preview-summary');
  const commitBtn = document.getElementById('qi-commit-btn');

  const setStatus = (msg, tone = 'sky') => {
    statusBar.classList.remove('hidden');
    const colorMap = {
      sky: 'text-sky-200',
      emerald: 'text-emerald-300',
      amber: 'text-amber-200',
      rose: 'text-rose-300'
    };
    statusText.className = `text-xs font-semibold ${colorMap[tone] || 'text-sky-200'}`;
    statusText.textContent = msg;
  };

  const getValidSelectedCards = () =>
    draftCards.filter((c) => c.selected && c.front.trim() && c.back.trim());

  const syncSummaryAndButton = () => {
    const validSelected = getValidSelectedCards();
    const dupCount = validSelected.filter((c) =>
      existingFrontMap.has(c.front.trim().toLowerCase())
    ).length;
    const missingBackCount = draftCards.filter((c) => c.selected && !c.back.trim()).length;

    previewSummary.innerHTML = `
      Tìm thấy <span class="text-sky-200">${draftCards.length}</span> dòng •
      Hợp lệ để lưu: <span class="text-emerald-300">${validSelected.length}</span>
      ${dupCount > 0 ? `• <span class="text-amber-200">Trùng kho: ${dupCount}</span>` : ''}
      ${missingBackCount > 0 ? `• <span class="text-rose-300">Thiếu nghĩa: ${missingBackCount}</span>` : ''}
    `;

    commitBtn.disabled = validSelected.length === 0;
    commitBtn.textContent = `📥 Nhập ${validSelected.length} thẻ vào kho`;
  };

  const renderPreviewTable = () => {
    if (draftCards.length === 0) {
      previewSection.classList.add('hidden');
      syncSummaryAndButton();
      return;
    }

    previewSection.classList.remove('hidden');
    previewTbody.innerHTML = draftCards
      .map((card, idx) => {
        const isDup = existingFrontMap.has(card.front.trim().toLowerCase());
        const missingBack = !card.back.trim();
        return `
          <tr class="${card.selected ? 'bg-white/[0.03]' : 'opacity-45'} hover:bg-white/[0.06] transition">
            <td class="p-2 text-center">
              <input type="checkbox" data-qi-sel="${idx}" ${card.selected ? 'checked' : ''} class="w-4 h-4 accent-sky-300 cursor-pointer">
            </td>
            <td class="p-1.5">
              <div class="flex items-center gap-1">
                <input type="text" data-qi-field="front" data-qi-idx="${idx}" value="${escapeHtml(card.front)}" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 focus:border-sky-300 text-sky-200 font-bold outline-none">
                ${isDup ? `<span title="Từ này đã có trong kho của bạn" class="px-1.5 py-0.5 rounded bg-amber-300/20 text-amber-200 text-[10px] font-bold shrink-0">Trùng</span>` : ''}
              </div>
            </td>
            <td class="p-1.5">
              <input type="text" data-qi-field="back" data-qi-idx="${idx}" value="${escapeHtml(card.back)}" placeholder="Nhập nghĩa hoặc bấm AI..." class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900/90 border ${missingBack ? 'border-rose-400/60' : 'border-white/10'} focus:border-sky-300 text-white outline-none">
            </td>
            <td class="p-1.5">
              <input type="text" data-qi-field="ipa" data-qi-idx="${idx}" value="${escapeHtml(card.ipa)}" placeholder="/.../" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 focus:border-sky-300 text-amber-200 outline-none">
            </td>
            <td class="p-1.5">
              <input type="text" data-qi-field="explanation" data-qi-idx="${idx}" value="${escapeHtml(card.explanation)}" placeholder="Ghi chú..." class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 focus:border-sky-300 text-white/85 outline-none">
            </td>
            <td class="p-1.5 text-center">
              <button type="button" data-qi-del="${idx}" class="w-7 h-7 rounded-lg hover:bg-rose-500/25 text-rose-300 font-bold">✕</button>
            </td>
          </tr>
        `;
      })
      .join('');

    previewTbody.querySelectorAll('[data-qi-sel]').forEach((cb) => {
      cb.onchange = () => {
        const idx = Number(cb.dataset.qiSel);
        if (draftCards[idx]) draftCards[idx].selected = cb.checked;
        renderPreviewTable();
      };
    });

    previewTbody.querySelectorAll('[data-qi-field]').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.qiIdx);
        const field = inp.dataset.qiField;
        if (draftCards[idx] && field) {
          draftCards[idx][field] = inp.value;
          syncSummaryAndButton();
        }
      };
    });

    previewTbody.querySelectorAll('[data-qi-del]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.qiDel);
        draftCards.splice(idx, 1);
        renderPreviewTable();
      };
    });

    syncSummaryAndButton();
  };

  const processRawInput = (text, label = 'văn bản') => {
    rawSourceText = String(text || '').trim();
    if (!rawSourceText) {
      setStatus('⚠️ Nội dung đang trống, hãy chọn file hoặc dán chữ vào trước nhé.', 'amber');
      return;
    }
    draftCards = parseVocabularyText(rawSourceText);
    renderPreviewTable();

    if (draftCards.length === 0) {
      setStatus(
        `⚠️ Không tách được dòng từ vựng rõ ràng từ ${label}. Bạn có thể bấm "🧠 AI lọc từ từ bài đọc" để AI tự rút từ khóa nhé!`,
        'amber'
      );
    } else {
      const missingCount = draftCards.filter((c) => !c.back).length;
      setStatus(
        missingCount > 0
          ? `✅ Đã tách ${draftCards.length} dòng từ ${label} (${missingCount} dòng chưa có nghĩa — bấm "✨ AI điền Nghĩa & IPA" để tự điền).`
          : `✅ Đã nhận diện ${draftCards.length} thẻ từ ${label}! Kiểm tra lại rồi bấm Nhập vào kho nhé.`,
        'emerald'
      );
    }
  };

  // Xử lý chọn file & kéo thả
  const fileInput = document.getElementById('qi-file-input');
  const dropzone = document.getElementById('qi-dropzone');
  const pasteArea = document.getElementById('qi-paste-area');
  const targetUnitInput = document.getElementById('qi-target-unit');

  const handleFile = async (file) => {
    if (!file) return;
    setStatus(`⏳ Đang đọc file "${file.name}"...`, 'sky');
    try {
      const text = await extractTextFromFile(file);
      pasteArea.value = text;
      const baseName = file.name.replace(/\.[^/.]+$/, '').trim();
      if (baseName && (!targetUnitInput.value.trim() || targetUnitInput.value.trim() === 'Unit 1')) {
        targetUnitInput.value = baseName;
      }
      processRawInput(text, `"${file.name}"`);
    } catch (err) {
      setStatus(`❌ ${err.message || 'Lỗi đọc file'}`, 'rose');
    }
  };

  fileInput.onchange = (e) => handleFile(e.target.files?.[0]);

  dropzone.ondragover = (e) => {
    e.preventDefault();
    dropzone.classList.add('border-sky-300', 'bg-sky-400/20');
  };
  dropzone.ondragleave = () => {
    dropzone.classList.remove('border-sky-300', 'bg-sky-400/20');
  };
  dropzone.ondrop = (e) => {
    e.preventDefault();
    dropzone.classList.remove('border-sky-300', 'bg-sky-400/20');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  };

  document.getElementById('qi-parse-paste-btn').onclick = () => {
    processRawInput(pasteArea.value, 'nội dung đã dán');
  };

  document.getElementById('qi-toggle-all-btn').onclick = () => {
    const allChecked = draftCards.length > 0 && draftCards.every((c) => c.selected);
    draftCards.forEach((c) => {
      c.selected = !allChecked;
    });
    renderPreviewTable();
  };

  document.getElementById('qi-add-empty-row-btn').onclick = () => {
    draftCards.push({
      id: `imp_manual_${Date.now()}`,
      selected: true,
      front: '',
      back: '',
      ipa: '',
      explanation: '',
      imageUrl: '',
      needsAi: false
    });
    renderPreviewTable();
  };

  // Nút AI điền khuyết
  const aiEnrichBtn = document.getElementById('qi-ai-enrich-btn');
  aiEnrichBtn.onclick = async () => {
    if (draftCards.length === 0) return;
    aiEnrichBtn.disabled = true;
    try {
      draftCards = await enrichDraftCardsWithAI(draftCards, (msg) => setStatus(msg, 'sky'));
      renderPreviewTable();
      setStatus('✅ AI đã bổ sung xong Nghĩa, IPA và Ghi chú!', 'emerald');
    } catch (err) {
      setStatus(`❌ Lỗi AI: ${err.message}`, 'rose');
    } finally {
      aiEnrichBtn.disabled = false;
    }
  };

  // Nút AI trích xuất từ đoạn văn bản giáo trình
  const aiExtractBtn = document.getElementById('qi-ai-extract-btn');
  aiExtractBtn.onclick = async () => {
    const source = pasteArea.value.trim() || rawSourceText;
    if (!source) {
      setStatus('⚠️ Hãy tải file hoặc dán đoạn văn bản vào ô bên phải trước khi gọi AI lọc từ nhé.', 'amber');
      return;
    }
    aiExtractBtn.disabled = true;
    setStatus('⏳ AI đang đọc tài liệu và rút trích thuật ngữ quan trọng...', 'sky');
    try {
      const extracted = await extractVocabFromPassageWithAI(source, 25);
      draftCards = extracted;
      renderPreviewTable();
      setStatus(`✅ AI đã rút trích được ${draftCards.length} thuật ngữ kèm nghĩa & IPA!`, 'emerald');
    } catch (err) {
      setStatus(`❌ Lỗi AI: ${err.message}`, 'rose');
    } finally {
      aiExtractBtn.disabled = false;
    }
  };

  document.getElementById('qi-dup-policy').onchange = (e) => {
    duplicatePolicy = e.target.value;
  };

  // Lưu chính thức vào kho quizItems
  commitBtn.onclick = () => {
    const validCards = getValidSelectedCards();
    if (validCards.length === 0) return;

    const finalUnit = String(targetUnitInput.value || 'Unit 1').trim() || 'Unit 1';
    let folderChanged = false;
    if (!customFolders.includes(finalUnit)) {
      customFolders.push(finalUnit);
      folderChanged = true;
    }

    let addedCount = 0;
    let updatedCount = 0;

    validCards.forEach((c) => {
      const f = c.front.trim();
      const b = c.back.trim();
      const ipa = c.ipa.trim();
      const exp = c.explanation.trim();
      const key = f.toLowerCase();
      const existing = existingFrontMap.get(key);

      if (existing) {
        if (duplicatePolicy === 'skip') return;
        if (duplicatePolicy === 'overwrite') {
          existing.back = b;
          if (ipa) existing.ipa = ipa;
          if (exp) existing.explanation = exp;
          existing.topic = finalUnit;
          updatedCount++;
          return;
        }
      }

      quizItems.push({
        id: nextCardId(),
        front: f,
        back: b,
        ipa,
        explanation: exp,
        sourceLabel: 'Nhập từ file / tài liệu',
        topic: finalUnit,
        imageUrl: c.imageUrl || '',
        mastery: 0
      });
      addedCount++;
    });

    if (folderChanged) saveCustomFolders(false);
    saveQuizDeck(true);
    setActiveUnitFolder(finalUnit);
    setSelectedDetailCardId(null);
    resetInteractiveModes();
    closeModal();
    triggerQuizRender();

    window.alert(`Đã lưu thành công vào "${finalUnit}": thêm mới ${addedCount} từ${updatedCount > 0 ? `, cập nhật ${updatedCount} từ` : ''}!`);
  };
}
