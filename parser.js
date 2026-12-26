if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

function cleanOptionText(value) {
  const raw = String(value || '').trim();
  const hasMarker = /^\*+/.test(raw) || /\*+$/.test(raw);
  return {
    text: raw.replace(/^\*+\s*/, '').replace(/\s*\*+$/, '').trim(),
    hasMarker
  };
}

export function phanTichVanBanDeThi(rawText) {
  let text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  text = text.replace(/([ \t\u00A0]{2,}|\t)([\*]?[A-D][\.\)])([ \t\u00A0]+)/g, '\n$2 ');
  text = text.replace(/\s+([\*]?[B-D][\.\)])\s+/g, '\n$1 ');

  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const questions = [];
  let currentQ = null;
  let readingExplanation = false;

  const qHeaderRegex = /^(?:[\*\#\-\s]*)(?:Câu|Bài|Question)\s*\d+[\.\:\)\-\s]+(.*)$/i;
  const optRegex = /^(?:[\-\*\s]*)(\*?)([A-Da-d])[\.\)\:]\s*(.*)$/;
  const ansKeyRegex = /^(?:Đáp án|Answer|Key)\s*[\:\-]?\s*([A-Da-d])(?:[\.\:\-\s]+(.*))?$/i;
  const expRegex = /^(?:Giải thích|Lời giải|Hướng dẫn|Explanation)\s*[\:\-]?\s*(.*)$/i;
  const chapterRegex = /^(?:Chương|Chapter)\s*[\:\-]\s*(.+)$/i;
  const topicRegex = /^(?:Chủ đề|Chu de|Topic)\s*[\:\-]\s*(.+)$/i;
  const difficultyRegex = /^(?:Độ khó|Do kho|Difficulty)\s*[\:\-]\s*(.+)$/i;
  const imageRegex = /^(?:Ảnh|Anh|Hình|Hinh|Image)\s*[\:\-]\s*(https?:\/\/\S+)$/i;
  const difficultyMap = {
    'dễ': 'easy', 'de': 'easy', 'easy': 'easy',
    'trung bình': 'medium', 'trung binh': 'medium', 'medium': 'medium', 'tb': 'medium',
    'khó': 'hard', 'kho': 'hard', 'hard': 'hard'
  };

  for (const line of lines) {
    const cleanLine = line.replace(/\*\*/g, '').trim();

    const qMatch = cleanLine.match(qHeaderRegex);
    if (qMatch) {
      if (currentQ && currentQ.text) questions.push(currentQ);
      currentQ = { text: qMatch[1].trim(), options: ["", "", "", ""], correct: 0, imageUrl: "", audioUrl: "", explanation: "", chapter: "", topic: "", difficulty: "" };
      readingExplanation = false;
      continue;
    }

    if (!currentQ) continue;

    const chapterMatch = cleanLine.match(chapterRegex);
    if (chapterMatch) { currentQ.chapter = chapterMatch[1].trim(); continue; }
    const topicMatch = cleanLine.match(topicRegex);
    if (topicMatch) { currentQ.topic = topicMatch[1].trim(); continue; }
    const difficultyMatch = cleanLine.match(difficultyRegex);
    if (difficultyMatch) {
      currentQ.difficulty = difficultyMap[difficultyMatch[1].trim().toLowerCase()] || "";
      continue;
    }

    const imageMatch = cleanLine.match(imageRegex);
    if (imageMatch) { currentQ.imageUrl = imageMatch[1].trim(); continue; }

    const expMatch = cleanLine.match(expRegex);
    if (expMatch) {
      readingExplanation = true;
      const expContent = expMatch[1].trim();
      if (expContent) {
        currentQ.explanation = currentQ.explanation ? (currentQ.explanation + "\n" + expContent) : expContent;
      }
      continue;
    }

    const ansMatch = cleanLine.match(ansKeyRegex);
    if (ansMatch) {
      const map = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
      currentQ.correct = map[ansMatch[1].toUpperCase()] ?? 0;
      if (ansMatch[2] && ansMatch[2].trim()) {
        currentQ.explanation = currentQ.explanation
          ? (currentQ.explanation + "\n" + ansMatch[2].trim())
          : ansMatch[2].trim();
        readingExplanation = true;
      }
      continue;
    }

    if (readingExplanation) {
      currentQ.explanation += (currentQ.explanation ? "\n" : "") + cleanLine;
      continue;
    }

    const multiOptMatches = [...cleanLine.matchAll(/(?:^|\s)(\*?)([A-D])[\.\)]\s*([^\n]*?)(?=(?:\s+\*?[A-D][\.\)]\s)|$)/g)];
    if (multiOptMatches.length >= 2) {
      for (const m of multiOptMatches) {
        const cleaned = cleanOptionText(m[3]);
        const hasStar = m[1] === '*' || cleaned.hasMarker;
        const letter = m[2].toUpperCase();
        const val = cleaned.text;
        const idx = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 }[letter];
        if (idx !== undefined) {
          currentQ.options[idx] = val;
          if (hasStar) currentQ.correct = idx;
        }
      }
      continue;
    }

    const optMatch = cleanLine.match(optRegex);
    if (optMatch) {
      const cleaned = cleanOptionText(optMatch[3]);
      const hasStar = optMatch[1] === '*' || cleaned.hasMarker || line.includes('*' + optMatch[2]);
      const letter = optMatch[2].toUpperCase();
      const optText = cleaned.text;
      const idx = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 }[letter];
      if (idx !== undefined) {
        currentQ.options[idx] = optText;
        if (hasStar) currentQ.correct = idx;
      }
      continue;
    }

    if (currentQ.options.every(o => o === "")) {
      currentQ.text += "\n" + cleanLine;
    } else {
      for (let i = 3; i >= 0; i--) {
        if (currentQ.options[i] !== "") {
          currentQ.options[i] += " " + cleanLine;
          break;
        }
      }
    }
  }

  if (currentQ && currentQ.text) questions.push(currentQ);
  return questions;
}

