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
globalThis.Image = class {};
// DOM is inert. Ignore only the auto-dismiss timer used for notices.
const schedule = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => {
  const timer = schedule(fn, ms, ...args);
  if (ms >= 2400) timer.unref();
  return timer;
};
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

const library = await import('../js/quiz/library.js?v=study-03');
const cloud = await import('../js/quiz/share-cloud.js');
const write = localStorage.setItem;
const before = state.loadQuizDeck();
localStorage.setItem = (key, value) => {
  if (key.includes('quiz_deck')) throw new Error('QuotaExceededError');
  write(key, value);
};
state.setEditorMode('create');
assert.equal(library.saveEditorCard('New', 'Back', '', 'Other', ''), false);
assert.equal(state.quizItems.length, 4);
assert.ok(!state.customFolders.includes('Other'));
state.setEditorMode('edit');
state.setEditingCardId('A');
assert.equal(library.saveEditorCard('Changed', 'Back', '', 'Group1', ''), false);
assert.equal(state.quizItems[0].front, 'QA');
assert.deepEqual(state.loadQuizDeck(), before);
localStorage.setItem = write;
assert.equal(library.saveEditorCard('Changed', 'Back', '', 'Group1', 'data:image/png;base64,' + 'a'.repeat(1048576)), false);
assert.deepEqual(state.loadQuizDeck(), before);
assert.equal(library.saveEditorCard('Changed', 'Back', '', 'Group1', 'https://example.invalid/image.png'), true);
assert.equal(state.loadQuizDeck()[0].id, 'A');
assert.equal(state.loadQuizDeck()[0].front, 'Changed');
assert.equal(state.loadQuizDeck()[0].mastery, before[0].mastery);
cloud.configureQuizCloudBridge({ isLoggedIn: () => true, getUid: () => 'sample', saveDeckToCloud: async () => false });
const warn = console.warn;
try {
  console.warn = noop;
  assert.equal(await cloud.syncQuizDataToCloud(), false);
} finally { console.warn = warn; }
cloud.configureQuizCloudBridge({ saveDeckToCloud: async () => true });
assert.equal(await cloud.syncQuizDataToCloud(), true);
console.log('ok - quota, oversized images, editor recovery and cloud failure');

state.setActiveUnitFolder('ALL');
quiz.startFlashcardMode();
el('fc-learn-all').onclick();
const stage = el('quiz-stage');
assert.match(stage.innerHTML, /class="fc-card-img"/);
assert.match(stage.innerHTML, /example\.invalid\/image\.png/);
const faces = ['front', 'back'].map(id => {
  const face = el(id);
  face.querySelector = key => el(id + key);
  return face;
});
el('fc-card-inner').querySelectorAll = key => key === '.fc-face' ? faces : [];
el('fc-next-btn').onclick();
assert.doesNotMatch(el('front.my-auto').innerHTML, /fc-card-img/);
el('fc-next-btn').onclick();
assert.equal(el('front.fc-face-kicker').textContent, 'Group2');
assert.match(el('front.my-auto').innerHTML, /QC/);
assert.match(el('back.my-auto').innerHTML, /RC/);
console.log('ok - image, label and answers track the active card');

function startCards() {
  quiz.startFlashcardMode();
  el('fc-learn-all').onclick();
}
function rate(known) {
  el('fc-reveal').onclick();
  el(known ? 'fc-known' : 'fc-again').onclick();
}
const active = () => state.fcDeck[state.fcIndex].id;
startCards();
const count = () => core.getStudyStats().todayActions;
const baseline = count();
el('fc-known').onclick(); // no grade without flipping
el('fc-reveal').onclick();
el('fc-next-btn').onclick();
assert.equal(count(), baseline);
el('fc-prev-btn').onclick();
rate(false);
assert.equal(state.quizItems[0].mastery, 1);
el('fc-again').onclick(); // accidental second tap
assert.equal(count(), baseline + 1);
for (const id of ['B','C','D']) {
  assert.equal(active(), id);
  rate(true);
}
assert.equal(active(), 'A');
rate(false);
assert.match(stage.innerHTML, /Nhớ 3 · Còn quên 1/);
assert.equal(count(), baseline + 5);
console.log('ok - explicit grading, review after three cards and bounded retries');

quiz.startFlashcardMode();
assert.doesNotMatch(stage.innerHTML, /id="fc-resume"/);
startCards();
el('fc-shuffle-btn').onclick();
const order = state.fcDeck.map(c => c.id);
rate(false);
rate(true);
el('fc-reveal').onclick();
el('fc-back-folders').onclick();
assert.match(stage.innerHTML, /id="fc-resume"/);
const snapshot = [...storage.entries()].find(([k]) => k.startsWith('dtgetsinh_fc_round_v1_'));
assert.ok(snapshot);
assert.doesNotMatch(snapshot[1], /image\.png|Changed/);
state.setStorageUid('other');
state.setQuizItems(cards);
quiz.startFlashcardMode();
assert.doesNotMatch(stage.innerHTML, /id="fc-resume"/);
state.setStorageUid('sample');
quiz.startFlashcardMode();
el('fc-resume').onclick();
assert.deepEqual(state.fcDeck.map(c => c.id), order);
assert.equal(state.fcFlipped, false);
assert.equal(active(), order[2]);
rate(true);
assert.equal(active(), order[3]);
rate(true);
assert.equal(active(), order[0]);
rate(true);
assert.match(stage.innerHTML, /Nhớ 4 · Còn quên 0/);
assert.equal(storage.has(snapshot[0]), false);
startCards();
rate(true);
el('fc-back-folders').onclick();
const updated = state.quizItems.filter(card => card.id !== 'B');
updated.push(state.sanitizeCard({id:'E', front:'QE', back:'RE', topic:'Group3'}));
state.setQuizItems(updated);
quiz.startFlashcardMode();
el('fc-resume').onclick();
assert.deepEqual(state.fcDeck.map(c => c.id), ['A','C','D','E']);
assert.equal(active(), 'C');
el('fc-back-folders').onclick();
el('fc-learn-all').onclick();
assert.equal(active(), 'A');
assert.match(el('fc-rated').textContent, /0\/4/);
state.setActiveUnitFolder('Group3');
quiz.startFlashcardMode();
assert.doesNotMatch(stage.innerHTML, /id="fc-resume"/);
el('fc-learn-all').onclick();
assert.equal(state.fcDeck.length, 1);
rate(false);
rate(false);
assert.match(stage.innerHTML, /Còn quên 1/);
console.log('ok - resume, shuffle, retry queue, account isolation, changes, restart, one-card round');
