// Trợ lý Gemini mini nổi góc màn hình — lưu API Key cục bộ trên trình duyệt (localStorage)
const GEMINI_KEY_STORAGE = 'dtgetsinh_gemini_api_key_v1';
const GEMINI_MODEL_STORAGE = 'dtgetsinh_gemini_model_v1';
const GEMINI_AVATAR_STORAGE = 'dtgetsinh_gemini_avatar_v1';
const DEFAULT_AVATAR_SRC = './AIassistant/ai-avatar.jpg';
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
const replyCache = new Map(); // câu hỏi + ngữ cảnh giống hệt -> trả ngay, không gọi API lại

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

function getSavedAvatar() {
  try { return localStorage.getItem(GEMINI_AVATAR_STORAGE) || DEFAULT_AVATAR_SRC; } catch { return DEFAULT_AVATAR_SRC; }
}

function saveAvatar(dataUrl) {
  try {
    if (dataUrl) localStorage.setItem(GEMINI_AVATAR_STORAGE, dataUrl);
    else localStorage.removeItem(GEMINI_AVATAR_STORAGE);
  } catch {}
}

function resizeAvatarToDataURL(file, maxSize = 180) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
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

// Chế độ dự phòng khi chưa có API key: dùng ngữ cảnh câu đang xem + lời giải sẵn có,
// không bịa kiến thức ngoài màn hình. Có key thì vẫn dùng Gemini như cũ.
function offlineTutorReply(userPrompt, attachContext) {
  const ctx = attachContext ? extractCurrentStudyContext() : '';
  const lines = [];
  const explanationMatch = ctx.match(/Giải thích[^:\n]*:\s*([\s\S]{0,600})/);
  const questionMatch = ctx.match(/Câu hỏi đang xem:\n([\s\S]{0,500})/);
  lines.push('Tớ đang ở **chế độ dự phòng** (chưa có Gemini API Key) nên chỉ phân tích dựa trên nội dung đang hiện trên màn hình thôi nha.');
  if (questionMatch) {
    lines.push(`**Câu cậu đang xem:**\n${questionMatch[1].trim().slice(0, 400)}`);
  }
  if (explanationMatch) {
    lines.push(`**Lời giải của đề:** ${explanationMatch[1].trim().slice(0, 500)}`);
    lines.push('Cách nhớ: gạch chân từ khóa trong lời giải, rồi tự nói lại vì sao 3 phương án còn lại sai. Câu này sẽ vào sổ tay câu sai và được hẹn ôn lại nếu cậu làm sai.');
  } else if (questionMatch) {
    lines.push('Đề chưa có lời giải sẵn cho câu này. Cậu thử: 1) gạch từ khóa trong đề, 2) loại phương án chứa từ tuyệt đối như "luôn luôn/không bao giờ" nếu không chắc, 3) chọn đáp án khớp nhất với định nghĩa gốc.');
  } else {
    lines.push(`Cậu hỏi: "${userPrompt.slice(0, 200)}"\nMở một câu hỏi hoặc thẻ từ rồi bấm hỏi lại, tớ sẽ bám đúng nội dung đó. Muốn tớ giải thích sâu mọi chủ đề thì dán Gemini API Key trong ⚙️ Cài đặt (miễn phí ở Google AI Studio).`);
  }
  return lines.join('\n\n');
}

