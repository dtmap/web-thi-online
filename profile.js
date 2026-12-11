// Hồ sơ cá nhân: sửa tên, năm sinh, xem thành tích nâng cao, Thú cưng & Bảng xếp hạng Streak
import {
  auth, db, updateProfile, signOut, doc, getDoc, setDoc,
  collection, query, orderBy, limit, getDocs
} from './firebase.js';

const EXP_KEY = 'dtgetsinh_learn_exp';
const PROFILE_KEY = (uid) => `dtgetsinh_profile_${uid}`;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getLocalDateStr(d = new Date()) {
  return d.toLocaleDateString('en-CA'); // YYYY-MM-DD chuẩn múi giờ máy local (tránh lệch UTC+7)
}

function getYesterdayDateStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateStr(d);
}

function readLocalProfile(uid) {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY(uid)) || '{}') || {}; } catch (e) { return {}; }
}
function writeLocalProfile(uid, data) {
  try { localStorage.setItem(PROFILE_KEY(uid), JSON.stringify(data)); } catch (e) {}
}

async function loadProfile(uid) {
  const local = readLocalProfile(uid);
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'info'));
    if (snap.exists()) {
      const cloud = snap.data() || {};
      const merged = { ...local, ...cloud };
      writeLocalProfile(uid, merged);
      return merged;
    }
  } catch (e) { /* offline / chưa cấp quyền */ }
  return local;
}

async function saveProfile(uid, data) {
  writeLocalProfile(uid, data);
  try {
    await setDoc(doc(db, 'users', uid, 'profile', 'info'), data, { merge: true });
    return true;
  } catch (e) {
    return false;
  }
}

function getTotalExp() {
  try { return parseInt(localStorage.getItem(EXP_KEY) || '0', 10) || 0; } catch (e) { return 0; }
}

function addBonusExp(amount) {
  const cur = getTotalExp();
  const next = cur + amount;
  try { localStorage.setItem(EXP_KEY, String(next)); } catch (e) {}
  return next;
}

function levelInfo(exp) {
  let level = 1, need = 50, base = 0;
  while (exp >= base + need) { base += need; level += 1; need = 50 + (level - 1) * 25; }
  return { level, into: exp - base, need };
}

function getStreakMotivation(stats) {
  const { streak, learnedToday, todayActions, goal, freezes } = stats;
  const remain = Math.max(0, goal - todayActions);
  if (learnedToday && todayActions >= goal) {
    return `🌸 Xuất sắc! Bạn đã hoàn thành mục tiêu ${goal} lượt hôm nay và giữ vững chuỗi ${streak} ngày!`;
  }
  if (learnedToday) {
    return `🔥 Đã thắp lửa chuỗi ${streak} ngày! Chỉ còn ${remain} lượt nữa là chạm mốc mục tiêu ${goal} lượt/ngày.`;
  }
  if (streak > 0) {
    return `⚡ Chuỗi ${streak} ngày đang chờ bạn! Học thêm 1 thẻ ngay bây giờ để giữ lửa (đang có ${freezes}/2 khiên bảo vệ).`;
  }
  return `🌱 Bắt đầu ngày 1 ngay hôm nay! Đạt ${goal} lượt ôn để nhận thưởng +15 EXP hoàn thành mục tiêu ngày.`;
}

// Đẩy dữ liệu Streak nhẹ lên Bảng xếp hạng công khai
async function publishLeaderboardEntry(user, stats, profileData = {}) {
  if (!user || !stats) return;
  try {
    const isPublic = profileData.showOnLeaderboard !== false; // Mặc định hiển thị
    const lv = levelInfo(stats.exp || 0);
    const displayName = user.displayName || (user.email ? user.email.split('@')[0] : 'Học viên');
    await setDoc(doc(db, 'leaderboard', user.uid), {
      uid: user.uid,
      name: displayName,
      photoURL: user.photoURL || '',
      streak: Number(stats.streak || 0),
      bestStreak: Number(Math.max(stats.streak || 0, stats.bestStreak || 0)),
      level: lv.level,
      public: isPublic,
      lastDate: getLocalDateStr(),
      updatedAt: Date.now()
    }, { merge: true });
  } catch (e) { /* Bỏ qua khi offline hoặc chưa mở rules */ }
}

async function fetchStreakLeaderboard(maxRows = 25) {
  const q = query(
    collection(db, 'leaderboard'),
    orderBy('streak', 'desc'),
    limit(maxRows)
  );
  const snap = await getDocs(q);
  const today = getLocalDateStr();
  const yesterday = getYesterdayDateStr();

  const rows = [];
  snap.forEach(d => {
    const item = d.data() || {};
    if (item.public === false) return;
    // Nếu lần cập nhật cuối cũ hơn hôm qua thì streak thực tế trên BXH tạm tính là 0
    const isAlive = !item.lastDate || item.lastDate === today || item.lastDate === yesterday;
    const activeStreak = isAlive ? (Number(item.streak) || 0) : 0;
    rows.push({
      uid: item.uid || d.id,
      name: item.name || 'Học viên ẩn danh',
      photoURL: item.photoURL || '',
      streak: activeStreak,
      bestStreak: Number(item.bestStreak) || activeStreak,
      level: Number(item.level) || 1
    });
  });

  // Sắp xếp lại: ưu tiên streak hiện tại -> kỷ lục streak -> level
  rows.sort((a, b) => (b.streak - a.streak) || (b.bestStreak - a.bestStreak) || (b.level - a.level));
  return rows;
}

