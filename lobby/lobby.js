/* Sảnh dtgetSinh toàn màn hình — ảnh Ghibli thật phối lại, mỗi cảnh một khu học.
   Azota = thư viện cổ kính, Quiz = khu vườn tự nhiên, Nihongo = phòng gác mái.
   Mũi tên hai góc dưới lướt từng khu, nút trắng pill để vào khu.
   Cảnh SVG vẽ tay trong code (không ảnh AI), học bảng màu/chi tiết từ tham khảo Pinterest Ghibli. */
(function () {
  var SLIDES = [
    { id:'azota', name:'Azota', zone:'01. Thư viện cổ kính', enter:'KHÁM PHÁ NGAY', title:'Thư viện<br>Azota', char:'chihiro', bg:'#f3e3c8', diag:'#b06a3b', inkRight:'#fff7ea',
      meta:'Azota · Thi & soạn đề', jp:'図書館', jpRead:'toshokan · thư viện', phrase:'ようこそ',
      desc:'Không gian yên tĩnh, ngập tràn sách cổ và ánh nắng ấm. Soạn đề từ Word, PDF, Markdown rồi làm bài có lời giải chi tiết, câu sai tự vào sổ tay hẹn ôn.',
      info:['Soạn đề từ Word, PDF, Markdown và file text','Làm bài luyện tập hoặc thi thật có chấm điểm','Câu sai vào sổ tay và được hẹn ôn đúng lúc'] },
    { id:'quiz', name:'Quiz', zone:'02. Khu vườn tự nhiên', enter:'KHÁM PHÁ NGAY', title:'Đồng hoa<br>Quiz', char:'totoro', bg:'#eaf2df', diag:'#7fb069', inkRight:'#24351f',
      meta:'Quiz · Từ vựng & phản xạ', jp:'庭', jpRead:'niwa · khu vườn', phrase:'勉強',
      desc:'Học giữa thiên nhiên xanh mát, chim hót và gió lành. Kho từ vựng chuyên ngành theo thẻ với Flashcard, Learn, Spell, Match, Random và Block Blast.',
      info:['Flashcard hẹn ôn theo mức độ thuộc','Learn, Spell, Match và Random luyện phản xạ','Block Blast vừa chơi vừa nhớ từ'] },
    { id:'nihongo', name:'Nihongo', zone:'03. Phòng gác mái', enter:'KHÁM PHÁ NGAY', title:'Gác mái<br>Nihongo', char:'kiki', bg:'#e8f0e4', diag:'#2e7d6b', inkRight:'#ffffff',
      meta:'Nihongo · Tiếng Nhật 0 → N1', jp:'屋根裏部屋', jpRead:'yaneura-beya · phòng gác mái', phrase:'がんばろう',
      desc:'Góc học ấm dưới mái nhà, nơi tiếng Nhật bắt đầu từ những chữ kana đầu tiên. Lộ trình từ số 0 tới N1 theo mạch Minna no Nihongo, có hội thoại, kanji, đọc hiểu và nghe chép.',
      info:['Kana, từ vựng và ngữ pháp theo mạch Minna','Kanji, đọc hiểu, nghe chép và shadowing','Flashcard hẹn ôn và boss cuối bài'] },
    { id:'anatomy', name:'Giải phẫu 3D', zone:'04. Phòng xương', enter:'KHÁM PHÁ NGAY', title:'Phòng<br>Xương', char:'skull', bg:'#93a7b4', diag:'#54687a', inkRight:'#fff7ea',
      meta:'Giải phẫu 3D · Xương theo vùng', jp:'解剖', jpRead:'kaibou · giải phẫu', phrase:'がんばろう',
      desc:'Xoay mô hình xương thật theo từng vùng, bấm vào xương để xem tên Việt, Latin, mốc giải phẫu và ghi chú lâm sàng. Kiểm tra bấm đúng mốc, câu sai vào sổ tay hẹn ôn.',
      info:['Mục lục xương theo vùng toàn thân','Bấm xương xem mốc và ghi chú lâm sàng','Kiểm tra bấm đúng mốc, sai thì hẹn ôn'] }
  ];
  var SCENE_LOADED = {};
  var IS_MOBILE = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
  var loadFailed = null;
  function customBg(id) { return (window.DTGCustomBg && window.DTGCustomBg.get(id)) || ''; }
  function loadScene(id, cb) {
    var custom = customBg(id);
    if (custom) return cb(custom);
    if (id === 'anatomy') return cb('');
    var suffix = IS_MOBILE ? '_M' : '';
    var key = '__DTG_SCENE_' + id.toUpperCase() + suffix;
    if (window[key]) return cb(window[key]);
    if (SCENE_LOADED[key]) return SCENE_LOADED[key].push(cb);
    SCENE_LOADED[key] = [cb];
    var sc = document.createElement('script');
    sc.src = 'lobby/scene-' + id + (IS_MOBILE ? '-m' : '') + '.js?v=4';
    sc.onload = function () { var q = SCENE_LOADED[key]; delete SCENE_LOADED[key]; q.forEach(function (f) { f(window[key] || ''); }); };
    sc.onerror = function () { var q = SCENE_LOADED[key] || [cb]; delete SCENE_LOADED[key]; if (loadFailed) loadFailed('scene'); q.forEach(function (f) { f(''); }); };
    document.head.appendChild(sc);
  }

  var CHAR_LOADED = {};
  function loadChar(name, cb) {
    var key = '__DTG_CHAR_' + name.toUpperCase();
    if (window[key]) return cb(window[key]);
    if (CHAR_LOADED[name]) return CHAR_LOADED[name].push(cb);
    CHAR_LOADED[name] = [cb];
    var sc = document.createElement('script');
    sc.src = 'lobby/char-' + name + '.js?v=5';
    sc.onload = function () { var q = CHAR_LOADED[name]; delete CHAR_LOADED[name]; q.forEach(function (f) { f(window[key] || ''); }); };
    sc.onerror = function () { var q = CHAR_LOADED[name] || [cb]; delete CHAR_LOADED[name]; if (loadFailed) loadFailed('char'); q.forEach(function (f) { f(''); }); };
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
      prevBtn: document.getElementById('lobby-prev'),
      nextBtn: document.getElementById('lobby-next'),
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
    root.appendChild(decorEl);
    var diagEl = document.createElement('div'); diagEl.className = 'lobby-diag'; diagEl.setAttribute('aria-hidden', 'true');
    root.appendChild(diagEl);
    var charEl = document.createElement('img'); charEl.className = 'lobby-char'; charEl.alt = ''; charEl.draggable = false;
    root.appendChild(charEl);
    charEl.decoding = 'async';
    var errEl = document.createElement('div'); errEl.className = 'lobby-load-error'; errEl.hidden = true;
    errEl.setAttribute('role', 'status');
    errEl.innerHTML = '<span>Ảnh sảnh chưa tải được.</span><button type="button">Thử lại</button>';
    root.appendChild(errEl);
    loadFailed = function () { errEl.hidden = false; };
    errEl.querySelector('button').addEventListener('click', function () { errEl.hidden = true; render(false); });
    if (els.desc) root.appendChild(els.desc);
    if (els.meta) root.appendChild(els.meta);
    function moveUnderline() {
      if (!linksEl) return;
      var btn = null;
      navBtns.forEach(function (b) { if (parseInt(b.dataset.lobbyGo, 10) === idx && b.offsetParent !== null) btn = b; });
      if (!btn) { underline.style.opacity = '0'; return; }
      underline.style.opacity = '1';
      underline.style.transform = 'translateX(' + btn.offsetLeft + 'px) scaleX(' + (btn.offsetWidth / 100) + ')';
    }
    var resizeRaf = 0;
    window.addEventListener('resize', function () { if (!resizeRaf) resizeRaf = requestAnimationFrame(function () { resizeRaf = 0; moveUnderline();
      var m = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
      if (m !== IS_MOBILE) { IS_MOBILE = m; showScene(SLIDES[idx].id, 1); }
    }); }, { passive: true });
    var sceneTimer = null;
    var DECODED = {};
    function decodeUrl(url) {
      if (!url || DECODED[url]) return Promise.resolve();
      var im = new Image(); im.src = url;
      var done = function () { DECODED[url] = 1; };
      return (im.decode ? im.decode().then(done, done) : Promise.resolve()).then(done);
    }
    function showScene(id, dir) {
      var next = els.scenes[sceneFlip ^ 1], cur = els.scenes[sceneFlip];
      loadScene(id, function (url) { decodeUrl(url).then(function () {
        if (SLIDES[idx].id !== id) return;
        if (url) errEl.hidden = true;
        if (!url) { els.scenes.forEach(function (sc) { sc.classList.remove('is-on','is-leaving'); delete sc.dataset.scene; }); return; }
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
          next.style.transform = 'translate3d(' + (d * 24) + 'px,0,0)';
          next.style.opacity = '0';
          void next.offsetWidth;
          next.style.transition = '';
          next.style.transform = ''; next.style.opacity = '';
          next.classList.add('is-on');
          cur.classList.remove('is-on'); cur.classList.add('is-leaving');
          cur.style.transform = 'translate3d(' + (-d * 14) + 'px,0,0)';
          next.classList.add('is-animating'); cur.classList.add('is-animating');
          sceneTimer = setTimeout(function () { cur.classList.remove('is-leaving','is-animating'); next.classList.remove('is-animating'); cur.style.transform = ''; }, 340);
        }
        sceneFlip ^= 1;
      }); });
    }
    function render(animate, dir) {
      var s = SLIDES[idx];
      charEl.dataset.char = s.char;
      root.dataset.slide = String(idx);
      root.style.setProperty('--bg', s.bg); root.style.setProperty('--diag', s.diag);
      root.style.setProperty('--ink-right', s.inkRight);
      var titleEl = root.querySelector('.lobby-title'); if (titleEl) titleEl.innerHTML = s.title;
      charEl.style.visibility = customBg(s.id) ? 'hidden' : '';
      loadChar(s.char, function (url) {
        if (SLIDES[idx].char !== s.char || !url) return;
        if (charEl.src !== url) decodeUrl(url).then(function () {
          if (SLIDES[idx].char !== s.char) return;
          charEl.classList.add('is-swap'); charEl.src = url;
          requestAnimationFrame(function () { charEl.classList.remove('is-swap'); });
        });
      });
      var preload = function () {
        // Chỉ preload khu kế tiếp (hướng lướt thường gặp); khu trước nạp khi hover/focus mũi tên trái.
        var n = SLIDES[(idx + 1) % SLIDES.length];
        loadScene(n.id, function (u) { decodeUrl(u); });
        loadChar(n.char, function (u) { decodeUrl(u); });
      };
      if (window.cancelIdleCallback && render._idle) cancelIdleCallback(render._idle);
      if (window.requestIdleCallback) render._idle = requestIdleCallback(preload, { timeout: 1200 }); else setTimeout(preload, 300);
      els.zone.textContent = s.zone;
      els.enterLabel.textContent = s.enter;
      els.meta.textContent = s.meta;
      var jpMain = jpEl.querySelector('.lobby-jp-main'), jpRead = jpEl.querySelector('.lobby-jp-read'), jpPhrase = jpEl.querySelector('.lobby-jp-phrase');
      if (jpMain) jpMain.textContent = s.jp || '';
      if (jpRead) jpRead.textContent = s.jpRead || '';
      if (jpPhrase) jpPhrase.textContent = s.phrase || '';
      if (!reduced) { jpEl.classList.remove('lobby-jp-in'); void jpEl.offsetWidth; jpEl.classList.add('lobby-jp-in'); }
      els.desc.textContent = s.desc;
      if (els.prevBtn && !els.prevBtn._preloadBound) { els.prevBtn._preloadBound = 1; var preloadPrev = function () { var pv = SLIDES[(idx + SLIDES.length - 1) % SLIDES.length]; loadScene(pv.id, function (u) { decodeUrl(u); }); loadChar(pv.char, function (u) { decodeUrl(u); }); }; els.prevBtn.addEventListener('pointerenter', preloadPrev); els.prevBtn.addEventListener('focus', preloadPrev); }
      if (els.prevBtn) els.prevBtn.setAttribute('aria-label', 'Khu trước: ' + SLIDES[(idx + SLIDES.length - 1) % SLIDES.length].name);
      if (els.nextBtn) els.nextBtn.setAttribute('aria-label', 'Khu sau: ' + SLIDES[(idx + 1) % SLIDES.length].name);
      els.infoKicker.textContent = 'KHÔNG GIAN 0' + (idx + 1) + ' / 0' + SLIDES.length;
      els.infoTitle.textContent = s.zone.replace(/^\d+\.\s*/, '');
      els.infoList.innerHTML = s.info.map(function (t) { return '<li>' + t + '</li>'; }).join('');
      els.infoEnterLabel.textContent = s.enter;
      navBtns.forEach(function (b) { var on = parseInt(b.dataset.lobbyGo, 10) === idx; if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      dots.forEach(function (b, i) { b.removeAttribute('role'); b.removeAttribute('aria-selected'); if (i === idx) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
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
      idx = target; els.info.classList.add('hidden'); var mb = document.getElementById('lobby-more'); if (mb) mb.setAttribute('aria-expanded', 'false'); render(true, dir);
    }
    var entering = false;
    function enter() {
      if (entering) return;
      if (window.cancelIdleCallback && render._idle) { cancelIdleCallback(render._idle); render._idle = 0; }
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
      }, 130);
    }
    document.getElementById('lobby-prev').addEventListener('click', function () { go(idx - 1); });
    document.getElementById('lobby-next').addEventListener('click', function () { go(idx + 1); });
    navBtns.forEach(function (b) { b.addEventListener('click', function () { go(parseInt(b.dataset.lobbyGo, 10)); }); });
    dots.forEach(function (b, i) { b.addEventListener('click', function () { go(i); }); });
    document.getElementById('lobby-enter').addEventListener('click', enter);
    document.getElementById('lobby-info-enter').addEventListener('click', enter);
    var moreBtn = document.getElementById('lobby-more');
    moreBtn.setAttribute('aria-expanded', 'false'); moreBtn.setAttribute('aria-controls', 'lobby-info');
    moreBtn.addEventListener('click', function () { var open = els.info.classList.toggle('hidden') === false; moreBtn.setAttribute('aria-expanded', String(open)); if (open) document.getElementById('lobby-info-close').focus(); });
    document.getElementById('lobby-info-close').addEventListener('click', function () { els.info.classList.add('hidden'); moreBtn.setAttribute('aria-expanded', 'false'); moreBtn.focus(); });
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
      var t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName || ''))) return;
      if (document.body.classList.contains('lobby-settings-open') && e.key !== 'Escape') return;
      if (e.key === 'ArrowLeft') go(idx - 1);
      else if (e.key === 'ArrowRight') go(idx + 1);
      else if (e.key === 'Escape') { els.info.classList.add('hidden'); var mb2 = document.getElementById('lobby-more'); if (mb2) mb2.setAttribute('aria-expanded', 'false'); document.body.classList.remove('lobby-settings-open'); }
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
    window.addEventListener('dtg-bg-changed', function () { render(false); });
    render(false);
    requestAnimationFrame(moveUnderline);
    setTimeout(moveUnderline, 350);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
