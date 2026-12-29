// Trợ lý Gemini mini nổi góc màn hình — lưu API Key cục bộ trên trình duyệt (localStorage)
const GEMINI_KEY_STORAGE = 'dtgetsinh_gemini_api_key_v1';
const GEMINI_MODEL_STORAGE = 'dtgetsinh_gemini_model_v1';
const GEMINI_AVATAR_STORAGE = 'dtgetsinh_gemini_avatar_v1';
const DEFAULT_AVATAR_SRC = './AIassistant/ai-avatar.jpg';
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
const replyCache = new Map(); // câu hỏi + ngữ cảnh giống hệt -> trả ngay, không gọi API lại

let chatHistory = [];
let isSending = false;
let currentAbort = null;
let stopRequested = false;
let pendingChipCacheable = false;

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


// Nhận diện khu/bài đang học để gợi ý chip đúng ngữ cảnh, không cần sửa các khu khác.
function gemIsVisible(el) {
  return Boolean(el && !el.classList.contains('hidden') && el.getClientRects().length);
}
function detectStudyZone() {
  const path = (location.pathname + location.hash).toLowerCase();
  if (path.includes('nihongo')) return { id: 'nihongo', label: 'Nihongo' };
  if (path.includes('anatomy') || path.includes('giai-phau') || path.includes('giaiphau')) return { id: 'anatomy', label: 'Giải phẫu' };
  if (gemIsVisible(document.getElementById('exam-room-container'))) {
    const practice = document.getElementById('timer-box')?.classList.contains('hidden');
    return { id: 'azota-room', label: practice ? 'Azota · Luyện tập' : 'Azota · Phòng thi' };
  }
  if (gemIsVisible(document.getElementById('quiz-mode-container'))) return { id: 'quiz', label: 'Quiz' };
  if (gemIsVisible(document.getElementById('dashboard-container'))) {
    const tabs = [['section-create', 'Soạn đề'], ['section-history', 'Lịch sử'], ['section-wrong', 'Sổ tay câu sai'], ['section-exams', 'Danh sách đề']];
    const tab = tabs.find(([id]) => gemIsVisible(document.getElementById(id)));
    return { id: 'azota-' + (tab ? tab[0].replace('section-', '') : 'exams'), label: 'Azota' + (tab ? ' · ' + tab[1] : '') };
  }
  if (gemIsVisible(document.getElementById('home-container'))) {
    const slide = document.getElementById('lobby')?.dataset?.slide;
    const names = ['Azota', 'Quiz', 'Nihongo', 'Giải phẫu'];
    const name = names[Number(slide)] || '';
    return { id: 'lobby-' + (slide ?? 'x'), label: 'Sảnh' + (name ? ' · ' + name : '') };
  }
  return { id: 'lobby-x', label: 'Sảnh' };
}
const GEM_CHIPS = {
  'azota-room': [
    ['💡 Giải thích câu đang xem', 'Giải thích ngắn gọn câu hỏi đang hiển thị trên màn hình: vì sao đáp án đúng đúng, các phương án còn lại sai ở đâu.'],
    ['🧠 Mẹo nhớ nhanh', 'Cho tớ mẹo ghi nhớ nhanh và 1 ví dụ thực tế cho câu đang xem nha.'],
    ['🎯 Bẫy của câu này', 'Câu đang xem có bẫy nào dễ sập không? Chỉ tớ dấu hiệu nhận biết để lần sau không sai nữa.'],
  ],
  'azota-exams': [
    ['📋 Nên ôn đề nào trước?', 'Tớ đang ở danh sách đề Azota. Gợi ý cách chọn đề ôn theo thứ tự ưu tiên và cách chia buổi ôn hiệu quả.'],
    ['🧠 Cách ôn không quên', 'Chỉ tớ cách ôn trắc nghiệm để nhớ lâu: làm bài, xem lời giải và ôn lại câu sai thế nào cho đúng nhịp?'],
    ['💡 Giải thích bài đang xem', 'Giải thích ngắn gọn nội dung đang hiển thị trên màn hình giúp tớ với.'],
  ],
  'azota-create': [
    ['✍️ Soạn câu hỏi hay', 'Gợi ý cách soạn 1 câu trắc nghiệm hay: đề rõ, phương án nhiễu hợp lý và lời giải ngắn gọn.'],
    ['🎯 Phương án nhiễu', 'Làm sao viết phương án nhiễu đủ lừa nhưng vẫn công bằng? Cho tớ ví dụ cụ thể.'],
    ['💡 Giải thích bài đang xem', 'Giải thích ngắn gọn nội dung đang hiển thị trên màn hình giúp tớ với.'],
  ],
  'azota-history': [
    ['📈 Đọc kết quả ôn tập', 'Tớ đang xem lịch sử làm bài. Chỉ tớ cách đọc kết quả để biết mình yếu phần nào và ôn tiếp ra sao.'],
    ['🧠 Kế hoạch ôn lại', 'Gợi ý kế hoạch ôn lại các đề đã làm để điểm tăng dần mà không bị quá tải.'],
    ['💡 Giải thích bài đang xem', 'Giải thích ngắn gọn nội dung đang hiển thị trên màn hình giúp tớ với.'],
  ],
  'azota-wrong': [
    ['🔁 Ôn câu sai cho nhớ', 'Tớ đang ở sổ tay câu sai. Chỉ tớ cách ôn các câu này để không sai lại, kèm mẹo nhớ nhanh.'],
    ['🎯 Vì sao hay sai?', 'Phân tích các kiểu sai phổ biến khi làm trắc nghiệm và cách tự kiểm tra trước khi chọn đáp án.'],
    ['💡 Giải thích bài đang xem', 'Giải thích ngắn gọn nội dung đang hiển thị trên màn hình giúp tớ với.'],
  ],
  quiz: [
    ['🇬🇧 Phân tích từ đang học', 'Phân tích từ/thẻ đang hiển thị: nghĩa tiếng Việt, phiên âm IPA, từ phái sinh và 1 câu ví dụ y khoa dễ nhớ.'],
    ['🧠 Mẹo nhớ từ này', 'Cho tớ mẹo ghi nhớ nhanh từ đang học, gắn với hình ảnh hoặc gốc từ cho dễ thuộc.'],
    ['✏️ Đặt câu ví dụ', 'Đặt 3 câu ví dụ ngắn dùng từ đang học trong ngữ cảnh phục hồi chức năng.'],
  ],
  nihongo: [
    ['🇯🇵 Giải thích bài đang học', 'Giải thích ngắn gọn nội dung tiếng Nhật đang hiển thị: nghĩa, cách đọc và cách dùng trong câu.'],
    ['🧠 Mẹo nhớ kanji/từ này', 'Cho tớ mẹo ghi nhớ nhanh chữ/từ tiếng Nhật đang học, kèm ví dụ câu ngắn.'],
    ['🗣️ Luyện nói 1 câu', 'Cho tớ 1 câu tiếng Nhật ngắn dùng mẫu đang học để tớ đọc theo, kèm nghĩa tiếng Việt.'],
  ],
  anatomy: [
    ['🦴 Cấu trúc này ở đâu?', 'Giải thích cấu trúc giải phẫu đang hiển thị: vị trí, quan hệ với cấu trúc lân cận và chức năng chính.'],
    ['🧠 Mẹo nhớ giải phẫu', 'Cho tớ mẹo ghi nhớ nhanh phần giải phẫu đang xem, gắn với vận động hoặc việc hằng ngày.'],
    ['🏥 Liên hệ lâm sàng', 'Phần giải phẫu đang xem liên quan gì tới phục hồi chức năng và khám vận động? Giải thích ngắn gọn.'],
  ],
};
function gemChipsForZone(zone) {
  if (GEM_CHIPS[zone.id]) return GEM_CHIPS[zone.id];
  if (zone.id.startsWith('lobby')) {
    // Ở sảnh đang ngắm khu nào thì gợi ý theo đúng khu đó luôn.
    const bySlide = { 'lobby-0': 'azota-exams', 'lobby-1': 'quiz', 'lobby-2': 'nihongo', 'lobby-3': 'anatomy' };
    if (bySlide[zone.id]) return GEM_CHIPS[bySlide[zone.id]];
    const name = zone.label.replace(/^Sảnh\s*·?\s*/, '') || 'khu học';
    return [
      ['💡 Khu này học gì?', `Tớ đang ở sảnh, khu ${name}. Giới thiệu ngắn gọn khu này học gì và nên bắt đầu từ đâu.`],
      ['🧠 Mẹo học hiệu quả', 'Cho tớ 3 mẹo học hiệu quả, nhớ lâu cho buổi học hôm nay.'],
      ['📋 Lên kế hoạch ôn', 'Gợi ý một buổi ôn 45 phút gọn nhẹ: chia thời gian học, làm bài và ôn lại thế nào?'],
    ];
  }
  return GEM_CHIPS['azota-exams'];
}

