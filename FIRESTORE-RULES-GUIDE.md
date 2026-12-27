# Hướng dẫn áp dụng firestore.rules — dtgetSinh

> Trạng thái: file `firestore.rules` cạnh file này **chưa được áp dụng** lên
> Firebase thật. Đợt night-upgrade không đụng production. Trọng tự áp dụng
> theo các bước dưới đây khi đã sẵn sàng.
>
> ⚠️ **CHƯA CHẠY THỬ bằng Firestore emulator** (máy chạy ca đêm không có
> Firebase CLI và không có Java — emulator Firestore bắt buộc cần Java).
> Đã test logic tĩnh: 42/42 trường hợp pass (15 kiểm tra văn bản rules +
> 27 trường hợp mô phỏng quyền: tác giả/người khác/khách × đề riêng tư,
> đề `shared=true`, đề cũ thiếu `shared`, tạo/sửa/xóa đề, results, progress).
> Test tĩnh chỉ chứng minh logic đúng ý, **không** thay được emulator hay
> Rules Playground. Trước khi Publish, hãy chạy thử vài trường hợp ở mục 5
> bằng Rules Playground trong Firebase Console.

## 1. Rules này làm gì

| Collection | Ai đọc được | Ai ghi được |
|---|---|---|
| `exams/{id}` | Tác giả (`authorId` = uid của mình) luôn đọc được. Người khác — kể cả chưa đăng nhập qua link `?exam=...` — chỉ đọc khi đề có `shared == true`. Đề cũ **chưa có field `shared` = riêng tư**. Liệt kê (list) đề shared chỉ dành cho người đã đăng nhập. | Tạo: đã đăng nhập + `authorId` phải là uid của chính mình. Sửa/xóa: chỉ tác giả, không đổi được `authorId`. |
| `results/{id}` | Chỉ chủ (`userId` = uid). | Chỉ ghi kết quả dưới tên mình; sửa/xóa chỉ chủ. Kết quả `userId: 'guest'` bị từ chối. |
| `progress/{uid}` | Chỉ chính chủ. | Chỉ chính chủ. |
| `users/{uid}/**` (quizData, profile, pet) | Chỉ chính chủ. | Chỉ chính chủ. |
| `sharedDecks/{shareId}` | Ai có link (biết `shareId`) đọc được đúng bộ đó; **không** liệt kê được toàn bộ. | Tạo/sửa/xóa: chỉ chủ (`ownerUid`). |
| `leaderboard/{uid}` | Người đã đăng nhập, chỉ mục `public != false`; mục ẩn chỉ chính chủ thấy. | Chỉ ghi mục của chính mình. |
| Mọi đường dẫn khác | Cấm. | Cấm. |

Bốn collection phụ (`users/**`, `sharedDecks`, `leaderboard`) được đưa vào
luôn vì code hiện tại đang dùng chúng (`main.js`, `profile.js`, `pet/pet.js`).
Nếu rules chỉ có `exams/results/progress` thì phần còn lại mặc định bị cấm
hết → Quiz, hồ sơ, bảng xếp hạng gãy ngay khi Publish.

## 2. Điều kiện tiên quyết: sửa query ở client TRƯỚC khi Publish

**Rules không phải bộ lọc.** Một query sẽ bị từ chối **toàn bộ** nếu nó có
thể trả về document mà người dùng không được đọc. Code hiện tại đọc toàn bộ
collection rồi lọc ở client (AUDIT mục 5), nên nếu Publish rules trước khi
sửa client thì danh sách đề và lịch sử làm bài sẽ lỗi/trống ngay:

- `main.js` `taiDanhSachDeThi()`: `getDocs(collection(db, "exams"))` — không `where`.
- `main.js` `taiCacheKetQua()`: `getDocs(collection(db, "results"))` — không `where`.
- `profile.js` `fetchStreakLeaderboard()`: `orderBy('streak') + limit`, không `where('public', ...)`.

Client cần đổi sang (đây là hướng dẫn, đợt này không sửa code):

