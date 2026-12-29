/* Nihongo enhance: trạng thái nút Nghe, chip tiến độ + thẻ SRS đến hạn,
   phím tắt học liền mạch (→ tiếp · ← lùi · N nghe).
   Lớp phủ nhẹ trên bundle React: không đổi bố cục, nút vẫn chỉ ghi "Nghe". */
(function () {
  'use strict';
  var PROGRESS_KEY = 'isekai-nihongo-progress-v1';

  var css = [
    '#dtg-nihongo-chip{position:fixed;right:14px;bottom:14px;z-index:9998;display:flex;flex-direction:column;gap:6px;',
    'background:rgba(255,253,247,.96);color:#3E3428;border:1px solid #E7DCC6;border-radius:16px;',
    'padding:10px 14px;box-shadow:0 10px 28px rgba(93,72,48,.18);font:600 12px "Be Vietnam Pro",system-ui,sans-serif;min-width:196px}',
    '#dtg-nihongo-chip .row{display:flex;align-items:center;justify-content:space-between;gap:10px}',
    '#dtg-nihongo-chip .bar{height:6px;border-radius:99px;background:#EFE4CF;overflow:hidden}',
    '#dtg-nihongo-chip .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#A96A4B,#6E8F5E);transition:width .4s ease}',
    '#dtg-nihongo-chip button{background:#A96A4B;color:#FFFDF7;border:0;border-radius:999px;padding:5px 12px;',
    'font:800 11px "Be Vietnam Pro",system-ui,sans-serif;cursor:pointer}',
    '#dtg-nihongo-chip button:hover{background:#96603F}',
    '#dtg-nihongo-chip .due{color:#96603F;font-weight:800}',
    '#dtg-nihongo-chip .hint{opacity:.62;font-size:10.5px;font-weight:600}',
    '.dtg-srs-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;',
    'padding:0 5px;margin-left:6px;border-radius:99px;background:#A96A4B;color:#FFFDF7;font-size:10.5px;font-weight:800;vertical-align:1px}',
    /* Trạng thái Nghe: chấm nhịp + vòng sáng, chữ trên nút giữ nguyên "Nghe" */
    'button.dtg-nghe{position:relative}',
    'button.dtg-nghe[data-nghe-state="loading"]{opacity:.75}',
    'button.dtg-nghe[data-nghe-state="playing"]{box-shadow:0 0 0 2px rgba(169,106,75,.65),0 6px 18px rgba(93,72,48,.22)!important}',
    'button.dtg-nghe[data-nghe-state="error"]{box-shadow:0 0 0 2px rgba(190,60,50,.7)!important}',
    'button.dtg-nghe .dtg-nghe-dot{display:none;width:7px;height:7px;border-radius:99px;background:#A96A4B;margin-left:6px;vertical-align:2px}',
    'button.dtg-nghe[data-nghe-state="loading"] .dtg-nghe-dot{display:inline-block;animation:dtg-nghe-blink .7s ease-in-out infinite alternate}',
    'button.dtg-nghe[data-nghe-state="playing"] .dtg-nghe-dot{display:inline-block;animation:dtg-nghe-pulse .55s ease-in-out infinite alternate}',
    '@keyframes dtg-nghe-blink{from{opacity:.25}to{opacity:1}}',
    '@keyframes dtg-nghe-pulse{from{transform:scale(.7);opacity:.6}to{transform:scale(1.35);opacity:1}}',
    '@media (prefers-reduced-motion:reduce){button.dtg-nghe .dtg-nghe-dot{animation:none}}',
    '@media (max-width:820px){#dtg-nihongo-chip{display:none}}'
  ].join('');
  var style = document.createElement('style');
  style.id = 'dtg-nihongo-enhance-style';
  style.textContent = css;
  document.head.appendChild(style);

  function readProgress() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null') || {}; }
    catch (e) { return {}; }
  }
  function todayKey() { return new Date().toISOString().slice(0, 10); }
  function dueCount(progress) {
    /* Cùng cách bundle tính: due là chuỗi ngày YYYY-MM-DD, so sánh trực tiếp */
    var cards = progress.cards || {};
    var today = todayKey();
    var n = 0;
    Object.keys(cards).forEach(function (id) {
      var due = cards[id] && cards[id].due;
      if (due && String(due).slice(0, 10) <= today) n += 1;
    });
    return n;
  }
  function findNavButton(label) {
    var btns = document.querySelectorAll('#root button');
    for (var i = 0; i < btns.length; i++) {
      if ((btns[i].textContent || '').replace(/\s+/g, ' ').trim().indexOf(label) === 0) return btns[i];
    }
    return null;
  }

  /* ---- Chip tiến độ + SRS ---- */
  var chip = null;
  function ensureChip() {
    if (chip && chip.isConnected) return chip;
    chip = document.createElement('div');
    chip.id = 'dtg-nihongo-chip';
    chip.setAttribute('aria-label', 'Tiến độ học Nihongo hôm nay');
    document.body.appendChild(chip);
    return chip;
  }
  function renderChip() {
    var progress = readProgress();
    var goal = progress.dailyGoal || 20;
    var today = progress.todayKey === todayKey() ? (progress.todayCount || 0) : 0;
    var due = dueCount(progress);
    var lessons = (progress.completedLessons || []).length;
    var pct = Math.min(100, Math.round((today / Math.max(1, goal)) * 100));
    var el = ensureChip();
    el.innerHTML =
      '<div class="row"><span>Hôm nay <strong>' + today + '/' + goal + '</strong> câu</span>' +
      '<span>' + lessons + '/86 bài</span></div>' +
      '<div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div>' +
      '<div class="row"><span class="due">' + (due > 0 ? 'Đến hạn ôn: ' + due + ' thẻ' : 'Chưa có thẻ đến hạn') + '</span>' +
      '<button type="button" id="dtg-nihongo-review">Ôn thẻ</button></div>' +
      '<div class="hint">Phím: → tiếp · ← lùi · N nghe</div>';
    var reviewBtn = el.querySelector('#dtg-nihongo-review');
    reviewBtn.addEventListener('click', function () {
      var nav = findNavButton('Thẻ ôn SRS');
      if (nav) nav.click();
    });

    /* Badge số thẻ đến hạn trên mục Thẻ ôn SRS */
    var nav = findNavButton('Thẻ ôn SRS');
    if (nav) {
      var badge = nav.querySelector('.dtg-srs-badge');
      if (due > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'dtg-srs-badge';
          nav.appendChild(badge);
        }
        if (badge.textContent !== String(due)) badge.textContent = String(due);
      } else if (badge) {
        badge.remove();
      }
    }
  }

  /* ---- Trạng thái nút Nghe ---- */
  var activeNgheBtn = null;
  var ngheTimer = null;
  function setNgheState(btn, state) {
    if (!btn) return;
    if (state) btn.setAttribute('data-nghe-state', state);
    else btn.removeAttribute('data-nghe-state');
    btn.setAttribute('aria-busy', state === 'loading' || state === 'playing' ? 'true' : 'false');
  }
  function clearNgheSoon(delay) {
    clearTimeout(ngheTimer);
    ngheTimer = setTimeout(function () {
      setNgheState(activeNgheBtn, null);
      activeNgheBtn = null;
    }, delay);
  }
  function decorateNgheButtons() {
    document.querySelectorAll('#root button').forEach(function (btn) {
      var label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      if ((label !== 'Nghe' && !/ Nghe$/.test(label)) || btn.classList.contains('dtg-nghe')) return;
      btn.classList.add('dtg-nghe');
      var dot = document.createElement('span');
      dot.className = 'dtg-nghe-dot';
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
      btn.addEventListener('click', function () {
        if (activeNgheBtn && activeNgheBtn !== btn) setNgheState(activeNgheBtn, null);
        activeNgheBtn = btn;
        setNgheState(btn, 'loading');
        /* Không nghe thấy audio bắt đầu sau 8s thì tự tắt trạng thái chờ */
        clearNgheSoon(8000);
        /* Giọng hệ thống (speechSynthesis) không phát sự kiện audio: thăm dò nhẹ */
        var tries = 0;
        var poll = setInterval(function () {
          tries += 1;
          if (window.speechSynthesis && speechSynthesis.speaking) {
            setNgheState(btn, 'playing');
            clearTimeout(ngheTimer);
          } else if (btn.getAttribute('data-nghe-state') === 'playing' && tries > 2) {
            clearInterval(poll);
            clearNgheSoon(150);
          }
          if (tries > 40) clearInterval(poll);
        }, 250);
      });
    });
  }
  /* Audio VOICEVOX: sự kiện không nổi bọt, bắt ở pha capture */
  document.addEventListener('playing', function () {
    if (activeNgheBtn) { setNgheState(activeNgheBtn, 'playing'); clearTimeout(ngheTimer); }
  }, true);
  document.addEventListener('ended', function () {
    if (activeNgheBtn) clearNgheSoon(150);
  }, true);
  document.addEventListener('error', function (e) {
    if (activeNgheBtn && e.target && e.target.tagName === 'AUDIO') {
      setNgheState(activeNgheBtn, 'error');
      clearNgheSoon(1600);
    }
  }, true);

  /* ---- Phím tắt học liền mạch ---- */
  function visibleButtonByText(patterns) {
    var btns = document.querySelectorAll('#root button');
    for (var i = 0; i < btns.length; i++) {
      var label = (btns[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (!btns[i].offsetParent || btns[i].disabled) continue;
      for (var j = 0; j < patterns.length; j++) {
        if (patterns[j].test(label)) return btns[i];
      }
    }
    return null;
  }
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.key === 'ArrowRight') {
      var next = visibleButtonByText([/^Tiếp theo/, /^Tiếp\b/, /^Câu tiếp/]);
      if (next) { e.preventDefault(); next.click(); }
    } else if (e.key === 'ArrowLeft') {
      var prev = visibleButtonByText([/^Quay lại/, /^Trước/, /^Lùi/]);
      if (prev) { e.preventDefault(); prev.click(); }
    } else if (e.key.toLowerCase() === 'n' && tag !== 'BUTTON') {
      var nghe = document.querySelector('#root button.dtg-nghe');
      if (nghe && nghe.offsetParent) { e.preventDefault(); nghe.click(); }
    }
  });

  /* ---- Đồng bộ khi React vẽ lại / tiến độ đổi ---- */
  var scheduled = false;
  function refresh() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () {
      scheduled = false;
      decorateNgheButtons();
      renderChip();
    }, 120);
  }
  function start() {
    refresh();
    var root = document.getElementById('root');
    if (root && window.MutationObserver) {
      new MutationObserver(refresh).observe(root, { childList: true, subtree: true });
    }
    window.addEventListener('storage', refresh);
    setInterval(renderChip, 5000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
