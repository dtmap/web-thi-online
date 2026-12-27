// Parser đề thi bản cải tiến (ca đêm 27/12/2026).
// Khác bản cũ ở điểm quan trọng nhất: câu không có dấu đáp án thì
// correct = null + warning, KHÔNG tự đoán A. Giao diện phải bắt người
// dùng chọn đáp án cho các câu này trước khi lưu đề.
export function parseExamText(rawText) {
  const text = String(rawText || '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const questions = [];
  let cur = null, inExplanation = false;
  const qRe = /^(?:Câu|Bài|Question)\s*\d+\s*[.:)\-]\s*(.*)$/i;
  const optRe = /^(\*?)([A-Ea-e])\s*[.):]\s*(.*)$/;
  const ansRe = /^(?:Đáp án|Answer|Key)\s*[:\-]?\s*([A-Ea-e])\b\s*(.*)$/i;
  const expRe = /^(?:Giải thích|Lời giải|Hướng dẫn|Explanation)\s*[:\-]?\s*(.*)$/i;
  const metaRe = /^(Chương|Chủ đề|Độ khó|Ảnh)\s*[:\-]\s*(.+)$/i;

  const push = () => { if (cur && cur.text) questions.push(cur); };
  for (const rawLine of lines) {
    // Giữ nguyên LaTeX $...$; chỉ bỏ ** bọc quanh đầu dòng
    const line = rawLine.replace(/^\*\*(.+)\*\*$/, '$1').trim();
    const qm = line.match(qRe);
    if (qm) {
      push();
      cur = { text: qm[1].trim(), options: [], correct: null, explanation: '', chapter: '', topic: '', difficulty: '', imageUrl: '', warnings: [] };
      inExplanation = false;
      // Đáp án nằm cùng dòng câu hỏi: "Câu 1: Hỏi? A. ... B. ..."
      const inline = cur.text.match(/^(.*?)\s+(\*?[A-E]\s*[.)]\s+.*)$/);
      if (inline && (inline[2].match(/\s\*?[A-E]\s*[.)]\s/g) || []).length >= 1) {
        cur.text = inline[1].trim();
        for (const m of inline[2].matchAll(/(?:^|\s)(\*?)([A-E])\s*[.)]\s*([^]*?)(?=\s+\*?[A-E]\s*[.)]\s|$)/g))
          setOption(cur, m[2], m[3], m[1] === '*');
      }
      continue;
    }
    if (!cur) continue;
    const meta = line.match(metaRe);
    if (meta && !inExplanation) {
      const k = meta[1].toLowerCase();
      if (k === 'chương') cur.chapter = meta[2].trim();
      else if (k === 'chủ đề') cur.topic = meta[2].trim();
      else if (k === 'độ khó') cur.difficulty = meta[2].trim().toLowerCase();
      else if (k === 'ảnh' && /^https?:\/\//.test(meta[2].trim())) cur.imageUrl = meta[2].trim();
      continue;
    }
    const exp = line.match(expRe);
    if (exp) { inExplanation = true; if (exp[1]) cur.explanation += (cur.explanation ? '\n' : '') + exp[1].trim(); continue; }
    const ans = line.match(ansRe);
    if (ans) {
      cur.correct = ans[1].toUpperCase().charCodeAt(0) - 65;
      if (ans[2]) { cur.explanation += (cur.explanation ? '\n' : '') + ans[2].trim(); inExplanation = true; }
      continue;
    }
    if (inExplanation) { cur.explanation += (cur.explanation ? '\n' : '') + line; continue; }
    // Nhiều đáp án trên một dòng: "A. ... B. ... C. ... D. ..."
    const multi = [...line.matchAll(/(?:^|\s)(\*?)([A-E])\s*[.)]\s*([^]*?)(?=\s+\*?[A-E]\s*[.)]\s|$)/g)];
    if (multi.length >= 2) {
      for (const m of multi) setOption(cur, m[2], m[3], m[1] === '*');
      continue;
    }
    const opt = line.match(optRe);
    if (opt) { setOption(cur, opt[2], opt[3], opt[1] === '*'); continue; }
    if (cur.options.length === 0) cur.text += '\n' + line;
    else cur.options[cur.options.length - 1] += ' ' + line;
  }
  push();
  for (const q of questions) {
    q.options = q.options.map(o => (o || '').trim());
    if (q.options.length < 2) q.warnings.push('Ít hơn 2 đáp án');
    if (q.options.some(o => !o)) q.warnings.push('Có ô đáp án trống');
    if (q.correct === null) q.warnings.push('Chưa có đáp án đúng — cần chọn tay');
    if (q.correct !== null && q.correct >= q.options.length) { q.warnings.push('Đáp án đúng vượt số lựa chọn'); q.correct = null; }
  }
  return questions;
}
function setOption(q, letter, value, starred) {
  const idx = letter.toUpperCase().charCodeAt(0) - 65;
  let v = String(value || '').trim();
  if (/\*$/.test(v)) { starred = true; v = v.replace(/\s*\*$/, ''); }
  while (q.options.length <= idx) q.options.push('');
  q.options[idx] = v;
  if (starred) q.correct = idx;
}
export function summarize(questions) {
  return {
    total: questions.length,
    withAnswer: questions.filter(q => q.correct !== null).length,
    needAnswer: questions.filter(q => q.correct === null).length,
    withExplanation: questions.filter(q => q.explanation.trim()).length,
    warnings: questions.reduce((n, q) => n + q.warnings.length, 0),
  };
}
