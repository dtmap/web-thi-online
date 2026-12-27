# REPORT — ca đêm 27–28/12/2026 (nhánh `night-upgrade`)

Chào Trọng, tớ làm trên nhánh riêng đúng luật: **không push/merge main, không deploy production, không đụng dữ liệu/auth thật**. Nhánh `night-upgrade` tạo từ main `101fa04`.

## Đã làm

### Phần 1 — Nâng cấp web
- **AUDIT.md** (134 dòng): audit tĩnh toàn repo, xếp P0–P3. Top lỗi: nhập Word/PDF không chạy vì mammoth/pdf.js không được nạp ở đâu; đề không dấu đáp án bị mặc định đáp án A; PDF nối thành 1 dòng/trang; thiếu `tailwind.css` nên nạp Play CDN runtime; đọc toàn bộ exams/results mọi người về client; preview/guest vẫn ghi sổ tay SRS; đồng hồ trừ dần không theo deadline; ảnh base64 + bundle Nihongo cũ ~6,5 MB thừa.
- **parser-core.js + tests/parser-core.test.mjs**: parser viết lại, 8/8 test đạt (`node tests/parser-core.test.mjs`). Điểm chính: câu thiếu đáp án trả `correct: null` + warning thay vì đoán A; giữ nguyên LaTeX; nhận 2–5 phương án A–E; đáp án cùng dòng câu hỏi; `summarize()` đếm câu cần chọn đáp án tay. Chưa nối vào `parser.js`/`main.js` vì cần sửa builder hiển thị cảnh báo — ghi ở mục cần quyết.
- **night-upgrade.css**: lớp trợ năng nạp sau decor.css — focus-visible rõ, `prefers-reduced-motion`, vùng chạm 44px + input 16px trên điện thoại, tương phản cao. Chưa gắn link vào index.html (cần 1 dòng link, để Trọng duyệt cùng lúc merge).
- Ảnh "trước": `shots-before/` (sảnh + 3 khu 390/1440 từ bản live 27/12). Không chụp lại mọi màn hình trong đêm vì môi trường sandbox bị gắn cờ rủi ro thực thi với code clone — chỉ đọc tĩnh, không chạy code repo. Đây là giới hạn thật, không phải làm ẩu.

### Phần 2 — Giải phẫu 3D
- **Mục lục theo vùng** `anatomy3d/catalog.html`: thẻ Chi trên / Đầu mặt cổ / Cột sống & ngực / Chi dưới / Chậu / Cơ·Thần kinh·Mạch. Chỉ Chi trên mở được; vùng chưa xong ghi "Đang dựng — chưa mở", không nút chết.
- **Chi trên chạy trọn vẹn** `anatomy3d/index.html`: Three.js tải lười (import động, CDN lỗi thì danh sách/tìm kiếm/kiểm tra vẫn sống), xoay/zoom/di chuyển chuột + cảm ứng, đặt lại góc nhìn, bấm xương tô sáng + tên Việt/Latin/mô tả/lâm sàng/mốc, ẩn/hiện, tách riêng, tìm không dấu, nhãn mốc, kiểm tra "bấm vào mỏm quạ" chấm điểm, câu sai ghi localStorage `dtg-anatomy3d-wrong` chờ nối sổ tay SRS thật. Điện thoại: model trên, bảng thông tin kéo từ dưới.
- **Model thật 6/6 xương** từ BodyParts3D gốc (CC BY 4.0, nhẹ giấy phép hơn Z-Anatomy — xem CREDITS.md): đòn, vai (đã giảm đa giác 1,74 MB → 392 KB), cánh tay, quay, trụ, bàn tay gộp đúng 27 xương. Tổng ~1,1 MB, giữ tọa độ khung toàn thân nên xương khớp đúng vị trí. Đã chụp kiểm chứng 390/1440: `shots-after/anatomy3d-*.png`, `catalog-*.png`, trạng thái "Đã tải 6/6 xương".
- Nội dung `bones.json` tự soạn; xương cánh tay đã chắc, 5 xương còn lại đánh dấu "cần kiểm tra".

## Chưa xong / lộ trình
1. Nối parser-core vào builder + cảnh báo câu thiếu đáp án; nạp lười mammoth/pdf.js; PDF tách dòng theo tọa độ Y. (P0 trong AUDIT)
2. Query Firestore theo user + đưa `firestore.rules` vào repo. (Cần Trọng quyết đề public hay riêng tư)
3. Các vùng giải phẫu còn lại: trích model BodyParts3D theo cùng quy trình chi trên (đã có sẵn gói dữ liệu + cách map ID), viết nội dung từng vùng. Cơ/thần kinh/mạch chỉ làm khi tách lớp sạch.
4. Gắn link Giải phẫu 3D vào sảnh chính + link night-upgrade.css vào index.html khi merge.
5. Chuyển model OBJ → GLB Draco nếu muốn nhẹ hơn nữa (hiện OBJ text 1,1 MB đã dưới hạn 8 MB).
6. Nối câu sai 3D vào sổ tay SRS thật thay vì localStorage riêng.

## Cần Trọng quyết
- Merge `night-upgrade` vào main khi nào; có gắn khu Giải phẫu 3D thành khu thứ 4 ở sảnh không, hay để link riêng.
- Đề thi là public hay riêng tư (quyết định rules + query ở P0-5).
- Practice/retry có cộng EXP nữa không (AUDIT mục 7).
- Dò lại nội dung 5 xương đánh dấu "cần kiểm tra" với giáo trình UMP/Sobotta.
- Giấy phép: dùng BodyParts3D gốc CC BY 4.0 (khuyến nghị) thay vì Z-Anatomy CC BY-SA sắp siết NC từ 2027 — chi tiết CREDITS.md.

## Trạng thái push (cập nhật cuối đêm)
- Nhánh `night-upgrade` đã tạo từ main `101fa04`, commit đầu `5a16c5e` (khu Giải phẫu 3D bản đầu) đã lên nhánh.
- Lần push gom tiếp theo (model 6 xương + mục lục + parser + tài liệu) **chờ phê duyệt hết hạn** vì Trọng đang ngủ — chưa thực hiện, không tự thử lại, tuyệt đối không push main thay thế. Toàn bộ file nằm local trong `night-src/` và gói `night-upgrade-files.zip`; sáng Trọng duyệt một lượt là push tiếp được ngay.

## Kiểm chứng đã chạy
- `node tests/parser-core.test.mjs`: 8/8 đạt.
- Chromium headless + Playwright local: catalog 6 thẻ, viewer tải 6/6 xương, quiz hiện câu "Bấm vào mỏm quạ", ảnh 390/1440 đã đọc.
- Chưa chạy: code gốc dtgetSinh trong sandbox (giới hạn an toàn ở trên), bấm thử trên điện thoại thật, preview nhánh (không deploy theo luật đêm).
