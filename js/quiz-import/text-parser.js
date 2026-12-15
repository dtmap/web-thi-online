// js/quiz-import/text-parser.js
// Bóc tách văn bản đa định dạng (|, Tab, CSV, Markdown, gạch đầu dòng, từ thô) thành cấu trúc thẻ

import { splitIpa } from '../quiz/state.js';

function looksLikeIpa(val) {
  const s = String(val || '').trim();
  if (!s) return false;
  if (/^\/[^/]+\/$/.test(s) || /^\[[^\]]+\]$/.test(s)) return true;
  return /[ˈˌːəæɑɔɛɜɪʊθðʃʒŋɡɹɾ]/.test(s);
}

function normalizeIpa(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^\/.*\/$/.test(s) || /^\[.*\]$/.test(s)) return s;
  return `/${s}/`;
}

function stripMarkdownWrapper(str) {
  return String(str || '')
    .replace(/^[\-\*\+\•\d\.\)\s]+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`(.*?)`/g, '$1')
    .trim();
}

function isHeaderNoise(front, back) {
  const f = front.toLowerCase();
  const b = back.toLowerCase();
  const headerTerms = ['từ', 'từ vựng', 'thuật ngữ', 'term', 'word', 'front', 'stt', 'no.'];
  const headerDefs = ['nghĩa', 'định nghĩa', 'meaning', 'definition', 'back', 'dịch'];
  return headerTerms.includes(f) && (headerDefs.includes(b) || !b);
}

function parsePipeOrTabParts(parts) {
  const clean = parts.map((p) => stripMarkdownWrapper(p));
  const front = clean[0] || '';
  const back = clean[1] || '';
  if (!front || isHeaderNoise(front, back)) return null;

  const isUrl = (v) => /^(https?:|data:image)/i.test(v || '');
  let imageUrl = '';
  if (clean.length > 2 && isUrl(clean[clean.length - 1])) {
    imageUrl = clean.pop();
  }

  let ipa = '';
  let explanation = '';
  if (clean.length >= 4) {
    ipa = normalizeIpa(clean[2]);
    explanation = clean.slice(3).filter(Boolean).join(' • ');
  } else if (clean.length === 3) {
    if (looksLikeIpa(clean[2])) ipa = normalizeIpa(clean[2]);
    else explanation = clean[2];
  }

  if (ipa) {
    const sp = splitIpa(ipa);
    ipa = sp.ipa;
    if (!explanation) explanation = sp.rest;
  }

  return {
    front,
    back,
    ipa,
    explanation,
    imageUrl,
    needsAi: !back
  };
}

function parseSingleLine(rawLine) {
  const line = String(rawLine || '').trim();
  if (!line) return null;
  if (/^[\|\-\=\:\s]{3,}$/.test(line)) return null; // Dòng kẻ bảng Markdown |---|---|
  if (/^#{1,6}\s+/.test(line) && !line.includes('|') && !line.includes(':')) return null; // Tiêu đề chương

  // 1. Dạng phân tách bằng dấu |
  if (line.includes('|')) {
    const rawCells = line.replace(/^\|/, '').replace(/\|$/, '').split('|');
    if (rawCells.length >= 2) {
      return parsePipeOrTabParts(rawCells);
    }
  }

  // 2. Dạng phân tách bằng Tab (copy từ Excel / Google Sheets / Notion)
  if (line.includes('\t')) {
    const tabCells = line.split('\t');
    if (tabCells.length >= 2) {
      return parsePipeOrTabParts(tabCells);
    }
  }

  const cleaned = stripMarkdownWrapper(line);
  if (!cleaned) return null;

  // 3. Dạng "Term (/ipa/) : Nghĩa" hoặc "Term - Nghĩa" hoặc "Term : Nghĩa"
  const pairMatch = cleaned.match(/^(.+?)\s*(?:(\/[^/]+\/|\[[^\]]+\])\s*)?(?:\:\s+|\s+[\-\–\—]\s+|\s*\=\s*)(.+)$/);
  if (pairMatch) {
    const front = pairMatch[1].trim();
    let ipa = pairMatch[2] ? normalizeIpa(pairMatch[2]) : '';
    let rest = pairMatch[3].trim();
    let explanation = '';

    // Nếu IPA nằm ngay đầu phần nghĩa: "hypertension: /ˌhaɪ.pərˈten.ʃən/ Tăng huyết áp"
    const inlineIpa = rest.match(/^(\/[^/]+\/|\[[^\]]+\])\s*(.+)$/);
    if (inlineIpa) {
      if (!ipa) ipa = normalizeIpa(inlineIpa[1]);
      rest = inlineIpa[2].trim();
    }

    // Tách ghi chú trong ngoặc đơn cuối câu nếu có: "Xương trán (VD: ...)"
    const noteMatch = rest.match(/^(.+?)\s*\((?:VD|Ví dụ|Note|Ghi chú)\s*[:\-]\s*(.+?)\)$/i);
    if (noteMatch) {
      rest = noteMatch[1].trim();
      explanation = noteMatch[2].trim();
    }

    if (!front || isHeaderNoise(front, rest)) return null;
    return {
      front,
      back: rest,
      ipa,
      explanation,
      imageUrl: '',
      needsAi: !rest
    };
  }

  // 4. Dạng từ vựng thô (chỉ có 1 từ hoặc cụm thuật ngữ ngắn trên 1 dòng, chưa có nghĩa)
  if (cleaned.length <= 80 && !/[.!?]$/.test(cleaned)) {
    if (isHeaderNoise(cleaned, '')) return null;
    return {
      front: cleaned,
      back: '',
      ipa: '',
      explanation: '',
      imageUrl: '',
      needsAi: true
    };
  }

  return null;
}

export function parseVocabularyText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const cards = [];
  const seenFronts = new Set();

  for (const line of lines) {
    const parsed = parseSingleLine(line);
    if (!parsed || !parsed.front) continue;
    const key = parsed.front.toLowerCase();
    if (seenFronts.has(key)) continue;
    seenFronts.add(key);
    cards.push({
      id: `imp_${Date.now()}_${cards.length}`,
      selected: true,
      ...parsed
    });
  }

  return cards;
}
