# Audit tĩnh dtgetSinh — ca đêm

- Phạm vi: clone `dtmap/web-thi-online @101fa04` tại `repo/`. Chỉ đọc text (read/grep), **không chạy/build/test/import code, không git, không sửa repo**.
- Đã đọc kỹ: `index.html`, `main.js`, `parser.js`, `exam-room.js`, `study-core.js`, `wrong-notebook.js`, `firebase.js`, `auth/login.js`, `ui.js`, `result-review.js`, `progress-sync.js`, `js/quiz-import/{file-extractor,text-parser}.js`, `lobby/lobby.js`, `decor/hero.js`, `style.css` + grep các CSS còn lại. `js/` gồm `quiz/` (index, library, state, flashcard, share-cloud, modes/{learn,spell,match,random,blast,game}) và `quiz-import/` (index, import-modal, file-extractor, text-parser, ai-enricher) — chỉ rà ở mức import/hiệu năng, chưa audit sâu từng mode.
- Nhãn: **[chắc]** = suy ra trực tiếp từ code đã đọc; **[nghi]** = cần chạy thử/file mẫu thật để xác nhận mức độ.
- Mức: P0 = hỏng tính năng chính/sai dữ liệu học; P1 = sai/kẹt trong tình huống thường gặp; P2 = xấu/chậm/khó dùng; P3 = dọn dẹp.

## Top lỗi phải sửa trước

1. **Nhập Word/PDF không chạy được**: `mammoth`/`pdfjsLib` được dùng nhưng không nơi nào nạp thư viện.
2. **Đề nhập không có đáp án bị mặc định đáp án A** và qua được khâu lưu mà không cảnh báo.
3. **PDF bị nối thành 1 dòng/trang** nên tách câu gần như chắc chắn vỡ với đề nhiều câu/trang.
4. **`tailwind.css` không có trong repo** → mỗi lần tải trang đều 404 rồi nạp Tailwind Play CDN runtime.
5. **Đọc toàn bộ `exams` + toàn bộ `results` của mọi người** về client rồi mới lọc; không có `firestore.rules` trong repo để kiểm chứng.
6. **Preview/guest-trial vẫn ghi sổ tay câu sai + SRS**; practice/retry vẫn cộng EXP + lưu lịch sử như thi thật.
7. **Đồng hồ đếm bằng `setInterval` trừ dần**, không theo deadline; resume bài dở được cấp lại toàn bộ thời gian.
8. **Ảnh base64 trong JS + preload cả 3 cảnh sảnh** (~1 MB desktop) và Nihongo còn 8 bundle JS cũ ~6,5 MB không ai tham chiếu.

---

## P0 — Hỏng / sai dữ liệu

### 1. [chắc] Word/PDF import: thư viện không được nạp ở đâu cả
- Bằng chứng: `parser.js:150` gọi `mammoth.extractRawText`, `parser.js:154` gọi `pdfjsLib.getDocument`; `js/quiz-import/file-extractor.js:59,75` kiểm tra `window.mammoth`/`window.pdfjsLib` rồi ném lỗi "Thiếu thư viện…". Grep toàn repo (trừ scene/hero base64) không có script/import nào nạp mammoth hay pdf.js; `index.html:22` chỉ có comment "mammoth / pdf.js chỉ tải khi tải file (parser.js)" nhưng `parser.js` không có code tải. `parser.js:1-3` chỉ set worker *nếu* `window.pdfjsLib` đã tồn tại.
- Hệ quả: Azota thả .docx/.pdf → `ReferenceError` bị catch thành "❌ Lỗi đọc file: mammoth is not defined" (`parser.js:185-188`); Quiz import báo thiếu thư viện. Chỉ .md/.txt chạy được.
- Sửa: loader lười dùng chung (dynamic `import()` bản ESM hoặc nạp script CDN có SRI + timeout) cho cả `parser.js` và `file-extractor.js`, set `workerSrc` sau khi nạp, báo lỗi thân thiện khi CDN hỏng, có nút thử lại.

