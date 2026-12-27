# Credits — Model giải phẫu 3D (dtgetSinh, khu Giải phẫu 3D)

> Bản nháp lập ngày 27/12/2026, chờ Trọng chốt đường nguồn (A hay B) trước khi
> đưa lên web. Không dùng bất kỳ nội dung nào từ saturnmedic.com.

## Đường A (khuyến nghị): BodyParts3D gốc — CC BY 4.0

Model xương chi trên lấy trực tiếp từ BodyParts3D 4.0 (bản OBJ giảm 99% đa
giác, `partof_BP3D_4.0_obj_99.zip`), mỗi xương là một file `.obj` riêng.

- Nguồn: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- Giấy phép hiện hành (trang chính thức, cập nhật 27/02/2025):
  https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html —
  **CC Attribution 4.0 International**
  (https://creativecommons.org/licenses/by/4.0/)
- Dòng ghi nguồn bắt buộc, nguyên văn theo trang giấy phép:

  > BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International

- Điều kiện: ghi nguồn như trên + link giấy phép + nêu thay đổi đã làm
  (chuyển OBJ → GLB, đổi đơn vị mm → m, dời gốc tọa độ về tâm xương,
  giảm đa giác nếu có). Không có điều kiện share-alike, dùng thương mại được.
- Lưu ý: header trong từng file OBJ cũ vẫn ghi "CC BY-SA 2.1 Japan"; trang
  giấy phép chính thức hiện hành đã chuyển sang CC BY 4.0 (kiểm chứng
  27/12/2026). File mẫu đã tải còn header trỏ về trang lic.html ở trên.

### File xương chi trên bên phải đã xác minh (BodyParts3D 4.0, partof)

| Xương | Concept ID | Representation ID | File | Dung lượng |
|---|---|---|---|---|
| Xương đòn phải (right clavicle) | FMA13322 | BP10225 | FJ3362.obj | 68.087 B |
| Xương vai phải (right scapula) | FMA13395 | BP10144 | FJ3384.obj | 1.743.534 B |
| Xương cánh tay phải (right humerus) | FMA23130 | BP10197 | FJ3368.obj | 256.330 B |
| Xương quay phải (right radius) | FMA23464 | BP9783 | FJ3349.obj | 42.466 B |
| Xương trụ phải (right ulna) | FMA23467 | BP9679 | FJ3391.obj | 53.939 B |
| Bàn tay phải (8 xương cổ tay + 5 xương bàn + 14 xương đốt ngón) | FMA23725, FMA24435–FMA24473 | — | 27 file FJ*.obj | 640.254 B tổng |

Tổng chi trên phải: 2.804.610 B dạng OBJ gốc (trước khi nén/chuyển GLB).
Xương vai nặng bất thường (1,74 MB) — nên giảm đa giác trước khi đưa lên web.
Tọa độ gốc tính bằng mm theo khung toàn thân (ví dụ humerus phải:
x −240,84…−140,09; y −100,22…−51,04; z 1029,20…1336,54) nên khi chuyển
sang GLB cần dời tâm và đổi đơn vị.

File mẫu đã tải về `models-src/humerus-right_FJ3368.obj`
(256.330 B, SHA-256 `c079260bad11b907a5f75ba3f3ba841eb7c1fb56d04a55616bd5beaac6eac2b6`,
2.233 đỉnh / 3.784 mặt, chỉ tải và kiểm tra header, chưa chạy/chuyển đổi).

## Đường B: Z-Anatomy (bản tinh chỉnh trong Blender) — CC BY-SA 4.0

- Nguồn: https://github.com/Z-Anatomy/Models-of-human-anatomy
  (branch `master`, commit kiểm chứng 27/12/2026:
  `4a317a3b751835be3f4dcbc5550d3b7cd2cb8e97`)
- Repo không có file từng xương: toàn bộ model nằm trong một file
  `Z-Anatomy.zip` (86.734.957 B) chứa `Z-Anatomy/Startup.blend`
  (306.838.281 B khi giải nén) — muốn lấy từng xương phải mở Blender,
  tách object rồi xuất GLB. Repo Unity có `SkeletalSystem100.fbx`
  (41.339.660 B) cũng là cả hệ xương trong một file.
- Giấy phép: Readme ghi **CC BY-SA 4.0**
  (https://creativecommons.org/licenses/by-sa/4.0/) cho "all the code and
  content shared by Z-Anatomy". Tuy nhiên `License.txt` (cập nhật
  16/12/2026) trỏ tới tài liệu Z-LICENSE, trong đó ghi: bản chia sẻ
  **trước 2027 là CC-BY-SA 4.0, từ 2027 chuyển CC-BY-NC-SA 4.0**
  (phi thương mại). Nếu dùng đường này phải ghim đúng commit/bản trước
  2027 và lưu bằng chứng giấy phép kèm theo.
- Dòng ghi nguồn Z-Anatomy yêu cầu (Readme):

  > Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0
  >
  > BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan

  (Tài liệu Z-LICENSE mới ghi BodyParts3D là CC-BY 4.0, khớp trang chính
  thức hiện hành; giữ cả hai dòng cho chắc nếu dùng bản Z-Anatomy.)
  Tác giả: Kousaku Okubo (model gốc BodyParts3D), Gauthier Kervyn
  (thiết kế, 3D, giải phẫu), Marcin Zielinski (Blender add-on).
- Điều kiện share-alike: bản phái sinh (mesh đã tách/chuyển GLB, hình/video
  xuất ra) phải phát hành cùng CC BY-SA 4.0, ghi nguồn, link giấy phép,
  nêu thay đổi, không thêm hạn chế pháp lý/kỹ thuật, không ngụ ý được
  Z-Anatomy bảo chứng. Tài liệu Z-LICENSE còn diễn giải rằng tích hợp
  model vào app đọc model thì phải chia sẻ cả model đã sửa lẫn code của
  app — điểm này nặng hơn cách hiểu thông thường của CC BY-SA, cần cân
  nhắc trước khi gắn vào dtgetSinh.
- Tránh các model tham chiếu kèm theo có giấy phép phi thương mại
  (nội nhĩ CC-BY-NC-SA 4.0, thận CC-BY-NC 4.0) — không liên quan chi trên
  nhưng đừng lấy lẫn khi tách file.

## Kết luận nháp

Ưu tiên Đường A (BodyParts3D gốc, CC BY 4.0): file từng xương sẵn,
chỉ cần ghi nguồn, không share-alike, không vướng mốc đổi giấy phép 2027.
Chỉ chọn Đường B nếu cần chất lượng mesh/tên cấu trúc TA2 đã tinh chỉnh
của Z-Anatomy và chấp nhận share-alike cho phần model phái sinh.

Trang ghi nguồn trên web (khi chốt Đường A) tối thiểu gồm: dòng
"BodyParts3D, © The Database Center for Life Science licensed under
CC Attribution 4.0 International", link
https://creativecommons.org/licenses/by/4.0/, link nguồn tải, và câu nêu
thay đổi (OBJ → GLB, đổi đơn vị/tâm tọa độ, giảm đa giác).
