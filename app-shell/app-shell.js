// ==========================================================================
// app-shell.js — Điều khiển Cài đặt chung, Nhạc nền, Streak & Focus UI
// (Tách nguyên vẹn 100% từ các thẻ <script> inline cuối index.html)
// ==========================================================================

// --- 1. Bảng Cài Đặt Chung, Giao diện 3 chế độ (Hồng/Sáng/Tối), Hoa rơi & Ngôn ngữ VI/EN ---
(function () {
  const wrap = document.getElementById('global-settings-wrap');
  const openBtn = document.getElementById('btn-open-settings');
  const closeBtn = document.getElementById('btn-close-settings');
  const panel = document.getElementById('global-settings-panel');

  const LANG_KEY = 'dtgetsinh_lang_v1';
  const PRESET_KEY = 'dtgetsinh_theme_preset_v1';
  const SAKURA_KEY = 'dtgetsinh_sakura_v1';

  function setSettingsOpen(isOpen) {
    if (!panel || !openBtn) return;
    panel.classList.toggle('hidden', !isOpen);
    openBtn.setAttribute('aria-expanded', String(isOpen));
  }

  openBtn?.addEventListener('click', function (e) {
    e.stopPropagation();
    const willOpen = panel?.classList.contains('hidden');
    setSettingsOpen(Boolean(willOpen));
  });

  closeBtn?.addEventListener('click', function (e) {
    e.stopPropagation();
    setSettingsOpen(false);
    document.body.classList.remove('lobby-settings-open');
  });

  document.addEventListener('click', function (e) {
    if (wrap && !wrap.contains(e.target)) { setSettingsOpen(false); document.body.classList.remove('lobby-settings-open'); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { setSettingsOpen(false); document.body.classList.remove('lobby-settings-open'); }
  });

  // 1. Giao diện 3 chế độ (Hồng pastel / Sáng / Tối)
  const presetBtns = document.querySelectorAll('[data-theme-preset]');
  function applyThemePreset(preset) {
    const root = document.documentElement;
    const body = document.body;

    root.classList.remove('theme-bright', 'theme-dark');
    body.classList.remove('theme-bright', 'theme-dark');

    if (preset === 'bright') {
      root.classList.add('theme-bright');
      body.classList.add('theme-bright', 'light-theme');
      try {
        localStorage.setItem('dtgetsinh_bright_v1', '1');
        localStorage.setItem('dtgetsinh_theme', 'light');
      } catch (_) {}
    } else if (preset === 'dark') {
      root.classList.add('theme-dark');
      body.classList.add('theme-dark');
      body.classList.remove('light-theme');
      try {
        localStorage.setItem('dtgetsinh_bright_v1', '0');
        localStorage.setItem('dtgetsinh_theme', 'dark');
      } catch (_) {}
    } else {
      // 'pink': nền hồng pastel kawaii mặc định
      preset = 'pink';
      body.classList.add('light-theme');
      try {
        localStorage.setItem('dtgetsinh_bright_v1', '0');
        localStorage.setItem('dtgetsinh_theme', 'light');
      } catch (_) {}
    }

    try { localStorage.setItem(PRESET_KEY, preset); } catch (_) {}

    presetBtns.forEach(function (btn) {
      const active = btn.getAttribute('data-theme-preset') === preset;
      btn.classList.toggle('liquid-pill-active', active);
      btn.classList.toggle('ring-2', active);
      btn.classList.toggle('ring-pink-300/70', active);
    });
  }

  let savedPreset = 'pink';
  try {
    savedPreset = localStorage.getItem(PRESET_KEY) ||
      (localStorage.getItem('dtgetsinh_bright_v1') === '1' ? 'bright' : 'pink');
  } catch (_) {}
  applyThemePreset(savedPreset);

  presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyThemePreset(btn.getAttribute('data-theme-preset') || 'pink');
    });
  });

  // 2. Hiệu ứng cánh hoa anh đào rơi
  const sakuraBtn = document.getElementById('btn-toggle-sakura');
  let sakuraEnabled = true;
  try {
    const savedSakura = localStorage.getItem(SAKURA_KEY);
    if (savedSakura === '0') sakuraEnabled = false;
  } catch (_) {}

  function ensureSakuraLayer() {
    let layer = document.getElementById('sakura-petals-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'sakura-petals-layer';
      document.body.appendChild(layer);
      const PETALS = window.matchMedia('(max-width: 820px)').matches ? 5 : 8;
      for (let i = 0; i < PETALS; i++) {
        const p = document.createElement('span');
        p.className = 'sakura-petal';
        p.style.left = ((i * (100 / PETALS) + Math.random() * 4) % 100) + '%';
        p.style.animationDuration = (9 + (i % 6) * 1.8) + 's';
        p.style.animationDelay = (-i * 1.1) + 's';
        p.style.setProperty('--drift', ((i % 2 === 0 ? 1 : -1) * (25 + (i % 5) * 12)) + 'px');
        const size = 9 + (i % 4) * 2;
        p.style.width = size + 'px';
        p.style.height = Math.round(size * 0.8) + 'px';
        layer.appendChild(p);
      }
    }
    return layer;
  }

  function syncSakuraUI() {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    document.documentElement.classList.toggle('sakura-off', !sakuraEnabled);
    document.body.classList.toggle('sakura-off', !sakuraEnabled);
    if (sakuraEnabled) {
      const layer = ensureSakuraLayer();
      layer.style.display = 'block';
    } else {
      const existingLayer = document.getElementById('sakura-petals-layer');
      if (existingLayer) existingLayer.remove();
    }
    if (sakuraBtn) {
      sakuraBtn.textContent = sakuraEnabled
        ? (lang === 'en' ? '🌸 On' : '🌸 Bật')
        : (lang === 'en' ? '🌿 Off' : '🌿 Tắt');
      sakuraBtn.classList.toggle('liquid-pill-active', sakuraEnabled);
    }
  }

  sakuraBtn?.addEventListener('click', function () {
    sakuraEnabled = !sakuraEnabled;
    try { localStorage.setItem(SAKURA_KEY, sakuraEnabled ? '1' : '0'); } catch (_) {}
    syncSakuraUI();
  document.addEventListener('visibilitychange', function () { const l = document.getElementById('sakura-petals-layer'); if (l) l.style.animationPlayState = document.hidden ? 'paused' : ''; if (l) l.querySelectorAll('.sakura-petal').forEach(function (p) { p.style.animationPlayState = document.hidden ? 'paused' : ''; }); });
  });
  syncSakuraUI();

  // 3. Ngôn ngữ VI / EN đồng bộ toàn trang
  const SETTING_LABELS = {
    vi: {
      settingsBtn: 'Cài đặt',
      settingsTitle: 'Cài đặt chung',
      bgmTitle: 'Nhạc nền sảnh',
      bgmSub: 'Bật / tắt nhạc nền nhẹ nhàng',
      themeTitle: 'Giao diện & Màu nền',
      themeSub: 'Chọn sắc độ nền yêu thích',
      presetPink: 'Hồng',
      presetBright: 'Sáng',
      presetDark: 'Tối',
      sakuraTitle: 'Hoa anh đào rơi',
      sakuraSub: 'Hiệu ứng cánh hoa bay nhẹ nhàng',
      langTitle: '🌐 Ngôn ngữ',
      langSub: 'Chọn ngôn ngữ hiển thị'
    },
    en: {
      settingsBtn: 'Settings',
      settingsTitle: 'General Settings',
      bgmTitle: 'Lobby BGM',
      bgmSub: 'Toggle soft background music',
      themeTitle: 'Theme & Backdrop',
      themeSub: 'Pick your preferred backdrop',
      presetPink: 'Pink',
      presetBright: 'Bright',
      presetDark: 'Dark',
      sakuraTitle: 'Falling Sakura',
      sakuraSub: 'Gentle floating cherry petals',
      langTitle: '🌐 Language',
      langSub: 'Choose display language'
    }
  };

  const langBtns = document.querySelectorAll('[data-lang-choice]');
  function applySettingsLang(lang) {
    const validLang = lang === 'en' ? 'en' : 'vi';
    const dict = SETTING_LABELS[validLang];
    document.documentElement.lang = validLang;
    document.querySelectorAll('[data-setting-label]').forEach(function (el) {
      const k = el.getAttribute('data-setting-label');
      if (dict[k]) el.textContent = dict[k];
    });
    langBtns.forEach(function (b) {
      const active = b.getAttribute('data-lang-choice') === validLang;
      b.classList.toggle('bg-white/30', active);
      b.classList.toggle('shadow-sm', active);
      b.classList.toggle('opacity-65', !active);
    });
    syncSakuraUI();
    window.dispatchEvent(new CustomEvent('dtgetsinh:langchange', { detail: { lang: validLang } }));
  }

  let savedLang = 'vi';
  try { savedLang = localStorage.getItem(LANG_KEY) || 'vi'; } catch (_) {}
  applySettingsLang(savedLang);

  langBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const val = btn.getAttribute('data-lang-choice') || 'vi';
      try { localStorage.setItem(LANG_KEY, val); } catch (_) {}
      applySettingsLang(val);
    });
  });

  // 5. Cỡ chữ + giảm chuyển động
  const FONT_KEY = 'dtgetsinh_font_size_v1';
  const MOTION_KEY = 'dtgetsinh_reduce_motion_v1';
  const fontBtns = document.querySelectorAll('[data-font-size]');
  function applyFontSize(size) {
    const valid = ['small', 'normal', 'large'].includes(size) ? size : 'normal';
    document.documentElement.classList.toggle('dtg-font-small', valid === 'small');
    document.documentElement.classList.toggle('dtg-font-large', valid === 'large');
    try { localStorage.setItem(FONT_KEY, valid); } catch (_) {}
    fontBtns.forEach(b => b.classList.toggle('liquid-pill-active', b.getAttribute('data-font-size') === valid));
  }
  let savedFont = 'normal';
  try { savedFont = localStorage.getItem(FONT_KEY) || 'normal'; } catch (_) {}
  applyFontSize(savedFont);
  fontBtns.forEach(b => b.addEventListener('click', () => applyFontSize(b.getAttribute('data-font-size'))));

  const motionBtn = document.getElementById('btn-toggle-motion');
  let reduceMotion = false;
  try {
    reduceMotion = localStorage.getItem(MOTION_KEY) === '1'
      || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {}
  function applyMotion() {
    document.documentElement.classList.toggle('dtg-reduce-motion', reduceMotion);
    if (motionBtn) {
      motionBtn.textContent = `Giảm chuyển động: ${reduceMotion ? 'Bật' : 'Tắt'}`;
      motionBtn.classList.toggle('liquid-pill-active', reduceMotion);
    }
    try { localStorage.setItem(MOTION_KEY, reduceMotion ? '1' : '0'); } catch (_) {}
  }
  applyMotion();
  motionBtn?.addEventListener('click', () => { reduceMotion = !reduceMotion; applyMotion(); });
})();
  

