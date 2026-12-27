/* Sảnh dtgetSinh toàn màn hình — ảnh Ghibli thật phối lại, mỗi cảnh một khu học.
   Azota = thư viện cổ kính, Quiz = khu vườn tự nhiên, Nihongo = phòng gác mái.
   Mũi tên hai góc dưới lướt từng khu, nút trắng pill để vào khu.
   Cảnh SVG vẽ tay trong code (không ảnh AI), học bảng màu/chi tiết từ tham khảo Pinterest Ghibli. */
(function () {
  var SLIDES = [
    { id:'azota', name:'Azota', zone:'01. Thư viện cổ kính', enter:'KHÁM PHÁ NGAY',
      meta:'Azota · Thi & soạn đề',
      desc:'Không gian yên tĩnh, ngập tràn sách cổ và ánh nắng ấm. Soạn đề từ Word, PDF, Markdown rồi làm bài có lời giải chi tiết, câu sai tự vào sổ tay hẹn ôn.',
      info:['Soạn đề từ Word, PDF, Markdown và file text','Làm bài luyện tập hoặc thi thật có chấm điểm','Câu sai vào sổ tay và được hẹn ôn đúng lúc'] },
    { id:'quiz', name:'Quiz', zone:'02. Khu vườn tự nhiên', enter:'KHÁM PHÁ NGAY',
      meta:'Quiz · Từ vựng & phản xạ',
      desc:'Học giữa thiên nhiên xanh mát, chim hót và gió lành. Kho từ vựng chuyên ngành theo thẻ với Flashcard, Learn, Spell, Match, Random và Block Blast.',
      info:['Flashcard hẹn ôn theo mức độ thuộc','Learn, Spell, Match và Random luyện phản xạ','Block Blast vừa chơi vừa nhớ từ'] },
    { id:'nihongo', name:'Nihongo', zone:'03. Phòng gác mái', enter:'KHÁM PHÁ NGAY',
      meta:'Nihongo · Tiếng Nhật 0 → N1',
      desc:'Góc học ấm dưới mái nhà, nơi tiếng Nhật bắt đầu từ những chữ kana đầu tiên. Lộ trình từ số 0 tới N1 theo mạch Minna no Nihongo, có hội thoại, kanji, đọc hiểu và nghe chép.',
      info:['Kana, từ vựng và ngữ pháp theo mạch Minna','Kanji, đọc hiểu, nghe chép và shadowing','Flashcard hẹn ôn và boss cuối bài'] }
  ];
  var SCENE_LOADED = {};
  function loadScene(id, cb) {
    var key = '__DTG_SCENE_' + id.toUpperCase();
    if (window[key]) return cb(window[key]);
    if (SCENE_LOADED[id]) return SCENE_LOADED[id].push(cb);
    SCENE_LOADED[id] = [cb];
    var sc = document.createElement('script');
    sc.src = 'lobby/scene-' + id + '.js?v=1';
    sc.onload = function () { var q = SCENE_LOADED[id]; delete SCENE_LOADED[id]; q.forEach(function (f) { f(window[key] || ''); }); };
    sc.onerror = function () { delete SCENE_LOADED[id]; };
    document.head.appendChild(sc);
  }
  function init() {
    var root = document.getElementById('lobby');
    if (!root || root.dataset.ready) return;
    root.dataset.ready = '1';
    var idx = 0;
    try { var saved = parseInt(localStorage.getItem('dtgetsinh_lobby_slide') || '0', 10); if (saved >= 0 && saved < SLIDES.length) idx = saved; } catch (_) {}
    var els = {
      zone: document.getElementById('lobby-zone'),
      enterLabel: document.getElementById('lobby-enter-label'),
      meta: document.getElementById('lobby-meta'),
      desc: document.getElementById('lobby-desc'),
      prevName: document.getElementById('lobby-prev-name'),
      nextName: document.getElementById('lobby-next-name'),
      main: document.getElementById('lobby-main'),
      user: document.getElementById('lobby-user'),
      info: document.getElementById('lobby-info'),
      infoKicker: document.getElementById('lobby-info-kicker'),
      infoTitle: document.getElementById('lobby-info-title'),
      infoList: document.getElementById('lobby-info-list'),
      infoEnterLabel: document.getElementById('lobby-info-enter-label'),
      scenes: [document.getElementById('lobby-scene-a'), document.getElementById('lobby-scene-b')]
    };
    var navBtns = root.querySelectorAll('[data-lobby-go]');
    var dots = root.querySelectorAll('[data-lobby-dot]');
    var sceneFlip = 0;
    function showScene(id) {
      var next = els.scenes[sceneFlip ^ 1], cur = els.scenes[sceneFlip];
      loadScene(id, function (url) {
        if (SLIDES[idx].id !== id || !url) return;
        next.style.backgroundImage = 'url("' + url + '")';
        next.dataset.scene = id;
        if (!cur.dataset.scene) { next.style.transition = 'none'; next.classList.add('is-on'); void next.offsetWidth; next.style.transition = ''; }
        else { next.classList.add('is-on'); cur.classList.remove('is-on'); }
        sceneFlip ^= 1;
        /* Tai nen 2 canh con lai khi ranh de luot muot */
        if (window.requestIdleCallback) requestIdleCallback(function () { SLIDES.forEach(function (sl) { loadScene(sl.id, function () {}); }); }, { timeout: 4000 });
      });
    }
    function render(animate) {
      var s = SLIDES[idx];
      root.dataset.slide = String(idx);
      els.zone.textContent = s.zone;
      els.enterLabel.textContent = s.enter;
      els.meta.textContent = s.meta;
      els.desc.textContent = s.desc;
      els.prevName.textContent = SLIDES[(idx + SLIDES.length - 1) % SLIDES.length].name;
      els.nextName.textContent = SLIDES[(idx + 1) % SLIDES.length].name;
      els.infoKicker.textContent = 'KHÔNG GIAN 0' + (idx + 1) + ' / 03';
      els.infoTitle.textContent = s.zone.replace(/^\d+\.\s*/, '');
      els.infoList.innerHTML = s.info.map(function (t) { return '<li>' + t + '</li>'; }).join('');
      els.infoEnterLabel.textContent = s.enter;
      navBtns.forEach(function (b, i) { b.setAttribute('aria-current', i > 0 && parseInt(b.dataset.lobbyGo, 10) === idx ? 'true' : 'false'); });
      dots.forEach(function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
      try { localStorage.setItem('dtgetsinh_lobby_slide', String(idx)); } catch (_) {}
      showScene(s.id);
      if (animate && els.main) { els.main.classList.remove('lobby-fade'); void els.main.offsetWidth; els.main.classList.add('lobby-fade'); }
    }
    function go(n) { idx = (n + SLIDES.length) % SLIDES.length; els.info.classList.add('hidden'); render(true); }
    function enter() {
      var id = SLIDES[idx].id;
      if (id === 'azota') document.getElementById('home-go-azota')?.click();
      else if (id === 'quiz') document.getElementById('home-go-quiz')?.click();
      else window.location.href = 'nihongo/';
    }
    document.getElementById('lobby-prev').addEventListener('click', function () { go(idx - 1); });
    document.getElementById('lobby-next').addEventListener('click', function () { go(idx + 1); });
    navBtns.forEach(function (b) { b.addEventListener('click', function () { go(parseInt(b.dataset.lobbyGo, 10)); }); });
    dots.forEach(function (b, i) { b.addEventListener('click', function () { go(i); }); });
    document.getElementById('lobby-enter').addEventListener('click', enter);
    document.getElementById('lobby-info-enter').addEventListener('click', enter);
    document.getElementById('lobby-more').addEventListener('click', function () { els.info.classList.toggle('hidden'); });
    document.getElementById('lobby-info-close').addEventListener('click', function () { els.info.classList.add('hidden'); });
    document.getElementById('lobby-settings').addEventListener('click', function () {
      document.body.classList.toggle('lobby-settings-open');
      if (document.body.classList.contains('lobby-settings-open')) document.getElementById('btn-open-settings')?.click();
    });
    document.getElementById('btn-close-settings')?.addEventListener('click', function () { document.body.classList.remove('lobby-settings-open'); });
    els.user.addEventListener('click', function () { document.getElementById('home-avatar-btn')?.click(); });
    document.addEventListener('keydown', function (e) {
      var home = document.getElementById('home-container');
      if (!home || home.classList.contains('hidden')) return;
      if (e.key === 'ArrowLeft') go(idx - 1);
      else if (e.key === 'ArrowRight') go(idx + 1);
      else if (e.key === 'Escape') { els.info.classList.add('hidden'); document.body.classList.remove('lobby-settings-open'); }
    });
    var touchX = null;
    root.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var dx = e.changedTouches[0].clientX - touchX; touchX = null;
      if (Math.abs(dx) > 48) go(idx + (dx < 0 ? 1 : -1));
    }, { passive: true });
    function syncUser() {
      var nameEl = document.getElementById('home-user-name');
      if (!els.user || !nameEl) return;
      var t = (nameEl.textContent || '').replace(/^Xin chào,?\s*/i, '').replace(/!$/, '').trim();
      els.user.textContent = t && t !== 'Xin chào' ? t : '';
    }
    syncUser();
    var nameEl2 = document.getElementById('home-user-name');
    if (nameEl2 && window.MutationObserver) new MutationObserver(syncUser).observe(nameEl2, { childList: true, characterData: true, subtree: true });
    render(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
