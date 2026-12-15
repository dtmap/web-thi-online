// js/quiz-import/ai-enricher.js
// Kết nối Gemini AI (dùng chung cấu hình dt mini) để tự điền Nghĩa + IPA + Ghi chú hoặc bóc từ từ văn bản

function resolveGeminiApiKey() {
  if (typeof window.GEMINI_API_KEY === 'string' && window.GEMINI_API_KEY.trim()) {
    return window.GEMINI_API_KEY.trim();
  }
  const candidateKeys = [
    'dt_gemini_api_key',
    'gemini_api_key',
    'GEMINI_API_KEY',
    'azota_gemini_api_key',
    'dtmini_api_key'
  ];
  for (const k of candidateKeys) {
    try {
      const val = localStorage.getItem(k);
      if (val && val.trim().startsWith('AIza')) return val.trim();
    } catch (_) {}
  }
  // Quét toàn bộ localStorage tìm key bắt đầu bằng AIza
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const val = localStorage.getItem(k);
      if (val && /^AIza[0-9A-Za-z\-_]{25,}$/.test(val.trim())) {
        return val.trim();
      }
    }
  } catch (_) {}
  return '';
}

async function requestGeminiJson(promptText) {
  if (typeof window.callGeminiRaw === 'function') {
    return await window.callGeminiRaw(promptText);
  }

  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chưa tìm thấy Gemini API Key. Hãy nhập API Key ở mục Soạn đề AI hoặc dt mini trước nhé!');
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  let lastError = null;

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (rawText) return rawText;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Không thể kết nối Gemini AI.');
}

function parseJsonArraySafe(rawText) {
  const cleaned = String(rawText || '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1) throw new Error('AI trả về sai định dạng danh sách.');
  return JSON.parse(cleaned.slice(start, end + 1));
}

// Điền khuyết Nghĩa + IPA + Ghi chú cho các thẻ đang thiếu dữ liệu
export async function enrichDraftCardsWithAI(draftCards, onProgress = () => {}) {
  const targets = draftCards.filter((c) => c.selected && (!c.back || !c.ipa));
  if (targets.length === 0) return draftCards;

  const CHUNK_SIZE = 25;
  const enrichedMap = new Map();

  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const batch = targets.slice(i, i + CHUNK_SIZE);
    onProgress(`⏳ AI đang bổ sung nghĩa & IPA (${Math.min(i + CHUNK_SIZE, targets.length)}/${targets.length} từ)...`);

    const inputList = batch.map((c) => ({
      front: c.front,
      back: c.back || '',
      ipa: c.ipa || '',
      explanation: c.explanation || ''
    }));

    const prompt = `Bạn là trợ lý học tập Y khoa & Tiếng Anh chuyên ngành. Hãy bổ sung đầy đủ thông tin cho danh sách thuật ngữ/từ vựng dưới đây.
Quy tắc bắt buộc:
- Trả về đúng một mảng JSON gồm các object có 4 key: "front", "back", "ipa", "explanation".
- "front": giữ nguyên từ gốc.
- "back": nghĩa tiếng Việt ngắn gọn, chính xác (ưu tiên nghĩa Y học / Phục hồi chức năng nếu là thuật ngữ y khoa). Nếu đã có sẵn thì chuẩn hóa cho mượt.
- "ipa": phiên âm chuẩn Anh-Mỹ đặt trong dấu gạch chéo /.../.
- "explanation": 1 ghi chú ngắn gọn hoặc ví dụ minh họa dễ nhớ (tối đa 15 từ).

Danh sách cần xử lý:
${JSON.stringify(inputList)}`;

    const rawResponse = await requestGeminiJson(prompt);
    const parsedArr = parseJsonArraySafe(rawResponse);
    parsedArr.forEach((item) => {
      if (item && item.front) {
        enrichedMap.set(String(item.front).trim().toLowerCase(), item);
      }
    });
  }

  return draftCards.map((card) => {
    const hit = enrichedMap.get(card.front.trim().toLowerCase());
    if (!hit) return card;
    return {
      ...card,
      back: card.back || String(hit.back || '').trim(),
      ipa: card.ipa || String(hit.ipa || '').trim(),
      explanation: card.explanation || String(hit.explanation || '').trim(),
      needsAi: false
    };
  });
}

// Trích xuất từ vựng quan trọng từ một đoạn văn bản giáo trình / bài đọc dài
export async function extractVocabFromPassageWithAI(rawPassage, maxWords = 20) {
  const snippet = String(rawPassage || '').trim().slice(0, 12000);
  if (!snippet) throw new Error('Không có nội dung văn bản để trích xuất.');

  const prompt = `Hãy trích xuất tối đa ${maxWords} từ vựng hoặc thuật ngữ chuyên ngành quan trọng nhất từ đoạn tài liệu sau để làm thẻ Flashcard.
Trả về đúng một mảng JSON gồm các object có 4 key:
- "front": từ hoặc cụm thuật ngữ tiếng Anh (nguyên mẫu)
- "back": nghĩa tiếng Việt chính xác theo ngữ cảnh tài liệu
- "ipa": phiên âm chuẩn Anh-Mỹ đặt trong /.../
- "explanation": giải thích ngắn hoặc ngữ cảnh xuất hiện trong bài (dưới 15 từ)

Tài liệu:
${snippet}`;

  const rawResponse = await requestGeminiJson(prompt);
  const parsedArr = parseJsonArraySafe(rawResponse);

  return parsedArr
    .filter((item) => item && item.front && item.back)
    .map((item, idx) => ({
      id: `ai_ext_${Date.now()}_${idx}`,
      selected: true,
      front: String(item.front).trim(),
      back: String(item.back).trim(),
      ipa: String(item.ipa || '').trim(),
      explanation: String(item.explanation || '').trim(),
      imageUrl: '',
      needsAi: false
    }));
}
