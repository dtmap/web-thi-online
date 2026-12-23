// study-core.js — một nguồn sự thật cho streak / EXP / mục tiêu ngày / SRS.
// Trước đây Azota, Quiz và Hồ sơ mỗi nơi giữ một bộ số riêng nên lệch nhau.
// Module này ghi đúng các key Quiz đang dùng (streak + daily log theo uid)
// và EXP theo uid (migrate từ key cũ không gắn uid), rồi phát sự kiện để
// mọi màn hình cùng cập nhật.

const ACTIVE_UID_KEY = 'dtgetsinh_active_uid_v1';
const LEGACY_EXP_KEY = 'dtgetsinh_learn_exp';
const STREAK_BASE = 'dtgetsinh_quiz_streak_v1';
const DAILY_BASE = 'dtgetsinh_quiz_daily_log_v1';
const GOAL_BASE = 'dtgetsinh_quiz_daily_goal_v1';
const SRS_BASE = 'dtgetsinh_srs_v1';
const LAST_RESULT_BASE = 'dtgetsinh_last_result_v1';
const EXAM_DRAFT_BASE = 'dtgetsinh_exam_draft_v1';

let activeUid = null;
try { activeUid = localStorage.getItem(ACTIVE_UID_KEY) || null; } catch (_) {}

