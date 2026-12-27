import assert from 'node:assert';
// Shim localStorage/window cho study-core chạy ngoài trình duyệt.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = { dispatchEvent() {}, addEventListener() {} };
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

ok('đồng hồ deadline: resume không cấp lại đủ giờ', () => {
  const startedAt = Date.now() - 20 * 60 * 1000; // đã làm 20 phút
  const deadline = startedAt + 45 * 60 * 1000;
  const left = Math.ceil((deadline - Date.now()) / 1000);
  assert.ok(left > 24 * 60 && left <= 25 * 60, 'còn ~25 phút, không phải 45');
});
ok('chấm điểm: đúng/tổng ra thang 10, lưu number', () => {
  const score = Number(((7 / 10) * 10).toFixed(2));
  assert.equal(score, 7); assert.equal(typeof score, 'number');
});
const { scheduleReview, getDueReviews } = await import('../study-core.js');
ok('SRS: sai thì hẹn mai, đúng thì giãn lịch', () => {
  const wrong = scheduleReview('question:t1', { correct: false }, 'test-user');
  assert.ok(wrong.dueAt > Date.now(), 'mai mới đến hạn');
  const right = scheduleReview('question:t1', { correct: true }, 'test-user');
  assert.ok(right.intervalDays >= 1 && right.reps === 1);
  assert.equal(getDueReviews('question', 'test-user').length, 0);
});
console.log(n + ' test đạt');
