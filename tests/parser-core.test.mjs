import assert from 'node:assert';
import { parseExamText, summarize } from '../parser-core.js';
import { phanTichVanBanDeThi } from '../parser.js';

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok -', name); };

t('câu cơ bản + đáp án', () => {
  const [q] = parseExamText('Câu 1: Xương nào dài nhất?\nA. Xương đùi\nB. Xương cánh tay\nC. Xương chày\nD. Xương mác\nĐáp án: A');
  assert.equal(q.correct, 0); assert.equal(q.options.length, 4);
});
t('không dấu đáp án thì correct=null, không đoán A', () => {
  const [q] = parseExamText('Câu 1: Hỏi?\nA. Một\nB. Hai');
  assert.equal(q.correct, null); assert.ok(q.warnings.length);
});
t('dấu * trước đáp án đúng', () => {
  const [q] = parseExamText('Câu 2: Hỏi?\nA. Sai\n*B. Đúng\nC. Sai');
  assert.equal(q.correct, 1);
});
t('nhiều đáp án một dòng', () => {
  const [q] = parseExamText('Câu 3: Hỏi? A. Một B. Hai C. Ba D. Bốn\nĐáp án: C');
  assert.deepEqual(q.options, ['Một', 'Hai', 'Ba', 'Bốn']); assert.equal(q.correct, 2);
});
t('LaTeX giữ nguyên', () => {
  const [q] = parseExamText('Câu 4: Tính $x^2+1$ khi $x=2$?\nA. $5$\nB. $4$\nĐáp án: A');
  assert.ok(q.text.includes('$x^2+1$')); assert.equal(q.options[0], '$5$');
});
t('giải thích nhiều dòng', () => {
  const [q] = parseExamText('Câu 5: Hỏi?\nA. Một\nB. Hai\nĐáp án: B\nGiải thích: vì hai.\nDòng hai của giải thích.');
  assert.ok(q.explanation.includes('Dòng hai'));
});
t('5 lựa chọn A-E', () => {
  const [q] = parseExamText('Câu 6: Hỏi?\nA. 1\nB. 2\nC. 3\nD. 4\nE. 5\nĐáp án: E');
  assert.equal(q.correct, 4); assert.equal(q.options.length, 5);
});
t('summarize đếm câu thiếu đáp án', () => {
  const qs = parseExamText('Câu 1: A?\nA. 1\nB. 2\nĐáp án: A\nCâu 2: B?\nA. 1\nB. 2');
  const s = summarize(qs); assert.equal(s.total, 2); assert.equal(s.needAnswer, 1);
});
t('wrapper giữ lựa chọn E, không cắt còn A-D', () => {
  const [q] = phanTichVanBanDeThi('Câu 7: Hỏi?\nA. 1\nB. 2\nC. 3\nD. 4\nE. 5\nĐáp án: E');
  assert.deepEqual(q.options, ['1', '2', '3', '4', '5']); assert.equal(q.correct, 4);
});
t('wrapper thiếu đáp án vẫn null', () => {
  const [q] = phanTichVanBanDeThi('Câu 8: Hỏi?\nA. 1\nB. 2');
  assert.equal(q.correct, null);
});
console.log(`\n${pass} test đạt`);