// --- 2. Menu xổ 4 chế độ luyện tập Quiz ---
const menuWrap = document.getElementById('quiz-modes-menu-wrap');
const toggleBtn = document.getElementById('btn-toggle-quiz-modes');
const dropdown = document.getElementById('quiz-modes-dropdown');
const caret = document.getElementById('quiz-modes-caret');

function setQuizModesOpen(isOpen) {
  if (!dropdown || !toggleBtn) return;
  dropdown.classList.toggle('hidden', !isOpen);
  toggleBtn.setAttribute('aria-expanded', String(isOpen));
  if (caret) {
    caret.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
  }
}

toggleBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = dropdown?.classList.contains('hidden');
  setQuizModesOpen(Boolean(willOpen));
});

dropdown?.addEventListener('click', (e) => {
  if (e.target.closest('[data-quiz-tab]')) {
    setQuizModesOpen(false);
  }
});

document.addEventListener('click', (e) => {
  if (menuWrap && !menuWrap.contains(e.target)) {
    setQuizModesOpen(false);
  }
});
  

// --- 3. Nhạc nền sảnh + Thanh chỉnh âm lượng ---
const authBgm = document.getElementById("auth-bgm");
const btnBgm = document.getElementById("btn-toggle-bgm");
const volSlider = document.getElementById("bgm-volume-slider");
const volLabel = document.getElementById("bgm-volume-label");
const VOL_KEY = "dtgetsinh_bgm_vol_v1";