### 2. [chắc] Không nhận được đáp án → tự thành đáp án A, không cảnh báo
- Bằng chứng: `parser.js:44` khởi tạo `correct: 0`; chỉ đổi khi gặp `*` hoặc dòng `Đáp án:`. `main.js:718-725` coi `Number.isInteger(correct)` là "đã chọn đáp án" → khung soạn hiện "✓ Đáp án đúng: A". `collectBuilderQuestions` (`main.js:864+`) chỉ chặn khi `correctChosen` rỗng nên qua. Thông báo sau import (`parser.js:179-184`) đếm câu thiếu phương án/lời giải/chủ đề, **không đếm câu chưa có đáp án**. Cùng bệnh ở `exam-room.js` `buildPreparedQuestions`: `correct: newCorrect >= 0 ? newCorrect : 0`.
- Hệ quả: đề Word không đánh dấu đáp án (rất thường) lưu thành "toàn A", chấm điểm/sổ tay sai toàn bộ mà người soạn không biết.
- Sửa: parser trả `correct: null` khi chưa nhận; builder hiện cảnh báo đỏ từng câu + tổng số câu chưa có đáp án trong `parseStatus`; chặn lưu như hiện tại đã hỗ trợ (`correctChosen`).

### 3. [chắc] PDF: nối mọi text item của trang bằng dấu cách, mất dòng
- Bằng chứng: `parser.js:158` `content.items.map(i => i.str).join(' ')` + 1 `\n`/trang. Parser phía dưới tách theo dòng và neo `Câu N:` ở đầu dòng (`parser.js:24`), nên câu 2..n cùng trang nằm giữa dòng → không nhận; phương án A cùng dòng với câu hỏi → A rỗng, bị nuốt vào đề bài (tiền xử lý `parser.js:17-18` chỉ tách B/C/D khi có khoảng trắng, A cần 2+ space/tab).
- Đối chiếu: `js/quiz-import/file-extractor.js:82-97` đã làm đúng hơn (tách dòng theo tọa độ Y) nhưng Azota không dùng.
- Sửa: dùng chung extractor theo Y (kèm cột: sort theo cột rồi dòng), hoặc ít nhất chèn `\n` trước `Câu \d+` và `[A-D].` khi tiền xử lý. Thêm OCR/cảnh báo "PDF scan không có text" khi `extractedText` gần rỗng (hiện chỉ báo không tìm thấy cấu trúc).

### 4. [chắc] `tailwind.css` thiếu → Play CDN runtime mỗi lần mở
- Bằng chứng: `index.html:20` link `tailwind.css` kèm `onerror` nạp `https://cdn.tailwindcss.com`; file không tồn tại trong repo, không có `package.json`/cấu hình build nào sinh ra nó (`.gitignore` chỉ có `.vercel`, `.env*`).
- Hệ quả: 404 + tải trình biên dịch Tailwind trong trình duyệt (chậm, FOUC, console cảnh báo "not for production"), phụ thuộc CDN; class sinh động trong JS vẫn phải chờ JIT quét DOM. [nghi] mức FOUC cần mở thử.
- Sửa: build Tailwind tĩnh commit vào repo (hoặc bỏ Tailwind, gom class vào CSS sẵn có), bỏ nhánh `onerror` CDN.

### 5. [chắc] Tải toàn bộ đề + toàn bộ kết quả của mọi tài khoản về client
- Bằng chứng: `main.js:1496` `getDocs(collection(db,"exams"))`; `main.js:1312` `getDocs(collection(db,"results"))` rồi mới lọc `item.userId === currentUser.uid` ở client. Không query/`where`/`limit` dù `firebase.js` đã export `query, orderBy, limit` (không dùng). Repo không có `firestore.rules` nên không kiểm chứng được quyền đọc/ghi thực tế.
- Hệ quả: chi phí/độ trễ tăng theo tổng dữ liệu hệ thống; nếu rules cho phép đọc để code này chạy thì mọi user đăng nhập đọc được kết quả + đáp án của người khác; link đề trực tiếp (`main.js:1777+`) mở được cả khi chưa đăng nhập và nộp bài ghi `userId:'guest'` (`exam-room.js:562+`).
- Sửa: query theo `authorId`/`userId` + phân trang; đưa rules vào repo; quyết định rõ đề là public hay riêng tư rồi khớp rules với quyết định đó.

