/* Sảnh dtgetSinh — hero tranh vẽ tay toàn khung, mỗi cảnh là một khu học.
   Azota = thư viện cổ kính, Quiz = khu vườn, Nihongo = nhà Nhật + Mikasa.
   Mũi tên hai góc dưới lướt từng khu, nút trắng pill để vào khu.
   Ảnh cảnh nhúng base64 trong lobby/scene-*.js, tải lười từng cảnh:
   cảnh đang đứng tải trước, hai cảnh còn lại tải nền khi rảnh.
   Nihongo là app riêng ở route nihongo/ — chỉ tải khi bấm vào. */
(function () {
  var CDN = 'https://cdn.jsdelivr.net/gh/dtmap/isekai-nihongo@main/public/assets/';
  var SLIDES = [
    {
      id: 'azota', name: 'Azota', title: 'Thư Viện<br>Azota',
      enter: 'VÀO AZOTA', meta: 'Thi & soạn đề · chấm điểm tự động',
      desc: 'Không gian yên tĩnh ngập tràn sách và ánh nắng ấm. Soạn đề từ Word, PDF, Markdown rồi làm bài có lời giải chi tiết, câu sai tự vào sổ tay hẹn ôn.',
      note: 'ĐỀ · LỜI GIẢI · ÔN TẬP', char: null
    },
    {
      id: 'quiz', name: 'Quiz', title: 'Khu Vườn<br>Quiz',
      enter: 'VÀO QUIZ', meta: 'Từ vựng & phản xạ · flashcard hẹn ôn',
      desc: 'Học giữa thiên nhiên xanh mát, chim hót và gió lành. Kho từ vựng chuyên ngành theo thẻ: Flashcard, Learn, Spell, Match, Random và Block Blast.',
      note: 'FLASHCARD · PHẢN XẠ · COMBO', char: null
    },
    {
      id: 'nihongo', name: 'Nihongo', title: 'Nihongo',
      enter: 'VÀO NIHONGO', meta: 'Tiếng Nhật 0 → N1 · cùng Mikasa',
      desc: 'Căn nhà nhỏ dưới tán sakura, nơi Mikasa chờ cậu mỗi ngày. Học tiếng Nhật từ kana tới N1 theo mạch Minna no Nihongo: hội thoại, kanji, đọc hiểu, nghe chép và boss cuối bài.',
      note: 'KANA · MINNA · JLPT', char: 'embedded', alt: 'Mikasa dẫn đường'
    }
  ];

  var sceneLoading = {};
  function loadScene(id) {
    window.__lobbyScenes = window.__lobbyScenes || {};
    if (window.__lobbyScenes[id]) return Promise.resolve(window.__lobbyScenes[id]);
    if (sceneLoading[id]) return sceneLoading[id];
    sceneLoading[id] = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = 'lobby/scene-' + id + '.js?v=2';
      s.onload = function () { resolve(window.__lobbyScenes[id] || ''); };
      s.onerror = function () { resolve(''); };
      document.head.appendChild(s);
    });
    return sceneLoading[id];
  }

  function init() {
    var root = document.getElementById('lobby');
    if (!root || root.dataset.ready) return;
    root.dataset.ready = '1';
    var idx = 0;
    try {
      var saved = parseInt(localStorage.getItem('dtgetsinh_lobby_slide') || '0', 10);
      if (saved >= 0 && saved < SLIDES.length) idx = saved;
    } catch (_) {}

    var els = {
      kicker: document.getElementById('lobby-kicker'),
      title: document.getElementById('lobby-title'),
      enterLabel: document.getElementById('lobby-enter-label'),
      meta: document.getElementById('lobby-meta'),
      desc: document.getElementById('lobby-desc'),
      char: document.getElementById('lobby-char'),
      prevName: document.getElementById('lobby-prev-name'),
      nextName: document.getElementById('lobby-next-name'),
      main: document.getElementById('lobby-main'),
      user: document.getElementById('lobby-user'),
      scenes: [document.getElementById('lobby-scene-a'), document.getElementById('lobby-scene-b')]
    };
    var navBtns = root.querySelectorAll('[data-lobby-go]');
    var dots = root.querySelectorAll('[data-lobby-dot]');
    var sceneFlip = 0, sceneToken = 0;

    function showScene(id) {
      var token = ++sceneToken;
      loadScene(id).then(function (url) {
        if (!url || token !== sceneToken) return;
        var next = els.scenes[sceneFlip ^ 1], cur = els.scenes[sceneFlip];
        next.style.backgroundImage = 'url("' + url + '")';
        next.classList.add('is-on');
        cur.classList.remove('is-on');
        sceneFlip ^= 1;
      });
    }

    function render(animate) {
      var s = SLIDES[idx];
      root.dataset.slide = String(idx);
      els.kicker.textContent = 'KHÔNG GIAN 0' + (idx + 1) + ' / 03';
      els.title.innerHTML = s.title;
      els.enterLabel.textContent = s.enter;
      els.meta.textContent = s.meta;
      els.desc.innerHTML = s.desc + '<strong>' + s.note + '</strong>';
      els.char.alt = s.alt || 'Mikasa';
      if (s.char && window.__lobbyChar) els.char.src = window.__lobbyChar;
      els.prevName.textContent = SLIDES[(idx + SLIDES.length - 1) % SLIDES.length].name;
      els.nextName.textContent = SLIDES[(idx + 1) % SLIDES.length].name;
      navBtns.forEach(function (b, i) {
        b.setAttribute('aria-current', i > 0 && parseInt(b.dataset.lobbyGo, 10) === idx ? 'true' : 'false');
      });
      dots.forEach(function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
      try { localStorage.setItem('dtgetsinh_lobby_slide', String(idx)); } catch (_) {}
      showScene(s.id);
      if (s.char) loadScene(s.id).then(function () { if (window.__lobbyChar && SLIDES[idx].id === s.id) els.char.src = window.__lobbyChar; });
      if (animate && els.main) {
        els.main.classList.remove('lobby-fade');
        void els.main.offsetWidth;
        els.main.classList.add('lobby-fade');
      }
    }
    function go(n) { idx = (n + SLIDES.length) % SLIDES.length; render(true); }

    document.getElementById('lobby-prev').addEventListener('click', function () { go(idx - 1); });
    document.getElementById('lobby-next').addEventListener('click', function () { go(idx + 1); });
    navBtns.forEach(function (b) {
      b.addEventListener('click', function () { go(parseInt(b.dataset.lobbyGo, 10)); });
    });
    dots.forEach(function (b, i) { b.addEventListener('click', function () { go(i); }); });

    document.getElementById('lobby-enter').addEventListener('click', function () {
      var id = SLIDES[idx].id;
      if (id === 'azota') document.getElementById('home-go-azota')?.click();
      else if (id === 'quiz') document.getElementById('home-go-quiz')?.click();
      else window.location.href = 'nihongo/';
    });

    document.addEventListener('keydown', function (e) {
      var home = document.getElementById('home-container');
      if (!home || home.classList.contains('hidden')) return;
      if (e.key === 'ArrowLeft') go(idx - 1);
      else if (e.key === 'ArrowRight') go(idx + 1);
    });

    var touchX = null;
    root.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var dx = e.changedTouches[0].clientX - touchX;
      touchX = null;
      if (Math.abs(dx) > 48) go(idx + (dx < 0 ? 1 : -1));
    }, { passive: true });

    /* Tên người dùng trên nav pill: lấy từ lời chào sẵn có, cập nhật khi đổi. */
    function syncUser() {
      var nameEl = document.getElementById('home-user-name');
      if (!els.user || !nameEl) return;
      var t = (nameEl.textContent || '').replace(/^Xin chào,?\s*/i, '').replace(/!$/, '').trim();
      els.user.textContent = t && t !== 'Xin chào' ? t : '';
    }
    syncUser();
    var nameEl2 = document.getElementById('home-user-name');
    if (nameEl2 && window.MutationObserver) {
      new MutationObserver(syncUser).observe(nameEl2, { childList: true, characterData: true, subtree: true });
    }

    render(false);
    /* Tải nền hai cảnh còn lại khi trình duyệt rảnh, để lướt là có ngay. */
    var preload = function () {
      SLIDES.forEach(function (s, i) { if (i !== idx) loadScene(s.id); });
    };
    if (window.requestIdleCallback) requestIdleCallback(preload, { timeout: 4000 });
    else setTimeout(preload, 2500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