let savedVol = 25;
try {
  const v = parseInt(localStorage.getItem(VOL_KEY) || "25", 10);
  if (Number.isFinite(v)) savedVol = Math.max(0, Math.min(100, v));
} catch (_) {}

if (volSlider) volSlider.value = String(savedVol);
if (volLabel) volLabel.textContent = `${savedVol}%`;
if (authBgm) {
  authBgm.preload = "none"; // chỉ tải nhạc 7MB khi bấm bật
  authBgm.volume = savedVol / 100;
}

function syncBgmUI(labelOverride = "") {
  if (!btnBgm || !authBgm) return;
  const lang = document.documentElement.lang === "en" ? "en" : "vi";
  if (labelOverride) {
    btnBgm.textContent = labelOverride;
    return;
  }
  const isPlaying = !authBgm.paused;
  btnBgm.textContent = isPlaying
    ? (lang === "en" ? "🔊 On" : "🔊 Bật")
    : (lang === "en" ? "🔇 Off" : "🔇 Tắt");
  btnBgm.classList.toggle("liquid-pill-active", isPlaying);
}

async function playBgm() {
  if (!authBgm) return;
  try {
    const pct = volSlider ? parseInt(volSlider.value, 10) : savedVol;
    authBgm.volume = Math.max(0.02, pct / 100);
    await authBgm.play();
    syncBgmUI();
  } catch (err) {
    syncBgmUI("⚠️ Lỗi nhạc");
    setTimeout(() => syncBgmUI(), 1800);
  }
}

