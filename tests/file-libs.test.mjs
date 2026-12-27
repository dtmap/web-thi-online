import assert from 'node:assert';
import { pdfItemsToLines, stripPdfChrome } from '../js/file-libs.js';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };
const item = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] });
ok('PDF tách dòng theo Y, không nối 1 dòng/trang', () => {
  const lines = pdfItemsToLines([item('Câu 1: Hỏi?', 40, 700), item('A. Một', 40, 680), item('B. Hai', 40, 660)], 600);
  assert.deepEqual(lines, ['Câu 1: Hỏi?', 'A. Một', 'B. Hai']);
});
ok('PDF 2 cột: cột trái trước cột phải', () => {
  const items = [];
  for (let i = 0; i < 5; i++) { items.push(item('Trái ' + i, 40, 700 - i * 20)); items.push(item('Phải ' + i, 320, 700 - i * 20)); }
  const lines = pdfItemsToLines(items, 600);
  assert.equal(lines[0], 'Trái 0'); assert.equal(lines[5], 'Phải 0');
});
ok('bỏ header lặp + số trang', () => {
  const pages = [['Đề thi thử', 'Câu 1', '1'], ['Đề thi thử', 'Câu 2', '2'], ['Đề thi thử', 'Câu 3', '3']];
  assert.deepEqual(stripPdfChrome(pages), [['Câu 1'], ['Câu 2'], ['Câu 3']]);
});
console.log(n + ' test đạt');