async function syncStreakWithCloud(uid, st) {
  if (!uid || !st) return;
  try {
    const meta = typeof st.getStreakMeta === 'function' ? st.getStreakMeta() : null;
    if (!meta) return;

    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'streak_sync'));
    const cloud = snap.exists() ? (snap.data() || {}) : null;

    if (cloud && typeof st.mergeRemoteStreakMeta === 'function') {
      st.mergeRemoteStreakMeta(cloud);
    }

    const latestMeta = typeof st.getStreakMeta === 'function' ? st.getStreakMeta() : meta;
    await setDoc(doc(db, 'users', uid, 'profile', 'streak_sync'), {
      ...latestMeta,
      localDate: getLocalDateStr(),
      updatedAt: Date.now()
    }, { merge: true });
  } catch (e) { /* Bỏ qua khi mất mạng */ }
}

async function collectStats() {
  const stats = {
    exp: getTotalExp(),
    words: 0,
    mastered: 0,
    learning: 0,
    unseen: 0,
    starred: 0,
    bestGame: 0,
    streak: 0,
    bestStreak: 0,
    freezes: 0,
    learnedToday: false,
    todayActions: 0,
    goal: 15,
    weekDays: [],
    autoFrozenNotice: false
  };
  try {
    const st = await import('./js/quiz/state.js');
    if (typeof st.verifyDailyStreakHealth === 'function') {
      const check = st.verifyDailyStreakHealth(getLocalDateStr());
      if (check && check.autoFrozen) stats.autoFrozenNotice = true;
    }

    const user = auth.currentUser;
    if (user) {
      syncStreakWithCloud(user.uid, st).catch(() => {});
    }

    const items = st.quizItems || [];
    stats.words = items.length;
    stats.mastered = items.filter(i => (i.mastery || 0) >= 2).length;
    stats.learning = items.filter(i => (i.mastery || 0) === 1).length;
    stats.unseen = Math.max(0, stats.words - stats.mastered - stats.learning);
    stats.starred = st.starredIds ? st.starredIds.size : 0;
    stats.bestGame = typeof st.getBestGameScore === 'function' ? st.getBestGameScore() : 0;

    if (typeof st.getStreakMeta === 'function') {
      const meta = st.getStreakMeta();
      stats.streak = meta.count;
      stats.bestStreak = meta.best;
      stats.freezes = meta.freezes;
      stats.learnedToday = meta.learnedToday;
      stats.todayActions = meta.todayActions;
      stats.goal = meta.goal;
    } else {
      stats.streak = typeof st.getDailyStreak === 'function' ? st.getDailyStreak() : 0;
      stats.bestStreak = stats.streak;
    }
    if (typeof st.getRecent7DaysActivity === 'function') {
      stats.weekDays = st.getRecent7DaysActivity();
    }

    if (user) {
      const localPf = readLocalProfile(user.uid);
      publishLeaderboardEntry(user, stats, localPf).catch(() => {});
    }
  } catch (e) {}
  return stats;
}

const TIER_BADGES = [
  {
    id: 'streak',
    icon: '🔥',
    name: 'Giữ lửa học tập',
    unit: 'ngày',
    val: s => Math.max(s.streak, s.bestStreak),
    tiers: [
      { rank: 'Đồng', target: 3 },
      { rank: 'Bạc', target: 7 },
      { rank: 'Vàng', target: 14 },
      { rank: 'Kim cương', target: 30 }
    ]
  },
  {
    id: 'mastered',
    icon: '🧠',
    name: 'Trí nhớ siêu phàm',
    unit: 'từ thuộc',
    val: s => s.mastered,
    tiers: [
      { rank: 'Đồng', target: 15 },
      { rank: 'Bạc', target: 50 },
      { rank: 'Vàng', target: 120 },
      { rank: 'Kim cương', target: 250 }
    ]
  },
  {
    id: 'exp',
    icon: '✨',
    name: 'Tích lũy tri thức',
    unit: 'EXP',
    val: s => s.exp,
    tiers: [
      { rank: 'Đồng', target: 50 },
      { rank: 'Bạc', target: 250 },
      { rank: 'Vàng', target: 800 },
      { rank: 'Kim cương', target: 2000 }
    ]
  },
  {
    id: 'words',
    icon: '📚',
    name: 'Nhà sưu tầm từ',
    unit: 'từ vựng',
    val: s => s.words,
    tiers: [
      { rank: 'Đồng', target: 30 },
      { rank: 'Bạc', target: 100 },
      { rank: 'Vàng', target: 250 },
      { rank: 'Kim cương', target: 500 }
    ]
  }
];

