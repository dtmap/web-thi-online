// Sinh index.html cho khu Giải phẫu 3D (chạy: node build-page.mjs)
import { writeFileSync } from 'node:fs';
const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Giải phẫu 3D · Xương chi trên · dtgetSinh</title>
<meta name="description" content="Học xương chi trên bằng mô hình 3D: xoay, bấm chọn xương, kiểm tra mốc giải phẫu.">
<link rel="stylesheet" href="./style.css">
</head>
<body>
<header>
  <a href="../" aria-label="Về sảnh dtgetSinh">← Sảnh</a>
  <div><h1>Giải phẫu 3D · Xương chi trên</h1><p>Xoay, thu phóng, bấm vào xương để học</p></div>
</header>
<main>
  <section id="stage" aria-label="Mô hình 3D xương chi trên">
    <div class="toolbar" role="toolbar" aria-label="Công cụ mô hình">
      <button id="btn-reset" type="button">Đặt lại góc nhìn</button>
      <button id="btn-labels" type="button" aria-pressed="false">Nhãn mốc</button>
      <button id="btn-isolate" type="button" aria-pressed="false">Tách riêng</button>
      <button id="btn-hide" type="button">Ẩn/hiện xương chọn</button>
      <button id="btn-quiz" type="button" aria-pressed="false">Kiểm tra</button>
    </div>
    <div id="labels" aria-hidden="true"></div>
    <div id="status" role="status" aria-live="polite">Đang tải mô hình…</div>
  </section>
  <aside id="panel" aria-label="Thông tin xương">
    <label for="search"><strong>Tìm xương</strong></label>
    <input id="search" type="search" placeholder="Ví dụ: cánh tay, humerus, mỏm quạ" autocomplete="off">
    <div class="bone-list" id="bone-list"></div>
    <h2 id="bone-name">Chưa chọn xương</h2>
    <p class="latin" id="bone-latin"></p>
    <p id="bone-desc">Bấm vào một xương trên mô hình hoặc chọn trong danh sách.</p>
    <p class="clinical" id="bone-clinical" hidden></p>
    <h3>Mốc giải phẫu</h3>
    <ul id="bone-landmarks"></ul>
    <div class="quiz" id="quiz-box" hidden>
      <strong id="quiz-prompt"></strong>
      <p id="quiz-score" aria-live="polite"></p>
      <button id="quiz-next" type="button">Câu tiếp</button>
    </div>
  </aside>
</main>
<footer>Model: Z-Anatomy / BodyParts3D, giấy phép CC BY-SA 4.0 — xem CREDITS.md ở thư mục gốc. Nội dung tự soạn; mục “cần kiểm tra” hãy dò lại với giáo trình.</footer>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
<script type="module" src="./app.js"></script>
</body>
</html>
`;
writeFileSync(new URL('./index.html', import.meta.url), html);
const catalog = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Giải phẫu 3D · dtgetSinh</title>
<link rel="stylesheet" href="./style.css"></head>
<body>
<header><a href="../">← Sảnh</a><div><h1>Giải phẫu 3D</h1><p>Học theo vùng, bấm vào cấu trúc để nhớ</p></div></header>
<main class="catalog" style="display:block;height:auto">
<h1>Chọn vùng học</h1>
<p class="sub">Chi trên đã mở trọn vẹn. Các vùng còn lại đang dựng dữ liệu, chưa mở thì ghi rõ, không nút chết.</p>
<div class="grid" id="grid"></div>
</main>
<footer>Model BodyParts3D, CC BY 4.0 — xem CREDITS.md ở thư mục gốc.</footer>
<script type="module" src="./catalog.js"></script>
</body></html>
`;
writeFileSync(new URL('./catalog.html', import.meta.url), catalog);
console.log('wrote index.html', html.length, 'catalog.html', catalog.length);
