# REPORT-2 — hoàn thiện dtgetSinh đợt 2

## 1. Tóm tắt 5 dòng
Cứu việc đợt 1 đã push lên `night-upgrade` (0951918), đợt P0 đã push tiếp (8b144a4).
Parser một nguồn duy nhất, Word/PDF nạp lười, PDF tách dòng theo tọa độ, thiếu đáp án không đoán A.
Đồng hồ theo deadline, guest/preview không ghi SRS, luyện tập không cộng EXP, query Firestore theo user.
Giải phẫu 3D mở 14 vùng/hệ, 32 cơ quan/xương BodyParts3D mới + chi trên, nền tối xương ngà, lớp da/cơ/xương/cơ quan.
Phần sửa sau khi Trọng ngủ chỉ ở local, chờ duyệt mai mới push; không đụng main/production.

## 2. Bảng từng việc
| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| 1. Cứu việc đợt trước | Xong, đã push | Remote `night-upgrade` 0951918: model 6 xương, mục lục, parser-core, test, CSS, AUDIT/CREDITS/IDEAS/REPORT |
| 2.1 Nạp lười mammoth/pdf.js | Xong local+push | `js/file-libs.js` loader timeout/lỗi thân thiện, dùng chung Azota+Quiz |
| 2.2 PDF tách dòng Y, 2 cột, header/footer | Xong, có test | `pdfItemsToLines`+`stripPdfChrome`, test 3/3 |
| 2.3 Nối parser-core | Xong | `parser.js` chỉ còn adapter trên parser-core, test 8/8 |
| 2.4 Thiếu đáp án | Xong | correct=null, đếm số câu thiếu, nút nhảy từng câu, builder chặn lưu |
| 2.5 Query theo user + rules | Xong code, CHƯA CHẠY THỬ emulator | Query authorId/shared + userId; `firestore.rules`+guide, test tĩnh 42/42, máy thiếu Java/Firebase CLI, không deploy rules |
| 2.6 Guest/preview ghi SRS | Xong | detail isPreview/isGuestTrial, listener bỏ qua |
| 2.7 Đồng hồ deadline | Xong, có test | deadline từ startedAt, resume không cấp lại giờ, nộp một lần qua isSubmitted |
| 2.8 Tailwind tĩnh | Xong | `tailwind.css` 42,7 KB build thật, bỏ CDN runtime, ảnh đăng nhập render đúng |
| 2.9 Dung lượng | Một phần | Xóa local 11 bundle Nihongo cũ ~6,5 MB không ai tham chiếu; snapshot push không xóa được file remote, chờ duyệt xóa |
| 3. Giao diện | Một phần | night-upgrade.css gắn index, sảnh chia chéo serif Cormorant, màu trầm ấm, 3 chế độ, không hình phim; CHƯA chụp sảnh sau đăng nhập, chưa rà đủ mọi màn/trạng thái |
| 4.1 Chi trên | Xong local, chờ duyệt push | Bàn tay tách 27/27, tải đủ 32/32 phần, quiz bấm/gọi tên/trắc nghiệm+tổng kết, nhãn mốc chống đè/ẩn khi che, câu sai vào sổ ôn, ảnh anatomy-upper-1440/390 + quiz + hand-labels |
| 4.2 Đầy đủ hệ + cơ quan | Xong khung + model đợt đầu local | 14 vùng/hệ trong catalog, 32 model mới (chi dưới, đầu cổ, ngực, chậu, tim mạch, hô hấp, tiêu hóa, tiết niệu, thần kinh, giác quan, nội tiết, sinh dục), tổng model ~3,4 MB; cơ/thần kinh ngoại biên Đang dựng |
| Nhân vật anime gốc bóc lớp | Khung xong local | Vỏ da trừu tượng tự dựng + nút lớp da/cơ/xương/cơ quan; model nhân vật/cơ chi tiết cần file gốc riêng, không dùng nhân vật có bản quyền |
| 5. Test một lệnh | Xong | `node tests/run.mjs` 14/14 (parser, PDF, deadline, chấm điểm, SRS) |
| 5. Playwright luồng chính, Lighthouse | CHƯA CHẠY THỬ | Chưa chạy nhập→xuất bản→làm→nộp→ôn bằng Playwright; chưa đo Lighthouse |
| Ảnh 390/1440 | Một phần | Catalog tối, hệ tiêu hóa 1440, chi trên 390, đăng nhập 1440 trong `shots-after/` |

## 3. Ảnh trước và sau
Trước: `shots-before/` (sảnh + 3 khu 390/1440).
Sau: `shots-after/catalog-dark-1440.png`, `catalog-dark-390.png`, `anatomy-system-1440.png`, `anatomy-upper-390.png`, `home-1440-v2.png`.

## 4. Trạng thái push
Remote `night-upgrade` cuối đã xác minh: `8b144a45682bbd2a43f5d401e6e8e76ea28f3390`.
Phần làm sau khi Trọng ngủ (hệ cơ quan, sảnh chia chéo, lớp nhân vật, chi trên hoàn thiện) chỉ ở local chờ duyệt mai.
Không push/merge main, không deploy production, không deploy Firestore rules.

## 5. Việc Trọng phải tự làm
1. Duyệt push phần local còn lại lên `night-upgrade` (mai).
2. Duyệt xóa 11 bundle Nihongo cũ trên remote.
3. Đọc `FIRESTORE-RULES-GUIDE.md`, tự áp dụng rules sau khi kiểm tra query; không ai deploy hộ.
4. Dò nội dung giải phẫu mục 7 với giáo trình, chỉ Trọng bỏ dấu cần kiểm tra.
5. Tự quyết merge main.

## 6. Rủi ro khi merge và cách quay lại
Rủi ro: parser/builder đổi hành vi thiếu đáp án; query đề shared cần trường `shared` cho đề muốn chia sẻ; Tailwind tĩnh thiếu class sinh động ngoài vùng quét; sảnh chia chéo bỏ ảnh cảnh cũ; model cơ quan giảm đa giác có thể mất chi tiết.
Quay lại: revert commit merge trên main hoặc deploy lại commit main trước merge (101fa04); rules chưa deploy nên không cần rollback dữ liệu.

## 7. Nội dung giải phẫu cần dò với giáo trình
5 xương chi trên cũ: đòn, vai, quay, trụ, bàn tay.
32 cấu trúc mới đều đánh dấu cần kiểm tra trong `organs.json` (tên Việt/Latin, đúng bên, tỉ lệ, vị trí khớp).
Hệ chưa đạt: cơ, thần kinh ngoại biên (BodyParts3D part-of tách chưa sạch), tim nguyên khối, não nguyên khối, ruột, tuyến giáp, tai, cơ quan sinh dục ngoài tiền liệt — lộ trình trích model từng hệ khi tách sạch, ghi nguồn từng hệ trong CREDITS.md.
Model nhân vật anime gốc chi tiết + lớp cơ: cần file model gốc tự tạo/tự vẽ (GLB, tách lớp da/cơ/xương/cơ quan, giấy phép rõ).