export async function xuLyFileTaiLen(file, { parseStatus, titleInput, questionsBuilder, themKhungCauHoi }) {
  if (!file) return;
  parseStatus.classList.remove('hidden');
  parseStatus.className = "mt-2.5 text-xs font-semibold text-sky-200 text-crisp";
  parseStatus.innerText = `⏳ Đang đọc và phân tích file "${file.name}"...`;

  try {
    const fileName = file.name.toLowerCase();
    let extractedText = "";

    if (fileName.endsWith('.docx')) {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      extractedText = result.value;
    } else if (fileName.endsWith('.pdf')) {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        extractedText += content.items.map(item => item.str).join(' ') + "\n";
      }
    } else {
      extractedText = await file.text();
    }

    const parsedQuestions = phanTichVanBanDeThi(extractedText);

    if (parsedQuestions.length === 0) {
      parseStatus.className = "mt-2.5 text-xs font-semibold text-rose-300 text-crisp";
      parseStatus.innerText = "⚠️ Không tìm thấy cấu trúc 'Câu 1: ... A. ... B. ...' trong file.";
      return;
    }

    if (!titleInput.value.trim()) {
      titleInput.value = file.name.replace(/\.[^/.]+$/, "");
    }

    questionsBuilder.innerHTML = "";
    parsedQuestions.forEach(q => themKhungCauHoi(q));

    const missingOptsCount = parsedQuestions.filter(q => q.options.some(o => !o)).length;
    const expCount = parsedQuestions.filter(q => q.explanation && q.explanation.trim()).length;
    const topicCount = parsedQuestions.filter(q => q.topic && q.topic.trim()).length;
    parseStatus.className = "mt-2.5 text-xs font-semibold text-emerald-300 text-crisp";
    parseStatus.innerText = missingOptsCount === 0
      ? `✅ Đã nhận diện ${parsedQuestions.length} câu hỏi (${expCount} câu có lời giải, ${topicCount} câu đã gắn chủ đề)!`
      : `✅ Đã tách ${parsedQuestions.length} câu hỏi (${missingOptsCount} câu cần kiểm tra lại ô đáp án trống).`;
  } catch (err) {
    parseStatus.className = "mt-2.5 text-xs font-semibold text-rose-300 text-crisp";
    parseStatus.innerText = "❌ Lỗi đọc file: " + err.message;
  }
}