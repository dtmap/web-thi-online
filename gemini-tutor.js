// Trợ lý Gemini mini nổi góc màn hình — lưu API Key cục bộ trên trình duyệt (localStorage)
const GEMINI_KEY_STORAGE = 'dtgetsinh_gemini_api_key_v1';
const GEMINI_MODEL_STORAGE = 'dtgetsinh_gemini_model_v1';
const DEFAULT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

let chatHistory = [];
let isSending = false;

function getSavedKey() {
  try { return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim(); } catch { return ''; }
}

function saveKey(key) {
  try {
    const clean = (key || '').trim();
    if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {}
}

function getSavedModel() {
  try { return localStorage.getItem(GEMINI_MODEL_STORAGE) || DEFAULT_MODELS[0]; } catch { return DEFAULT_MODELS[0]; }
}

function saveModel(model) {
  try { localStorage.setItem(GEMINI_MODEL_STORAGE, model); } catch {}
}

// Tự động lấy ngữ cảnh đang hiển thị trên màn hình (thẻ từ vựng, câu trắc nghiệm, hoặc đoạn văn bản đang bôi đen)
function extractCurrentStudyContext() {
  const parts = [];

  // 1. Đoạn văn bản người dùng đang bôi đen (nếu có)
  const sel = window.getSelection ? String(window.getSelection()).trim() : '';
  if (sel && sel.length >= 2 && sel.length <= 1500) {
    parts.push(`Đoạn đang chọn trên màn hình:\n"${sel}"`);
  }

  // 2. Nếu đang ở Không gian Quiz (Flashcard / Learn / Spell / Match...)
  const quizContainer = document.getElementById('quiz-mode-container');
  if (quizContainer && !quizContainer.classList.contains('hidden')) {
    const stage = document.getElementById('quiz-stage');
    if (stage) {
      const text = (stage.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
      if (text) {
        parts.push(`Nội dung đang mở trong Không gian Quiz:\n${text.slice(0, 1200)}`);
      }
    }
  }

  // 3. Nếu đang ở Phòng thi / Luyện tập Azota
  const examRoom = document.getElementById('exam-room-container');
  if (examRoom && !examRoom.classList.contains('hidden')) {
    const title = document.getElementById('room-exam-title')?.innerText?.trim();
    const area = document.getElementById('room-questions-area');
    if (title) parts.push(`Đề đang làm: ${title}`);
    if (area) {
      // Tìm câu hỏi đang nằm gần giữa khung nhìn nhất
      const cards = Array.from(area.children);
      const areaRect = area.getBoundingClientRect();
      const midY = areaRect.top + areaRect.height * 0.35;
      let visibleCard = cards.find(c => {
        const r = c.getBoundingClientRect();
        return r.top <= midY && r.bottom >= areaRect.top + 20;
      }) || cards[0];
      if (visibleCard) {
        const qText = (visibleCard.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
        if (qText) parts.push(`Câu hỏi đang xem:\n${qText.slice(0, 1200)}`);
      }
    }
  }

  return parts.join('\n\n---\n\n');
}

function formatLiteMarkdown(text) {
  const escaped = (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped
    .replace(/```([\s\S]*?)```/g, '<pre class="p-2 rounded-xl bg-black/10 text-[11px] overflow-x-auto my-1.5 whitespace-pre-wrap">$1</pre>')
    .replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 text-[11px] font-mono">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

async function callGeminiAPI(userPrompt, attachContext) {
  const apiKey = getSavedKey();
  if (!apiKey) {
    throw new Error('NO_KEY');
  }

  const contextText = attachContext ? extractCurrentStudyContext() : '';
  const finalUserMessage = contextText
    ? `[Ngữ cảnh học tập hiện tại trên màn hình]\n${contextText}\n\n[Câu hỏi của mình]\n${userPrompt}`
    : userPrompt;

  const contents = [
    ...chatHistory.slice(-8),
    { role: 'user', parts: [{ text: finalUserMessage }] }
  ];

  const systemInstruction = {
    parts: [{
      text: 'Bạn là trợ lý học tập thông minh tích hợp trong ứng dụng dtgetSinh (hỗ trợ ôn thi trắc nghiệm Sinh học, Hóa học, Giải phẫu, Sinh lý, Lý sinh và tiếng Anh y khoa/từ vựng). Hãy trả lời ngắn gọn, súc tích, dễ hiểu, trình bày rõ ràng theo ý chính. Nếu người dùng hỏi về câu trắc nghiệm hoặc từ vựng đang mở, hãy giải thích tại sao đáp án đúng, phân tích bẫy sai (nếu có) và gợi ý mẹo nhớ nhanh.'
    }]
  };

  const preferred = getSavedModel();
  const modelsToTry = [preferred, ...DEFAULT_MODELS.filter(m => m !== preferred)];
  let lastError = 'Không thể kết nối Gemini.';

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction,
        contents
      })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const reply = data?.candidates?.[0]?.content?.parts
        ?.map(p => p.text || '')
        .join('')
        .trim();
      if (!reply) throw new Error('Gemini không trả về nội dung.');

      chatHistory.push({ role: 'user', parts: [{ text: finalUserMessage }] });
      chatHistory.push({ role: 'model', parts: [{ text: reply }] });
      return reply;
    }

    lastError = data?.error?.message || `Lỗi HTTP ${res.status}`;
    // Nếu lỗi sai API key thì dừng luôn, không cần thử model dự phòng
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      break;
    }
  }

  throw new Error(lastError);
}

