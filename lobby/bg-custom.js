/* bg-custom.js — đổi ảnh nền sảnh theo từng khu, lưu local trên máy, không gửi server.
   Ảnh được nén/crop về tối đa 1920px WebP (fallback JPEG) trước khi lưu localStorage. */
(function () {
  var ZONES = [
    { id: 'azota', name: 'Azota' }, { id: 'quiz', name: 'Quiz' },
    { id: 'nihongo', name: 'Nihongo' }, { id: 'anatomy', name: 'Giải phẫu' }
  ];
  var PREFIX = 'dtg_lobby_bg_';
  function get(id) { try { return localStorage.getItem(PREFIX + id) || ''; } catch (_) { return ''; } }
  window.DTGCustomBg = { get: get, zones: ZONES };
  function notify(id) {
    try { window.dispatchEvent(new CustomEvent('dtg-bg-changed', { detail: { id: id } })); } catch (_) {}
  }
  function init() {
    var root = document.getElementById('dtg-bg-settings');
    if (!root || root.dataset.ready) return;
    root.dataset.ready = '1';
    var zoneBtns = root.querySelectorAll('[data-bg-zone]');
    var preview = document.getElementById('dtg-bg-preview');
    var previewWrap = document.getElementById('dtg-bg-preview-wrap');
    var previewLabel = document.getElementById('dtg-bg-preview-label');
    var previewToken = 0;
    var defaultCache = {};
    var fileInput = document.getElementById('dtg-bg-file');
    var restoreBtn = document.getElementById('dtg-bg-restore');
    var status = document.getElementById('dtg-bg-status');
    var current = 'azota';
    function setStatus(t) { if (status) status.textContent = t || ''; }
    function zoneName(id) {
      return (ZONES.filter(function (z) { return z.id === id; })[0] || {}).name || id;
    }
    function showPreview(url, state, label) {
      if (previewWrap) {
        previewWrap.dataset.zone = current;
        previewWrap.dataset.state = state;
      }
      if (previewLabel) previewLabel.textContent = label;
      if (!preview) return;
      if (url) {
        preview.alt = label;
        preview.src = url;
        preview.hidden = false;
      } else {
        preview.alt = '';
        preview.removeAttribute('src');
        preview.hidden = true;
      }
    }
    function loadDefault(id, token) {
      if (defaultCache[id]) {
        if (token === previewToken) showPreview(defaultCache[id], 'default', 'Ảnh mặc định · ' + zoneName(id));
        return;
      }
      var mobile = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
      var isAnatomy = id === 'anatomy';
      var key = isAnatomy ? '__DTG_CHAR_SKULL'
        : '__DTG_SCENE_' + id.toUpperCase() + (mobile ? '_M' : '');
      if (window[key]) {
        defaultCache[id] = window[key];
        if (token === previewToken) showPreview(window[key], 'default', 'Ảnh mặc định · ' + zoneName(id));
        return;
      }
      var sc = document.createElement('script');
      sc.src = isAnatomy ? 'lobby/char-skull.js?v=5'
        : 'lobby/scene-' + id + (mobile ? '-m' : '') + '.js?v=4';
      sc.onload = function () {
        var url = window[key] || '';
        if (url) defaultCache[id] = url;
        if (token !== previewToken) return;
        showPreview(url, url ? 'default' : 'placeholder',
          url ? 'Ảnh mặc định · ' + zoneName(id) : 'Ảnh mặc định · ' + zoneName(id));
      };
      sc.onerror = function () {
        if (token === previewToken) {
          showPreview('', 'placeholder', 'Ảnh mặc định · ' + zoneName(id));
        }
      };
      document.head.appendChild(sc);
    }
    function refresh() {
      zoneBtns.forEach(function (b) {
        var id = b.getAttribute('data-bg-zone');
        b.setAttribute('aria-pressed', id === current ? 'true' : 'false');
        b.textContent = zoneName(id) + (get(id) ? ' ●' : '');
      });
      var url = get(current);
      var token = ++previewToken;
      if (url) {
        showPreview(url, 'custom', 'Ảnh của cậu · ' + zoneName(current));
      } else {
        showPreview('', 'loading', 'Ảnh mặc định · ' + zoneName(current));
        loadDefault(current, token);
      }
      if (restoreBtn) restoreBtn.disabled = !url;
    }
    zoneBtns.forEach(function (b) {
      b.addEventListener('click', function () { current = b.getAttribute('data-bg-zone'); setStatus(''); refresh(); });
    });
    function compress(file) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        var objUrl = URL.createObjectURL(file);
        img.onload = function () {
          URL.revokeObjectURL(objUrl);
          var maxW = 1920, maxH = 1200;
          var scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
          var w = Math.max(1, Math.round(img.naturalWidth * scale));
          var h = Math.max(1, Math.round(img.naturalHeight * scale));
          var canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          var quality = 0.85, out = '';
          for (var i = 0; i < 5; i++) {
            out = canvas.toDataURL('image/webp', quality);
            if (out.indexOf('data:image/webp') !== 0) out = canvas.toDataURL('image/jpeg', quality);
            if (out.length < 1400000) break;
            quality -= 0.12;
          }
          if (out.length >= 1400000 && w > 960) {
            var c2 = document.createElement('canvas');
            c2.width = Math.round(w * 0.7); c2.height = Math.round(h * 0.7);
            c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height);
            out = c2.toDataURL('image/webp', 0.78);
            if (out.indexOf('data:image/webp') !== 0) out = c2.toDataURL('image/jpeg', 0.78);
          }
          resolve(out);
        };
        img.onerror = function () { URL.revokeObjectURL(objUrl); reject(new Error('bad-image')); };
        img.src = objUrl;
      });
    }
    if (fileInput) fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      var targetZone = current;
      fileInput.value = '';
      if (!file) return;
      if (!/^image\//.test(file.type)) { setStatus('File này không phải ảnh, chọn lại giúp tớ nhé.'); return; }
      setStatus('Đang nén ảnh…');
      compress(file).then(function (dataUrl) {
        try { localStorage.setItem(PREFIX + targetZone, dataUrl); }
        catch (_) { setStatus('Ảnh vẫn quá lớn cho bộ nhớ trình duyệt, thử ảnh nhỏ hơn nhé.'); return; }
        refresh(); notify(targetZone);
        setStatus('Đã đổi ảnh nền ' + zoneName(targetZone) + ', lưu trên máy này.');
      }).catch(function () { setStatus('Không đọc được ảnh này, thử file khác nhé.'); });
    });
    if (restoreBtn) restoreBtn.addEventListener('click', function () {
      try { localStorage.removeItem(PREFIX + current); } catch (_) {}
      refresh(); notify(current);
      setStatus('Đã khôi phục ảnh mặc định · ' + zoneName(current) + '.');
    });
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
