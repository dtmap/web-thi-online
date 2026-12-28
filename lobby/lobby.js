/* Sảnh dtgetSinh toàn màn hình — ảnh Ghibli thật phối lại, mỗi cảnh một khu học.
   Azota = thư viện cổ kính, Quiz = khu vườn tự nhiên, Nihongo = phòng gác mái.
   Mũi tên hai góc dưới lướt từng khu, nút trắng pill để vào khu.
   Cảnh SVG vẽ tay trong code (không ảnh AI), học bảng màu/chi tiết từ tham khảo Pinterest Ghibli. */
(function () {
  var SLIDES = [
    { id:'azota', name:'Azota', zone:'01. Thư viện cổ kính', enter:'KHÁM PHÁ NGAY', title:'Thư viện<br>Azota', char:'chihiro', bg:'#a8bfc2', diag:'#d9a49b', inkRight:'#3a2c2c',
      meta:'Azota · Thi & soạn đề', jp:'図書館', jpRead:'toshokan · thư viện', phrase:'ようこそ',
      desc:'Không gian yên tĩnh, ngập tràn sách cổ và ánh nắng ấm. Soạn đề từ Word, PDF, Markdown rồi làm bài có lời giải chi tiết, câu sai tự vào sổ tay hẹn ôn.',
      info:['Soạn đề từ Word, PDF, Markdown và file text','Làm bài luyện tập hoặc thi thật có chấm điểm','Câu sai vào sổ tay và được hẹn ôn đúng lúc'] },
    { id:'quiz', name:'Quiz', zone:'02. Khu vườn tự nhiên', enter:'KHÁM PHÁ NGAY', title:'Đồng hoa<br>Quiz', char:'totoro', bg:'#b7c9a8', diag:'#e8c9a0', inkRight:'#3a2c2c',
      meta:'Quiz · Từ vựng & phản xạ', jp:'庭', jpRead:'niwa · khu vườn', phrase:'勉強',
      desc:'Học giữa thiên nhiên xanh mát, chim hót và gió lành. Kho từ vựng chuyên ngành theo thẻ với Flashcard, Learn, Spell, Match, Random và Block Blast.',
      info:['Flashcard hẹn ôn theo mức độ thuộc','Learn, Spell, Match và Random luyện phản xạ','Block Blast vừa chơi vừa nhớ từ'] },
    { id:'nihongo', name:'Nihongo', zone:'03. Phòng gác mái', enter:'KHÁM PHÁ NGAY', title:'Gác mái<br>Nihongo', char:'kiki', bg:'#c9b8a6', diag:'#9e6038', inkRight:'#fff7ea',
      meta:'Nihongo · Tiếng Nhật 0 → N1', jp:'屋根裏部屋', jpRead:'yaneura-beya · phòng gác mái', phrase:'がんばろう',
      desc:'Góc học ấm dưới mái nhà, nơi tiếng Nhật bắt đầu từ những chữ kana đầu tiên. Lộ trình từ số 0 tới N1 theo mạch Minna no Nihongo, có hội thoại, kanji, đọc hiểu và nghe chép.',
      info:['Kana, từ vựng và ngữ pháp theo mạch Minna','Kanji, đọc hiểu, nghe chép và shadowing','Flashcard hẹn ôn và boss cuối bài'] },
    { id:'anatomy', name:'Giải phẫu 3D', zone:'04. Phòng xương', enter:'KHÁM PHÁ NGAY', title:'Phòng<br>Xương', char:'skull', bg:'#7e93a3', diag:'#3e4a5a', inkRight:'#fff7ea',
      meta:'Giải phẫu 3D · Xương theo vùng', jp:'解剖', jpRead:'kaibou · giải phẫu', phrase:'がんばろう',
      desc:'Xoay mô hình xương thật theo từng vùng, bấm vào xương để xem tên Việt, Latin, mốc giải phẫu và ghi chú lâm sàng. Kiểm tra bấm đúng mốc, câu sai vào sổ tay hẹn ôn.',
      info:['Mục lục xương theo vùng toàn thân','Bấm xương xem mốc và ghi chú lâm sàng','Kiểm tra bấm đúng mốc, sai thì hẹn ôn'] }
  ];
  var SCENE_LOADED = {};
  var IS_MOBILE = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
  function loadScene(id, cb) {
    var sceneId = id === 'anatomy' ? 'nihongo' : id;
    var key = '__DTG_SCENE_' + sceneId.toUpperCase() + (IS_MOBILE ? '_M' : '');
    if (window[key]) return cb(window[key]);
    if (SCENE_LOADED[id]) return SCENE_LOADED[id].push(cb);
    SCENE_LOADED[id] = [cb];
    var sc = document.createElement('script');
    sc.src = 'lobby/scene-' + sceneId + (IS_MOBILE ? '-m' : '') + '.js?v=3';
    sc.onload = function () { var q = SCENE_LOADED[id]; delete SCENE_LOADED[id]; var url = window[key] || '';
      var fired = false;
      var done = function () { if (fired) return; fired = true; q.forEach(function (f) { f(url); }); };
      if (url && window.Image) { var im = new Image(); im.src = url; if (im.decode) { im.decode().then(done, done); setTimeout(done, 350); } else done(); }
      else done(); };
    sc.onerror = function () { delete SCENE_LOADED[id]; };
    document.head.appendChild(sc);
  }

  var CHAR_LOADED = {};
  function loadChar(name, cb) {
    var key = '__DTG_CHAR_' + name.toUpperCase();
    if (window[key]) return cb(window[key]);
    if (CHAR_LOADED[name]) return CHAR_LOADED[name].push(cb);
    CHAR_LOADED[name] = [cb];
    var sc = document.createElement('script');
    sc.src = 'lobby/char-' + name + '.js?v=3';
    sc.onload = function () { var q = CHAR_LOADED[name]; delete CHAR_LOADED[name]; q.forEach(function (f) { f(window[key] || ''); }); };
    sc.onerror = function () { delete CHAR_LOADED[name]; };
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
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    els.scenes.forEach(function (sc) { if (sc && !sc.firstChild) { var inner = document.createElement('div'); inner.className = 'lobby-scene-inner'; sc.appendChild(inner); } });
    var linksEl = root.querySelector('.lobby-links');
    var underline = document.createElement('span'); underline.className = 'lobby-underline'; underline.setAttribute('aria-hidden', 'true');
    if (linksEl) linksEl.appendChild(underline);
    var fadeEl = document.createElement('div'); fadeEl.className = 'lobby-enter-fade'; fadeEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(fadeEl);
    /* Chu Nhat trang tri doc theo canh + decor phu kieu Pinterest (den long, la roi nhe) */
    var jpEl = document.createElement('div'); jpEl.className = 'lobby-jp'; jpEl.setAttribute('aria-hidden', 'true');
    jpEl.innerHTML = '<span class="lobby-jp-main"></span><span class="lobby-jp-read"></span><span class="lobby-jp-phrase"></span>';
    root.appendChild(jpEl);
    var decorEl = document.createElement('div'); decorEl.className = 'lobby-decor'; decorEl.setAttribute('aria-hidden', 'true');
    var lantern = '<svg viewBox="0 0 40 64" fill="none"><path d="M20 0v10" stroke="rgba(255,244,214,.75)" stroke-width="1.6"/><ellipse cx="20" cy="30" rx="14" ry="17" fill="currentColor" opacity=".88"/><path d="M8 22c7 4 17 4 24 0M7 30h26M8 38c7-4 17-4 24 0" stroke="rgba(120,72,30,.45)" stroke-width="1.4" fill="none"/><path d="M20 47v9M15 60h10" stroke="rgba(255,220,160,.9)" stroke-width="1.8" stroke-linecap="round"/></svg>';
    decorEl.innerHTML = '<span class="lobby-lantern lobby-lantern-l">' + lantern + '</span><span class="lobby-lantern lobby-lantern-r">' + lantern + '</span>';
    for (var li = 0; li < 7; li++) {
      var leaf = document.createElement('span'); leaf.className = 'lobby-leaf';
      leaf.style.left = (6 + li * 14) + '%';
      leaf.style.animationDelay = (li * 1.9) + 's';
      leaf.style.animationDuration = (11 + (li % 4) * 1.7) + 's';
      decorEl.appendChild(leaf);
    }
    root.appendChild(decorEl);
    var diagEl = document.createElement('div'); diagEl.className = 'lobby-diag'; diagEl.setAttribute('aria-hidden', 'true');
    root.appendChild(diagEl);
    var charEl = document.createElement('img'); charEl.className = 'lobby-char'; charEl.alt = ''; charEl.draggable = false;
    root.appendChild(charEl);
    if (els.desc) root.appendChild(els.desc);
    if (els.meta) root.appendChild(els.meta);
    function moveUnderline() {
      if (!linksEl) return;
      var btn = null;
      navBtns.forEach(function (b) { if (parseInt(b.dataset.lobbyGo, 10) === idx && b.offsetParent !== null) btn = b; });
      if (!btn) { underline.style.opacity = '0'; return; }
      underline.style.opacity = '1';
      underline.style.width = btn.offsetWidth + 'px';
      underline.style.transform = 'translateX(' + btn.offsetLeft + 'px)';
    }
    window.addEventListener('resize', moveUnderline);
    var sceneTimer = null;
    function showScene(id, dir) {
      var next = els.scenes[sceneFlip ^ 1], cur = els.scenes[sceneFlip];
      loadScene(id, function (url) {
        if (SLIDES[idx].id !== id || !url) return;
        var inner = next.firstChild;
        if (inner) inner.style.backgroundImage = 'url("' + url + '")';
        next.dataset.scene = id;
        if (sceneTimer) { clearTimeout(sceneTimer); sceneTimer = null; }
        if (!cur.dataset.scene || reduced) {
          next.style.transition = 'none'; next.classList.add('is-on'); next.classList.remove('is-leaving');
          void next.offsetWidth; next.style.transition = '';
        } else {
          var d = dir || 1;
          next.classList.remove('is-on', 'is-leaving');
          next.style.transition = 'none';
          next.style.transform = 'translate3d(' + (d * 42) + 'px,0,0) scale(1.04)';
          next.style.opacity = '0';
          void next.offsetWidth;
          next.style.transition = '';
          next.style.transform = ''; next.style.opacity = '';
          next.classList.add('is-on');
          cur.classList.remove('is-on'); cur.classList.add('is-leaving');
          cur.style.transform = 'translate3d(' + (-d * 26) + 'px,0,0) scale(1.02)';
          sceneTimer = setTimeout(function () { cur.classList.remove('is-leaving'); cur.style.transform = ''; }, 760);
        }
        sceneFlip ^= 1;
        /* Preload + decode ngay canh ke tiep va truoc de bam la chuyen lien */
        loadScene(SLIDES[(idx + 1) % SLIDES.length].id, function () {});
        loadScene(SLIDES[(idx + SLIDES.length - 1) % SLIDES.length].id, function () {});
      });
    }
    function render(animate, dir) {
      var s = SLIDES[idx];
      charEl.dataset.char = s.char;
      root.dataset.slide = String(idx);
      root.style.setProperty('--bg', s.bg); root.style.setProperty('--diag', s.diag);
      root.style.setProperty('--ink-right', s.inkRight);
      var titleEl = root.querySelector('.lobby-title'); if (titleEl) titleEl.innerHTML = s.title;
      loadChar(s.char, function (url) {
        if (SLIDES[idx].char !== s.char || !url) return;
        if (charEl.src !== url) { charEl.classList.add('is-swap'); charEl.src = url;
          charEl.onload = function () { charEl.classList.remove('is-swap'); };
          setTimeout(function () { charEl.classList.remove('is-swap'); }, 400); }
      });
      loadChar(SLIDES[(idx + 1) % SLIDES.length].char, function () {});
      els.zone.textContent = s.zone;
      els.enterLabel.textContent = s.enter;
      els.meta.textContent = s.meta;
      var jpMain = jpEl.querySelector('.lobby-jp-main'), jpRead = jpEl.querySelector('.lobby-jp-read'), jpPhrase = jpEl.querySelector('.lobby-jp-phrase');
      if (jpMain) jpMain.textContent = s.jp || '';
      if (jpRead) jpRead.textContent = s.jpRead || '';
      if (jpPhrase) jpPhrase.textContent = s.phrase || '';
      if (!reduced) { jpEl.classList.remove('lobby-jp-in'); void jpEl.offsetWidth; jpEl.classList.add('lobby-jp-in'); }
      els.desc.textContent = s.desc;
      els.prevName.textContent = SLIDES[(idx + SLIDES.length - 1) % SLIDES.length].name;
      els.nextName.textContent = SLIDES[(idx + 1) % SLIDES.length].name;
      els.infoKicker.textContent = 'KHÔNG GIAN 0' + (idx + 1) + ' / 0' + SLIDES.length;
      els.infoTitle.textContent = s.zone.replace(/^\d+\.\s*/, '');
      els.infoList.innerHTML = s.info.map(function (t) { return '<li>' + t + '</li>'; }).join('');
      els.infoEnterLabel.textContent = s.enter;
      navBtns.forEach(function (b, i) { b.setAttribute('aria-current', i > 0 && parseInt(b.dataset.lobbyGo, 10) === idx ? 'true' : 'false'); });
      dots.forEach(function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
      try { localStorage.setItem('dtgetsinh_lobby_slide', String(idx)); } catch (_) {}
      showScene(s.id, dir);
      moveUnderline();
      if (animate && !reduced) { var copy = root.querySelector('.lobby-copy'); if (copy) { copy.classList.remove('lobby-stagger'); void copy.offsetWidth; copy.classList.add('lobby-stagger'); } }
    }
    function go(n) {
      var target = (n + SLIDES.length) % SLIDES.length;
      if (target === idx) { moveUnderline(); return; }
      var diff = target - idx;
      var dir = (diff === 1 || diff === -(SLIDES.length - 1)) ? 1 : -1;
      idx = target; els.info.classList.add('hidden'); render(true, dir);
    }
    var entering = false;
    function enter() {
      if (entering) return;
      var id = SLIDES[idx].id;
      var act = function () {
        if (id === 'azota') document.getElementById('home-go-azota')?.click();
        else if (id === 'quiz') document.getElementById('home-go-quiz')?.click();
        else if (id === 'anatomy') window.location.href = 'anatomy3d/catalog.html';
        else window.location.href = 'nihongo/';
      };
      if (reduced) { act(); return; }
      entering = true;
      fadeEl.classList.add('is-on');
      setTimeout(function () {
        act();
        setTimeout(function () { fadeEl.classList.remove('is-on'); entering = false; }, 90);
      }, 240);
    }
    document.getElementById('lobby-prev').addEventListener('click', function () { go(idx - 1); });
    document.getElementById('lobby-next').addEventListener('click', function () { go(idx + 1); });
    navBtns.forEach(function (b) { b.addEventListener('click', function () { go(parseInt(b.dataset.lobbyGo, 10)); }); });
    dots.forEach(function (b, i) { b.addEventListener('click', function () { go(i); }); });
    document.getElementById('lobby-enter').addEventListener('click', enter);
    document.getElementById('lobby-info-enter').addEventListener('click', enter);
    document.getElementById('lobby-more').addEventListener('click', function () { els.info.classList.toggle('hidden'); });
    document.getElementById('lobby-info-close').addEventListener('click', function () { els.info.classList.add('hidden'); });
    document.getElementById('lobby-settings').addEventListener('click', function (e) {
      e.stopPropagation();
      var open = document.body.classList.toggle('lobby-settings-open');
      var panel = document.getElementById('global-settings-panel');
      if (panel) panel.classList.toggle('hidden', !open);
      document.getElementById('btn-open-settings')?.setAttribute('aria-expanded', String(open));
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
    requestAnimationFrame(moveUnderline);
    setTimeout(moveUnderline, 350);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
