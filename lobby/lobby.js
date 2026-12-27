/* Sảnh dtgetSinh — carousel điện ảnh 3 không gian: Azota / Quiz / Nihongo.
   Mũi tên hai góc dưới lướt từng khu, nút trắng vào khu đang đứng.
   Nihongo là app riêng ở route nihongo/ — chỉ tải khi bấm vào,
   sảnh và Azota/Quiz không gánh bundle của nó. */
(function () {
  var CDN = 'https://cdn.jsdelivr.net/gh/dtmap/isekai-nihongo@main/public/assets/';
  var SLIDES = [
    {
      id: 'azota', name: 'Azota', title: 'Không gian<br><em>Azota</em>',
      enter: 'VÀO AZOTA', meta: 'Thi & soạn đề · sổ tay câu sai hẹn ôn SRS',
      desc: 'Soạn đề từ Word, PDF, Markdown rồi làm bài có lời giải chi tiết. Câu sai tự vào sổ tay và được hẹn ôn lại đúng lúc sắp quên.',
      note: 'ĐỀ · LỜI GIẢI · ÔN TẬP', img: CDN + 'mikasa-think.webp', alt: 'Mikasa suy nghĩ'
    },
    {
      id: 'quiz', name: 'Quiz', title: 'Không gian<br><em>Quiz</em>',
      enter: 'VÀO QUIZ', meta: 'Từ vựng & phản xạ · flashcard hẹn ôn',
      desc: 'Kho từ vựng chuyên ngành học theo thẻ: Flashcard, Learn, Spell, Match, Random và Block Blast. Từ khó tự được hẹn ôn lại.',
      note: 'FLASHCARD · PHẢN XẠ · COMBO', img: CDN + 'mikasa-cheer.webp', alt: 'Mikasa ăn mừng'
    },
    {
      id: 'nihongo', name: 'Nihongo', title: '<em>Nihongo</em>',
      enter: 'VÀO NIHONGO', meta: 'Tiếng Nhật 0 → N1 · cùng Mikasa',
      desc: 'Học tiếng Nhật từ kana tới N1 theo mạch Minna no Nihongo: hội thoại, kanji, đọc hiểu, nghe chép, shadowing và boss cuối bài.',
      note: 'KANA · MINNA · JLPT', img: CDN + 'mikasa.webp', alt: 'Mikasa dẫn đường'
    }
  ];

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
      main: document.getElementById('lobby-main')
    };
    var navBtns = root.querySelectorAll('[data-lobby-go]');
    var dots = root.querySelectorAll('[data-lobby-dot]');

    function render(animate) {
      var s = SLIDES[idx];
      root.dataset.slide = String(idx);
      els.kicker.textContent = 'KHÔNG GIAN 0' + (idx + 1) + ' / 03';
      els.title.innerHTML = s.title;
      els.enterLabel.textContent = s.enter;
      els.meta.textContent = s.meta;
      els.desc.innerHTML = s.desc + '<strong>' + s.note + '</strong>';
      els.char.src = s.img;
      els.char.alt = s.alt;
      els.prevName.textContent = SLIDES[(idx + SLIDES.length - 1) % SLIDES.length].name;
      els.nextName.textContent = SLIDES[(idx + 1) % SLIDES.length].name;
      navBtns.forEach(function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
      dots.forEach(function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
      try { localStorage.setItem('dtgetsinh_lobby_slide', String(idx)); } catch (_) {}
      if (animate && els.main) {
        els.main.classList.remove('lobby-fade');
        void els.main.offsetWidth;
        els.main.classList.add('lobby-fade');
      }
    }
    function go(n) { idx = (n + SLIDES.length) % SLIDES.length; render(true); }

    document.getElementById('lobby-prev').addEventListener('click', function () { go(idx - 1); });
    document.getElementById('lobby-next').addEventListener('click', function () { go(idx + 1); });
    navBtns.forEach(function (b, i) { b.addEventListener('click', function () { go(i); }); });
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

    render(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