async function callGeminiAPI(userPrompt, attachContext, onChunk) {
  const apiKey = getSavedKey();
  if (!apiKey) {
    return offlineTutorReply(userPrompt, attachContext);
  }

  const contextText = attachContext ? extractCurrentStudyContext() : '';
  const finalUserMessage = contextText
    ? `[Ngữ cảnh học tập hiện tại trên màn hình]\n${contextText}\n\n[Câu hỏi của mình]\n${userPrompt}`
    : userPrompt;

  // Cache trong phiên: hỏi lại đúng câu + đúng ngữ cảnh (vd bấm chip gợi ý) thì hiện ngay.
  const cacheKey = chatHistory.length === 0 ? finalUserMessage : '';
  if (cacheKey && replyCache.has(cacheKey)) {
    const cached = replyCache.get(cacheKey);
    if (onChunk) onChunk(cached);
    chatHistory.push({ role: 'user', parts: [{ text: finalUserMessage }] });
    chatHistory.push({ role: 'model', parts: [{ text: cached }] });
    return cached;
  }

  // Lịch sử ngắn + cắt mỗi lượt: prompt nhỏ thì model bắt đầu trả lời nhanh hơn.
  const trimPart = (t) => (t.length > 800 ? t.slice(0, 800) + '…' : t);
  const contents = [
    ...chatHistory.slice(-6).map(m => ({ role: m.role, parts: m.parts.map(part => ({ text: trimPart(part.text || '') })) })),
    { role: 'user', parts: [{ text: finalUserMessage }] }
  ];

  const systemInstruction = {
    parts: [{
      text: 'Tên của tớ là dt mini — trợ lý học tập AI được phát triển riêng cho ứng dụng dtgetSinh (hỗ trợ ôn thi trắc nghiệm Sinh học, Hóa học, Giải phẫu, Sinh lý, Lý sinh và tiếng Anh y khoa/từ vựng). Trong mọi cuộc trò chuyện, tớ LUÔN tự xưng là "tớ" và gọi người dùng là "cậu" một cách tự nhiên, thân thiện, gần gũi (tuyệt đối không xưng "tôi/mình/em" hay gọi "bạn/anh/chị"). Hãy trả lời ngắn gọn, súc tích, dễ hiểu, trình bày rõ ràng theo ý chính. Nếu cậu ấy hỏi về câu trắc nghiệm hoặc từ vựng đang mở, tớ sẽ giải thích tại sao đáp án đúng, phân tích bẫy sai (nếu có) và gợi ý mẹo nhớ nhanh.'
    }]
  };

  const preferred = getSavedModel();
  const modelsToTry = [preferred, ...DEFAULT_MODELS.filter(m => m !== preferred)];
  let lastError = 'Không thể kết nối Gemini.';

  for (const model of modelsToTry) {
    // thinkingLevel LOW + giới hạn độ dài: chữ đầu tiên ra sớm, câu trả lời không lê thê.
    for (const useThinking of [true, false]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      let reply = '';
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction,
            contents,
            generationConfig: {
              maxOutputTokens: 700,
              ...(useThinking ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {})
            }
          })
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          lastError = data?.error?.message || `Lỗi HTTP ${res.status}`;
          clearTimeout(timer);
          if (res.status === 400 && useThinking) continue; // model không nhận thinkingLevel -> thử lại không có
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            throw new Error(lastError); // sai key/request: dừng, không thử model khác cho đỡ chờ
          }
          break; // 404/429/5xx: chuyển model dự phòng
        }

        // Đọc SSE, hiện chữ dần ngay khi model nhả từng đoạn.
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            try {
              const chunk = JSON.parse(line.slice(5).trim());
              const text = chunk?.candidates?.[0]?.content?.parts
                ?.filter(part => !part.thought)
                .map(part => part.text || '')
                .join('') || '';
              if (text) {
                reply += text;
                if (onChunk) onChunk(reply);
              }
            } catch {}
          }
        }
        clearTimeout(timer);
        reply = reply.trim();
        if (!reply) { lastError = 'Gemini không trả về nội dung.'; break; }

        chatHistory.push({ role: 'user', parts: [{ text: finalUserMessage }] });
        chatHistory.push({ role: 'model', parts: [{ text: reply }] });
        if (cacheKey) {
          if (replyCache.size >= 30) replyCache.delete(replyCache.keys().next().value);
          replyCache.set(cacheKey, reply);
        }
        return reply;
      } catch (err) {
        clearTimeout(timer);
        if (reply.trim()) return reply.trim(); // đã hiện một phần rồi thì giữ, không gọi lại từ đầu
        if (err && err.name === 'AbortError') lastError = 'Gemini trả lời quá lâu (45 giây), cậu thử hỏi lại ngắn hơn nhé.';
        else if (err && /API key|API_KEY|permission|invalid/i.test(err.message || '')) throw err;
        else lastError = (err && err.message) || lastError;
        break; // lỗi mạng/timeout: chuyển model dự phòng
      }
    }
  }

  throw new Error(lastError);
}