### 6. [chắc] Preview và guest-trial vẫn ghi sổ tay câu sai + lịch SRS
- Bằng chứng: `exam-room.js:448` phát `dtgetsinh:exam-submitted` vô điều kiện; cờ `isPreview`/`isGuestTrial` chỉ chặn EXP/Firestore ở phía dưới, không có trong `detail`. Listener `wrong-notebook.js:388+` cứ thế lưu câu sai + `scheduleReview`. Guest ghi vào key không uid, đăng nhập xong đổi key (`setWrongNotebookAccount`) nên sổ guest bị bỏ rơi nhưng SRS guest vẫn nằm ở key `guest`.
- Sửa: thêm `mode/isPreview/isGuestTrial` vào `detail`, listener bỏ qua preview/guest (hoặc hỏi có muốn giữ khi đăng nhập).

### 7. [chắc] Practice/retry cộng EXP + lịch sử như thi thật, farm được
- Bằng chứng: `chamDiemBaiThi` cộng `expGain = min(50, 10 + correctCount*2)` và `addDoc(results)` cho mọi mode trừ preview/guest; "Làm lại toàn bộ"/"Luyện lại câu sai" nộp lại là cộng tiếp, không idempotency. Câu đúng khi ôn lại (vừa xem đáp án ở màn kết quả) vẫn giãn SRS qua listener câu đúng.
- Sửa: practice chỉ ghi sổ tay/SRS, không EXP/lịch sử thi; hoặc EXP giảm dần theo lần lặp trong ngày; retry ngay sau khi xem đáp án không giãn SRS (chỉ tính khi đến hạn).

---

## P1 — Sai/kẹt trong tình huống thường gặp

### Nhập đề (Word/PDF/Markdown) + nhận đáp án

8. **[chắc] Chỉ nhận `Câu/Bài/Question N`** (`parser.js:24`). Đề đánh số `1. …`, `Câu hỏi 1:`, `Q1.` → 0 câu. Sửa: thêm các mẫu này, nhưng phải tránh nhận nhầm dòng liệt kê trong đề bài (yêu cầu kèm phương án A-D phía sau).
9. **[chắc] Bảng đáp án cuối đề không được nhận** (`1.B 2.C…`, `Bảng đáp án:`); các dòng đó bị dính vào phương án D/lời giải câu cuối. `Đáp án đúng: B`, `ĐA: B`, `Answer: (B)` cũng không khớp `parser.js:26`; riêng `Đáp án: B. Xương trán` thì phần chữ bị ghi thành lời giải. Sửa: mở rộng regex + parser bảng đáp án áp theo số câu.
10. **[chắc] Dấu `*` nhận đáp án dễ dương tính giả**: `parser.js` `optMatch` coi `line.includes('*'+letter)` là đánh dấu (vd phương án A chứa "*B ở hình" → A thành đáp án đúng); `cleanOptionText` coi `*` cuối dòng là marker (phép nhân/công thức kết thúc bằng `*`). Ngược lại `**` bị xóa toàn cục (`parser.js:39`) nên in đậm trong đề/lời giải mất, và `**B.**` chỉ thoát nhờ substring `*B`. Sửa: chỉ nhận `*` đứng ngay trước chữ cái đầu dòng hoặc bao trọn phương án; giữ nguyên `**` trong nội dung.
11. **[chắc] Tiền xử lý tách phương án cắt cả trong câu hỏi**: `parser.js:18` tách trước mọi ` B./C./D. ` có khoảng trắng (vd "vitamin B. …", "chọn C. là đúng" trong đề bài) và regex đa phương án `parser.js:92` cũng vậy. Sửa: chỉ tách khi đủ dãy A→B→C→D theo thứ tự trong cùng đoạn.
12. **[chắc] Word mất mọi định dạng đánh dấu đáp án + ảnh + công thức**: Azota dùng `extractRawText` (`parser.js:150`) nên đáp án in đậm/tô màu/gạch chân (cách đánh dấu phổ biến nhất trong Word), ảnh nhúng, phương trình OMML, bảng đều mất/hỏng. Quiz extractor đã có `convertToHtml` (`file-extractor.js:64`) nhưng Azota không dùng. Sửa: convertToHtml, đọc `<strong>`/highlight làm marker, trích ảnh thành data URL hoặc cảnh báo số ảnh bị bỏ.
13. **[chắc] Chỉ đúng 4 phương án A-D**: phương án E/F bị dính vào D; câu đúng/sai 2 phương án bị builder chặn lưu vì C/D trống (`main.js` collect yêu cầu đủ 4). Phòng thi cũng chỉ có nhãn A-D (`labels[oIdx]` undefined nếu 5 phương án từ dữ liệu cũ). Sửa: hỗ trợ 2-6 phương án xuyên suốt parser→builder→phòng thi→sổ tay, hoặc ít nhất báo rõ khi import.
14. **[chắc] Import ghi đè khung soạn không hỏi + không lưu nháp**: `parser.js:176` xóa sạch builder (mất bài đang soạn tay), và không gọi lưu nháp nên import xong reload trước khi gõ phím là mất. Chọn lại đúng file cũ không kích hoạt `onchange` vì không reset `fileInput.value` (`main.js:847`). Chỉ lấy file đầu tiên khi thả nhiều file; không giới hạn dung lượng; `.doc` thả vào thì `file.text()` đọc binary thành rác thay vì báo lỗi (Quiz extractor có báo). Sửa: xác nhận ghi đè, lưu nháp ngay sau import, reset input, kiểm tra đuôi/dung lượng, báo tiến độ PDF nhiều trang.
15. **[chắc] Ảnh/audio trong file**: chỉ nhận dòng `Ảnh: https://…` đứng một mình (`parser.js:31`); Markdown `![](url)`, `Ảnh: url (chú thích)`, dòng `Audio:` đều không nhận (dù dữ liệu có `audioUrl`). Sửa: thêm các mẫu trên.
16. **[nghi] Mã hóa .txt/.md ANSI/Windows-1258** sẽ mojibake tiếng Việt vì `file.text()` mặc định UTF-8; cần file mẫu thật để khẳng định.