function evaluateTierBadge(b, stats) {
  const cur = b.val(stats);
  let unlockedCount = 0;
  for (const t of b.tiers) {
    if (cur >= t.target) unlockedCount++;
  }
  const currentTier = unlockedCount > 0 ? b.tiers[unlockedCount - 1] : null;
  const nextTier = b.tiers[unlockedCount] || b.tiers[b.tiers.length - 1];
  const isMax = unlockedCount >= b.tiers.length;
  const pct = isMax ? 100 : Math.min(100, Math.round((cur / nextTier.target) * 100));
  return { cur, unlockedCount, currentTier, nextTier, isMax, pct };
}

let achCssInjected = false;
function ensureAchievementStyles() {
  if (achCssInjected) return;
  achCssInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    .pf-ach-wrap { display: flex; flex-direction: column; gap: 12px; }
    .pf-streak-card {
      background: linear-gradient(135deg, rgba(255, 232, 242, 0.95), rgba(255, 245, 250, 0.98));
      border: 1px solid rgba(236, 72, 153, 0.25);
      border-radius: 18px;
      padding: 12px 14px;
    }
    .pf-streak-top {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    }
    .pf-streak-num {
      display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 800; color: #9d174d;
    }
    .pf-streak-sub { font-size: 11px; font-weight: 600; color: #831843; opacity: 0.88; margin-top: 2px; }
    .pf-freeze-btn {
      border: 1px solid rgba(14, 165, 233, 0.35);
      background: #f0f9ff;
      color: #0369a1;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .pf-freeze-btn:hover:not(:disabled) { background: #e0f2fe; }
    .pf-freeze-btn:disabled { opacity: 0.55; cursor: default; }

    .pf-shield-banner {
      margin-top: 8px; padding: 6px 10px; border-radius: 10px;
      background: #e0f2fe; border: 1px solid rgba(14, 165, 233, 0.3);
      color: #0369a1; font-size: 11px; font-weight: 700;
    }

    .pf-week-row {
      display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 10px;
    }
    .pf-day-pill {
      display: flex; flex-direction: column; align-items: center; gap: 3px;
      padding: 6px 2px; border-radius: 12px;
      background: rgba(255, 255, 255, 0.68);
      border: 1px solid rgba(236, 72, 153, 0.14);
      font-size: 10px; font-weight: 700; color: #9d174d;
    }
    .pf-day-pill.is-active {
      background: linear-gradient(180deg, #fce7f3, #fbcfe8);
      border-color: #ec4899;
      box-shadow: 0 2px 8px rgba(236, 72, 153, 0.16);
    }
    .pf-day-pill.is-today { outline: 2px solid #f472b6; outline-offset: 1px; }
    .pf-day-dot { font-size: 14px; line-height: 1.1; }

    .pf-goal-box {
      margin-top: 10px; padding-top: 9px;
      border-top: 1px dashed rgba(236, 72, 153, 0.24);
    }
    .pf-goal-head {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 11px; font-weight: 700; color: #831843; margin-bottom: 5px;
    }
    .pf-goal-select {
      border: 1px solid rgba(236, 72, 153, 0.3);
      background: #fff; color: #9d174d;
      border-radius: 8px; padding: 1px 6px; font-size: 10.5px; font-weight: 700;
    }
    .pf-milestone-row {
      display: flex; justify-content: space-between; align-items: center;
      margin-top: 6px; font-size: 10.5px; font-weight: 700; color: #be185d;
    }
    .pf-claim-btn {
      border: none; border-radius: 999px;
      background: linear-gradient(90deg, #ec4899, #db2777);
      color: #fff; padding: 3px 10px; font-size: 10.5px; font-weight: 800;
      cursor: pointer; box-shadow: 0 2px 6px rgba(219, 39, 119, 0.28);
    }
    .pf-claim-btn:disabled {
      background: #fce7f3; color: #be185d; box-shadow: none; cursor: default;
    }

    .pf-mastery-card {
      background: #fff9fc;
      border: 1px solid rgba(236, 72, 153, 0.2);
      border-radius: 16px;
      padding: 11px 13px;
    }
    .pf-mastery-head {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 12px; font-weight: 800; color: #831843; margin-bottom: 7px;
    }
    .pf-stack-bar {
      height: 10px; border-radius: 999px; background: #f1f5f9;
      overflow: hidden; display: flex;
    }
    .pf-stack-m { background: linear-gradient(90deg, #ec4899, #db2777); transition: width 0.3s; }
    .pf-stack-l { background: #f9a8d4; transition: width 0.3s; }
    .pf-mastery-legend {
      display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px;
      margin-top: 7px; font-size: 10.5px; font-weight: 700; color: #64748b;
    }
    .pf-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; }

    .pf-tier-grid {
      display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;
    }
    .pf-tier-card {
      background: #fff;
      border: 1px solid rgba(236, 72, 153, 0.2);
      border-radius: 14px;
      padding: 9px 10px;
      display: flex; flex-direction: column; gap: 4px;
    }
    .pf-tier-card.is-unlocked {
      background: linear-gradient(135deg, #fff5fa, #ffffff);
      border-color: rgba(236, 72, 153, 0.42);
    }
    .pf-tier-top {
      display: flex; align-items: center; justify-content: space-between; gap: 4px;
    }
    .pf-tier-title { font-size: 11.5px; font-weight: 800; color: #831843; }
    .pf-rank-pill {
      font-size: 9.5px; font-weight: 800; padding: 1px 7px; border-radius: 999px;
      background: rgba(236, 72, 153, 0.14); color: #be185d;
    }
    .pf-tier-prog {
      display: flex; justify-content: space-between; font-size: 10px; font-weight: 700; color: #9d174d;
    }
    .pf-mini-track {
      height: 6px; border-radius: 999px; background: rgba(236, 72, 153, 0.14); overflow: hidden;
    }
    .pf-mini-fill {
      height: 100%; border-radius: 999px; background: linear-gradient(90deg, #f472b6, #db2777);
    }

    /* CSS Bảng xếp hạng Streak */
    .pf-lb-wrap { display: flex; flex-direction: column; gap: 10px; }
    .pf-lb-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      background: linear-gradient(135deg, #fff1f7, #ffe4f1);
      border: 1px solid rgba(236, 72, 153, 0.26);
      border-radius: 14px; padding: 8px 12px;
      font-size: 11px; font-weight: 700; color: #9d174d;
    }
    .pf-lb-toggle {
      display: flex; align-items: center; gap: 5px; cursor: pointer;
      font-size: 10.5px; font-weight: 800; color: #be185d; white-space: nowrap;
    }
    .pf-lb-toggle input { accent-color: #db2777; cursor: pointer; }
    .pf-podium {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; align-items: end;
      padding-top: 6px;
    }
    .pf-pod-col {
      background: #fff; border: 1px solid rgba(236, 72, 153, 0.22);
      border-radius: 14px; padding: 8px 6px; text-align: center;
      display: flex; flex-direction: column; align-items: center; gap: 3px;
    }
    .pf-pod-col.is-first {
      background: linear-gradient(180deg, #fffbeb, #fff5fa);
      border: 1.5px solid #f59e0b;
      padding-bottom: 12px;
      box-shadow: 0 4px 14px rgba(245, 158, 11, 0.16);
    }
    .pf-pod-col.is-me { outline: 2px solid #ec4899; outline-offset: 1px; }
    .pf-pod-medal { font-size: 18px; line-height: 1; }
    .pf-pod-ava {
      width: 36px; height: 36px; border-radius: 50%; overflow: hidden;
      background: #fce7f3; display: flex; align-items: center; justify-content: center;
      font-size: 16px; border: 1.5px solid rgba(236, 72, 153, 0.3);
    }
    .pf-pod-ava img { width: 100%; height: 100%; object-fit: cover; }
    .pf-pod-name {
      font-size: 11px; font-weight: 800; color: #831843;
      max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .pf-pod-fire {
      font-size: 11.5px; font-weight: 900; color: #db2777;
      background: #fce7f3; padding: 1px 8px; border-radius: 999px;
    }
    .pf-lb-list { display: flex; flex-direction: column; gap: 6px; }
    .pf-lb-row {
      display: flex; align-items: center; gap: 9px;
      background: #fff; border: 1px solid rgba(236, 72, 153, 0.16);
      border-radius: 12px; padding: 7px 10px;
    }
    .pf-lb-row.is-me {
      background: linear-gradient(90deg, #fce7f3, #fff5fa);
      border-color: #ec4899;
    }
    .pf-lb-rank {
      width: 24px; text-align: center; font-size: 11.5px; font-weight: 900; color: #9d174d;
    }
    .pf-lb-ava {
      width: 28px; height: 28px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
      background: #fce7f3; display: flex; align-items: center; justify-content: center; font-size: 13px;
    }
    .pf-lb-ava img { width: 100%; height: 100%; object-fit: cover; }
    .pf-lb-info { flex: 1; min-width: 0; }
    .pf-lb-name {
      font-size: 12px; font-weight: 800; color: #831843;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .pf-lb-meta { font-size: 10px; font-weight: 600; color: #9d174d; opacity: 0.8; }
    .pf-lb-score {
      font-size: 12px; font-weight: 900; color: #be185d; white-space: nowrap;
    }
    .pf-lb-sticky {
      margin-top: 2px; padding: 8px 11px; border-radius: 12px;
      background: #fdf2f8; border: 1px dashed #ec4899;
      font-size: 11px; font-weight: 800; color: #9d174d;
      display: flex; justify-content: space-between; align-items: center;
    }
  `;
  document.head.appendChild(style);
}

let overlay = null;
let cachedProfile = null;

export function preloadProfile() {
  import('./js/quiz/state.js').catch(() => {});
  import('./pet/pet.js').catch(() => {});
}

function close() {
  if (overlay) { overlay.remove(); overlay = null; }
  document.removeEventListener('keydown', onKey);
}
function onKey(e) { if (e.key === 'Escape') close(); }

export function refreshNameEverywhere(user) {
  const name = user.displayName || (user.email ? user.email.split('@')[0] : '');
  const hello = 'Xin chào, ' + name + '!';
  const a = document.getElementById('home-user-name'); if (a) a.innerText = hello;
  const b = document.getElementById('user-name'); if (b) b.innerText = hello;
}

export async function openProfile() {
  const user = auth.currentUser;
  if (!user) return;
  close();

  overlay = document.createElement('div');
  overlay.className = 'pf-overlay';
  overlay.innerHTML = `
    <div class="pf-modal" role="dialog" aria-modal="true">
      <button type="button" class="pf-close" aria-label="Đóng">✕</button>
      <div class="pf-head">
        <div class="pf-ava" id="pf-ava"></div>
        <div>
          <div class="pf-name" id="pf-head-name"></div>
          <div class="pf-sub" id="pf-head-sub">Đang tải…</div>
        </div>
      </div>
      <div class="pf-tabs">
        <button type="button" class="pf-tab pf-tab-on" data-pf-tab="info">👤 Thông tin</button>
        <button type="button" class="pf-tab" data-pf-tab="stats">🏅 Thành tích</button>
        <button type="button" class="pf-tab" data-pf-tab="rank">🏆 Xếp hạng</button>
        <button type="button" class="pf-tab" data-pf-tab="pet">🐾 Thú cưng</button>
      </div>
      <div class="pf-body" id="pf-body"></div>
    </div>`;
  document.body.appendChild(overlay);
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('.pf-close').onclick = close;

  const ava = overlay.querySelector('#pf-ava');
  if (user.photoURL) ava.innerHTML = `<img src="${esc(user.photoURL)}" alt="">`;
  else ava.textContent = '🎓';

  const bodyEl = overlay.querySelector('#pf-body');
  bodyEl.innerHTML = '<div class="pf-skel"></div><div class="pf-skel"></div><div class="pf-skel pf-skel-s"></div>';
  const myOverlay = overlay;
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

  const localOnly = readLocalProfile(user.uid);
  const [profile, initialStats] = await Promise.all([
    cachedProfile && cachedProfile.uid === user.uid
      ? Promise.resolve(cachedProfile.data)
      : Promise.race([loadProfile(user.uid), new Promise(r => setTimeout(() => r(localOnly), 1500))]),
    collectStats()
  ]);
  cachedProfile = { uid: user.uid, data: profile };
  if (overlay !== myOverlay) return;

  let stats = initialStats;
  const headName = overlay.querySelector('#pf-head-name');
  const headSub = overlay.querySelector('#pf-head-sub');
  const setHead = () => {
    const lv = levelInfo(stats.exp);
    headName.textContent = user.displayName || user.email.split('@')[0];
    headSub.textContent = `Level ${lv.level} • ${stats.exp} EXP • 🔥 ${stats.streak} ngày`;
  };
  setHead();

  const body = overlay.querySelector('#pf-body');

  const renderInfo = () => {
    const nowY = new Date().getFullYear();
    const age = profile.birthYear ? nowY - profile.birthYear : null;
    body.innerHTML = `
      <label class="pf-label">Tên hiển thị</label>
      <input id="pf-input-name" class="pf-input" maxlength="40" value="${esc(user.displayName || '')}" placeholder="Nhập tên của bạn">
      <label class="pf-label">Năm sinh</label>
      <input id="pf-input-year" class="pf-input" type="number" min="1940" max="${nowY}" value="${esc(profile.birthYear || '')}" placeholder="VD: 2008">
      ${age !== null ? `<div class="pf-hint">Bạn ${age} tuổi.</div>` : ''}
      <label class="pf-label">Email</label>
      <input class="pf-input" value="${esc(user.email || '')}" disabled>
      <div class="pf-msg" id="pf-msg"></div>
      <button type="button" id="pf-save" class="pf-btn">💾 Lưu thông tin</button>
      <div style="margin-top:14px;padding-top:12px;border-top:1px dashed rgba(236,72,153,0.28);">
        <button type="button" id="pf-logout" style="width:100%;padding:9px 14px;border-radius:12px;border:1px solid rgba(244,63,94,0.35);background:rgba(244,63,94,0.12);color:#e11d48;font-size:12.5px;font-weight:800;cursor:pointer;">
          🚪 Đăng xuất tài khoản
        </button>
      </div>`;
    body.querySelector('#pf-save').onclick = async () => {
      const msg = body.querySelector('#pf-msg');
      const name = body.querySelector('#pf-input-name').value.trim();
      const yearRaw = body.querySelector('#pf-input-year').value.trim();
      const year = yearRaw ? parseInt(yearRaw, 10) : null;
      if (!name) { msg.textContent = '⚠️ Tên không được để trống.'; msg.className = 'pf-msg pf-warn'; return; }
      if (year !== null && (!Number.isFinite(year) || year < 1940 || year > nowY)) {
        msg.textContent = `⚠️ Năm sinh phải từ 1940 đến ${nowY}.`; msg.className = 'pf-msg pf-warn'; return;
      }
      msg.textContent = '⏳ Đang lưu…'; msg.className = 'pf-msg';
      try {
        if (name !== user.displayName) await updateProfile(user, { displayName: name });
        profile.birthYear = year;
        const cloudOk = await saveProfile(user.uid, { birthYear: year });
        await publishLeaderboardEntry(user, stats, profile);
        refreshNameEverywhere(user);
        setHead();
        msg.textContent = cloudOk ? '✅ Đã lưu!' : '✅ Đã lưu trên máy này (chưa đồng bộ được lên cloud).';
        msg.className = 'pf-msg pf-ok';
      } catch (e) {
        msg.textContent = '❌ Lỗi: ' + (e.message || e); msg.className = 'pf-msg pf-warn';
      }
    };
    const logoutBtn = body.querySelector('#pf-logout');
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        logoutBtn.disabled = true;
        logoutBtn.textContent = '⏳ Đang đăng xuất...';
        try {
          await signOut(auth);
          close();
        } catch (e) {
          logoutBtn.disabled = false;
          logoutBtn.textContent = '🚪 Đăng xuất tài khoản';
        }
      };
    }
  };

  const renderStats = async () => {
    ensureAchievementStyles();
    stats = await collectStats();
    setHead();
    const lv = levelInfo(stats.exp);
    const lvPct = Math.min(100, Math.round((lv.into / lv.need) * 100));

    const goalPct = Math.min(100, Math.round((stats.todayActions / Math.max(1, stats.goal)) * 100));
    const masteredPct = stats.words > 0 ? Math.round((stats.mastered / stats.words) * 100) : 0;
    const learningPct = stats.words > 0 ? Math.min(100 - masteredPct, Math.round((stats.learning / stats.words) * 100)) : 0;

    const todayKey = getLocalDateStr();
    const dailyBonusClaimed = localStorage.getItem('dtgetsinh_daily_bonus_date') === todayKey;
    const canClaimDailyBonus = stats.todayActions >= stats.goal && !dailyBonusClaimed;

    const nextStreakMilestone = [3, 7, 14, 30, 60, 100].find(m => m > stats.streak) || (stats.streak + 10);
    const daysToMilestone = nextStreakMilestone - stats.streak;

    const card = (icon, num, label) => `<div class="pf-stat"><div class="pf-stat-ic">${icon}</div><div class="pf-stat-num">${num}</div><div class="pf-stat-lb">${label}</div></div>`;

    body.innerHTML = `
      <div class="pf-ach-wrap">
        <div class="pf-streak-card">
          <div class="pf-streak-top">
            <div>
              <div class="pf-streak-num">🔥 Chuỗi ${stats.streak} ngày <span class="pf-streak-sub">(Kỷ lục: ${stats.bestStreak} ngày)</span></div>
              <div class="pf-streak-sub">${esc(getStreakMotivation(stats))}</div>
            </div>
            <button type="button" class="pf-freeze-btn" id="pf-buy-freeze" ${stats.freezes >= 2 ? 'disabled' : ''} title="Tự động cứu chuỗi nếu lỡ bận nghỉ 1 ngày (80 EXP/khiên)">
              🛡️ Khiên: ${stats.freezes}/2 ${stats.freezes < 2 ? '(+80 EXP)' : ''}
            </button>
          </div>

          ${stats.autoFrozenNotice ? `<div class="pf-shield-banner">🛡️ Khiên bảo vệ đã tự động kích hoạt để cứu chuỗi học tập của bạn hôm qua!</div>` : ''}

          <div class="pf-week-row">
            ${(stats.weekDays || []).map(d => `
              <div class="pf-day-pill ${d.active ? 'is-active' : ''} ${d.isToday ? 'is-today' : ''}" title="${d.date}: ${d.actions} lượt ôn">
                <span class="pf-day-dot">${d.goalMet ? '🌸' : (d.active ? '🔥' : '⚪')}</span>
                <span>${esc(d.label)}</span>
              </div>
            `).join('')}
          </div>

          <div class="pf-goal-box">
            <div class="pf-goal-head">
              <span>🎯 Mục tiêu hôm nay: <b>${stats.todayActions}/${stats.goal}</b> lượt ôn</span>
              <select class="pf-goal-select" id="pf-goal-select" aria-label="Mục tiêu mỗi ngày">
                ${[10, 15, 25, 40, 60].map(g => `<option value="${g}" ${stats.goal === g ? 'selected' : ''}>${g} lượt/ngày</option>`).join('')}
              </select>
            </div>
            <div class="pf-mini-track"><div class="pf-mini-fill" style="width:${goalPct}%"></div></div>
            <div class="pf-milestone-row">
              <span>🏆 Còn <b>${daysToMilestone} ngày</b> chạm mốc chuỗi ${nextStreakMilestone} ngày</span>
              <button type="button" class="pf-claim-btn" id="pf-claim-daily" ${canClaimDailyBonus ? '' : 'disabled'}>
                ${dailyBonusClaimed ? '✓ Đã nhận +15 EXP' : (canClaimDailyBonus ? '🎁 Nhận +15 EXP' : '🎁 Thưởng mục tiêu')}
              </button>
            </div>
          </div>
          <div class="pf-msg" id="pf-streak-msg" style="margin-top:4px"></div>
        </div>

        <div class="pf-level">
          <div class="pf-level-top"><strong>Level ${lv.level}</strong><span>${lv.into}/${lv.need} EXP lên cấp</span></div>
          <div class="pf-bar"><div style="width:${lvPct}%"></div></div>
        </div>

        <div class="pf-mastery-card">
          <div class="pf-mastery-head">
            <span>📖 Tiến độ làm chủ kho từ (${stats.words} từ)</span>
            <span>${masteredPct}% thuộc lòng</span>
          </div>
          <div class="pf-stack-bar">
            <div class="pf-stack-m" style="width:${masteredPct}%"></div>
            <div class="pf-stack-l" style="width:${learningPct}%"></div>
          </div>
          <div class="pf-mastery-legend">
            <span><i class="pf-dot" style="background:#db2777"></i>Đã thuộc: ${stats.mastered}</span>
            <span><i class="pf-dot" style="background:#f9a8d4"></i>Đang nhớ: ${stats.learning}</span>
            <span><i class="pf-dot" style="background:#cbd5e1"></i>Chưa học: ${stats.unseen}</span>
          </div>
        </div>

        <div class="pf-stats">
          ${card('✨', stats.exp, 'Tổng EXP')}
          ${card('⭐', stats.starred, 'Gắn sao')}
          ${card('🎮', stats.bestGame, 'Kỷ lục game')}
        </div>

        <div class="pf-label" style="margin-top:2px">Huy hiệu phân bậc</div>
        <div class="pf-tier-grid">
          ${TIER_BADGES.map(b => {
            const ev = evaluateTierBadge(b, stats);
            const rankLabel = ev.currentTier ? `Hạng ${ev.currentTier.rank}` : 'Chưa mở';
            return `
              <div class="pf-tier-card ${ev.unlockedCount > 0 ? 'is-unlocked' : ''}">
                <div class="pf-tier-top">
                  <span class="pf-tier-title">${b.icon} ${esc(b.name)}</span>
                  <span class="pf-rank-pill">${esc(rankLabel)}</span>
                </div>
                <div class="pf-tier-prog">
                  <span>${ev.cur}/${ev.nextTier.target} ${esc(b.unit)}</span>
                  <span>${ev.isMax ? 'Tối đa ✨' : `Mốc ${ev.nextTier.rank}`}</span>
                </div>
                <div class="pf-mini-track"><div class="pf-mini-fill" style="width:${ev.pct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    body.querySelector('#pf-goal-select')?.addEventListener('change', async (e) => {
      const st = await import('./js/quiz/state.js');
      if (typeof st.setDailyGoalTarget === 'function') {
        st.setDailyGoalTarget(e.target.value);
        renderStats();
      }
    });

    body.querySelector('#pf-claim-daily')?.addEventListener('click', async () => {
      const key = getLocalDateStr();
      if (localStorage.getItem('dtgetsinh_daily_bonus_date') === key) return;
      localStorage.setItem('dtgetsinh_daily_bonus_date', key);
      addBonusExp(15);
      await renderStats();
      const newMsg = body.querySelector('#pf-streak-msg');
      if (newMsg) {
        newMsg.textContent = '🎉 Tuyệt vời! Bạn vừa nhận +15 EXP thưởng hoàn thành mục tiêu hôm nay!';
        newMsg.className = 'pf-msg pf-ok';
      }
    });

    body.querySelector('#pf-buy-freeze')?.addEventListener('click', async () => {
      const st = await import('./js/quiz/state.js');
      const msgEl = body.querySelector('#pf-streak-msg');
      if (typeof st.buyStreakFreeze !== 'function') return;
      const res = st.buyStreakFreeze();
      if (!res.ok) {
        if (msgEl) {
          msgEl.textContent = res.reason === 'max'
            ? '🛡️ Bạn đã có tối đa 2 khiên bảo vệ rồi!'
            : '⚠️ Cần ít nhất 80 EXP để đổi 1 khiên bảo vệ chuỗi!';
          msgEl.className = 'pf-msg pf-warn';
        }
        return;
      }
      await renderStats();
      const newMsg = body.querySelector('#pf-streak-msg');
      if (newMsg) {
        newMsg.textContent = '🛡️ Đã trang bị thêm 1 Khiên bảo vệ chuỗi (-80 EXP)!';
        newMsg.className = 'pf-msg pf-ok';
      }
    });
  };

  const renderLeaderboard = async () => {
    ensureAchievementStyles();
    body.innerHTML = '<div class="pf-skel"></div><div class="pf-skel"></div><div class="pf-skel pf-skel-s"></div>';
    stats = await collectStats();
    setHead();
    await publishLeaderboardEntry(user, stats, profile);

    const isPublic = profile.showOnLeaderboard !== false;
    let rows = [];
    let loadErr = false;
    try {
      rows = await fetchStreakLeaderboard(25);
    } catch (e) {
      loadErr = true;
    }

    const renderAva = (r) => r.photoURL ? `<img src="${esc(r.photoURL)}" alt="">` : '🎓';

    // Sắp xếp thứ tự bục vinh danh: Hạng 2 (trái) - Hạng 1 (giữa) - Hạng 3 (phải)
    const podiumOrder = [
      { idx: 1, medal: '🥈', isFirst: false },
      { idx: 0, medal: '🥇', isFirst: true },
      { idx: 2, medal: '🥉', isFirst: false }
    ].filter(p => rows[p.idx]);

    const restRows = rows.slice(3, 20);
    const myRankIndex = rows.findIndex(r => r.uid === user.uid);

    body.innerHTML = `
      <div class="pf-lb-wrap">
        <div class="pf-lb-banner">
          <span>🔥 Đua top chuỗi ngày học liên tục</span>
          <label class="pf-lb-toggle" title="Bật/tắt hiển thị tên bạn trên bảng xếp hạng chung">
            <input type="checkbox" id="pf-lb-public" ${isPublic ? 'checked' : ''}>
            <span>Hiện tên tôi</span>
          </label>
        </div>

        ${loadErr ? `
          <div class="pf-msg pf-warn">⚠️ Chưa tải được bảng xếp hạng (kiểm tra mạng hoặc Firestore Rules cho collection <code>leaderboard</code>).</div>
        ` : rows.length === 0 ? `
          <div class="pf-msg">🌱 Chưa có ai trên bảng xếp hạng. Hãy ôn 1 thẻ ngay hôm nay để mở bát Top 1 nhé!</div>
        ` : `
          <div class="pf-podium">
            ${podiumOrder.map(p => {
              const r = rows[p.idx];
              const isMe = r.uid === user.uid;
              return `
                <div class="pf-pod-col ${p.isFirst ? 'is-first' : ''} ${isMe ? 'is-me' : ''}">
                  <div class="pf-pod-medal">${p.medal}</div>
                  <div class="pf-pod-ava">${renderAva(r)}</div>
                  <div class="pf-pod-name">${esc(r.name)}${isMe ? ' (Bạn)' : ''}</div>
                  <div class="pf-pod-fire">🔥 ${r.streak} ngày</div>
                  <div class="pf-lb-meta">Lv.${r.level} • Max ${r.bestStreak}</div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="pf-lb-list">
            ${restRows.map((r, i) => {
              const rank = i + 4;
              const isMe = r.uid === user.uid;
              return `
                <div class="pf-lb-row ${isMe ? 'is-me' : ''}">
                  <div class="pf-lb-rank">#${rank}</div>
                  <div class="pf-lb-ava">${renderAva(r)}</div>
                  <div class="pf-lb-info">
                    <div class="pf-lb-name">${esc(r.name)}${isMe ? ' (Bạn)' : ''}</div>
                    <div class="pf-lb-meta">Level ${r.level} • Kỷ lục: ${r.bestStreak} ngày</div>
                  </div>
                  <div class="pf-lb-score">🔥 ${r.streak} ngày</div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="pf-lb-sticky">
            <span>${!isPublic ? '🙈 Bạn đang ẩn khỏi BXH' : (myRankIndex >= 0 ? `📍 Hạng của bạn: #${myRankIndex + 1}` : '📍 Bạn chưa lọt Top 25')}</span>
            <span>🔥 ${stats.streak} ngày (Kỷ lục: ${stats.bestStreak})</span>
          </div>
        `}
      </div>
    `;

    body.querySelector('#pf-lb-public')?.addEventListener('change', async (e) => {
      profile.showOnLeaderboard = e.target.checked;
      await saveProfile(user.uid, { showOnLeaderboard: profile.showOnLeaderboard });
      await publishLeaderboardEntry(user, stats, profile);
      renderLeaderboard();
    });
  };

  const renderPet = async () => {
    try {
      const petMod = await import('./pet/pet.js');
      await petMod.renderPetTab(body, {
        user,
        onExpUpdated: async () => {
          stats = await collectStats();
          setHead();
        }
      });
    } catch (e) {
      body.innerHTML = `
        <div class="pf-pet">
          <div class="pf-pet-ic">🥚</div>
          <h4>Không tải được phòng thú cưng</h4>
          <p>Kiểm tra lại thư mục <code>pet/pet.js</code> giúp mình nhé!</p>
        </div>`;
    }
  };

  const tabs = { info: renderInfo, stats: renderStats, rank: renderLeaderboard, pet: renderPet };
  overlay.querySelectorAll('[data-pf-tab]').forEach(btn => {
    btn.onclick = () => {
      overlay.querySelectorAll('[data-pf-tab]').forEach(b => b.classList.toggle('pf-tab-on', b === btn));
      tabs[btn.dataset.pfTab]();
    };
  });
  renderInfo();
}