function stopBgm() {
  if (!authBgm) return;
  authBgm.pause();
  syncBgmUI();
}

volSlider?.addEventListener("input", () => {
  const pct = Math.max(0, Math.min(100, parseInt(volSlider.value, 10) || 0));
  if (volLabel) volLabel.textContent = `${pct}%`;
  if (authBgm) authBgm.volume = pct / 100;
  try { localStorage.setItem(VOL_KEY, String(pct)); } catch (_) {}
  if (pct === 0 && authBgm && !authBgm.paused) stopBgm();
});

authBgm?.addEventListener("play", () => syncBgmUI());
authBgm?.addEventListener("pause", () => syncBgmUI());
authBgm?.addEventListener("error", () => syncBgmUI("⚠️ Thiếu MP3"));
window.addEventListener("dtgetsinh:langchange", () => syncBgmUI());

btnBgm?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!authBgm) return;
  if (authBgm.paused) playBgm();
  else stopBgm();
});

syncBgmUI();
  

// --- 4. Chuỗi Streak: đọc từ study-core (một nguồn chung Azota/Quiz/Hồ sơ) ---
const DAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function readUnifiedStats() {
  if (window.__dtgStudyStats) return window.__dtgStudyStats;
  try {
    const uid = localStorage.getItem('dtgetsinh_active_uid_v1') || 'guest';
    const streakRaw = JSON.parse(localStorage.getItem(`dtgetsinh_quiz_streak_v1_${uid}`) || '{}');
    const daily = JSON.parse(localStorage.getItem(`dtgetsinh_quiz_daily_log_v1_${uid}`) || '{}');
    const exp = parseInt(localStorage.getItem(`dtgetsinh_learn_exp_${uid}`) || localStorage.getItem('dtgetsinh_learn_exp') || '0', 10) || 0;
    const key = (offset) => {
      const d = new Date(); d.setDate(d.getDate() + offset);
      return d.toLocaleDateString('en-CA');
    };
    const today = key(0), yesterday = key(-1);
    const week = [];
    for (let i = -6; i <= 0; i++) {
      const entry = daily[key(i)] || { actions: 0 };
      week.push({ date: key(i), actions: entry.actions || 0, active: (entry.actions || 0) > 0 });
    }
    return {
      exp,
      streak: (streakRaw.lastDate === today || streakRaw.lastDate === yesterday) ? (streakRaw.count || 1) : 0,
      learnedToday: streakRaw.lastDate === today,
      todayActions: (daily[today] || {}).actions || 0,
      goal: parseInt(localStorage.getItem(`dtgetsinh_quiz_daily_goal_v1_${uid}`) || '15', 10) || 15,
      week
    };
  } catch (_) {
    return { exp: 0, streak: 0, learnedToday: false, todayActions: 0, goal: 15, week: [] };
  }
}