### LaTeX

17. **[chắc] `\(...\)`/`\[...\]` không bao giờ kích hoạt nạp KaTeX**: `ui.js:482` chỉ nạp khi text chứa `$`, dù delimiter đã khai báo đủ ở `ui.js:487+`. Sổ tay câu sai (`wrong-notebook.js:310`) chỉ render nếu KaTeX *đã* nạp từ nơi khác, và chỉ khai báo `$$`/`$`. Sửa: điều kiện nạp gồm cả `\(`, `\[`; dùng chung `renderMathIn`.
18. **[chắc] Hai dấu `$` tiền tệ/khoảng giá bị ghép thành công thức** và `$` đơn lẻ trong lời giải làm lệch cặp phía sau — hệ quả cố hữu của auto-render `$...$` không có escape; parser cũng xóa `**` nên `**$x^2$**` mất đậm. Sửa: hướng dẫn dùng `\(...\)`, hoặc tiền xử lý escape `$` không phải công thức; ít nhất ghi vào file mẫu.
19. **[chắc] Builder không xem trước LaTeX** (textarea thuần), chỉ xem được qua nút preview mở phòng thi practice — mà preview lại ghi sổ tay (mục 6).

### Chấm điểm / phòng thi

20. **[chắc] Điểm không nhất quán**: hiển thị `toFixed(2)` (3.33) nhưng `lastResultDetail.score` làm tròn 1 thập phân (3.3), rồi Firestore ghi đè bằng **chuỗi** `score` (`exam-room.js:502,562`). Lịch sử/thống kê phải `Number()` vá víu. Sửa: một hàm tính điểm duy nhất, lưu number.
21. **[chắc] Đề 0 câu / dữ liệu hỏng không được chặn**: `moChonCheDoVaTronDe` đọc `examData.questions.length` không kiểm tra; total=0 cho điểm `NaN/10`. Sửa: validate khi mở đề và khi lưu.
22. **[chắc] Câu bỏ trống không vào sổ tay** (chủ đích, có comment) nhưng nút "Luyện lại N câu sai/chưa làm" lại gồm cả bỏ trống — hai nơi hiểu "câu sai" khác nhau; người học bỏ trống vì không biết sẽ không được hẹn ôn. Cân nhắc đưa bỏ trống vào sổ với nhãn riêng.
23. **[chắc] Render lại toàn bộ phòng thi mỗi lần flag/chọn ở practice** (`exam-room.js:257,304` → `renderRoomQuestions` + KaTeX toàn vùng) và palette dựng lại DOM mỗi lần chọn đáp án. Đề 100+ câu sẽ giật; nút vừa bấm bị hủy nên mất focus bàn phím/screen reader. Sửa: cập nhật tại chỗ card/palette, giữ focus.
24. **[chắc] Phím tắt A-D trả lời "câu hiện tại" theo biến nội bộ**, không theo vị trí cuộn/focus (`exam-room.js:651`); cuộn tay rồi bấm A là trả lời câu không nhìn thấy. `↑/↓` chiếm cuộn trang. Sửa: đồng bộ `currentQuestionIndex` bằng IntersectionObserver/focus, hoặc chỉ nhận phím khi card đang focus.

