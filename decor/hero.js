/* Hero Azota/Quiz responsive: desktop 1600px, mobile 1080px (viewport <=820px).
   Chi tai hero cua khu dang vao (theo hash), khong tai ca hai. */
(function () {
  var isMobile = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
  var done = {};
  function load(id) {
    if (done[id]) return; done[id] = 1;
    var key = '__DTG_HERO_' + id.toUpperCase() + (isMobile ? '_M' : '');
    var apply = function () {
      if (window[key]) document.documentElement.style.setProperty('--dtg-hero-' + id, 'url(' + window[key] + ')');
    };
    if (window[key]) { apply(); return; }
    var s = document.createElement('script');
    s.src = 'decor/hero-' + id + (isMobile ? '-m' : '') + '.js?v=1';
    s.onload = apply;
    document.head.appendChild(s);
  }
  function check() {
    var h = location.hash || '';
    if (h.indexOf('azota') !== -1) load('azota');
    if (h.indexOf('quiz') !== -1) load('quiz');
  }
  window.addEventListener('hashchange', check);
  check();
  /* Vao khu tu sanh doi hash; du phong neu hash khong doi: nghe click nut vao khu */
  document.addEventListener('click', function () { setTimeout(check, 350); }, true);
})();