function renderStudyStreak() {
  const titleEl = document.getElementById("streak-title");
  const subEl = document.getElementById("streak-subtitle");
  const weekEl = document.getElementById("streak-week-days");
  if (!titleEl || !subEl || !weekEl) return;
  const stats = readUnifiedStats();
  titleEl.textContent = `${stats.streak} ngày streak • ✨ ${stats.exp} EXP`;
  subEl.textContent = stats.learnedToday
    ? `Hôm nay đã học ${stats.todayActions}/${stats.goal} lượt. Hoàn thành xuất sắc luôn! 💖`
    : (stats.streak > 0
        ? "Làm 1 đề hoặc ôn từ ngay để giữ chuỗi hôm nay nhé! 🔥"
        : "Bắt đầu học hôm nay để tạo chuỗi mới nào! ✨");

  // Tuần hiện tại T2 -> CN, đánh dấu theo nhật ký học chung.
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() + (now.getDay() === 0 ? -6 : 1 - now.getDay()));
  const activeDates = new Set((stats.week || []).filter(d => d.active).map(d => d.date));
  const todayKey = now.toLocaleDateString('en-CA');
  weekEl.innerHTML = DAY_LABELS.map((label, idx) => {
    const cell = new Date(monday); cell.setDate(monday.getDate() + idx);
    const cellKey = cell.toLocaleDateString('en-CA');
    const isDone = activeDates.has(cellKey);
    const isToday = cellKey === todayKey;
    return `
      <div class="flex flex-col items-center gap-1.5">
        <span class="text-[11px] font-bold ${isToday ? "text-amber-300" : "text-white/75"} text-crisp">${label}</span>
        <div class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold transition-all ${
          isDone
            ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_0_12px_rgba(251,146,60,0.65)]"
            : "bg-white/15 border border-white/25 text-transparent"
        }">✓</div>
      </div>`;
  }).join("");
}
window.renderStudyStreak = renderStudyStreak;
window.addEventListener('dtgetsinh:study-updated', renderStudyStreak);
renderStudyStreak();

// --- 5. Đồng bộ nút Cài đặt (chỉ hiện ở Trang chủ) & Chế độ tập trung khi làm bài Quiz ---
(function () {
  // Các tab thuộc màn hình chính của Quiz (hiện nút Flashcard & Chế độ luyện tập)
  const MAIN_QUIZ_TABS = new Set(['library', 'starred']);

  window.__syncAppFocusUI = function (activeQuizTab) {
    const homeEl = document.getElementById('home-container');
    const settingsWrap = document.getElementById('global-settings-wrap');
    const settingsPanel = document.getElementById('global-settings-panel');
    const openSettingsBtn = document.getElementById('btn-open-settings');

    // 1. Nút Cài đặt: CHỈ hiện khi đang ở Trang chủ (#home-container hiển thị)
    const isHomeVisible = Boolean(homeEl && !homeEl.classList.contains('hidden'));
    if (settingsWrap) {
      settingsWrap.classList.toggle('hidden', !isHomeVisible);
    }
    if (!isHomeVisible && settingsPanel) {
      settingsPanel.classList.add('hidden');
      openSettingsBtn?.setAttribute('aria-expanded', 'false');
    }

    // 2. Trong Không gian Quiz: ẩn header phụ + nút Flashcard & Chế độ luyện tập khi đang vô làm bài
    const quizContainer = document.getElementById('quiz-mode-container');
    const quizHeader = document.getElementById('quiz-space-header');
    const quizSubnav = document.getElementById('quiz-subnav-bar');
    const dropdown = document.getElementById('quiz-modes-dropdown');
    const toggleBtn = document.getElementById('btn-toggle-quiz-modes');
    const caret = document.getElementById('quiz-modes-caret');

    const tab = typeof activeQuizTab === 'string'
      ? activeQuizTab
      : (window.__currentQuizTab || 'library');

    const isQuizVisible = Boolean(quizContainer && !quizContainer.classList.contains('hidden'));
    const isPlayingQuiz = isQuizVisible && !MAIN_QUIZ_TABS.has(tab);

    if (quizHeader) quizHeader.classList.toggle('hidden', isPlayingQuiz);
    if (quizSubnav) quizSubnav.classList.toggle('hidden', isPlayingQuiz);
    if (quizContainer) quizContainer.classList.toggle('quiz-focus-playing', isPlayingQuiz);

    if (isPlayingQuiz && dropdown) {
      dropdown.classList.add('hidden');
      toggleBtn?.setAttribute('aria-expanded', 'false');
      if (caret) caret.style.transform = 'rotate(0deg)';
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    window.__syncAppFocusUI();
    const targets = ['auth-container', 'home-container', 'dashboard-container', 'quiz-mode-container', 'exam-room-container']
      .map(id => document.getElementById(id))
      .filter(Boolean);
    const obs = new MutationObserver(() => window.__syncAppFocusUI());
    targets.forEach(el => obs.observe(el, { attributes: true, attributeFilter: ['class'] }));
  });
})();
  