### Đồng hồ / chống gian lận

25. **[chắc] Đồng hồ trừ dần theo tick** (`exam-room.js:383-405`): tab nền bị throttle/ngủ máy → được thêm giờ; tick đầu hiển thị rồi mới trừ nên dư ~1 giây. Sửa: deadline `Date.now()+duration`, hiển thị theo hiệu số, hết giờ theo deadline.
26. **[chắc] Resume bài dở cấp lại đủ thời gian** dù `startedAt` đã lưu; nháp chỉ lưu khi chọn đáp án/flag, không lưu định kỳ/beforeunload. `durationSec` tính từ `startedAt` gốc nên gồm cả thời gian rời bài. Sửa: trừ thời gian đã trôi, hoặc ghi rõ là luyện tập khi resume.
27. **[chắc] Rời fullscreen/chuyển tab là nộp ngay, không ân hạn/xác nhận** (`exam-room.js:677-697`), kể cả thông báo hệ thống, cuộc gọi, bấm nhầm Esc; nút Thoát trong thi thật cũng nộp luôn không hỏi. Safari iOS không có fullscreen cho trang thường → không vào được thi thật (`btn-pre-start` chặn cứng). Chặn copy/chuột phải/F12 gây khó cho trợ năng mà không chặn được thiết bị thứ hai. Sửa: ân hạn vài giây + cảnh báo lần đầu, xác nhận khi thoát, fallback không-fullscreen có ghi nhận rời tab.

### Sổ tay câu sai / SRS

28. **[chắc] Nhãn nút nói một đằng, code làm một nẻo**: "Làm lại tất cả câu đang lọc" thực tế lấy tối đa 20 câu đến hạn (`wrong-notebook.js:363`); "Xóa tất cả đã học xong" xóa mọi câu đang lọc bất kể đã thuộc chưa. Sửa nhãn hoặc sửa code cho khớp.
29. **[chắc] Lọc bỏ phương án rỗng làm lệch đáp án đúng**: `wrong-notebook.js:86` `options.filter(Boolean)` nhưng giữ nguyên `correctIndex` — phương án A rỗng thì đáp án trỏ sai câu. Cũng không clamp `correctIndex` ngoài khoảng. Fingerprint gộp câu theo đề+phương án đã sort, bỏ qua đáp án đúng/ảnh; câu trùng fingerprint thì không cập nhật `correctIndex`/lời giải mới.
30. **[chắc] FSRS và lịch cố định chồng nhau**: `study-core.js` nạp `ts-fsrs` ngay khi import module (mọi người, kể cả màn đăng nhập) trái comment "tải lười"; chưa nạp xong thì dùng interval cố định và mất trạng thái FSRS của lượt đó. `dueAt` FSRS cho "Again" có thể trong cùng ngày → badge báo đến hạn ngay, trái thông điệp "sai hôm nay thì mai ôn". `reps` tự đếm riêng, không khớp trạng thái FSRS.
31. **[chắc] Đồng bộ mây làm câu đã xóa sống lại**: `progress-sync.js` merge sổ tay/SRS theo union, không tombstone; xóa ở máy này, máy kia còn bản cũ đẩy lên là quay lại. EXP lấy max nên EXP đã tiêu mua freeze cũng quay lại. `startProgressSync` không được await và sự kiện `progress-synced` không ai nghe → sổ tay đang mở không nạp lại bản mây. Sửa: tombstone/`deletedAt`, nghe sự kiện để render lại.