function uidPart(uid = activeUid) {
  const clean = String(uid || '').trim();
  return clean || 'guest';
}
function scoped(base, uid = activeUid) {
  return `${base}_${uidPart(uid)}`;
}
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}
export function localDateKey(offsetDays = 0, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function startOfDayMs(offsetDays = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime() + offsetDays * 86400000;
}

export function setStudyAccount(uid) {
  activeUid = String(uid || '').trim() || null;
  try {
    if (activeUid) localStorage.setItem(ACTIVE_UID_KEY, activeUid);
    else localStorage.removeItem(ACTIVE_UID_KEY);
  } catch (_) {}
  emitStudyUpdated();
  return activeUid;
}
export function getStudyAccount() { return activeUid; }

// ---------- EXP ----------
function expKey(uid = activeUid) { return scoped(LEGACY_EXP_KEY, uid); }
export function getExp(uid = activeUid) {
  let scopedVal = NaN;
  let legacyVal = 0;
  try {
    scopedVal = parseInt(localStorage.getItem(expKey(uid)) || '', 10);
    legacyVal = parseInt(localStorage.getItem(LEGACY_EXP_KEY) || '0', 10) || 0;
  } catch (_) {}
  if (Number.isFinite(scopedVal)) return Math.max(0, scopedVal);
  // Lần đầu theo uid: nhận EXP cũ làm mốc, ghi sang key theo tài khoản.
  const migrated = Math.max(0, legacyVal);
  try { localStorage.setItem(expKey(uid), String(migrated)); } catch (_) {}
  return migrated;
}
export function setExp(value, uid = activeUid) {
  const next = Math.max(0, Math.round(Number(value) || 0));
  try { localStorage.setItem(expKey(uid), String(next)); } catch (_) {}
  emitStudyUpdated();
  return next;
}
export function addExp(amount, uid = activeUid) {
  return setExp(getExp(uid) + (Number(amount) || 0), uid);
}
export function spendExp(amount, uid = activeUid) {
  const cur = getExp(uid);
  if (cur < amount) return { ok: false, exp: cur };
  return { ok: true, exp: setExp(cur - amount, uid) };
}

// ---------- Streak / daily ----------
export function getDailyGoal(uid = activeUid) {
  let n = 15;
  try { n = parseInt(localStorage.getItem(scoped(GOAL_BASE, uid)) || '15', 10); } catch (_) {}
  return Number.isFinite(n) && n > 0 ? n : 15;
}
export function getDailyLog(uid = activeUid) {
  const raw = readJson(scoped(DAILY_BASE, uid), {});
  return raw && typeof raw === 'object' ? raw : {};
}
function bumpDaily(actionsDelta, expDelta, uid = activeUid) {
  const today = localDateKey(0);
  const log = getDailyLog(uid);
  const cur = log[today] || { actions: 0, exp: 0 };
  log[today] = {
    actions: Math.max(0, (cur.actions || 0) + actionsDelta),
    exp: Math.max(0, (cur.exp || 0) + expDelta)
  };
  const keys = Object.keys(log).sort();
  if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(k => delete log[k]);
  writeJson(scoped(DAILY_BASE, uid), log);
  return log[today];
}
export function getStudyStats(uid = activeUid) {
  const today = localDateKey(0);
  const yesterday = localDateKey(-1);
  const raw = readJson(scoped(STREAK_BASE, uid), {});
  const active = raw.lastDate === today || raw.lastDate === yesterday;
  const streak = active ? (raw.count || 1) : 0;
  const log = getDailyLog(uid);
  const todayEntry = log[today] || { actions: 0, exp: 0 };
  const week = [];
  for (let i = -6; i <= 0; i++) {
    const key = localDateKey(i);
    const entry = log[key] || { actions: 0, exp: 0 };
    week.push({ date: key, actions: entry.actions || 0, exp: entry.exp || 0, active: (entry.actions || 0) > 0 });
  }
  return {
    uid: uidPart(uid),
    exp: getExp(uid),
    streak,
    bestStreak: Math.max(streak, raw.best || 0),
    freezes: Math.max(0, Math.min(2, raw.freezes || 0)),
    lastDate: raw.lastDate || null,
    learnedToday: raw.lastDate === today,
    todayActions: todayEntry.actions || 0,
    todayExp: todayEntry.exp || 0,
    goal: getDailyGoal(uid),
    week
  };
}
export function recordStudyActivity({ exp = 0, actions = 1, source = '' } = {}, uid = activeUid) {
  const expGain = Math.max(0, Math.round(Number(exp) || 0));
  if (expGain > 0) {
    // Ghi thẳng, tránh emit hai lần; emit ở cuối hàm.
    try { localStorage.setItem(expKey(uid), String(getExp(uid) + expGain)); } catch (_) {}
  }
  bumpDaily(Math.max(0, Math.round(Number(actions) || 0)), expGain, uid);

  const today = localDateKey(0);
  const yesterday = localDateKey(-1);
  const twoDaysAgo = localDateKey(-2);
  const raw = readJson(scoped(STREAK_BASE, uid), {});
  if (raw.lastDate !== today) {
    let freezes = Math.max(0, Math.min(2, raw.freezes || 0));
    let nextCount = 1;
    if (raw.lastDate === yesterday) {
      nextCount = (raw.count || 1) + 1;
    } else if (raw.lastDate === twoDaysAgo && freezes > 0) {
      freezes -= 1;
      nextCount = (raw.count || 1) + 1;
    }
    writeJson(scoped(STREAK_BASE, uid), {
      lastDate: today,
      count: nextCount,
      best: Math.max(nextCount, raw.best || 0),
      freezes
    });
  }
  const stats = getStudyStats(uid);
  emitStudyUpdated(stats, source);
  return stats;
}
export function buyStreakFreeze(uid = activeUid) {
  const raw = readJson(scoped(STREAK_BASE, uid), {});
  const freezes = Math.max(0, Math.min(2, raw.freezes || 0));
  if (freezes >= 2) return { ok: false, reason: 'max' };
  const paid = spendExp(80, uid);
  if (!paid.ok) return { ok: false, reason: 'exp' };
  writeJson(scoped(STREAK_BASE, uid), { ...raw, freezes: freezes + 1 });
  emitStudyUpdated();
  return { ok: true, freezes: freezes + 1 };
}
function emitStudyUpdated(stats = null, source = '') {
  try {
    const detail = stats || getStudyStats();
    window.__dtgStudyStats = detail;
    window.dispatchEvent(new CustomEvent('dtgetsinh:study-updated', { detail: { ...detail, source } }));
  } catch (_) {}
}
export function refreshStudyStats() { emitStudyUpdated(); }

// ---------- SRS ----------
const SRS_INTERVALS = [1, 3, 7, 14, 30, 60];
// ts-fsrs (FSRS như Anki): tính lịch ôn theo độ khó từng mục + khả năng sắp quên.
// Tải lười từ CDN; chưa tải xong thì tạm dùng khoảng cố định cũ.
let fsrsLib = null;
let fsrsLoading = null;
function loadFsrs() {
  if (fsrsLib) return Promise.resolve(fsrsLib);
  if (!fsrsLoading) {
    fsrsLoading = import('https://cdn.jsdelivr.net/npm/ts-fsrs@5/+esm')
      .then(mod => { fsrsLib = mod; return mod; })
      .catch(() => null);
  }
  return fsrsLoading;
}
loadFsrs();
function fsrsSchedule(prev, correct) {
  if (!fsrsLib) return null;
  try {
    const { createEmptyCard, fsrs, Rating } = fsrsLib;
    const now = new Date();
    let card = createEmptyCard(now);
    if (prev && prev.fsrs) {
      card = {
        ...card, ...prev.fsrs,
        due: new Date(prev.fsrs.due || now),
        last_review: prev.fsrs.last_review ? new Date(prev.fsrs.last_review) : undefined
      };
    }
    const rating = correct ? Rating.Good : Rating.Again;
    const result = fsrs({ enable_fuzz: true }).next(card, now, rating);
    const nextCard = result.card;
    const intervalDays = Math.max(1, Math.round((nextCard.due - now) / 86400000));
    return {
      intervalDays,
      dueAt: nextCard.due.getTime(),
      fsrs: {
        ...nextCard,
        due: nextCard.due.toISOString(),
        last_review: nextCard.last_review ? nextCard.last_review.toISOString() : null
      }
    };
  } catch (e) {
    return null;
  }
}
export function getSrsMap(uid = activeUid) {
  const raw = readJson(scoped(SRS_BASE, uid), {});
  return raw && typeof raw === 'object' ? raw : {};
}
function saveSrsMap(map, uid = activeUid) { writeJson(scoped(SRS_BASE, uid), map); }

/**
 * Lên lịch ôn lại. Sai -> mai ôn lại (interval reset).
 * Đúng -> giãn dần 1, 3, 7, 14, 30, 60 ngày.
 */
export function scheduleReview(id, { type = 'question', correct = false, title = '' } = {}, uid = activeUid) {
  if (!id) return null;
  const map = getSrsMap(uid);
  const prev = map[id] || { reps: 0, lapses: 0, intervalDays: 0 };
  let reps = prev.reps || 0;
  let lapses = prev.lapses || 0;
  let intervalDays;
  if (correct) {
    intervalDays = SRS_INTERVALS[Math.min(reps, SRS_INTERVALS.length - 1)];
    reps += 1;
  } else {
    intervalDays = 1;
    reps = 0;
    lapses += 1;
  }
  const fsrsResult = fsrsSchedule(prev, correct);
  const entry = {
    id,
    type,
    title: title || prev.title || '',
    reps,
    lapses,
    intervalDays: fsrsResult ? fsrsResult.intervalDays : intervalDays,
    dueAt: fsrsResult ? fsrsResult.dueAt : startOfDayMs(intervalDays),
    fsrs: fsrsResult ? fsrsResult.fsrs : (prev.fsrs || null),
    updatedAt: Date.now()
  };
  map[id] = entry;
  saveSrsMap(map, uid);
  emitStudyUpdated();
  return entry;
}
export function removeReview(id, uid = activeUid) {
  const map = getSrsMap(uid);
  if (map[id]) { delete map[id]; saveSrsMap(map, uid); emitStudyUpdated(); }
}
export function getDueReviews(type = null, uid = activeUid) {
  const endToday = startOfDayMs(1) - 1;
  return Object.values(getSrsMap(uid))
    .filter(e => (!type || e.type === type) && (e.dueAt || 0) <= endToday)
    .sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0));
}
export function getReviewStats(uid = activeUid) {
  const all = Object.values(getSrsMap(uid));
  const due = getDueReviews(null, uid);
  return {
    total: all.length,
    due: due.length,
    dueQuestions: due.filter(e => e.type === 'question').length,
    dueWords: due.filter(e => e.type === 'word').length,
    nextDueAt: all.length ? Math.min(...all.map(e => e.dueAt || Infinity)) : null
  };
}
export function isReviewDue(id, uid = activeUid) {
  const entry = getSrsMap(uid)[id];
  if (!entry) return false;
  return (entry.dueAt || 0) <= startOfDayMs(1) - 1;
}

// ---------- Kết quả gần nhất + bài làm dở ----------
export function saveLastResult(result, uid = activeUid) {
  writeJson(scoped(LAST_RESULT_BASE, uid), { ...result, savedAt: Date.now() });
  emitStudyUpdated();
}
export function getLastResult(uid = activeUid) {
  return readJson(scoped(LAST_RESULT_BASE, uid), null);
}
export function saveExamDraft(draft, uid = activeUid) {
  if (!draft) return;
  writeJson(scoped(EXAM_DRAFT_BASE, uid), { ...draft, savedAt: Date.now() });
}
export function getExamDraft(uid = activeUid) {
  const draft = readJson(scoped(EXAM_DRAFT_BASE, uid), null);
  if (!draft || !Array.isArray(draft.questions) || draft.questions.length === 0) return null;
  // Nháp quá 7 ngày thì bỏ, tránh gợi ý bài cũ mốc.
  if (Date.now() - (draft.savedAt || 0) > 7 * 86400000) return null;
  return draft;
}
export function clearExamDraft(uid = activeUid) {
  try { localStorage.removeItem(scoped(EXAM_DRAFT_BASE, uid)); } catch (_) {}
  emitStudyUpdated();
}