function injectGeminiWidget() {
  if (document.getElementById('gemini-tutor-root')) return;

  const style = document.createElement('style');
  style.textContent = `
    /* Thi thật: ẩn hẳn trợ lý AI, không cho che nút Nộp bài hay hỗ trợ làm bài. */
    body.dtg-strict-exam #gemini-tutor-root {
      display: none !important;
    }
    #gemini-tutor-root {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 45;
      font-family: inherit;
      touch-action: none;
    }
    #gemini-tutor-fab {
      width: 56px;
      height: 56px;
      padding: 0;
      border-radius: 9999px;
      background: #ffffff;
      border: 2.5px solid #f472b6;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      cursor: grab;
      user-select: none;
      -webkit-user-select: none;
      box-shadow: 0 10px 26px rgba(194, 65, 122, 0.32);
      transition: transform 0.18s ease, box-shadow 0.18s ease;
    }
    #gemini-tutor-fab:hover {
      transform: scale(1.07);
      box-shadow: 0 14px 30px rgba(194, 65, 122, 0.42);
    }
    #gemini-tutor-fab.is-dragging {
      cursor: grabbing;
      transform: scale(1.1);
      transition: none;
    }
    #gemini-tutor-fab img {
      width: 100%;
      height: 100%;
      border-radius: 9999px;
      object-fit: cover;
      pointer-events: none;
      user-drag: none;
      -webkit-user-drag: none;
    }
    #gemini-tutor-panel {
      position: absolute;
      right: 0;
      bottom: 66px;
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
          <img id="gem-header-avatar" src="${getSavedAvatar()}" alt="Avatar" class="w-6 h-6 rounded-full object-cover border border-pink-400">
          <div>
            <p class="text-xs font-extrabold leading-tight">dt mini</p>
            <p id="gem-status-sub" class="text-[10px] opacity-80">Hỏi nhanh bài học & từ vựng</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="gem-btn-clear" class="liquid-pill px-2 py-1 rounded-lg text-[10px] font-bold" title="Xóa đoạn chat">🗑️</button>
          <button type="button" id="gem-btn-key-toggle" class="liquid-pill px-2.5 py-1 rounded-lg text-[10px] font-bold" title="Cài đặt API Key & Avatar">⚙️ Cài đặt</button>
          <button type="button" id="gem-btn-close" class="liquid-pill w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center" title="Thu gọn">✕</button>
        </div>
      </div>

      <!-- Khung Cài đặt API Key & Đổi Avatar -->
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
            <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Nhanh nhất)</option>
            <option value="gemini-3.8-flash">gemini-3.8-flash (Thông minh hơn)</option>
            <option value="gemini-flash-latest">gemini-flash-latest</option>
          </select>
        </div>
        <div class="pt-1.5 border-t border-pink-200/70 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <img id="gem-settings-avatar-preview" src="${getSavedAvatar()}" alt="Preview" class="w-8 h-8 rounded-full object-cover border border-pink-400 shrink-0">
            <div class="min-w-0">
              <p class="text-[10.5px] font-extrabold truncate">Ảnh đại diện trợ lý</p>
              <p class="text-[9.5px] opacity-75 truncate">Đổi ảnh trực tiếp không cần sửa code</p>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <label class="liquid-pill px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer">
              🖼️ Chọn ảnh
              <input type="file" id="gem-avatar-file-input" accept="image/*" class="hidden">
            </label>
            <button type="button" id="gem-avatar-reset-btn" class="liquid-pill px-2 py-1 rounded-lg text-[10px] font-bold" title="Khôi phục ảnh mặc định">↺</button>
          </div>
        </div>
      </div>

      <!-- Khung tin nhắn -->
      <div id="gemini-chat-messages"></div>

      <!-- Gợi ý hỏi nhanh -->
      <div class="gem-chip-row shrink-0">
        <button type="button" class="gem-quick-chip liquid-pill" data-gem-prompt="Giải thích ngắn gọn nội dung / câu hỏi đang hiển thị trên màn hình giúp tớ với.">💡 Giải thích bài đang xem</button>
        <button type="button" class="gem-quick-chip liquid-pill" data-gem-prompt="Cho tớ mẹo ghi nhớ nhanh và ví dụ thực tế cho phần này nha.">🧠 Mẹo nhớ nhanh</button>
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

    <button type="button" id="gemini-tutor-fab" title="Hỏi trợ lý AI" aria-label="Mở trợ lý AI">
      <img id="gem-fab-avatar-img" src="${getSavedAvatar()}" alt="Trợ lý AI">
    </button>
  `;
  document.body.appendChild(root);

  const fab = document.getElementById('gemini-tutor-fab');
  const fabAvatarImg = document.getElementById('gem-fab-avatar-img');
  const headerAvatarImg = document.getElementById('gem-header-avatar');
  const settingsAvatarPreview = document.getElementById('gem-settings-avatar-preview');
  const panel = document.getElementById('gemini-tutor-panel');
  const closeBtn = document.getElementById('gem-btn-close');
  const clearBtn = document.getElementById('gem-btn-clear');
  const keyToggleBtn = document.getElementById('gem-btn-key-toggle');
  const keyDrawer = document.getElementById('gem-key-drawer');
  const keyInput = document.getElementById('gem-api-key-input');
  const saveKeyBtn = document.getElementById('gem-btn-save-key');
  const modelSelect = document.getElementById('gem-model-select');
  const avatarFileInput = document.getElementById('gem-avatar-file-input');
  const avatarResetBtn = document.getElementById('gem-avatar-reset-btn');
  const messagesBox = document.getElementById('gemini-chat-messages');
  const chatForm = document.getElementById('gem-chat-form');
  const promptInput = document.getElementById('gem-prompt-input');
  const attachCtxCheckbox = document.getElementById('gem-attach-ctx');
  const statusSub = document.getElementById('gem-status-sub');

  keyInput.value = getSavedKey();
  modelSelect.value = getSavedModel();

  function syncAvatarImages(src) {
    const finalSrc = src || DEFAULT_AVATAR_SRC;
    fabAvatarImg.src = finalSrc;
    headerAvatarImg.src = finalSrc;
    settingsAvatarPreview.src = finalSrc;
  }

  [fabAvatarImg, headerAvatarImg, settingsAvatarPreview].forEach(img => {
    img.addEventListener('error', () => {
      if (img.src !== DEFAULT_AVATAR_SRC && !img.src.endsWith('/ai-avatar.jpg')) {
        saveAvatar('');
        syncAvatarImages(DEFAULT_AVATAR_SRC);
      }
    });
  });

  function refreshKeyIndicator() {
    const hasKey = Boolean(getSavedKey());
    statusSub.textContent = hasKey ? `Sẵn sàng • ${getSavedModel()}` : 'Chế độ dự phòng — dán API Key để hỏi sâu hơn';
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
      'helu cậu! tớ giỏi lắm. phần nào khó quá thì hỏi tớ nháa >⩊<  .    NHƯNG LƯU Ý : dt mini chỉ là trợ lý học tập, hong phải chuyên gia y khoa. Tớ sẽ cố gắng giải thích dễ hiểu, nhưng cậu vẫn nên kiểm tra lại thông tin từ sách giáo khoa hoặc nguồn đáng tin cậy nhé!',
      true,
    );
  }

  resetWelcome();
  refreshKeyIndicator();

  const FAB_POS_STORAGE = 'dtgetsinh_gemini_fab_pos_v1';
  let wasDragged = false;

  function updatePanelAnchor() {
    const rect = root.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (rect.left + rect.width / 2 < vw / 2) {
      panel.style.left = '0px';
      panel.style.right = 'auto';
    } else {
      panel.style.right = '0px';
      panel.style.left = 'auto';
    }

    if (rect.top + rect.height / 2 < vh / 2) {
      panel.style.top = '66px';
      panel.style.bottom = 'auto';
    } else {
      panel.style.bottom = '66px';
      panel.style.top = 'auto';
    }
  }

  function applyClampedPosition(leftPx, topPx, save = false) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const size = 56;
    const margin = 10;
    const clampedLeft = Math.max(margin, Math.min(vw - size - margin, leftPx));
    const clampedTop = Math.max(margin, Math.min(vh - size - margin, topPx));

    root.style.left = `${clampedLeft}px`;
    root.style.top = `${clampedTop}px`;
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    updatePanelAnchor();

    if (save) {
      try {
        localStorage.setItem(FAB_POS_STORAGE, JSON.stringify({ left: clampedLeft, top: clampedTop }));
      } catch {}
    }
  }

  try {
    const savedPos = JSON.parse(localStorage.getItem(FAB_POS_STORAGE) || 'null');
    if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      applyClampedPosition(savedPos.left, savedPos.top, false);
    }
  } catch {}

  let dragStartX = 0;
  let dragStartY = 0;
  let originLeft = 0;
  let originTop = 0;
  let isPointerDown = false;

  fab.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isPointerDown = true;
    wasDragged = false;
    const rect = root.getBoundingClientRect();
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    originLeft = rect.left;
    originTop = rect.top;
    fab.setPointerCapture(e.pointerId);
  });

  fab.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!wasDragged && Math.hypot(dx, dy) > 5) {
      wasDragged = true;
      fab.classList.add('is-dragging');
    }
    if (wasDragged) {
      applyClampedPosition(originLeft + dx, originTop + dy, false);
    }
  });

  const endDrag = (e) => {
    if (!isPointerDown) return;
    isPointerDown = false;
    fab.classList.remove('is-dragging');
    if (fab.hasPointerCapture && fab.hasPointerCapture(e.pointerId)) {
      fab.releasePointerCapture(e.pointerId);
    }
    if (wasDragged) {
      const rect = root.getBoundingClientRect();
      applyClampedPosition(rect.left, rect.top, true);
    }
  };

  fab.addEventListener('pointerup', endDrag);
  fab.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', () => {
    if (root.style.left) {
      const rect = root.getBoundingClientRect();
      applyClampedPosition(rect.left, rect.top, true);
    }
  });

  fab.addEventListener('click', () => {
    if (wasDragged) {
      wasDragged = false;
      return;
    }
    const willOpen = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      updatePanelAnchor();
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

  avatarFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToDataURL(file, 180);
      saveAvatar(dataUrl);
      syncAvatarImages(dataUrl);
      appendMessage('ai', '🎀 Đã đổi ảnh đại diện mới cho dt mini rùi nè >⩊<');
    } catch {
      appendMessage('ai', '⚠️ Không đọc được file ảnh này, cậu thử chọn ảnh PNG/JPG khác nhé.');
    } finally {
      avatarFileInput.value = '';
    }
  });

  avatarResetBtn.addEventListener('click', () => {
    saveAvatar('');
    syncAvatarImages(DEFAULT_AVATAR_SRC);
    appendMessage('ai', '↺ Đã khôi phục ảnh đại diện mặc định.');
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


    promptInput.value = '';
    appendMessage('user', text, false);
    const loadingBubble = appendMessage('ai', '⏳ dt mini đang suy nghĩ...', false);

    isSending = true;
    let rafPending = false;
    let streamedText = '';
    const onChunk = (partial) => {
      streamedText = partial;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        loadingBubble.textContent = streamedText;
        messagesBox.scrollTop = messagesBox.scrollHeight;
      });
    };
    try {
      const reply = await callGeminiAPI(text, attachCtxCheckbox.checked, onChunk);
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