```js
// firebase.js: export thêm `where` từ firebase-firestore.js (hiện chưa export).

// Đề: hai query rồi gộp, khử trùng theo id (đề của mình có thể cũng shared)
const [mine, shared] = await Promise.all([
  getDocs(query(collection(db, 'exams'), where('authorId', '==', currentUser.uid))),
  getDocs(query(collection(db, 'exams'), where('shared', '==', true))),
]);

// Kết quả: chỉ của mình
const snap = await getDocs(
  query(collection(db, 'results'), where('userId', '==', currentUser.uid)));

// Bảng xếp hạng: thêm where public (kết hợp orderBy streak có thể cần
// composite index — Firebase sẽ trả lỗi kèm link tạo index, bấm vào là xong;
// mục leaderboard cũ thiếu field `public` sẽ tạm không hiện cho tới lần
// ghi tiếp theo, code hiện tại luôn ghi `public` nên sẽ tự lành)
const q = query(collection(db, 'leaderboard'),
  where('public', '==', true), orderBy('streak', 'desc'), limit(25));
```

Thứ tự an toàn: **sửa client → deploy web → tự kiểm tra danh sách đề/lịch sử
chạy bình thường → rồi mới Publish rules** (mục 4). Query có `where` vẫn chạy
được dưới rules cũ (nếu rules cũ đang mở), nên không có khoảng chết.

## 3. Đề cũ chưa có `shared`: các phương án

Đề cũ không có field `shared` sẽ thành **riêng tư** ngay khi Publish:
tác giả vẫn thấy/sửa/xóa bình thường, nhưng người khác — kể cả người đã cầm
link `?exam=...` từ trước — sẽ không mở được nữa. Chọn một trong các cách:

1. **Giữ riêng tư hết (mặc định, an toàn nhất):** không làm gì. Sau này muốn
   chia sẻ đề nào thì bật `shared: true` cho đề đó (khi client có nút chia
   sẻ, hoặc sửa tay trong Console như cách 2).
2. **Bật chia sẻ cho từng đề muốn công khai (làm trước khi Publish cũng được,
   field `shared` vô hại dưới rules cũ):** Firebase Console → Firestore
   Database → Data → collection `exams` → chọn document → Add field:
   `shared` (boolean) = `true`.
3. **Bật hàng loạt bằng script:** chỉ nên làm bằng Admin SDK chạy trên máy
   của Trọng với service account của chính Trọng. **Không** gửi service
   account key vào chat, không commit vào repo. Nếu cần, nhờ meo viết script
   riêng ở một đợt khác — đợt này không kèm script.

Trường hợp đặc biệt cần rà trong Console trước khi Publish:

- Đề có `authorId` rỗng (`''`) hoặc không phải uid của ai (code cũ có đường
  `authorId: currentUser?.uid || ''`): sau khi Publish, **không ai** đọc/sửa
  được qua web, chỉ sửa được trong Console. Cách cứu: sửa `authorId` thành
  uid của Trọng (xem uid ở Console → Authentication → Users), thêm
  `shared: true` nếu muốn công khai.
- Kết quả cũ có `userId: 'guest'`: không tài khoản nào đọc/xóa được qua web
  nữa (đúng ý riêng tư). Muốn dọn thì xóa tay trong Console; để yên cũng
  không sao, chúng chỉ nằm đó tốn chút dung lượng.
- `progress/{uid}` và `users/{uid}/**` đã đúng dạng theo uid sẵn, không cần
  chuyển đổi gì.

## 4. Các bước áp dụng (Trọng tự làm)

1. Đảm bảo mục 2 đã xong: client đã dùng query có `where` và đã deploy.
2. (Tùy chọn) Bật `shared: true` cho các đề muốn tiếp tục công khai (mục 3).
3. Firebase Console → project **dtgetsinh** → Firestore Database → tab
   **Rules**. **Copy toàn bộ rules hiện tại lưu ra một file** (đây là bản
   quay lui của cậu; Console cũng có lịch sử phiên bản ở biểu tượng đồng hồ
   cạnh nút Publish).
4. Dán nội dung `firestore.rules` vào, bấm **Publish**. Rules mới có hiệu
   lực trong khoảng 1 phút, không cần deploy lại web.
5. Kiểm tra nhanh theo mục 5. Nếu có gì gãy: quay lui theo mục 6.

## 5. Kiểm tra sau khi Publish (hoặc thử trước bằng Rules Playground)

Trong Console → Firestore → Rules → **Rules Playground** có thể mô phỏng
get/list/create/update/delete với uid giả mà không đụng dữ liệu thật.
Tối thiểu kiểm tra các trường hợp này (kỳ vọng trong ngoặc):