### Đăng nhập

32. **[chắc] Không khóa nút khi đang xử lý** → bấm đúp tạo tài khoản/gửi mail xác nhận hai lần; đăng nhập chưa xác nhận thì **gửi lại mail mỗi lần thử** (`main.js:614-618`) dễ chạm `auth/too-many-requests`, mà mã lỗi này (cùng `invalid-email`, `network-request-failed`, `popup-closed-by-user`, `account-exists-with-different-credential`) không có trong bảng dịch lỗi → hiện nguyên văn tiếng Anh của Firebase. Sửa: disable + spinner, map đủ mã lỗi, chỉ gửi lại khi bấm nút riêng.
33. **[chắc] Google chỉ có popup**, không fallback redirect cho trình duyệt chặn popup/in-app browser. `autocomplete` sai: ô mật khẩu luôn `current-password` kể cả đăng ký (phải `new-password`), ô email thiếu `autocomplete="email"`. `status-msg` không có `aria-live`; tab đăng nhập/đăng ký không có `role=tab`/`aria-selected`.
34. **[nghi] Race khi đổi tài khoản**: `onAuthStateChanged` await tải đề/kết quả/quiz rồi mới mở link trực tiếp; đăng xuất/đổi user giữa chừng có thể để handler cũ chạy tiếp và mở lại giao diện của user trước. Cần chạy thử để khẳng định.

### Bảo mật hiển thị

35. **[chắc] Stored XSS qua tên thư mục**: `main.js:1188` chèn `labelText` (tên thư mục lấy từ đề của mọi user) vào `innerHTML` không escape; `main.js:1508` chèn `err.message` thô. Modal (`ui.js:522`) chỉ sanitize *nếu* DOMPurify nạp được, hỏng CDN là fail-open với message chứa tiêu đề đề/thư mục chưa escape ở nhiều nơi gọi. Sửa: escape mọi nội suy, DOMPurify fail-closed (hiện text thuần khi thiếu).

---

## P2 — Xấu / chậm / khó dùng