function injectGeminiWidget() {
  if (document.getElementById('gemini-tutor-root')) return;

  const style = document.createElement('style');
  style.textContent = `
    #gemini-tutor-root {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 45;
      font-family: inherit;
    }
    #gemini-tutor-fab {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 10px 15px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 10px 26px rgba(194, 65, 122, 0.25);
      transition: transform 0.18s ease, box-shadow 0.18s ease;
    }
    #gemini-tutor-fab:hover {
      transform: translateY(-2px);
    }
    #gemini-tutor-panel {
      position: absolute;
      right: 0;
      bottom: 52px;
      width: 370px;
      max-width: calc(100vw - 24px);
      height: 490px;
      max-height: calc(100vh - 96px);
      display: flex;
      flex-direction: column;
      border-radius: 24px;
      overflow: hidden;
      box-shadow: 0 20px 50px rgba(107, 47, 69, 0.24);
    }
    #gemini-tutor-panel.hidden {
      display: none !important;
    }
    #gemini-chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .gem-msg {
      max-width: 88%;
      padding: 9px 12px;
      border-radius: 16px;
      font-size: 12px;
      line-height: 1.5;
      word-break: break-word;
    }
    .gem-msg-user {
      align-self: flex-end;
      background: linear-gradient(135deg, #ffc2d6, #ff9ebb);
      border: 1.5px solid #cc5f84;
      color: #6b2f45;
      font-weight: 600;
      border-bottom-right-radius: 4px;
    }
    .gem-msg-ai {
      align-self: flex-start;
      background: rgba(255, 255, 255, 0.88);
      border: 1.5px solid rgba(229, 138, 165, 0.65);
      color: #6b2f45;
      border-bottom-left-radius: 4px;
    }
    .gem-chip-row {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding: 6px 12px 2px;
      scrollbar-width: none;
    }
    .gem-chip-row::-webkit-scrollbar { display: none; }
    .gem-quick-chip {
      white-space: nowrap;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 9999px;
      cursor: pointer;
    }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'gemini-tutor-root';
  root.className = 'hidden';
  root.innerHTML = `
    <div id="gemini-tutor-panel" class="hidden ios26-liquid-glass ring-1 ring-white/30">
      <!-- Header -->
      <div class="px-4 py-3 border-b border-white/25 flex items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-base">🐰</span>
          <div>
            <p class="text-xs font-extrabold leading-tight">Trợ lý của cậu</p>
            <p id="gem-status-sub" class="text-[10px] opacity-80">Hỏi nhanh bài học & từ vựng</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="gem-btn-clear" class="liquid-pill px-2 py-1 rounded-lg text-[10px] font-bold" title="Xóa đoạn chat">🗑️</button>
          <button type="button" id="gem-btn-key-toggle" class="liquid-pill px-2.5 py-1 rounded-lg text-[10px] font-bold" title="Cài đặt API Key">🔑 Key</button>
          <button type="button" id="gem-btn-close" class="liquid-pill w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center" title="Thu gọn">✕</button>
        </div>
      </div>

      <!-- Khung nhập API Key -->
      <div id="gem-key-drawer" class="hidden p-3 border-b border-white/25 bg-white/40 space-y-2 shrink-0">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold">🔑 Gemini API Key (lưu trên máy bạn)</span>
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" class="text-[10px] font-bold underline">Lấy key miễn phí ↗</a>
        </div>
        <div class="flex gap-1.5">
          <input type="password" id="gem-api-key-input" placeholder="Dán AIzaSy... vào đây" class="liquid-input flex-1 px-2.5 py-1.5 text-xs outline-none">
          <button type="button" id="gem-btn-save-key" class="liquid-btn-primary px-3 py-1.5 text-xs font-bold">Lưu</button>
        </div>
        <div class="flex items-center justify-between gap-2 pt-0.5">
          <label class="text-[10px] font-bold opacity-80">Model:</label>
          <select id="gem-model-select" class="liquid-input px-2 py-1 text-[11px] font-semibold outline-none">
            <option value="gemini-3.8-flash">gemini-3.8-flash (Nhanh & thông minh)</option>
            <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Siêu nhẹ)</option>
            <option value="gemini-flash-latest">gemini-flash-latest</option>
          </select>
        </div>
      </div>

      <!-- Khung tin nhắn -->
      <div id="gemini-chat-messages"></div>

      <!-- Gợi ý hỏi nhanh -->
      <div class="gem-chip-row shrink-0">
        <button type="button" class="gem-quick-chip liquid-pill" data-gem-prompt="Giải thích ngắn gọn nội dung / câu hỏi đang hiển thị trên màn hình giúp mình.">💡 Giải thích bài đang xem</button>
        <button type="button" class="gem-quick-chip liquid-pill" data-gem-prompt="Cho mình mẹo ghi nhớ nhanh và ví dụ thực tế cho phần này.">🧠 Mẹo nhớ nhanh</button>
        <button type="button" class="gem-quick-chip liquid-pill" data-gem-prompt="Dịch nghĩa, phiên âm IPA và đặt 1 câu ví dụ y khoa dễ nhớ.">🇬🇧 Phân tích từ vựng</button>
      </div>

      <!-- Thanh nhập câu hỏi -->
      <form id="gem-chat-form" class="p-2.5 border-t border-white/25 space-y-1.5 shrink-0">
        <label class="flex items-center gap-1.5 text-[10px] font-bold opacity-85 cursor-pointer select-none px-1">
          <input type="checkbox" id="gem-attach-ctx" checked class="w-3.5 h-3.5">
          <span>Tự đính kèm câu hỏi / thẻ từ đang mở trên màn hình</span>
        </label>
        <div class="flex items-end gap-1.5">
          <textarea id="gem-prompt-input" rows="2" placeholder="Nhập câu hỏi cho tớ rùi nhấn Enter để gửi..." class="liquid-input flex-1 px-3 py-2 text-xs resize-none outline-none"></textarea>
          <button type="submit" id="gem-btn-send" class="liquid-btn-primary px-3.5 py-2.5 text-xs font-extrabold shrink-0">Gửi</button>
        </div>
      </form>
    </div>

    <button type="button" id="gemini-tutor-fab" class="liquid-btn-primary">
      <span>Hỏi dt ná>⩊<</span>
    </button>
  `;
  document.body.appendChild(root);

  const fab = document.getElementById('gemini-tutor-fab');
  const panel = document.getElementById('gemini-tutor-panel');
  const closeBtn = document.getElementById('gem-btn-close');
  const clearBtn = document.getElementById('gem-btn-clear');
  const keyToggleBtn = document.getElementById('gem-btn-key-toggle');
  const keyDrawer = document.getElementById('gem-key-drawer');
  const keyInput = document.getElementById('gem-api-key-input');
  const saveKeyBtn = document.getElementById('gem-btn-save-key');
  const modelSelect = document.getElementById('gem-model-select');
  const messagesBox = document.getElementById('gemini-chat-messages');
  const chatForm = document.getElementById('gem-chat-form');
  const promptInput = document.getElementById('gem-prompt-input');
  const attachCtxCheckbox = document.getElementById('gem-attach-ctx');
  const statusSub = document.getElementById('gem-status-sub');

  keyInput.value = getSavedKey();
  modelSelect.value = getSavedModel();

  function refreshKeyIndicator() {
    const hasKey = Boolean(getSavedKey());
    statusSub.textContent = hasKey ? `Sẵn sàng • ${getSavedModel()}` : 'Chưa nhập API Key (bấm 🔑 Key)';
    keyDrawer.classList.toggle('hidden', hasKey);
  }

  function appendMessage(role, htmlOrText, isHtml = false) {
    const div = document.createElement('div');
    div.className = `gem-msg ${role === 'user' ? 'gem-msg-user' : 'gem-msg-ai'}`;
    if (isHtml) div.innerHTML = htmlOrText;
    else div.textContent = htmlOrText;
    messagesBox.appendChild(div);
    messagesBox.scrollTop = messagesBox.scrollHeight;
    if (window.renderMathInElement && role === 'ai') {
      try {
        window.renderMathInElement(div, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      } catch {}
    }
    return div;
  }

  function resetWelcome() {
    chatHistory = [];
    messagesBox.innerHTML = '';
    appendMessage(
      'ai',
      'helu cậu! tớ có thể đọc trực tiếp thẻ từ vựng hoặc câu trắc nghiệm cậu đang mở để giải thích nhanh. Bấm <strong>🔑 Key</strong> phía trên để dán API Key lần đầu nhá ✨',
      true
    );
  }

  resetWelcome();
  refreshKeyIndicator();

  fab.addEventListener('click', () => {
    const willOpen = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      refreshKeyIndicator();
      setTimeout(() => promptInput.focus(), 50);
    }
  });

  closeBtn.addEventListener('click', () => panel.classList.add('hidden'));
  clearBtn.addEventListener('click', () => resetWelcome());

  keyToggleBtn.addEventListener('click', () => {
    keyDrawer.classList.toggle('hidden');
  });

  saveKeyBtn.addEventListener('click', () => {
    saveKey(keyInput.value);
    saveModel(modelSelect.value);
    refreshKeyIndicator();
    appendMessage('ai', getSavedKey() ? '✅ Đã lưu Gemini API Key trên trình duyệt của cậu!' : '🗑️ Đã xóa API Key.');
  });

  modelSelect.addEventListener('change', () => {
    saveModel(modelSelect.value);
    refreshKeyIndicator();
  });

  root.querySelectorAll('[data-gem-prompt]').forEach(chip => {
    chip.addEventListener('click', () => {
      promptInput.value = chip.getAttribute('data-gem-prompt') || '';
      chatForm.requestSubmit();
    });
  });

  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      chatForm.requestSubmit();
    }
  });

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSending) return;
    const text = promptInput.value.trim();
    if (!text) return;

    if (!getSavedKey()) {
      keyDrawer.classList.remove('hidden');
      keyInput.focus();
      appendMessage('ai', '⚠️ Cậu dán Gemini API Key vào ô phía trên rồi bấm **Lưu** trước nhé!', true);
      return;
    }

    promptInput.value = '';
    appendMessage('user', text, false);
    const loadingBubble = appendMessage('ai', '⏳ Gemini đang suy nghĩ...', false);

    isSending = true;
    try {
      const reply = await callGeminiAPI(text, attachCtxCheckbox.checked);
      loadingBubble.innerHTML = formatLiteMarkdown(reply);
      if (window.renderMathInElement) {
        window.renderMathInElement(loadingBubble, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      }
    } catch (err) {
      loadingBubble.textContent = `❌ Lỗi: ${err.message || err}`;
    } finally {
      isSending = false;
      messagesBox.scrollTop = messagesBox.scrollHeight;
    }
  });

  // Chỉ hiện nút Hỏi Gemini sau khi đã đăng nhập (khi auth-container đang ẩn)
  function syncVisibilityWithAuth() {
    const authEl = document.getElementById('auth-container');
    const isLoggedIn = Boolean(authEl && authEl.classList.contains('hidden'));
    root.classList.toggle('hidden', !isLoggedIn);
    if (!isLoggedIn) panel.classList.add('hidden');
  }

  syncVisibilityWithAuth();
  const authEl = document.getElementById('auth-container');
  if (authEl) {
    new MutationObserver(syncVisibilityWithAuth).observe(authEl, {
      attributes: true,
      attributeFilter: ['class']
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectGeminiWidget);
} else {
  injectGeminiWidget();
}