- [ ] Tài khoản A mở danh sách đề: thấy đề của A + đề `shared=true` của người khác, không thấy đề riêng tư của người khác.
- [ ] Tài khoản B mở link `?exam=` của đề riêng tư của A: **không** mở được. Đề `shared=true` của A: mở và làm bài được.
- [ ] Chưa đăng nhập mở link đề `shared=true`: làm bài được, xem điểm tại chỗ được, nhưng kết quả **không** lưu lên mây (lỗi ghi bị `exam-room.js` nuốt bằng `catch`, không hiện thông báo — đây là hành vi có chủ đích của rules mới).
- [ ] Tài khoản A xem lịch sử: chỉ thấy kết quả của A; xóa một kết quả của mình được.
- [ ] Tạo đề mới, sửa đề, chuyển thư mục, xóa đề của mình: bình thường. (Hoàn tác xóa đề tạo lại document với `authorId` cũ = chính mình nên vẫn qua.)
- [ ] Quiz: kho thẻ tải/lưu được; chia sẻ bộ thẻ tạo link mở được ở máy/trình duyệt khác; hồ sơ + bảng xếp hạng streak hiển thị.
- [ ] Đăng nhập máy thứ hai: tiến độ (EXP/streak/sổ tay câu sai) đồng bộ như cũ.

## 6. Quay lui (rollback)

- Cách chính: Console → Firestore → Rules → lịch sử phiên bản → chọn bản
  trước khi Publish → Restore. Hoặc dán lại nội dung rules cũ đã lưu ở bước
  4.3 rồi Publish. Hiệu lực trong khoảng 1 phút, không cần deploy web,
  dữ liệu không bị ảnh hưởng (rules chỉ là quyền truy cập, không xóa dữ liệu).
- **Không** quay lui bằng rules mở toang kiểu `allow read, write: if true;`
  trừ khi khẩn cấp vài phút — đó chính là trạng thái khiến mọi tài khoản đọc
  được kết quả và đáp án của nhau (AUDIT mục 5).

## 7. Rủi ro và giới hạn còn lại (đọc trước khi Publish)

- **Publish trước khi sửa client = gãy danh sách đề/lịch sử/bảng xếp hạng**
  (mục 2). Đây là rủi ro lớn nhất và hoàn toàn tránh được bằng thứ tự đúng.
- **Link đề shared vẫn lộ đáp án:** document đề chứa cả `questions` kèm đáp
  án đúng, và chấm điểm ở client. Ai mở được đề shared là xem được đáp án
  trong dữ liệu tải về. Rules không giấu được một phần field trong document;
  muốn giấu đáp án thật sự phải tách đáp án sang collection riêng + chấm ở
  server — ngoài phạm vi đợt này.
- **Đề shared là công khai cho mọi tài khoản đã đăng nhập** (họ liệt kê được
  qua query `shared == true`), không phải "chỉ ai có link". Khách chưa đăng
  nhập chỉ mở được khi có link trực tiếp. Nếu sau này muốn kiểu "chỉ ai có
  link", cần đổi mô hình (vd thêm field token bí mật) — chưa làm ở đợt này.
- **`sharedDecks` dựa vào độ khó đoán của `shareId`:** id hiện sinh bằng
  `Date.now()` + 5 ký tự `Math.random()` (`main.js` `createQuizShareDoc`) —
  đoán được nếu ai đó chịu khó quét, dù `list` đã bị cấm. Nên tăng độ dài/
  ngẫu nhiên của id ở đợt sửa client. Tạo bộ chia sẻ khi chưa đăng nhập
  (`ownerUid: null`) sẽ bị rules từ chối; code đã có đường dự phòng nhúng
  dữ liệu vào hash URL nên link vẫn dùng được.
- **Chấm điểm/EXP vẫn ở client:** rules chỉ chặn ghi mạo danh người khác,
  không chặn tự sửa điểm của chính mình. Chấp nhận được với app học cá nhân;
  muốn chống gian lận thật cần Cloud Functions.
- **Chưa kiểm chứng bằng emulator** (xem đầu file). Rules Playground + kiểm
  tra mục 5 sau Publish là lưới an toàn thực tế; rollback ở mục 6 luôn sẵn.
