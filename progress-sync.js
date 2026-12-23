// progress-sync.js — đồng bộ tiến độ học lên Firestore theo tài khoản.
// Streak / EXP / lịch học ngày / mục tiêu / SRS / sổ tay câu sai theo tài
// khoản qua mọi máy. localStorage vẫn là bản đệm để web chạy nhanh/offline;
// khi đăng nhập, bản trên mây và bản máy được gộp (không mất dữ liệu bên nào)
// rồi đẩy bản gộp lên mây. Thay đổi sau đó tự đẩy lên sau vài giây.
import { db, doc, getDoc, setDoc } from './firebase.js';

let syncUid = null;
let pushTimer = null;
let lastPushedHash = '';
let applyingRemote = false;

function keysFor(uid) {
  return {
    exp: `dtgetsinh_learn_exp_${uid}`,
    streak: `dtgetsinh_quiz_streak_v1_${uid}`,
    daily: `dtgetsinh_quiz_daily_log_v1_${uid}`,
    goal: `dtgetsinh_quiz_daily_goal_v1_${uid}`,
    srs: `dtgetsinh_srs_v1_${uid}`,
    wrong: `dtgetsinh_wrong_notebook_v1_${uid}`
  };
}
function readJson(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch (_) { return fallback; }
}
function snapshotLocal(uid) {
  const k = keysFor(uid);
  return {
    exp: Math.max(0, parseInt(localStorage.getItem(k.exp) || '0', 10) || 0),
    streak: readJson(k.streak, {}),
    daily: readJson(k.daily, {}),
    goal: parseInt(localStorage.getItem(k.goal) || '15', 10) || 15,
    srs: readJson(k.srs, {}),
    wrong: readJson(k.wrong, [])
  };
}
function writeLocal(uid, data) {
  const k = keysFor(uid);
  applyingRemote = true;
  try {
    localStorage.setItem(k.exp, String(data.exp || 0));
    localStorage.setItem(k.streak, JSON.stringify(data.streak || {}));
    localStorage.setItem(k.daily, JSON.stringify(data.daily || {}));
    localStorage.setItem(k.goal, String(data.goal || 15));
    localStorage.setItem(k.srs, JSON.stringify(data.srs || {}));
    localStorage.setItem(k.wrong, JSON.stringify(data.wrong || []));
  } catch (_) {}
  applyingRemote = false;
  window.dispatchEvent(new CustomEvent('dtgetsinh:progress-synced'));
  window.dispatchEvent(new CustomEvent('dtgetsinh:study-updated', { detail: { source: 'sync' } }));
}

export function mergeProgress(local, remote) {
  if (!remote) return local;
  // EXP: lấy mốc cao hơn (EXP chỉ tăng, trừ khi mua freeze — chấp nhận sai lệch nhỏ)
  const exp = Math.max(local.exp || 0, remote.exp || 0);
  // Lịch ngày: gộp theo ngày, lấy số lớn hơn
  const daily = { ...(remote.daily || {}) };
  for (const [day, entry] of Object.entries(local.daily || {})) {
    const r = daily[day] || { actions: 0, exp: 0 };
    daily[day] = {
      actions: Math.max(r.actions || 0, entry.actions || 0),
      exp: Math.max(r.exp || 0, entry.exp || 0)
    };
  }
  // Streak: bản có ngày học gần hơn thắng; best lấy max
  const ls = local.streak || {}, rs = remote.streak || {};
  const streakBase = String(ls.lastDate || '') >= String(rs.lastDate || '') ? ls : rs;
  const streak = { ...streakBase, best: Math.max(ls.best || 0, rs.best || 0) };
  // SRS: gộp theo id, bản updatedAt mới hơn thắng
  const srs = { ...(remote.srs || {}) };
  for (const [id, entry] of Object.entries(local.srs || {})) {
    if (!srs[id] || (entry.updatedAt || 0) >= (srs[id].updatedAt || 0)) srs[id] = entry;
  }
  // Sổ tay câu sai: gộp theo id/fingerprint, bản mới hơn thắng
  const wrongMap = new Map();
  const wrongKey = (item) => item.id || `${item.question || item.text || ''}::${(item.options || []).join('|')}`;
  for (const item of [...(remote.wrong || []), ...(local.wrong || [])]) {
    const key = wrongKey(item);
    const prev = wrongMap.get(key);
    if (!prev || (item.updatedAt || item.addedAt || 0) >= (prev.updatedAt || prev.addedAt || 0)) {
      wrongMap.set(key, item);
    }
  }
  return {
    exp,
    streak,
    daily,
    goal: local.goal || remote.goal || 15,
    srs,
    wrong: [...wrongMap.values()]
  };
}

async function pushProgress() {
  if (!syncUid) return;
  const data = snapshotLocal(syncUid);
  const hash = JSON.stringify(data);
  if (hash === lastPushedHash) return;
  try {
    await setDoc(doc(db, 'progress', syncUid), { ...data, updatedAt: Date.now() });
    lastPushedHash = hash;
  } catch (err) {
    console.warn('[dtgetSinh] Chưa đồng bộ tiến độ lên mây được:', err?.message || err);
  }
}
function schedulePush() {
  if (!syncUid || applyingRemote) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushProgress, 3000);
}

export async function startProgressSync(uid) {
  syncUid = uid || null;
  if (!syncUid) return;
  try {
    const snap = await getDoc(doc(db, 'progress', syncUid));
    const remote = snap.exists() ? snap.data() : null;
    const merged = mergeProgress(snapshotLocal(syncUid), remote);
    writeLocal(syncUid, merged);
    lastPushedHash = '';
    await pushProgress();
  } catch (err) {
    console.warn('[dtgetSinh] Chưa tải tiến độ từ mây được:', err?.message || err);
  }
}
export function stopProgressSync() {
  syncUid = null;
  clearTimeout(pushTimer);
}

window.addEventListener('dtgetsinh:study-updated', schedulePush);
// Sổ tay câu sai không phát sự kiện riêng: kiểm tra định kỳ, chỉ đẩy khi đổi.
setInterval(schedulePush, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') pushProgress();
});