// Tự động lấy ngữ cảnh đang hiển thị trên màn hình (thẻ từ vựng, câu trắc nghiệm, hoặc đoạn văn bản đang bôi đen)
function extractCurrentStudyContext() {
  const parts = [];
  const zone = detectStudyZone();
  parts.push(`Khu đang học: ${zone.label}`);
  if (zone.id.startsWith('lobby')) {
    const z = document.getElementById('lobby-zone')?.innerText?.trim();
    const d = document.getElementById('lobby-desc')?.innerText?.trim();
    if (z || d) parts.push(`Đang xem ở sảnh: ${[z, d].filter(Boolean).join(' — ').slice(0, 400)}`);
  }
  if (zone.id === 'nihongo' || zone.id === 'anatomy') {
    const head = document.querySelector('h1, h2')?.innerText?.trim();
    if (head) parts.push(`Bài/mục đang mở: ${head.slice(0, 300)}`);
  }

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
  const placeholders = [];
  const stash = (html) => {
    placeholders.push(html);
    return `\uE000${placeholders.length - 1}\uE001`;
  };
  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  let src = String(text || '').replace(/\r\n?/g, '\n');

  // Bảo vệ code + LaTeX trước: markdown không được đụng vào công thức.
  src = src.replace(/```[^\n]*\n?([\s\S]*?)(?:```|$)/g, (_, code) =>
    stash(`<pre class="gem-md-pre">${escapeHtml(code.replace(/\n$/, ''))}</pre>`));
  src = src.replace(/\$\$([\s\S]*?)\$\$/g, (m) => stash(escapeHtml(m)));
  src = src.replace(/\\\[([\s\S]*?)\\\]/g, (m) => stash(escapeHtml(m)));
  src = src.replace(/\\\(([\s\S]*?)\\\)/g, (m) => stash(escapeHtml(m)));
  src = src.replace(/(^|[^\\])\$([^$\n]+?)\$/g, (_, pre, math) => pre + stash(escapeHtml(`$${math}$`)));
  src = src.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code class="gem-md-code">${escapeHtml(code)}</code>`));
  src = src.replace(/\\([\\`*_{}[\]()#+\-.!|>~$])/g, (_, ch) => stash(escapeHtml(ch)));

  // Model hay viết tiêu đề / trích dẫn / danh sách dính giữa đoạn: tách dòng để parser nhận diện.
  src = src.replace(/([^\n])\s+(#{1,6}\s+)/g, '$1\n\n$2');
  src = src.replace(/([^\n])\s+(>\s+(?=\*\*|["“]))/g, '$1\n$2');
  src = src.replace(/(\*\*\)\*)\s+(?=[A-ZÀ-Ỹ])/g, '$1\n');
  const numbered = [...src.matchAll(/(?:^|(?<=\s))([1-9]\d*)[.)]\s*(?=\*\*)/g)];
  if (numbered.length >= 2 && numbered[0][1] === '1' && numbered[1][1] === '2') {
    src = src.replace(/(?:^|(?<=\s))([1-9]\d*)[.)]\s*(?=\*\*)/g, '\n$1. ');
  }

  src = escapeHtml(src);

  const inline = (value) => {
    let out = value;
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|#[^\s)]+)\)/g,
      (_, label, url) => `<a class="gem-md-link" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    // Lặp vài vòng cho đậm/nghiêng lồng nhau; marker chưa đóng (đang stream) sẽ bị dọn ở dưới.
    for (let i = 0; i < 3; i++) {
      out = out
        .replace(/\*\*\*([^*]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
        .replace(/___([^_]+?)___/g, '<strong><em>$1</em></strong>')
        .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
        .replace(/__([^_]+?)__/g, '<strong>$1</strong>')
        .replace(/~~([^~]+?)~~/g, '<del>$1</del>')
        .replace(/(^|[^*\w])\*([^*\n]+?)\*(?=$|[^*\w])/g, '$1<em>$2</em>')
        .replace(/(^|[^\w])_([^_\n]+?)_(?=$|[^\w])/g, '$1<em>$2</em>');
    }
    // Không để sót dấu thô: **/__/~~ chưa cặp, * dính chữ (vd "...Ăn**)*"), ### giữa câu.
    out = out
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .replace(/~~/g, '')
      .replace(/(^|\s)#{1,6}\s+/g, '$1')
      .replace(/(^|\s)\*(?=\S)/g, '$1')
      .replace(/(?<=\S)\*(?=$|[\s).,!?:;])/g, '');
    return out;
  };

  const lines = src.split('\n');
  const html = [];
  let paragraph = [];
  let listItems = [];
  let quoteLines = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p class="gem-md-p">${paragraph.map(inline).join('<br>')}</p>`);
    paragraph = [];
  };
  const renderList = (start, indent) => {
    const type = listItems[start].type;
    let out = `<${type} class="gem-md-list">`;
    let i = start;
    while (i < listItems.length && listItems[i].indent >= indent) {
      if (listItems[i].indent > indent) break;
      const item = listItems[i];
      i++;
      let nested = '';
      while (i < listItems.length && listItems[i].indent > indent) {
        const [nestedHtml, next] = renderList(i, listItems[i].indent);
        nested += nestedHtml;
        i = next;
      }
      out += `<li>${inline(item.text)}${nested}</li>`;
    }
    return [out + `</${type}>`, i];
  };
  const flushList = () => {
    if (!listItems.length) return;
    let i = 0;
    while (i < listItems.length) {
      const [listHtml, next] = renderList(i, listItems[i].indent);
      html.push(listHtml);
      i = next;
    }
    listItems = [];
  };
  const flushQuote = () => {
    if (!quoteLines.length) return;
    html.push(`<blockquote class="gem-md-quote">${quoteLines.map(inline).join('<br>')}</blockquote>`);
    quoteLines = [];
  };
  const flushAll = () => { flushParagraph(); flushList(); flushQuote(); };
  const splitRow = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) { flushAll(); continue; }
    if (/^\uE000\d+\uE001$/.test(trimmed)) { flushAll(); html.push(trimmed); continue; }

    // Bảng markdown đơn giản.
    if (trimmed.includes('|') && i + 1 < lines.length &&
        /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim()) && lines[i + 1].includes('-')) {
      flushAll();
      const head = splitRow(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|')) rows.push(splitRow(lines[i++]));
      i--;
      html.push('<div class="gem-md-table-wrap"><table class="gem-md-table"><thead><tr>' +
        head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>' +
        rows.map((r) => '<tr>' + head.map((_, j) => `<td>${inline(r[j] || '')}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (heading) {
      flushAll();
      let title = heading[2];
      let rest = '';
      // "### Mẹo nhớ nhanh: <cả đoạn dài>" -> tiêu đề ngắn + đoạn riêng, tránh chữ to cả khối.
      if (title.length > 80 && title.includes(': ')) {
        const cut = title.indexOf(': ');
        rest = title.slice(cut + 2);
        title = title.slice(0, cut + 1);
      }
      const tag = heading[1].length <= 2 ? 'h3' : heading[1].length === 3 ? 'h4' : 'h5';
      html.push(`<${tag} class="gem-md-heading">${inline(title)}</${tag}>`);
      if (rest) paragraph.push(rest);
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { flushAll(); html.push('<hr class="gem-md-hr">'); continue; }

    const quote = line.match(/^\s*&gt;\s?(.*)$/);
    if (quote) { flushParagraph(); flushList(); quoteLines.push(quote[1]); continue; }

    const item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.+)$/);
    if (item) {
      flushParagraph(); flushQuote();
      let itemText = item[3].replace(/^\[ \]\s+/, '☐ ').replace(/^\[[xX]\]\s+/, '☑ ');
      listItems.push({
        indent: item[1].replace(/\t/g, '  ').length,
        type: /^\d/.test(item[2]) ? 'ol' : 'ul',
        text: itemText
      });
      continue;
    }

    if (listItems.length && /^\s{2,}\S/.test(line)) {
      listItems[listItems.length - 1].text += '<br>' + trimmed;
      continue;
    }

    flushList(); flushQuote();
    paragraph.push(trimmed);
  }
  flushAll();

  let out = html.join('');
  // Khôi phục code/LaTeX/ký tự escape (có thể lồng placeholder).
  for (let i = 0; i < 4 && /\uE000\d+\uE001/.test(out); i++) {
    out = out.replace(/\uE000(\d+)\uE001/g, (_, n) => placeholders[Number(n)] ?? '');
  }
  return out;
}

async function renderMiniDtMath(bubble) {
  if (!bubble) return;
  const hasMath = /\$\$?[^$]+\$\$?|\\\(|\\\[/.test(bubble.textContent || '');
  try {
    if (hasMath && window.__loadKatex) await window.__loadKatex();
    if (window.renderMathInElement) {
      window.renderMathInElement(bubble, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false
      });
    }
  } catch {}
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

async function callGeminiAPI(userPrompt, attachContext, onChunk, opts = {}) {
  const apiKey = getSavedKey();
  if (!apiKey) {
    return offlineTutorReply(userPrompt, attachContext);
  }

  const contextText = attachContext ? extractCurrentStudyContext() : '';
  const finalUserMessage = contextText
    ? `[Ngữ cảnh học tập hiện tại trên màn hình]\n${contextText}\n\n[Câu hỏi của mình]\n${userPrompt}`
    : userPrompt;

  // Cache trong phiên: hỏi lại đúng câu + đúng ngữ cảnh (vd bấm chip gợi ý) thì hiện ngay.
  const cacheKey = (chatHistory.length === 0 || opts.cacheable) ? finalUserMessage : '';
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
      currentAbort = controller;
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
        if (stopRequested) throw new Error('__STOPPED__');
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
    .gem-msg .gem-md-p { margin: 0 0 6px; }
    .gem-msg .gem-md-p:last-child { margin-bottom: 0; }
    .gem-msg .gem-md-heading { margin: 8px 0 4px; font-size: 13px; font-weight: 800; line-height: 1.35; }
    .gem-msg .gem-md-heading:first-child { margin-top: 0; }
    .gem-msg h5.gem-md-heading { font-size: 12px; }
    .gem-msg .gem-md-list { margin: 4px 0 6px; padding-left: 18px; }
    .gem-msg ul.gem-md-list { list-style: disc; }
    .gem-msg ol.gem-md-list { list-style: decimal; }
    .gem-msg .gem-md-list li { margin: 2px 0; }
    .gem-msg .gem-md-list .gem-md-list { margin: 2px 0; }
    .gem-msg .gem-md-quote {
      margin: 6px 0; padding: 6px 9px;
      border-left: 3px solid rgba(194, 65, 122, 0.55);
      background: rgba(255, 194, 214, 0.22);
      border-radius: 0 10px 10px 0;
    }
    .gem-msg .gem-md-hr { border: 0; border-top: 1px solid rgba(107, 47, 69, 0.22); margin: 8px 0; }
    .gem-msg .gem-md-code { padding: 1px 4px; border-radius: 6px; background: rgba(0,0,0,0.08); font-size: 11px; font-family: ui-monospace, monospace; }
    .gem-msg .gem-md-pre { padding: 8px; border-radius: 12px; background: rgba(0,0,0,0.08); font-size: 11px; overflow-x: auto; margin: 6px 0; white-space: pre-wrap; }
    .gem-msg .gem-md-link { color: #b23a6d; font-weight: 700; text-decoration: underline; }
    .gem-msg .gem-md-table-wrap { overflow-x: auto; margin: 6px 0; }
    .gem-msg .gem-md-table { border-collapse: collapse; font-size: 11px; }
    .gem-msg .gem-md-table th, .gem-msg .gem-md-table td { border: 1px solid rgba(107,47,69,0.25); padding: 4px 6px; text-align: left; }
    .gem-chip-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      overflow: visible;
      padding: 6px 12px 2px;
      box-sizing: border-box;
      max-width: 100%;
    }
    .gem-quick-chip {
      white-space: normal;
      overflow-wrap: anywhere;
      text-align: left;
      line-height: 1.35;
      max-width: 100%;
      box-sizing: border-box;
      font-size: 11px;
      font-weight: 700;
      padding: 5px 11px;
      border-radius: 9999px;
      cursor: pointer;
      transition: transform .14s ease, box-shadow .14s ease, opacity .14s ease;
    }
    .gem-quick-chip:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 14px rgba(194,65,122,.22); }
    .gem-quick-chip:disabled { opacity: .5; cursor: not-allowed; }
    #gemini-tutor-panel { transform-origin: bottom right; }
    #gemini-tutor-panel.gem-open { animation: gem-pop .18s cubic-bezier(.22,.8,.28,1); }
    @keyframes gem-pop { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
    .gem-status-dot { width: 7px; height: 7px; border-radius: 99px; background: #34d399; display: inline-block; flex: none; }
    .gem-status-dot.is-busy { background: #f59e0b; animation: gem-pulse 1s ease-in-out infinite; }
    .gem-status-dot.is-off { background: #f59e0b; }
    .gem-status-dot.is-error { background: #f43f5e; }
    @keyframes gem-pulse { 50% { opacity: .35; } }
    .gem-typing { display: inline-flex; gap: 4px; align-items: center; }
    .gem-typing i { width: 6px; height: 6px; border-radius: 99px; background: #cc5f84; animation: gem-pulse 1s ease-in-out infinite; }
    .gem-typing i:nth-child(2) { animation-delay: .15s; } .gem-typing i:nth-child(3) { animation-delay: .3s; }
    #gem-btn-send:disabled { opacity: .55; cursor: not-allowed; }
    @media (prefers-reduced-motion: reduce) {
      #gemini-tutor-panel.gem-open, .gem-typing i, .gem-status-dot.is-busy { animation: none; }
      .gem-quick-chip { transition: none; }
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
            <p class="text-[10px] opacity-80 flex items-center gap-1.5"><span id="gem-status-dot" class="gem-status-dot" aria-hidden="true"></span><span id="gem-status-sub" aria-live="polite">Hỏi nhanh bài học & từ vựng</span></p>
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
      <div id="gem-chip-row" class="gem-chip-row shrink-0" aria-label="Gợi ý hỏi nhanh theo khu đang học"></div>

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
  const statusDot = document.getElementById('gem-status-dot');
  const chipRow = document.getElementById('gem-chip-row');
  const sendBtn = document.getElementById('gem-btn-send');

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

  function setStatus(text, tone = 'ready') {
    statusSub.textContent = text;
    statusDot.className = 'gem-status-dot' + (tone === 'busy' ? ' is-busy' : tone === 'off' ? ' is-off' : tone === 'error' ? ' is-error' : '');
  }
  function refreshKeyIndicator() {
    const hasKey = Boolean(getSavedKey());
    if (!isSending) {
      const zone = detectStudyZone();
      setStatus(hasKey ? `${zone.label} • sẵn sàng` : `${zone.label} • chế độ dự phòng`, hasKey ? 'ready' : 'off');
    }
    keyDrawer.classList.toggle('hidden', hasKey);
  }
  let lastChipSignature = '';
  function refreshChips(force = false) {
    const zone = detectStudyZone();
    const signature = zone.id + '|' + zone.label;
    if (!force && signature === lastChipSignature) return;
    lastChipSignature = signature;
    chipRow.innerHTML = '';
    gemChipsForZone(zone).forEach(([label, prompt]) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'gem-quick-chip liquid-pill';
      chip.textContent = label;
      chip.title = prompt;
      chip.disabled = isSending;
      chip.addEventListener('click', () => {
        if (isSending) return;
        promptInput.value = prompt;
        pendingChipCacheable = true;
        chatForm.requestSubmit(); // bấm chip là hỏi ngay, không phải bấm Gửi thêm lần nữa
      });
      chipRow.appendChild(chip);
    });
    if (!isSending) refreshKeyIndicator();
  }
  // Đổi khu/bài trong lúc panel đang mở thì chip + trạng thái tự cập nhật theo.
  setInterval(() => { if (!panel.classList.contains('hidden')) refreshChips(); }, 900);

  function appendMessage(role, htmlOrText, isHtml = false) {
    const div = document.createElement('div');
    div.className = `gem-msg ${role === 'user' ? 'gem-msg-user' : 'gem-msg-ai'}`;
    if (isHtml) div.innerHTML = htmlOrText;
    else div.textContent = htmlOrText;
    messagesBox.appendChild(div);
    messagesBox.scrollTop = messagesBox.scrollHeight;
    if (role === 'ai') renderMiniDtMath(div);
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
  refreshChips(true);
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
      panel.classList.remove('gem-open'); void panel.offsetWidth; panel.classList.add('gem-open');
      refreshChips(true);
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

  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { panel.classList.add('hidden'); fab.focus(); return; }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      chatForm.requestSubmit();
    }
  });

  sendBtn.addEventListener('click', (e) => {
    if (!isSending) return;
    e.preventDefault();
    stopRequested = true;
    currentAbort?.abort();
    setStatus('Đang dừng…', 'busy');
  });

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSending) return;
    const text = promptInput.value.trim();
    if (!text) return;


    promptInput.value = '';
    appendMessage('user', text, false);
    const loadingBubble = appendMessage('ai', '<span class="gem-typing" aria-label="dt mini đang trả lời"><i></i><i></i><i></i></span>', true);

    isSending = true;
    stopRequested = false;
    const cacheable = pendingChipCacheable;
    pendingChipCacheable = false;
    sendBtn.textContent = 'Dừng';
    chipRow.querySelectorAll('.gem-quick-chip').forEach(c => { c.disabled = true; });
    setStatus(`${detectStudyZone().label} • đang trả lời…`, 'busy');
    let rafPending = false;
    let streamedText = '';
    const onChunk = (partial) => {
      streamedText = partial;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        loadingBubble.innerHTML = formatLiteMarkdown(streamedText);
        messagesBox.scrollTop = messagesBox.scrollHeight;
      });
    };
    try {
      const reply = await callGeminiAPI(text, attachCtxCheckbox.checked, onChunk, { cacheable });
      loadingBubble.innerHTML = formatLiteMarkdown(reply);
      await renderMiniDtMath(loadingBubble);
    } catch (err) {
      if (err && err.message === '__STOPPED__') {
        loadingBubble.textContent = streamedText.trim() || 'Đã dừng trả lời. Cậu hỏi tiếp khi sẵn sàng nha.';
      } else {
        loadingBubble.textContent = `❌ Lỗi: ${err.message || err}`;
        setStatus('Có lỗi — thử hỏi lại nha', 'error');
      }
    } finally {
      isSending = false;
      currentAbort = null;
      sendBtn.textContent = 'Gửi';
      chipRow.querySelectorAll('.gem-quick-chip').forEach(c => { c.disabled = false; });
      if (!statusDot.classList.contains('is-error')) refreshKeyIndicator();
      messagesBox.scrollTop = messagesBox.scrollHeight;
      promptInput.focus();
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