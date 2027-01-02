import assert from 'node:assert/strict';

// Exercise the same click handlers as the app, with isolated storage and no Firebase.
const storage = new Map();
const noop = () => {};
const nodes = new Map();
const answers = Array.from({ length: 4 }, (_, i) => ({ dataset: { learnOpt: String(i) } }));
function el(id) {
  if (!nodes.has(id)) nodes.set(id, {
    id, style: {}, dataset: {}, classList: { toggle: noop, remove: noop, add: noop, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, setAttribute: noop,
    appendChild: noop, remove: noop
  });
  return nodes.get(id);
}
globalThis.localStorage = {
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: k => storage.delete(k)
};
globalThis.window = { dispatchEvent: noop, addEventListener: noop, removeEventListener: noop, scrollTo: noop };
globalThis.requestAnimationFrame = fn => fn();
globalThis.document = {
  documentElement: el('html'), body: el('body'), getElementById: el, createElement: el,
  querySelector: () => null, querySelectorAll: k => k === '[data-learn-opt]' ? answers : [],
  addEventListener: noop, removeEventListener: noop
};
const quiz = await import('../js/quiz/index.js');
const state = await import('../js/quiz/state.js');
const core = await import('../study-core.js');
const cards = ['A', 'B', 'C', 'D'].map((id, i) => state.sanitizeCard({
  id, front: 'Q' + id, back: 'R' + id, topic: i < 2 ? 'Group1' : 'Group2'
}));
state.setStorageUid('sample');
core.setStudyAccount('sample');
state.setQuizItems(cards);
state.registerQuizRenderer(quiz.renderQuizSection);

function answer(right) {
  const { queue, index, options } = state.learnState;
  const target = queue[index];
  answers[options.findIndex(item => (item.id === target.id) === right)].onclick();
  return core.getSrsMap()['word:' + target.id];
}
quiz.startLearnMode();
el('learn-mode-group').onclick();
el('learn-begin').onclick();
const missed = answer(false);
assert.equal(missed.lapses, 1);
assert.equal(core.getStudyStats().todayActions, 1);
for (let i = 1; i < cards.length; i++) {
  el('learn-next-btn').onclick();
  assert.equal(answer(true).reps, 1);
}
el('learn-next-btn').onclick();
const retried = answer(true);
assert.equal(retried.id, missed.id);
assert.equal(retried.lapses, 1);
assert.equal(retried.reps, 1);
assert.equal(core.getStudyStats().todayActions, 5);
assert.equal(core.getStudyStats().todayExp, 35);
console.log('ok - Learn records each attempt once and preserves retry EXP');
