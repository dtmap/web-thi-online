import { parseExamText, summarize } from './parser-core.js';
import { loadMammoth, extractPdfText } from './js/file-libs.js';

// Một parser duy nhất: parser-core.js. Bản cũ tự đoán đáp án A đã bỏ.
const DIFF = { 'dễ': 'easy', 'de': 'easy', 'easy': 'easy', 'trung bình': 'medium', 'trung binh': 'medium', 'medium': 'medium', 'tb': 'medium', 'khó': 'hard', 'kho': 'hard', 'hard': 'hard' };
export function phanTichVanBanDeThi(rawText) {
  return parseExamText(rawText).map((q) => ({
    ...q,
    options: Array.from({ length: Math.min(5, Math.max(4, q.options.length)) }, (_, i) => q.options[i] || ''),
    audioUrl: q.audioUrl || '',
    difficulty: DIFF[String(q.difficulty || '').toLowerCase()] || '',
  }));
}

export async function xuLyFileTaiLen(file, { parseStatus, titleInput, questionsBuilder, themKhungCauHoi }) {
  if (!file) return;
  parseStatus.classList.remove('hidden');
  parseStatus.className = "mt-2.5 text-xs font-semibold text-sky-200 text-crisp";
  parseStatus.innerText = `Đang đọc và phân tích file "${file.name}"...`;
  try {
    const fileName = file.name.toLowerCase();
    let extractedText = "";
    if (fileName.endsWith('.docx')) {
      const mammoth = await loadMammoth();
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      extractedText = result.value;
    } else if (fileName.endsWith('.pdf')) {
      extractedText = await extractPdfText(file);
      if (extractedText.replace(/\s/g, '').length < 20) {
        throw new Error('PDF này gần như không có chữ (có thể là bản scan ảnh). Hãy dùng PDF có text hoặc file Word/Markdown.');
      }
    } else if (fileName.endsWith('.doc')) {
      throw new Error('Định dạng .doc cũ chưa hỗ trợ trực tiếp. Hãy lưu lại thành .docx hoặc .txt rồi thả vào nhé!');
    } else {
      extractedText = await file.text();
    }
    const parsedQuestions = phanTichVanBanDeThi(extractedText);
    if (parsedQuestions.length === 0) {
      parseStatus.className = "mt-2.5 text-xs font-semibold text-rose-300 text-crisp";
      parseStatus.innerText = "Không tìm thấy cấu trúc 'Câu 1: ... A. ... B. ...' trong file.";
      return;
    }
    if (!titleInput.value.trim()) titleInput.value = file.name.replace(/\.[^/.]+$/, "");
    questionsBuilder.innerHTML = "";
    parsedQuestions.forEach((q) => themKhungCauHoi(q));
    const s = summarize(parsedQuestions);
    const missingIdx = parsedQuestions.map((q, i) => (q.correct === null ? i : -1)).filter((i) => i >= 0);
    parseStatus.className = "mt-2.5 text-xs font-semibold " + (s.needAnswer ? "text-amber-300" : "text-emerald-300") + " text-crisp";
    parseStatus.textContent = s.needAnswer
      ? `Đã tách ${s.total} câu. Còn ${s.needAnswer} câu chưa có đáp án đúng — bấm số câu để nhảy tới chọn, chưa chọn đủ thì chưa lưu được: `
      : `Đã nhận diện ${s.total} câu hỏi, đủ đáp án (${s.withExplanation} câu có lời giải)!`;
    // Nút nhảy tới từng câu thiếu đáp án.
    for (const idx of missingIdx.slice(0, 30)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `Câu ${idx + 1}`;
      b.className = 'ml-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[11px] font-bold';
      b.onclick = () => {
        const item = questionsBuilder.children[idx];
        item?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        item?.classList.add('ring-2', 'ring-amber-400');
        setTimeout(() => item?.classList.remove('ring-2', 'ring-amber-400'), 2400);
      };
      parseStatus.appendChild(b);
    }
    if (missingIdx.length > 30) parseStatus.append(` …và ${missingIdx.length - 30} câu nữa`);
  } catch (err) {
    parseStatus.className = "mt-2.5 text-xs font-semibold text-rose-300 text-crisp";
    parseStatus.innerText = "Lỗi đọc file: " + err.message + " (thả lại file để thử lại)";
  }
}