36. **[chắc] Ảnh cảnh/hero nhúng base64 trong JS**: lobby scene desktop quiz 498 KB + azota 284 KB + nihongo 217 KB; `lobby.js` preload cả cảnh trước+sau nên vào sảnh là tải ~1 MB (mobile ~262 KB) và phải parse như JS (+33% so với file webp). Hero decor thêm quiz 330 KB/azota 159 KB, auth lại tải scene-quiz. Cùng một ảnh tồn tại ở nhiều bản. Sửa: file `.webp` thật + `loading`/preload chọn lọc, chỉ preload khi hover/idle, cache header dài.
37. **[chắc] Nihongo phình repo/deploy**: 9 bundle JS 770-869 KB (~7,3 MB) + 4 CSS, chỉ `index-C_6N7PKr.js`/`index-CX9sRQkz.css` được tham chiếu; SW precache cả `hero.js` lẫn `hero-m.js` bất kể thiết bị. `bg.png` 2,36 MB và `avatar.jpg` không nơi nào tham chiếu; `login-bgm.mp3` 7,13 MB ở `preload="metadata"`. Xóa bundle cũ, nén nhạc, bỏ file chết.
38. **[chắc] Tải thừa ngay từ đầu**: `main.js:294` `loadQuizBridge()` nạp toàn bộ Quiz (index+library+state+modes+import…) dù user chỉ ở màn đăng nhập/Azota; `index.html` nạp sẵn driver.js CSS/JS + Fuse + DOMPurify; `gemini-tutor.js` nạp mọi trang. CSS 7 file ~116 KB với 408 `!important` (theme-kawaii 207, decor 96, auth 51) chồng lớp khó bảo trì; font nạp trùng: Inter ở HTML, Be Vietnam Pro qua `@import` trong theme-kawaii, Playfair+Be Vietnam+M PLUS qua `@import` trong auth — `@import` nối tiếp chặn render. Sửa: lazy theo khu, gộp font một link có `display=swap`, giảm `!important` khi có dịp.
39. **[chắc] Vòng lặp nền không cần thiết**: `main.js:280` `setInterval` 500 ms quét DOM Quiz mãi mãi; `progress-sync.js:135` interval 15 s; ui.js MutationObserver dịch toàn trang khi EN. Sửa: sự kiện thay polling.
40. **[chắc] Trợ năng**: label không gắn `for/id` (12 label trong `index.html`); vùng thả file là `div` bấm chuột, không focus/Enter được; modal/overlay không `role=dialog`/`aria-modal`/focus-trap/Esc/trả focus; palette chỉ phân biệt trạng thái bằng màu, nút không `aria-label`; phương án chọn không có `aria-pressed`/radio; progressbar thiếu `aria-valuenow`; chữ 10-11 px và nút đóng 24 px, dấu ✕ xóa thư mục là `span` bấm chuột không dùng bàn phím được; đổi EN không đổi `lang` của trang. Điểm cộng sẵn có: badge ✓/✕ kèm chữ ở phòng thi/kết quả, `prefers-reduced-motion` được tôn trọng ở lobby/auth/style, nút giảm chuyển động trong cài đặt.
41. **[nghi] Tương phản chữ trắng mờ trên nền hồng/kính** (`text-white/75`, amber/sky nhạt) nhiều chỗ có thể dưới WCAG AA; decor.css đã vá một phần bằng chữ mực trên giấy kem. Cần đo bằng công cụ trên bản chạy thật.
42. **[chắc] File chết/gãy còn trong repo**: `index.js` gốc import `./state.js` không tồn tại (không ai nạp, nhưng gây nhầm); `theme-aot.css`, `today-dashboard.js` không được tham chiếu (`refreshTodayDashboards` là hàm rỗng, `handleTodayAction` không ai gọi); `main.js:1120` icon `avatar.png` không tồn tại (có onerror vá); `home-avatar` `src=""`. Dọn để tránh sửa nhầm file.
43. **[chắc] Truy vấn Firestore không phân trang + render không giới hạn**: danh sách đề/sổ tay/lịch sử render toàn bộ DOM; tìm kiếm sổ tay render + KaTeX lại mỗi phím gõ; fingerprint tính lại O(n²) khi thêm câu sai. Sửa: debounce, giới hạn/pagination, cache fingerprint.

## P3 — Nhỏ

44. **[chắc]** `firebase.js` export `query/orderBy/limit` không dùng; config Firebase để trong code là bình thường với web app, nhưng nên ghi rõ rules mới là hàng rào thật.
45. **[chắc]** Modal dùng chung một promise: mở modal thứ hai khi modal đầu chưa đóng sẽ ghi đè `onclick`, promise đầu không bao giờ resolve (vd cảnh báo 5 phút chồng modal nộp bài). Thêm hàng đợi modal.
46. **[chắc]** `showGlassModal` icon bắt đầu bằng `<` thì chèn HTML thô — chỉ an toàn khi mọi nơi gọi đều tự kiểm soát.
47. **[nghi]** `auth/login.js` MutationObserver theo dõi class auth mãi mãi và không gỡ; lobby cũng giữ observer tên user. Nhỏ, nhưng nên disconnect khi rời màn.

## Chưa kiểm chứng được bằng audit tĩnh

- Firestore rules thực tế, quyền đọc/ghi `exams/results/progress/sharedDecks`.
- Mức vỡ thật của từng file Word/PDF mẫu (cần bộ file test: Word in đậm đáp án, PDF 2 cột, PDF scan, Markdown có bảng/LaTeX).
- FOUC do Tailwind CDN, tương phản màu, hiệu năng trên máy yếu/mobile.
- Hành vi fullscreen/visibility trên iOS Safari và trình duyệt in-app.
