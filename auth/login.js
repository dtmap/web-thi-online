/* Decor màn đăng nhập dtgetSinh: nền ảnh Ghibli thật (đồng hoa Howl, dùng lại scene Quiz nét cao),
   đèn lồng đung đưa + lá rơi nhẹ. Chỉ chạy khi form đăng nhập đang hiện. */
(function () {
  var auth = document.getElementById('auth-container');
  if (!auth || document.getElementById('auth-bg')) return;

  var bg = document.createElement('div');
  bg.id = 'auth-bg';
  bg.setAttribute('aria-hidden', 'true');

  var lantern =
    '<svg viewBox="0 0 54 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">' +
    '<line x1="27" y1="0" x2="27" y2="18" stroke="#7a5230" stroke-width="3"/>' +
    '<rect x="14" y="18" width="26" height="8" rx="3" fill="#5d3d24"/>' +
    '<ellipse cx="27" cy="50" rx="20" ry="24" fill="#ffd98a"/>' +
    '<ellipse cx="27" cy="50" rx="20" ry="24" fill="none" stroke="#d9a441" stroke-width="2"/>' +
    '<path d="M11 40q16 9 32 0M11 60q16-9 32 0" stroke="#d9a441" fill="none" stroke-width="2"/>' +
    '<rect x="17" y="73" width="20" height="7" rx="3" fill="#5d3d24"/>' +
    '<line x1="27" y1="80" x2="27" y2="94" stroke="#c0564a" stroke-width="3"/></svg>';

  var html = '<div class="auth-bg-img"></div><div class="auth-bg-shade"></div>' +
    '<div class="auth-lantern l">' + lantern + '</div>' +
    '<div class="auth-lantern r">' + lantern + '</div>';

  var colors = ['#f3c6d3', '#f7e3a1', '#b7d39a', '#ffffff', '#f0b8c4'];
  for (var i = 0; i < 9; i++) {
    var size = 9 + (i % 4) * 3;
    html += '<span class="auth-leaf" style="left:' + (4 + i * 11) + 'vw;width:' + size + 'px;height:' + (size * 0.72) +
      'px;background:' + colors[i % colors.length] + ';animation-duration:' + (11 + i * 1.7) +
      's;animation-delay:-' + (i * 2.3) + 's"></span>';
  }
  bg.innerHTML = html;
  document.body.insertBefore(bg, document.body.firstChild);

  /* Tải ảnh cảnh đồng hoa (scene Quiz) làm nền, chỉ khi màn đăng nhập đang hiện */
  var loaded = false;
  function loadScene() {
    if (loaded || auth.classList.contains('hidden')) return;
    loaded = true;
    var isMobile = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
    var key = '__DTG_SCENE_QUIZ' + (isMobile ? '_M' : '');
    var apply = function () {
      if (window[key]) {
        bg.querySelector('.auth-bg-img').style.backgroundImage = 'url(' + window[key] + ')';
        bg.classList.add('is-ready');
      }
    };
    if (window[key]) { apply(); return; }
    var s = document.createElement('script');
    s.src = 'lobby/scene-quiz' + (isMobile ? '-m' : '') + '.js?v=3';
    s.onload = apply;
    document.head.appendChild(s);
  }
  loadScene();
  new MutationObserver(loadScene).observe(auth, { attributes: true, attributeFilter: ['class'] });
})();
