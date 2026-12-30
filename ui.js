export let currentLang = localStorage.getItem('dtgetsinh_lang_v1') === 'en' ? 'en' : 'vi';
let isLightTheme = localStorage.getItem('dtgetsinh_theme') !== 'dark';

export const I18N = {
  vi: {
    navExams: "Các đề đã soạn",
    navCreate: "Soạn đề mới",
    navHistory: "Lịch sử & Kết quả",
    refreshBtn: "Làm mới",
    dropTitle: "Kéo thả file Word (.docx), PDF (.pdf) hoặc Markdown (.md) vào đây",
    dropSub: "Hỗ trợ công thức LaTeX ($...$), tự nhận đáp án và dòng Giải thích / Lời giải",
    examTitleLabel: "Tên đề thi",
    durationLabel: "Thời gian (phút)",
    addQBtn: "Thêm câu hỏi thủ công",
    publishBtn: "Xuất bản & Lưu đề thi",
    historyHeading: "Bảng điểm & Lịch sử làm bài gần đây",
    logoutBtn: "Đăng xuất",
    step1Badge: "Bước 1 • Thiết lập phòng làm bài",
    chooseMode: "Chọn chế độ làm bài:",
    modeExamTitle: "🎯 Thi thật",
    modeExamDesc: "Tính giờ, chống gian lận, nộp bài chấm điểm",
    modePracticeTitle: "📖 Luyện tập",
    modePracticeDesc: "Không tính điểm, hiện đúng/sai & giải thích ngay",
    shuffleQTitle: "Trộn thứ tự câu hỏi",
    shuffleQDesc: "Đảo ngẫu nhiên vị trí các câu hỏi trước khi bắt đầu",
    shuffleATitle: "Đảo đáp án A / B / C / D",
    shuffleADesc: "Xáo trộn 4 lựa chọn và tự cập nhật đáp án đúng",
    cancelBtn: "Hủy",
    startNowBtn: "🚀 Bắt đầu ngay",
    heroSubtitle: "Luyện trắc nghiệm, nhớ lâu hơn mỗi ngày.",
    loginTab: "Đăng nhập",
    registerTab: "Tạo tài khoản",
    fullNameLabel: "Họ và tên",
    passwordLabel: "Mật khẩu",
    loginBtn: "Đăng nhập vào hệ thống",
    orText: "Hoặc",
    googleBtn: "Tiếp tục với Google"
  },
  en: {
    navExams: "Published Exams",
    navCreate: "Create Exam",
    navHistory: "History & Scores",
    refreshBtn: "Refresh",
    dropTitle: "Drag & drop Word (.docx), PDF (.pdf) or Markdown (.md) here",
    dropSub: "Supports LaTeX formulas ($...$), auto answer key & explanations",
    examTitleLabel: "Exam Title",
    durationLabel: "Duration (mins)",
    addQBtn: "Add Question Manually",
    publishBtn: "Publish & Save Exam",
    historyHeading: "Recent Exam Scores & Practice History",
    logoutBtn: "Sign Out",
    step1Badge: "Step 1 • Configure Session",
    chooseMode: "Select Mode:",
    modeExamTitle: "🎯 Exam Mode",
    modeExamDesc: "Timed, anti-cheat locked, graded upon submission",
    modePracticeTitle: "📖 Practice Mode",
    modePracticeDesc: "Ungraded, instant feedback & explanation",
    shuffleQTitle: "Shuffle Questions",
    shuffleQDesc: "Randomize question order before starting",
    shuffleATitle: "Shuffle Options A / B / C / D",
    shuffleADesc: "Randomize choices and auto-track correct answer",
    cancelBtn: "Cancel",
    startNowBtn: "🚀 Start Now",
    heroSubtitle: "Practice quizzes, remember longer every day.",
    loginTab: "Sign In",
    registerTab: "Create Account",
    fullNameLabel: "Full Name",
    passwordLabel: "Password",
    loginBtn: "Sign In to System",
    orText: "Or",
    googleBtn: "Continue with Google"
  }
};

// Từ điển dịch toàn trang VI -> EN (cho cả HTML tĩnh lẫn nội dung render động)
const VI_TO_EN_EXACT = {
  // Trang chủ & Thanh trên
  "Chào mừng đến với": "Welcome to",
  "✨ mời cậu chọn không gian học tập (˶ᵔ ᵕ ᵔ˶)": "✨ pick your study workspace (˶ᵔ ᵕ ᵔ˶)",
  "Thi & Soạn đề": "Exams & Authoring",
  "Không gian Azota": "Azota Workspace",
  "📝 Không gian Azota": "📝 Azota Workspace",
  "Quản lý các đề đã soạn theo thư mục môn học, tải file Word/PDF/Markdown tạo đề nhanh.": "Organize exams by subject folders and import Word/PDF/Markdown files in seconds.",
  "Vào không gian Azota": "Enter Azota Workspace",
  "Từ vựng & Phản xạ": "Vocabulary & Recall",
  "🧠 Từ vựng & Phản xạ": "🧠 Vocabulary & Recall",
  "Không gian Quiz": "Quiz Workspace",
  "Học thẻ Flashcard, luyện tập Learn, nghe viết Spell, ghép thẻ Match, ôn ngẫu nhiên Random và lọc danh sách Từ khó.": "Study Flashcards, Learn mode, Spell dictation, Match pairs, Random drills, and Hard Words.",
  "Vào không gian Quiz": "Enter Quiz Workspace",
  "💬 Chat với dev": "💬 Chat with dev",
  "Nhắn tin cho dev": "Message the developer",
  "Hồ sơ cá nhân & thành tích": "Profile & Achievements",
  "🏠 Trang chủ": "🏠 Home",
  "Đăng xuất": "Sign Out",
  "🚪 Đăng xuất tài khoản": "🚪 Sign Out",
  "Xin chào!": "Hello!",
  "Xin chào, ": "Hello, ",
  "Xin chào,": "Hello,",

  // Đăng nhập
  "Ngăn thư mục theo môn học": "Subject Folders",
  "Gom đề theo Sinh học, Hóa học, Giải phẫu... dễ kiểm soát": "Group exams by Biology, Chemistry, Anatomy, and more",
  "Giải thích đáp án & LaTeX": "Answer Explanations & LaTeX",
  "Hiển thị lời giải chi tiết, ảnh minh họa và audio từng câu": "Detailed solutions, diagrams, and per-question audio",
  "Họ và tên": "Full Name",
  "Mật khẩu": "Password",
  "Đăng nhập": "Sign In",
  "Tạo tài khoản": "Create Account",
  "Đăng nhập vào hệ thống": "Sign In to System",
  "Hoặc": "Or",
  "Tiếp tục với Google": "Continue with Google",
  "Ví dụ: Lê Nguyễn Đức Trọng": "e.g., Le Nguyen Duc Trong",
  "Tối thiểu 6 ký tự...": "At least 6 characters...",

  // Azota Dashboard
  "Các đề đã soạn": "Published Exams",
  "Soạn đề mới": "Create Exam",
  "Lịch sử & Kết quả": "History & Scores",
  "📂 Ngăn thư mục môn học:": "📂 Subject Folders:",
  "Làm mới": "Refresh",
  "🔍 Tìm kiếm tên đề thi trong ngăn hiện tại...": "🔍 Search exam titles in current folder...",
  "⏳ Đang tải danh sách đề thi...": "⏳ Loading exams...",
  "⏳ Đang tải lịch sử làm bài...": "⏳ Loading attempt history...",
  "Chưa có đề thi nào trong ngăn thư mục này.": "No exams in this folder yet.",
  "Không có đề thi nào trong ngăn thư mục này.": "No exams in this folder yet.",
  "Chưa có bài làm nào được ghi nhận.": "No exam attempts recorded yet.",
  "Chưa có lịch sử làm bài nào.": "No attempt history yet.",
  "Đang chỉnh sửa đề thi": "Editing Exam",
  "✕ Hủy sửa & Quay lại tạo mới": "✕ Cancel Edit & Return to Create",
  "📁 Thư mục / Môn học": "📁 Folder / Subject",
  "VD: Sinh học, Hóa học...": "e.g., Biology, Chemistry...",
  "Ví dụ: Đề ôn Sinh học tế bào - Chương 1...": "e.g., Cell Biology Review - Chapter 1...",
  "🔀 Mặc định:": "🔀 Defaults:",
  "Trộn câu hỏi": "Shuffle questions",
  "Đảo đáp án": "Shuffle options",
  "✉️ Email nhận thông báo đề mới / điểm (tùy chọn)...": "✉️ Notification email for new exams / scores (optional)...",
  "💡 Mẹo soạn đề chuẩn:": "💡 Formatting Tip:",
  "Mẹo soạn đề chuẩn:": "Formatting Tip:",
  "Bọc công thức Toán/Lý/Hóa trong dấu": "Wrap Math/Physics/Chemistry formulas in",
  "(ví dụ:": "(e.g.,",
  "). Trong file Word/MD có thể viết thêm dòng": "). In Word/MD files, add a line starting with",
  "Giải thích: ...": "Explanation: ...",
  "sau đáp án để tự động chèn lời giải chi tiết.": "after the answer key to attach detailed explanations automatically.",
  "↻ Cập nhật": "↻ Refresh",
  "Chuyển ngăn thư mục": "Move Folder",
  "Chọn có sẵn hoặc gõ tên thư mục mới:": "Pick an existing folder or type a new one:",
  "Ví dụ: Sinh học, Hóa học...": "e.g., Biology, Chemistry...",
  "Hủy": "Cancel",
  "Lưu thư mục": "Save Folder",
  "Thông báo": "Notice",
  "Hủy bỏ": "Cancel",
  "Đồng ý": "Confirm",
  "✉️ Gửi Email": "✉️ Send Email",
  "Sinh học": "Biology",
  "Hóa học": "Chemistry",
  "Giải phẫu": "Anatomy",
  "Sinh lý học": "Physiology",
  "Lý sinh": "Biophysics",
  "Tiếng Anh chuyên ngành": "Medical English",
  "Tất cả": "All",

  // Phòng thi & Luyện tập
  "🎯 Chế độ Thi thật": "🎯 Exam Mode",
  "📖 Chế độ Luyện tập": "📖 Practice Mode",
  "🔒 Chặn copy & chuột phải": "🔒 Copy & right-click blocked",
  "Rời tab / Thu nhỏ": "Tab switches",
  "Thời gian": "Time left",
  "Thoát": "Exit",
  "🧭 Điều hướng câu hỏi": "🧭 Question Navigator",
  "Đã chọn": "Answered",
  "Phân vân": "Flagged",
  "Chưa làm": "Unanswered",
  "Kết quả bài làm": "Session Result",
  "Kết quả bài thi chính thức": "Official Exam Result",
  "Hoàn thành phiên luyện tập": "Practice Session Completed",
  "Hoàn thành bài làm?": "Submit your answers?",
  "Nộp bài ngay": "Submit Now",
  "Làm tiếp": "Keep Working",
  "🔁 Luyện lại các câu làm sai": "🔁 Retry Missed Questions",
  "🔄 Làm lại toàn bộ đề": "🔄 Retake Full Exam",
  "✅ Nộp bài & Xem kết quả": "✅ Submit & View Results",
  "💡 Giải thích": "💡 Explanation",
  "Thí sinh khách": "Guest Student",
  "Thi thật": "Exam",
  "Luyện tập": "Practice",

  // Quiz Workspace
  "⚡ Chế độ luyện tập": "⚡ Practice Modes",
  "Từ khó": "Hard Words",
  "Sẵn sàng": "Ready",
  "Khung chế độ Quiz đã sẵn sàng — tách biệt hoàn toàn với Azota.": "Quiz workspace ready — completely separate from Azota.",
  "Từ của tuii": "My Vocabulary",
  "Tất cả từ": "All Words",
  "Từ gắn sao": "Starred Words",
  "Gắn sao": "Starred",
  "Chưa học": "Not Studied",
  "Đang nhớ": "Learning",
  "Đã thuộc": "Mastered",
  "Thoát flashcard": "Exit Flashcards",
  "Đánh dấu sao": "Star card",
  "Đổi giọng US / UK": "Switch US / UK voice",
  "🎉 Đã học hết các từ chưa học trong mục này!": "🎉 You've studied all unlearned words in this section!",
  "Chưa có từ nào ở mục này.": "No words in this section yet.",
  "🔍 Lọc nhanh từ hoặc nghĩa...": "🔍 Filter words or meanings...",
  "Tìm nhanh Unit...": "Quick search Unit...",
  "Chưa có Unit nào": "No Units yet",
  "Chưa chọn Unit nào (bấm để xổ)": "No Unit selected (click to expand)",
  "▲ Thu gọn": "▲ Collapse",
  "▼ Mở list": "▼ Expand list",
  "☐ Bỏ chọn list này": "☐ Deselect this list",
  "Dán link ảnh hoặc chọn file từ máy...": "Paste image URL or choose local file...",
  "Ghi chú / ví dụ...": "Notes / examples...",
  "Nhóm / Unit...": "Group / Unit...",
  "Nhập tên nhóm hoặc unit...": "Enter group or unit name...",
  "Phiên âm IPA (tùy chọn)...": "IPA transcription (optional)...",
  "Tạo link chia sẻ bộ thẻ đang chọn": "Create share link for selected deck",
  "Bộ thẻ từ vựng": "Vocabulary Deck",

  // Hồ sơ, Streak & Pet Sakura
  "Giữ lửa học tập": "Keep the Streak",
  "Mục tiêu mỗi ngày": "Daily Goal",
  "Nhà sưu tầm từ": "Word Collector",
  "Trí nhớ siêu phàm": "Super Memory",
  "Tích lũy tri thức": "Knowledge Builder",
  "Bạc": "Silver",
  "Vàng": "Gold",
  "Kim cương": "Diamond",
  "Chưa mở": "Locked",
  "Tối đa ✨": "Maxed ✨",
  "Nhập tên của bạn": "Enter your name",
  "💾 Lưu thông tin": "💾 Save Profile",
  "Đóng": "Close",
  "ngày": "days",
  "từ thuộc": "mastered",
  "từ vựng": "words",
  "Hoàn thành xuất sắc luôn! 💖": "Awesome job today! 💖",
  "Làm 1 đề hoặc ôn từ ngay để giữ chuỗi hôm nay nhé! 🔥": "Complete 1 exam or review words today to keep your streak! 🔥",
  "Bắt đầu học hôm nay để tạo chuỗi mới nào! ✨": "Start studying today to ignite a new streak! ✨",
  "Học 1 bài hôm nay để thắp lửa chuỗi nhé! ✨": "Finish 1 session today to light up your streak! ✨",
  "Cho pet ăn": "Feed Pet",
  "Bánh Dango": "Dango",
  "Trà Sữa Dâu": "Strawberry Milk Tea",
  "Bento Đặc Biệt": "Special Bento",
  "Mèo Hoa Đào": "Sakura Cat",
  "Mèo Con": "Kitten",
  "Mèo Anh Đào": "Blossom Cat",
  "Linh Miêu Sakura": "Sakura Lynx",
  "Thỏ Mochi": "Mochi Bunny",
  "Thỏ Nhỏ": "Baby Bunny",
  "Thỏ Dâu Tây": "Strawberry Bunny",
  "Thỏ Ngọc Cung Trăng": "Moon Jade Rabbit",
  "Tiểu Long": "Little Dragon",
  "Rồng Sơ Sinh": "Hatchling Dragon",
  "Rồng Con": "Young Dragon",
  "Thần Long Tri Thức": "Scholar Dragon",
  "Bấm để xoa đầu thú cưng": "Click to pet your companion",
  "Hôm nay cậu chưa xoa đầu bé đó nha~ 💕": "You haven't petted your companion today~ 💕",
  "Bụng bé đang kêu rột rột rồi nè... cho bé ăn nhé! 🥺": "Your pet's tummy is rumbling... feed them a treat! 🥺",
  "Bé pet đang vui hoặc bậc cao: +10% EXP khi học bài!": "Happy or evolved pet: +10% bonus EXP while studying!",

  // Cài đặt
  "Cài đặt": "Settings",
  "Cài đặt chung": "General Settings",
  "Nhạc nền sảnh": "Lobby BGM",
  "Bật / tắt nhạc nền nhẹ nhàng": "Toggle soft background music",
  "Giao diện & Màu nền": "Theme & Backdrop",
  "Chọn sắc độ nền yêu thích": "Pick your preferred backdrop",
  "Hồng": "Pink",
  "Sáng": "Bright",
  "Tối": "Dark",
  "Hoa anh đào rơi": "Falling Sakura",
  "Hiệu ứng cánh hoa bay nhẹ nhàng": "Gentle floating cherry petals",
  "🌐 Ngôn ngữ": "🌐 Language",
  "Chọn ngôn ngữ hiển thị": "Choose display language",
  "Âm lượng nhạc nền": "Background music volume",
  "Bật / Tắt nhạc nền sảnh": "Toggle lobby background music",
"01. Thư viện cổ kính": "01. The Old Library",
"02. Khu vườn tự nhiên": "02. The Natural Garden",
"03. Phòng gác mái": "03. The Attic Room",
"04. Phòng xương": "04. The Bone Room",
"Thư viện Azota": "Azota Library",
"Đồng hoa Quiz": "Quiz Flower Field",
"Phòng Xương": "Bone Room",
"Phòng gác mái Nihongo": "Nihongo Attic",
"KHÁM PHÁ NGAY": "EXPLORE NOW",
"KHÔNG GIAN HỌC TẬP": "LEARNING SPACES",
"Tìm hiểu thêm": "Learn more",
"Nguồn": "Sources",
"Giải phẫu 3D": "3D Anatomy",
"Azota · Thi & soạn đề": "Azota · Exams & authoring",
"Quiz · Từ vựng & phản xạ": "Quiz · Vocabulary & recall",
"Nihongo · Tiếng Nhật 0 → N1": "Nihongo · Japanese 0 → N1",
"Giải phẫu 3D · Xương theo vùng": "3D Anatomy · Bones by region",
"Không gian yên tĩnh, ngập tràn sách cổ và ánh nắng ấm. Soạn đề từ Word, PDF, Markdown rồi làm bài có lời giải chi tiết, câu sai tự vào sổ tay hẹn ôn.": "A quiet room of old books and warm sunlight. Create exams from Word, PDF or Markdown, study with detailed solutions, and let missed questions return in your review notebook.",
"Học giữa thiên nhiên xanh mát, chim hót và gió lành. Kho từ vựng chuyên ngành theo thẻ với Flashcard, Learn, Spell, Match, Random và Block Blast.": "Learn among green nature, birdsong and a gentle breeze, with specialist vocabulary cards in Flashcard, Learn, Spell, Match, Random and Block Blast.",
"Góc học ấm dưới mái nhà, nơi tiếng Nhật bắt đầu từ những chữ kana đầu tiên. Lộ trình từ số 0 tới N1 theo mạch Minna no Nihongo, có hội thoại, kanji, đọc hiểu và nghe chép.": "A warm attic corner where Japanese begins with your first kana. A 0-to-N1 path following Minna no Nihongo, with dialogue, kanji, reading and dictation.",
"Xoay mô hình xương thật theo từng vùng, bấm vào xương để xem tên Việt, Latin, mốc giải phẫu và ghi chú lâm sàng. Kiểm tra bấm đúng mốc, câu sai vào sổ tay hẹn ôn.": "Rotate real bone models by region, tap a bone for its Vietnamese and Latin names, landmarks and clinical notes, then test yourself on the landmarks.",
"Khu trước": "Previous space",
"Khu sau": "Next space",
"Khu vực": "Space",
"Chọn không gian": "Choose a space",
"Giới thiệu": "About",
"Giới thiệu dtgetSinh": "About dtgetSinh",
"Liên hệ": "Contact",
"Điều khoản": "Terms",
"Điều khoản sử dụng": "Terms of use",
"Bảo mật": "Privacy",
"Cỡ chữ": "Font size",
"Nhỏ": "Small",
"Vừa": "Normal",
"Lớn": "Large",
"Giảm chuyển động: Tắt": "Reduce motion: Off",
"Giảm chuyển động: Bật": "Reduce motion: On",
"Ảnh nền sảnh": "Lobby background",
"Đổi nền từng khu, lưu trên máy này": "Change each space background, saved on this device",
"Chọn ảnh từ máy": "Choose image from device",
"Khôi phục mặc định": "Restore default",
"Ảnh mặc định · Azota": "Default image · Azota",
"Ảnh của cậu ·": "Your image ·",
"Ảnh mặc định ·": "Default image ·",
"Đã đổi ảnh nền": "Background changed",
"Đã khôi phục ảnh mặc định ·": "Default background restored ·",
"Đang nén ảnh…": "Compressing image…",
"Ảnh sảnh chưa tải được.": "Lobby image failed to load.",
"Thử lại": "Retry",
"Đổi giao diện hồng/sáng/tối, nhạc nền, cỡ chữ và ngôn ngữ ở đây.": "Change theme, background music, font size and language here.",
"Hồ sơ & cài đặt học tập": "Profile & study settings",
"Thông tin": "Information",
"Thành tích": "Achievements",
"Thú cưng": "Pet",
"Xếp hạng": "Leaderboard",
"Trang chủ": "Home",
"Về sảnh dtgetSinh": "Back to dtgetSinh lobby",
"Về trang chủ": "Back home",
"← Sảnh": "← Lobby",
"← Sảnh dtgetSinh": "← dtgetSinh lobby",
"Đang mở dtgetSinh…": "Opening dtgetSinh…",
"chào mừng cậu": "welcome",
"Học ngay": "Study now",
"Bắt đầu học thôi": "Start studying",
"Tất cả đề": "All exams",
"Đề của tôi": "My exams",
"Đề luyện tập": "Practice exams",
"Đề xem trước": "Preview exam",
"Sắp xếp đề": "Sort exams",
"Mới nhất": "Newest",
"Tên A–Z": "Name A–Z",
"Tùy chọn đề": "Exam options",
"Xem danh sách đề": "View exams",
"Chưa phân loại": "Uncategorized",
"Chưa gắn chủ đề": "No topic yet",
"Soạn đề từ Word/PDF/Markdown, làm bài có lời giải, sổ tay câu sai ôn theo lịch SRS và học từ vựng chuyên ngành. Làm thử 8 câu không cần tài khoản.": "Create exams from Word/PDF/Markdown, study with solutions, review missed questions with SRS, and learn specialist vocabulary. Try 8 questions without an account.",
"▶ Làm thử 8 câu — không cần tài khoản": "▶ Try 8 questions — no account needed",
"Làm thử dtgetSinh (8 câu)": "Try dtgetSinh (8 questions)",
"Chưa có tài khoản vẫn làm thử được 8 câu mẫu để xem web hợp với cậu không.": "Try 8 sample questions without an account to see if dtgetSinh suits you.",
"Sổ tay câu sai": "Missed-question notebook",
"📕 Sổ tay câu sai": "📕 Missed-question notebook",
"📕 Sổ tay câu sai & Ôn lỗ hổng": "📕 Missed Questions & Gap Review",
"Sổ tay câu sai đang trống trơn!": "Your missed-question notebook is empty!",
"Chưa có câu sai nào được lưu — làm đề xong hệ thống sẽ tự gom câu sai vào đây!": "No missed questions saved yet — finish an exam and they will be collected here automatically.",
"⏰ Đến hạn ôn hôm nay": "⏰ Due for review today",
"Chưa có câu nào đến hạn ôn hôm nay": "No questions due for review today",
"Ôn 1 câu": "Review 1 question",
"Đang tải danh sách câu sai...": "Loading missed questions...",
"Lọc câu xem lại": "Filter review questions",
"Lọc theo trạng thái": "Filter by status",
"Mọi trạng thái": "All statuses",
"Mọi mức độ": "All levels",
"Độ khó": "Difficulty",
"Dễ": "Easy",
"Trung bình": "Medium",
"Khó": "Hard",
"Đã làm": "Attempted",
"Chưa làm": "Unanswered",
"Đúng": "Correct",
"Sai": "Wrong",
"ĐÚNG": "CORRECT",
"Đã thuộc & Xóa": "Mastered & Remove",
"✅ Đã thuộc & Xóa": "✅ Mastered & Remove",
"Đánh dấu đã thuộc và xóa khỏi sổ tay": "Mark mastered and remove from notebook",
"Làm lại riêng câu này": "Retry this question",
"Xóa sổ tay câu sai?": "Clear missed-question notebook?",
"Điểm yếu theo chủ đề": "Weak topics",
"📊 Điểm yếu theo chủ đề": "📊 Weak Topics",
"Câu tiếp": "Next question",
"Câu tiếp →": "Next question →",
"Tiếp theo →": "Next →",
"← Lùi": "← Back",
"Trả lời": "Answer",
"Đáp án:": "Answer:",
"Giải thích:": "Explanation:",
"💡 Giải thích:": "💡 Explanation:",
"Xem kết quả": "View result",
"Xem kết quả →": "View result →",
"Xem tổng kết": "View summary",
"✅ Hoàn thành & Tổng kết": "✅ Finish & Summary",
"✅ Nộp bài & Xem điểm": "✅ Submit & View Score",
"Hoàn thành bài làm?": "Submit your answers?",
"Tiến độ làm bài": "Progress",
"⏰ Sắp hết giờ": "⏰ Time is almost up",
"Bài thi đã kết thúc": "Exam ended",
"Bài đã nộp": "Submitted",
"Thoát": "Exit",
"Toàn màn hình": "Fullscreen",
"Thu phóng": "Zoom",
"Phóng to": "Zoom in",
"Thu nhỏ": "Zoom out",
"Đang chỉnh sửa đề thi": "Editing exam",
"Đang sửa đề": "Editing exam",
"Cập nhật & Lưu thay đổi": "Update & Save Changes",
"💾 Lưu thay đổi": "💾 Save Changes",
"Lưu": "Save",
"Hủy": "Cancel",
"Huỷ": "Cancel",
"Đóng": "Close",
"✕ Đóng": "✕ Close",
"Xóa đề": "Delete exam",
"Xác nhận xóa đề thi": "Confirm exam deletion",
"Thêm câu hỏi thủ công": "Add question manually",
"Xóa câu": "Delete question",
"Xóa câu hỏi này?": "Delete this question?",
"Thiếu tên đề thi": "Exam title missing",
"Đề thi trống — cần ít nhất 1 câu hỏi.": "Empty exam — add at least 1 question.",
"Đề chưa hợp lệ": "Invalid exam",
"Đề có điểm cần kiểm tra": "Exam needs review",
"Xuất bản thành công!": "Published successfully!",
"Đã cập nhật đề thi!": "Exam updated!",
"Đã xóa đề thi": "Exam deleted",
"Tên đề thi": "Exam title",
"Thời gian (phút)": "Duration (minutes)",
"Chương: Tên chương (tùy chọn, để báo cáo điểm yếu)": "Chapter: name (optional, for weak-topic reports)",
"Chủ đề: Tên chủ đề (tùy chọn)": "Topic: name (optional)",
"Câu 1: Nội dung câu hỏi?": "Question 1: Question text?",
"A. Phương án A": "A. Option A",
"B. Phương án B": "B. Option B",
"*C. Phương án đúng (đánh dấu * ở đầu)": "*C. Correct option (mark with * at the start)",
"D. Phương án D": "D. Option D",
"Giải thích: Vì sao đáp án đúng...": "Explanation: why the answer is correct...",
"Lịch sử đang trống": "History is empty",
"Xóa toàn bộ lịch sử?": "Clear all history?",
"Xóa lượt làm bài này?": "Delete this attempt?",
"Điểm cao nhất": "Best score",
"Bài làm": "Attempt",
"Kết quả bài làm": "Session result",
"Quên mật khẩu?": "Forgot password?",
"Hiện hoặc ẩn mật khẩu": "Show or hide password",
"Mật khẩu của cậu...": "Your password...",
"Tạo tài khoản & Gửi mail xác nhận": "Create account & send verification email",
"Chưa đăng nhập": "Not signed in",
"Đăng nhập": "Sign in",
"Đăng xuất": "Sign out",
"Từ của tuii": "My Words",
"← Quay lại Từ của tuii": "← Back to My Words",
"← Từ của tuii": "← My Words",
"Về Từ của tuii": "Back to My Words",
"Tất cả từ": "All words",
"Từ khó": "Hard words",
"Từ gắn sao": "Starred words",
"Chưa học": "Not studied",
"Đang nhớ": "Learning",
"Đã thuộc": "Mastered",
"✓ Đã thuộc": "✓ Mastered",
"Bộ thẻ": "Deck",
"Bộ thẻ từ vựng": "Vocabulary deck",
"Chia sẻ": "Share",
"Nhận / Sao lưu": "Import / Backup",
"📥 Nhận từ": "📥 Import Words",
"📥 Nhận từ & Sao lưu / Khôi phục": "📥 Import & Backup / Restore",
"Quản lý": "Manage",
"✏️ Sửa từ": "✏️ Edit Word",
"Sửa từ": "Edit word",
"Xóa hết": "Delete all",
"Xóa tất cả": "Delete all",
"Bỏ chọn": "Deselect",
"☐ Bỏ chọn tất cả": "☐ Deselect all",
"☑️ Chọn nhiều": "☑️ Select multiple",
"➕ Thêm từ mới": "➕ Add New Word",
"➕ Tạo từ mới": "➕ Create New Word",
"+ Lưu từ": "+ Save word",
"+ Thêm hàng loạt": "+ Bulk add",
"+ Tạo nhóm": "+ Create group",
"Tạo nhóm / unit mới": "Create new group / unit",
"Đổi tên": "Rename",
"✎ Đổi tên": "✎ Rename",
"Xoá nhóm": "Delete group",
"Xóa nhóm từ vựng?": "Delete vocabulary group?",
"Từ / thuật ngữ": "Word / term",
"Nghĩa / đáp án": "Meaning / answer",
"Nghĩa của từ": "Meaning",
"Nhóm / Unit...": "Group / Unit...",
"Ghi chú / ví dụ...": "Notes / examples...",
"Phiên âm IPA (tùy chọn)...": "IPA transcription (optional)...",
"Dán link ảnh hoặc chọn file từ máy...": "Paste image URL or choose a local file...",
"Ảnh thẻ": "Card image",
"Gỡ ảnh": "Remove image",
"💡 Gợi ý IPA": "💡 IPA Hint",
"Nhập nhanh nhiều dòng:": "Quick multi-line entry:",
"Từ | Nghĩa | IPA | Ghi chú": "Word | Meaning | IPA | Notes",
"📂 Nhập từ file / AI": "📂 Import from File / AI",
"📂 Nhập từ file Word / PDF / MD...": "📂 Import from Word / PDF / MD...",
"Danh sách dán thủ công": "Manual paste list",
"📥 Nạp toàn bộ từ": "📥 Load All Words",
"💾 Tải file sao lưu (.json)": "💾 Download Backup (.json)",
"📂 Chọn file khôi phục": "📂 Choose Restore File",
"♻️ Thay thế toàn bộ kho": "♻️ Replace Entire Library",
"➕ Gộp thêm vào kho hiện tại": "➕ Merge into Current Library",
"⚡ Chế độ luyện tập": "⚡ Practice Modes",
"Chọn cách học": "Choose how to study",
"Chọn nhanh nghĩa đúng": "Quick-pick the correct meaning",
"Flashcard hẹn ôn theo mức độ thuộc": "Flashcards scheduled by mastery",
"Learn, Spell, Match và Random luyện phản xạ": "Learn, Spell, Match and Random build recall",
"Block Blast vừa chơi vừa nhớ từ": "Block Blast: play and remember words",
"Chơi": "Play",
"Chơi game": "Play game",
"Chơi lại": "Play again",
"↻ Chơi lại": "↻ Play Again",
"↻ Ván mới": "↻ New Game",
"Tiếp tục chiến nào ✨": "Keep going ✨",
"TIẾP TỤC": "CONTINUE",
"KIỂM TRA": "CHECK",
"Kiểm tra": "Check",
"Gợi ý chữ cái": "Letter hint",
"Chuyển gõ bàn phím": "Switch to keyboard typing",
"Gõ từ đầy đủ...": "Type the full word...",
"Gõ thuật ngữ tiếng Anh...": "Type the English term...",
"Chính xác! Từ đúng là": "Correct! The word is",
"Chưa đúng rồi! Đáp án là": "Not quite! The answer is",
"✓ Chính xác!": "✓ Correct!",
"✓ Đúng rồi!": "✓ Correct!",
"✕ Chưa đúng": "✕ Not quite",
"✕ Chưa đúng.": "✕ Not quite.",
"Đã hiểu": "Got it",
"Xem lại": "Review",
"👀 Xem lại": "👀 Review",
"Phiên 10": "Session of 10",
"Phiên 20": "Session of 20",
"⚡ Phiên 10 từ": "⚡ 10-Word Session",
"⚡ Phiên 20 từ": "⚡ 20-Word Session",
"Số thẻ mỗi phiên": "Cards per session",
"Số từ mỗi cụm": "Words per chunk",
"Tùy chọn bộ từ trước khi chơi": "Choose a deck before playing",
"Chọn Unit (xổ danh sách)": "Choose a Unit (expand list)",
"Chọn từ": "Choose words",
"① Chọn Unit (xổ danh sách)": "① Choose a Unit (expand list)",
"② Chọn từ": "② Choose words",
"List từ ▾": "Word list ▾",
"Tìm nhanh Unit...": "Quick search Unit...",
"Tất cả ▾": "All ▾",
"✦ Tất cả Unit": "✦ All Units",
"▲ Thu gọn": "▲ Collapse",
"▼ Mở list": "▼ Expand list",
"MẶT TRƯỚC • THUẬT NGỮ": "FRONT • TERM",
"MẶT SAU • NGHĨA & GIẢI THÍCH": "BACK • MEANING & EXPLANATION",
"Thẻ sau →": "Next card →",
"← Thẻ trước": "← Previous card",
"Thoát flashcard": "Exit flashcards",
"Đánh dấu sao": "Star card",
"Phát âm (phím S)": "Pronounce (S key)",
"Phát âm thẻ hiện tại": "Pronounce current card",
"Đổi giọng US / UK": "Switch US / UK voice",
"Tốc độ": "Speed",
"Bấm vào thẻ hoặc phím Space để lật • ←/→ chuyển thẻ • 1/2/3 chấm mức • S phát âm": "Tap the card or press Space to flip • ←/→ change card • 1/2/3 rate • S pronounce",
"Spell • Hoàn thành!": "Spell • Complete!",
"Spell • Trống": "Spell • Empty",
"Match • Cần ít nhất 2 từ": "Match • Needs at least 2 words",
"Chơi game • Cần ít nhất 2 từ": "Game • Needs at least 2 words",
"Block Blast • Chưa có từ": "Block Blast • No words yet",
"Random trò chơi": "Random game",
"Đã ghép đúng toàn bộ": "All pairs matched",
"Ghép lại cụm này": "Replay this chunk",
"Chơi lại cụm này": "Replay this chunk",
"Cụm tiếp theo →": "Next chunk →",
"Xong cụm →": "Finish chunk →",
"↻ Làm lại cụm này": "↻ Redo This Chunk",
"Luyện lại lượt mới": "Practice a new round",
"Làm lại lượt mới": "Start a new round",
"Chưa có thẻ từ vựng nào.": "No vocabulary cards yet.",
"Chưa có từ khó nào được đánh dấu!": "No hard words marked yet!",
"Không tìm thấy từ nào khớp.": "No matching words found.",
"Hongg có từ nào khớp Unit hoặc bộ lọc hiện tại.": "No words match the current Unit or filter.",
"Đã lưu!": "Saved!",
"✅ Đã lưu!": "✅ Saved!",
"✓ Đã lưu từ!": "✓ Word saved!",
"✓ Đã thêm từ mới!": "✓ New word added!",
"✓ Đã copy link!": "✓ Link copied!",
"✓ Đã copy mã!": "✓ Code copied!",
"📋 Sao chép mã chia sẻ": "📋 Copy Share Code",
"Tạo link chia sẻ bộ thẻ đang chọn": "Create a share link for the selected deck",
"Tạo mã & link chia sẻ bộ thẻ đang chọn": "Create a share code & link for the selected deck",
"Hồ sơ cá nhân & thành tích": "Profile & achievements",
"👤 Thông tin": "👤 Information",
"🏅 Thành tích": "🏅 Achievements",
"🏆 Xếp hạng": "🏆 Leaderboard",
"🐾 Thú cưng": "🐾 Pet",
"Tên hiển thị": "Display name",
"Năm sinh": "Birth year",
"Nhập tên của bạn": "Enter your name",
"Nhập tên của cậu": "Enter your name",
"💾 Lưu thông tin": "💾 Save Profile",
"Hiện tên tôi": "Show my name",
"Bật/tắt hiển thị tên bạn trên bảng xếp hạng chung": "Toggle showing your name on the shared leaderboard",
"Giữ lửa học tập": "Keep the streak",
"Mục tiêu mỗi ngày": "Daily goal",
"🎯 Mục tiêu hôm nay:": "🎯 Today's goal:",
"🎁 Thưởng mục tiêu": "🎁 Goal reward",
"🎁 Nhận +15 EXP": "🎁 Claim +15 EXP",
"✓ Đã nhận +15 EXP": "✓ +15 EXP claimed",
"✨ EXP khả dụng:": "✨ Available EXP:",
"✨ Quỹ EXP học tập:": "✨ Study EXP pool:",
"Tổng EXP của bạn:": "Your total EXP:",
"Huy hiệu phân bậc": "Tier badges",
"Chưa mở": "Locked",
"Bạc": "Silver",
"Vàng": "Gold",
"Kim cương": "Diamond",
"Đồng": "Bronze",
"Cho pet ăn": "Feed pet",
"🍚 Độ no": "🍚 Fullness",
"💖 Vui vẻ": "💖 Happiness",
"Tên thú cưng...": "Pet name...",
"Nhận nuôi miễn phí": "Adopt for free",
"Chọn người bạn đồng hành": "Choose your companion",
"Chọn một quả trứng đồng hành cùng cậu trên dtgetSinh nhé! 🎀": "Choose an egg to accompany you on dtgetSinh! 🎀",
"Trứng Hồng": "Pink Egg",
"Trứng Bông": "Fluffy Egg",
"Trứng Lửa": "Fire Egg",
"Bấm để nhận": "Tap to claim",
"Bấm để xoa đầu thú cưng": "Tap to pet your companion",
"Mục lục xương theo vùng toàn thân": "Whole-body bone atlas by region",
"Giải phẫu 3D · dtgetSinh": "3D Anatomy · dtgetSinh",
"Học theo vùng, bấm vào cấu trúc để nhớ": "Study by region, tap a structure to remember it",
"Xương khớp và các hệ cơ quan đã mở theo vùng/hệ. Hệ chưa tách sạch ghi Đang dựng, không nút chết.": "Bones, joints and organ systems are open by region/system. Systems without clean models are marked In progress, with no dead buttons.",
"Tìm vùng, hệ, cấu trúc… (không dấu)": "Search regions, systems, structures…",
"Chọn vùng học": "Choose a region",
"Chọn vùng": "Choose a region",
"Tìm vùng…": "Search regions…",
"Mở 3D →": "Open 3D →",
"Bộ thẻ theo vùng": "Decks by region",
"Thẻ học giải phẫu": "Anatomy Flashcards",
"Chọn một vùng để học thẻ theo chủ đề, lật thẻ nhớ cấu trúc và ôn lại chỗ chưa thuộc.": "Pick a region to study cards by topic, flip to recall structures and review what you have not mastered.",
"Học bộ trộn mọi vùng": "Study a mixed deck",
"Khám phá giải phẫu theo vùng": "Explore anatomy by region",
"Khám phá mô hình theo vùng": "Explore models by region",
"Mô hình giải phẫu 3D": "3D Anatomy Models",
"Chọn một vùng, xoay mô hình và bấm vào từng cấu trúc để nhớ vị trí, mốc và liên hệ lâm sàng.": "Pick a region, rotate the model and tap each structure to remember its position, landmarks and clinical links.",
"Mở chi trên →": "Open upper limb →",
"Mở khu vực": "Open region",
"Học 3D trước": "Study 3D first",
"Bộ trộn mọi vùng": "Mixed deck",
"Thẻ đang soạn theo từng vùng, bộ trộn sẽ mở khi có đủ thẻ. Trước mắt cậu học mô hình 3D theo vùng ở tab bên cạnh nhé.": "Cards are being written region by region; the mixed deck opens once there are enough cards. For now, study the 3D models by region in the next tab.",
"Học 3D →": "Study 3D →",
"Không thấy vùng khớp.": "No matching region.",

"Mô hình 3D": "3D Models",
"Mở mô hình 3D →": "Open 3D model →",
"Flashcard Giải phẫu": "Anatomy Flashcards",
"Flashcard Giải phẫu · dtgetSinh": "Anatomy Flashcards · dtgetSinh",
"Thư mục bộ thẻ theo vùng": "Card decks by region",
"Thư mục flashcard": "Flashcard folders",
"Khung thư mục theo vùng đã sẵn sàng. Nội dung thẻ sắp mở, chưa có bộ thẻ nào để học.": "Region folders are ready. Card content is coming soon — no decks to study yet.",
"Tìm vùng, chủ đề… (không dấu)": "Search regions, topics…",
"Sắp mở": "Coming soon",
"Flashcard sắp mở — chưa có thẻ": "Flashcards coming soon — no cards yet",
"Học mô hình 3D trước →": "Study the 3D model first →",
"← Giải phẫu 3D": "← 3D Anatomy",
"Không thấy vùng/hệ khớp tìm kiếm.": "No region/system matches your search.",
"Không thấy vùng/chủ đề khớp tìm kiếm.": "No region/topic matches your search.",
"Chưa tải được mục lục.": "Could not load the catalog.",
"Chưa tải được thư mục.": "Could not load the folders.",
"Khu giải phẫu": "Anatomy area",
"Đang dựng": "In progress",
"Chi trên": "Upper limb", "Chi dưới": "Lower limb", "Đầu mặt cổ": "Head & neck",
"Cột sống & ngực": "Spine & thorax", "Chậu": "Pelvis", "Tim mạch": "Cardiovascular",
"Hô hấp": "Respiratory", "Tiêu hóa": "Digestive", "Tiết niệu": "Urinary",
"Thần kinh": "Nervous system", "Giác quan": "Senses", "Nội tiết": "Endocrine",
"Sinh dục": "Reproductive", "Cơ · Thần kinh ngoại biên · Mạch": "Muscles · Peripheral nerves · Vessels",
"Cây vùng và hệ": "Region & system tree",
"Vùng / hệ": "Region / system",
"Hệ cơ quan": "Organ systems",
"Lớp hệ": "System layers",
"Lớp hệ:": "System layers:",
"Xương": "Bone",
"Cơ quan": "Organs",
"Vỏ da": "Skin shell",
"Vỏ da · đang dựng": "Skin shell · in progress",
"Cơ · chưa mở": "Muscle · not open yet",
"Động mạch · chưa mở": "Arteries · not open yet",
"Tĩnh mạch · chưa mở": "Veins · not open yet",
"Thần kinh · chưa mở": "Nerves · not open yet",
"Bạch huyết · chưa mở": "Lymphatics · not open yet",
"Mô liên kết · chưa mở": "Connective tissue · not open yet",
"Đang dựng — chưa mở": "In progress — not open yet",
"· đang dựng": "· in progress",
"Tìm cấu trúc": "Search structures",
"Tìm xương": "Search bones",
"Ví dụ: cánh tay, humerus, mỏm quạ": "e.g. arm, humerus, coracoid process",
"Thông tin xương": "Bone information",
"Chưa chọn xương": "No bone selected",
"Bấm vào một xương trên mô hình hoặc chọn trong danh sách.": "Tap a bone on the model or choose one from the list.",
"Mốc giải phẫu": "Anatomical landmarks",
"Lâm sàng:": "Clinical note:",
"Chưa soạn mốc cho cấu trúc này.": "No landmarks written for this structure yet.",
"· cần kiểm tra với giáo trình": "· check against the textbook",
"Góc nhìn": "View",
"Góc nhìn và công cụ": "Views & tools",
"Ẩn/hiện": "Show/hide",
"Ẩn": "Hide",
"Hiện": "Show",
"Nhãn": "Labels",
"Tách lớp": "Isolate",
"Đặt lại": "Reset",
"Kiểm tra · chưa mở": "Quiz · not open yet",
"Kiểm tra bấm đúng mốc, sai thì hẹn ôn": "Landmark quiz; misses are scheduled for review",
"Phần đang tô sáng là cấu trúc nào?": "Which structure is highlighted?",
"Bấm đúng xương đó trên mô hình hoặc trong danh sách.": "Tap that bone on the model or in the list.",
"Đang tải mô hình…": "Loading model…",
"Đang tải…": "Loading…",
"Chưa tải được dữ liệu giải phẫu. Kiểm tra mạng rồi thử lại.": "Could not load anatomy data. Check your connection and try again.",
"Không thấy vùng này. Chọn vùng trong cây bên trái hoặc về mục lục.": "Region not found. Choose one from the tree or return to the atlas.",
"Không thấy xương nào khớp.": "No matching bone found.",
"← Thư viện": "← Atlas",
"Xương cổ tay (8)": "Carpals (8)",
"Xương bàn (5)": "Metacarpals (5)",
"Xương đốt ngón (14)": "Phalanges (14)",
"27 xương bàn tay — bấm để tô sáng từng xương": "27 hand bones — tap to highlight each one",
"Lộ trình": "Roadmap",
"Lộ trình 0 → N1": "Roadmap 0 → N1",
"Lộ trình 0→N1": "Roadmap 0→N1",
"Sảnh làng": "Village hall",
"Học kana": "Learn kana",
"Bảng kana": "Kana chart",
"Các hàng kana": "Kana rows",
"Học kanji": "Learn kanji",
"Kanji theo cấp": "Kanji by level",
"Từ vựng": "Vocabulary",
"Ngữ pháp": "Grammar",
"Mẫu câu": "Sentence patterns",
"Hội thoại": "Dialogue",
"Luyện mẫu câu": "Pattern practice",
"Luyện nghe": "Listening practice",
"Luyện nghe & nói theo": "Listening & shadowing",
"Nghe & nói": "Listen & speak",
"Nghe chép chính tả": "Dictation",
"Nghe chọn đáp án": "Listen & choose",
"Nói theo": "Shadow",
"Shadowing — nói theo mẫu": "Shadowing — repeat the model",
"Từ điển": "Dictionary",
"Từ điển offline": "Offline dictionary",
"Tìm trong từ điển": "Search the dictionary",
"Thẻ ôn SRS": "SRS review cards",
"Sổ tay": "Notebook",
"Thống kê học": "Study statistics",
"Kiểm tra xếp lớp": "Placement test",
"Boss bài": "Lesson boss",
"Kết quả đấu boss": "Boss result",
"Kết quả": "Result",
"Chuỗi": "Streak",
"Ngày học liên tục": "Study streak",
"Mục tiêu ngày:": "Daily goal:",
"Cấp JLPT": "JLPT level",
"Học tiếp:": "Continue:",
"Bắt đầu từ đây nếu cậu mới học.": "Start here if you are new.",
"Chương mở đầu あいうえお →": "Opening chapter あいうえお →",
"Hoàn thành chương mở đầu": "Complete the opening chapter",
"Các bước chương mở đầu": "Opening chapter steps",
"Gặp mèo gác mái": "Meet the attic cat",
"Mèo gác mái": "Attic cat",
"Mèo gác mái dẫn đường": "The attic cat guides you",
"Hội thoại với mèo gác mái": "Dialogue with the attic cat",
"Học năm chữ hiragana": "Learn five hiragana",
"Năm âm": "Five sounds",
"Chọn chữ": "Choose a character",
"Chữ tiếp theo →": "Next character →",
"Chữ tiếp →": "Next character →",
"Câu tiếp theo →": "Next question →",
"Hoàn thành →": "Complete →",
"Sang mẫu câu →": "To sentence patterns →",
"Tới cổng đá →": "To the stone gate →",
"Cổng đá": "Stone gate",
"Cổng đá đã mở.": "The stone gate is open.",
"Chưa qua được cổng.": "You have not passed the gate yet.",
"Tượng đá Moku": "Moku the stone statue",
"Boss tượng đá Moku": "Boss: Moku the stone statue",
"Chọn câu trả lời": "Choose an answer",
"Các lựa chọn": "Choices",
"Câu cần xem lại (": "Questions to review (",
"Gợi ý": "Hint",
"Nghe lại": "Listen again",
"Bắt đầu ghi âm": "Start recording",
"Bỏ qua ghi âm": "Skip recording",
"Ghi âm giọng cậu": "Record your voice",
"Bản ghi của cậu": "Your recording",
"Bản ghi âm của cậu": "Your recording",
"3. Nghe lại, so với bản ghi": "3. Listen again and compare with your recording",
"Chưa phát được giọng — kiểm tra mạng rồi bấm lại giúp tớ": "Voice could not play — check your connection and tap again",
"Thêm vào SRS": "Add to SRS",
"Tìm: 学生 / がくせい / gakusei / hoc sinh…": "Search: 学生 / がくせい / gakusei / student…",
"Chọn file sao lưu JSON": "Choose a JSON backup file",
"Chinh phục N5": "Conquer N5",
"Thị trấn N5": "N5 Town",
"Phố cảng N4": "N4 Port Town",
"Rừng sâu N3": "N3 Deep Forest",
"Thành đá N2": "N2 Stone City",
"Minna bài 1–25: chào hỏi, đời sống, thể て/ない/た.": "Minna lessons 1–25: greetings, daily life, て/ない/た forms.",
"Minna bài 26–50: khả năng, bị động, kính ngữ.": "Minna lessons 26–50: potential, passive and honorifics.",
"Ngữ pháp trung cấp: suy đoán, nguyên nhân, nhượng bộ.": "Intermediate grammar: conjecture, cause and concession.",
"Ngữ pháp học thuật, thành ngữ, sắc thái tinh vi.": "Academic grammar, idioms and fine nuance.",
"Kana, từ vựng và ngữ pháp theo mạch Minna": "Kana, vocabulary and grammar following Minna",
"Kanji, đọc hiểu, nghe chép và shadowing": "Kanji, reading, dictation and shadowing",
"Flashcard hẹn ôn và boss cuối bài": "Scheduled flashcards and an end-of-lesson boss",
"Chưa đúng.": "Not quite.",
"Sai trật tự": "Wrong order",
"Dễ ợt": "Easy",
"Tốt": "Good",
"Chuỗi 7 ngày": "7-day streak",
"Học 7 ngày liên tục": "Study 7 days in a row",
"Qua 10 hàng kana": "Clear 10 kana rows",
"Qua toàn bộ 25 bài N5": "Clear all 25 N5 lessons",
"Thắng 1 boss cấp": "Beat 1 level boss",
"Trăm câu đúng": "100 correct answers",
"Trả lời đúng 100 câu": "Answer 100 questions correctly",
"Thu thập gia kana": "Collect kana families",
"Thông báo": "Notice",
"Đồng ý": "Confirm",
"Hủy bỏ": "Cancel",
"Lỗi:": "Error:",
"❌ Lỗi:": "❌ Error:",
"⏳ Đang lưu…": "⏳ Saving…",
"⏳ Đang tạo...": "⏳ Creating...",
"⏳ đang xử lý...": "⏳ Processing...",
"⏳ đang chuyển...": "⏳ Switching...",
"✅ Đã lưu trên máy này (chưa đồng bộ được lên cloud).": "✅ Saved on this device (cloud sync unavailable).",
"Đã sao chép link làm bài!": "Exam link copied!",
"Copy link gửi cho người khác cùng làm": "Copy the link to share this exam",

// Sót EN 29/12: tiêu đề sảnh tách bởi <br> nên từng mảnh là text node riêng
"Thư viện": "Library",
"Đồng hoa": "Flower Field",
"Gác mái": "Attic",
"Phòng": "Room",
"Xương": "Bone",
"Khu vực": "Study",
"học tập": "Spaces",
"Thư viện cổ kính": "The Old Library",
"Khu vườn tự nhiên": "The Natural Garden",
"Phòng gác mái": "The Attic Room",
"Phòng xương": "The Bone Room",
"KHÔNG GIAN 01 / 04": "SPACE 01 / 04",
"KHÔNG GIAN 02 / 04": "SPACE 02 / 04",
"KHÔNG GIAN 03 / 04": "SPACE 03 / 04",
"KHÔNG GIAN 04 / 04": "SPACE 04 / 04",
"toshokan · thư viện": "toshokan · library",
"niwa · khu vườn": "niwa · garden",
"yaneura-beya · phòng gác mái": "yaneura-beya · attic room",
"kaibou · giải phẫu": "kaibou · anatomy",
"Soạn đề từ Word, PDF, Markdown và file text": "Create exams from Word, PDF, Markdown and text files",
"Làm bài luyện tập hoặc thi thật có chấm điểm": "Practice or take graded timed exams",
"Câu sai vào sổ tay và được hẹn ôn đúng lúc": "Missed questions go to your notebook and return for review",
"Bấm xương xem mốc và ghi chú lâm sàng": "Tap a bone for landmarks and clinical notes",
"Chat với dev": "Chat with dev",
"Mở trợ lý AI": "Open AI assistant",
"Hỏi trợ lý AI": "Ask the AI assistant",
"Trợ lý AI": "AI assistant",
"Sảnh chọn không gian học": "Study space lobby",
"Không gian học": "Study spaces",
"Hồ sơ cá nhân & thành tích": "Profile & achievements",
"dtgetSinh ✿ đồ kì đố ki": "dtgetSinh ✿ study companion",

// Azota: hero, tìm/sắp xếp/lọc, thẻ đề
"図書館 · Không gian Azota": "図書館 · Azota Workspace",
"Học tiếp đi,": "Keep studying,",
"tớ ở đây.": "I am right here.",
"Soạn đề, làm bài có lời giải, câu sai tự vào sổ tay và được hẹn ôn đúng lúc sắp quên.": "Create exams, study with solutions, and let missed questions return to your notebook just before you forget them.",
"Làm mới danh sách": "Refresh list",
"🔍 Tìm theo tên đề hoặc môn học...": "🔍 Search by exam title or subject...",
"Tìm theo tên đề hoặc môn học...": "Search by exam title or subject...",
"Xóa từ khóa tìm kiếm": "Clear search",
"Sắp xếp đề": "Sort exams",
"Lọc theo trạng thái": "Filter by status",
"Chưa làm trước": "Unattempted first",
"Điểm cao nhất": "Highest score",
"Vào làm bài": "Start exam",
"🚀 Vào làm bài": "🚀 Start exam",
"Chuyển ngăn": "Move folder",
"📂 Chuyển ngăn": "📂 Move folder",
"Sửa đề": "Edit exam",
"✏️ Sửa đề": "✏️ Edit exam",
"🗑️ Xóa đề": "🗑️ Delete exam",
"✕ Xóa từ khóa": "✕ Clear search",
"Xóa thư mục?": "Delete folder?",
"Xóa luôn": "Delete",
"Giữ lại": "Keep",
"Lỗi xóa thư mục": "Could not delete folder",
"Không thể giữ thư mục": "Could not keep folder",
"Chuyển ngăn thư mục": "Move to folder",
"🔍 Tìm nội dung câu sai, đáp án hoặc giải thích...": "🔍 Search missed questions, answers or explanations...",
"Đang tải danh sách câu sai...": "Loading missed questions...",
"⏳ Đang tải danh sách đề thi...": "⏳ Loading exams...",

// Quiz: hero, thư viện từ, chọn học phần/unit, thẻ
"庭 · Không gian Quiz": "庭 · Quiz Workspace",
"Từ vựng chuyên ngành,": "Specialist vocabulary,",
"nhớ lâu từng thẻ.": "remembered card by card.",
"Flashcard, Learn, Spell, Match, Random và Block Blast. Từ khó tự được hẹn ôn lại đúng lúc sắp quên.": "Flashcard, Learn, Spell, Match, Random and Block Blast. Hard words return for review just before you forget them.",
"🧠 Từ vựng & Phản xạ": "🧠 Vocabulary & Recall",
"Từ vựng & Phản xạ": "Vocabulary & Recall",
"⚡ Chế độ luyện tập": "⚡ Practice Modes",
"Chế độ luyện tập": "Practice Modes",
"List từ (": "Word list (",
") ▾": ") ▾",
"🔍 Tìm từ, nghĩa, IPA hoặc ghi chú...": "🔍 Search words, meanings, IPA or notes...",
"🔍 Tìm unit...": "🔍 Search units...",
"Tìm unit...": "Search units...",
"+ Tạo nhóm": "+ Create group",
"Tạo nhóm": "Create group",
"🛠️ Công cụ": "🛠️ Tools",
"Công cụ": "Tools",
"✓ Xong quản lý": "✓ Done managing",
"✓ Xong": "✓ Done",
"Nhập từ file / AI": "Import from File / AI",
"✕ Thoát chọn": "✕ Exit selection",
"Thoát chọn": "Exit selection",
"Huỷ": "Cancel",
"Sửa từ này": "Edit this word",
"Gắn sao": "Star",
"Lên": "Move up",
"Xuống": "Move down",
"Xoá nhóm": "Delete group",
"Không có unit nào khớp.": "No matching units.",
"Hongg tìm thấy Unit khớp.": "No matching Units found.",
"Đang bật": "Enabled",
"Chọn học phần": "Choose a unit",
"Chọn học phần (xổ danh sách)": "Choose a unit (expand list)",
"① Chọn học phần (xổ danh sách)": "① Choose a unit (expand list)",
"② Chọn từ": "② Choose words",
"Chưa chọn học phần nào (bấm để xổ)": "No unit selected (click to expand)",
"Chưa có học phần nào": "No units yet",
"Tìm nhanh học phần...": "Quick search units...",
"hongg có từ nào ở đây. Bấm \"🛠️ Công cụ\" → \"📂 Nhập từ file / AI\" hoặc \"Quản lý\" để thêm mới nhenn. ✦ ݁˖.": "No words here yet. Tap \"🛠️ Tools\" → \"📂 Import from File / AI\" or \"Manage\" to add some. ✦ ݁˖.",
"Hãy bấm gắn sao ⭐ ở danh sách từ vựng hoặc luyện tập để hệ thống lọc từ chưa thuộc nhé.": "Star words ⭐ in the vocabulary list or during practice so the system can filter words you have not mastered yet.",
"Được thêm thủ công": "Added manually",
"VD: HỆ XƯƠNG hoặc UNIT 20 DIABETES": "e.g. SKELETAL SYSTEM or UNIT 20 DIABETES"
};

// Mẫu regex dịch các chuỗi có số/biến động khi ở chế độ EN
const VI_TO_EN_PATTERNS = [
  [/^(\d+)\s*ngày streak$/i, "$1-day streak"],
  [/^(\d+)\s*bộ con · sắp mở$/i, "$1 sub-decks · coming soon"],
  [/^(\d+)\s*chủ đề$/i, "$1 topics"],
  [/^(\d+)\/(\d+)\s*đã làm$/i, "$1/$2 answered"],
  [/^(\d+)\s*lần$/i, "$1 times"],
  [/^(\d+)\s*phút\s*•\s*(\d+)\s*câu hỏi$/i, "$1 mins • $2 questions"],
  [/^([\d.]+)\s*\/\s*10\s*điểm$/i, "$1 / 10 pts"],
  [/^Đúng\s*(\d+)\/(\d+)\s*câu$/i, "$1/$2 correct"],
  [/^Tất cả Unit \((\d+)\)$/i, "All Units ($1)"],
  [/^Từ gắn sao \((\d+)\)$/i, "Starred Words ($1)"],
  [/^⭐ Từ khó \((\d+) từ\)$/i, "⭐ Hard Words ($1)"],
  [/^Đã chọn:\s*(\d+)\s*\/\s*(\d+)\s*từ$/i, "Selected: $1 / $2 words"],
  [/^▶ Bắt đầu với (\d+) từ đã chọn$/i, "▶ Start with $1 selected words"],
  [/^☑ Chọn list này \((\d+)\)$/i, "☑ Select this list ($1)"],
  [/^Cuộn xuống để xem thêm \((\d+)\/(\d+)\)$/i, "Scroll down to load more ($1/$2)"],
  [/^Bạn (\d+) tuổi\.$/i, "You are $1 years old."],
  [/^Level (\d+) • (\d+) EXP • 🔥 (\d+) ngày$/i, "Level $1 • $2 EXP • 🔥 $3 days"],
  [/^Hạng (.+)$/i, "Tier $1"],
  [/^Mốc (.+)$/i, "Next: $1"],
  [/^(\d+) lượt\/ngày$/i, "$1 sessions/day"],
  [/^Còn (\d+) EXP lên (.+)$/i, "$1 EXP left to reach $2"],

  [/^Khu trước:\s*Giải phẫu 3D$/i, "Previous space: 3D Anatomy"],
  [/^Khu sau:\s*Giải phẫu 3D$/i, "Next space: 3D Anatomy"],
  [/^Khu trước:\s*(.+)$/i, "Previous space: $1"],
  [/^Khu sau:\s*(.+)$/i, "Next space: $1"],
  [/^Ảnh mặc định · Giải phẫu$/i, "Default image · Anatomy"],
  [/^Ảnh của cậu · Giải phẫu$/i, "Your image · Anatomy"],
  [/^Ảnh mặc định · (.+)$/i, "Default image · $1"],
  [/^Ảnh của cậu · (.+)$/i, "Your image · $1"],
  [/^Đã khôi phục ảnh mặc định · (.+)$/i, "Default background restored · $1"],
  [/^Câu (\d+)(?:\/(\d+))?$/i, "Question $1"],
  [/^Câu (\d+)\/(\d+)$/i, "Question $1/$2"],
  [/^(\d+)\s*câu hỏi$/i, "$1 questions"],
  [/^(\d+)\s*câu$/i, "$1 questions"],
  [/^(\d+)\s*từ$/i, "$1 words"],
  [/^(\d+)\s*thẻ$/i, "$1 cards"],
  [/^(\d+)\s*đề$/i, "$1 exams"],
  [/^(\d+)\s*phút$/i, "$1 minutes"],
  [/^(\d+)\s*giây$/i, "$1 seconds"],
  [/^Đúng (\d+)\/(\d+) câu$/i, "$1/$2 correct"],
  [/^Sai (\d+) lần$/i, "Wrong $1 times"],
  [/^Còn (\d+) câu$/i, "$1 questions left"],
  [/^Bài (\d+)$/i, "Lesson $1"],
  [/^Cấp (\d+)$/i, "Level $1"],
  [/^Chuỗi (\d+) ngày$/i, "$1-day streak"],
  [/^Mục tiêu ngày:\s*(\d+)\/(\d+)$/i, "Daily goal: $1/$2"],
  [/^Từ của tuii • Tất cả$/i, "My Words • All"],
  [/^Từ gắn sao \((\d+)\)$/i, "Starred words ($1)"],
  [/^Đã thuộc (\d+)\/(\d+) từ \((\d+)%\) • ⭐ (\d+) gắn sao$/i, "Mastered $1/$2 words ($3%) • ⭐ $4 starred"],
  [/^🔥 (\d+) ngày$/i, "🔥 $1-day streak"],
  [/^Đang hiện (\d+)\/(\d+) từ cho nhẹ máy — gõ tìm kiếm để lọc tiếp nha\.$/i, "Showing $1/$2 words to keep things light — search to filter further."],
  [/^☑ Chọn tất cả \((\d+)\)$/i, "☑ Select all ($1)"],
  [/^🗑️ Xoá \((\d+)\)$/i, "🗑️ Delete ($1)"],
  [/^Đang bật (\d+)\/(\d+)$/i, "Enabled $1/$2"],
  [/^Tất cả học phần \((\d+)\)$/i, "All Units ($1)"],
  [/^(.+) \+ (\d+) Unit khác$/i, "$1 + $2 more Units"],
  [/^(.+) \+ (\d+) học phần khác$/i, "$1 + $2 more units"],
  [/^Chế độ (.+) cần ít nhất (\d+) từ, hãy chọn thêm Unit nha cậu!$/i, "$1 mode needs at least $2 words — choose more Units!"],
  [/^Không tìm thấy đề nào khớp “(.+)”\.$/i, "No exams match “$1”."],
  [/^Xóa thư mục (.+)$/i, "Delete folder $1"],
];

function translateTextViToEn(raw) {
  if (!raw || typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;

  if (Object.prototype.hasOwnProperty.call(VI_TO_EN_EXACT, trimmed)) {
    const leading = raw.match(/^\s*/)?.[0] || '';
    const trailing = raw.match(/\s*$/)?.[0] || '';
    return leading + VI_TO_EN_EXACT[trimmed] + trailing;
  }

  for (const [re, rep] of VI_TO_EN_PATTERNS) {
    if (re.test(trimmed)) {
      const leading = raw.match(/^\s*/)?.[0] || '';
      const trailing = raw.match(/\s*$/)?.[0] || '';
      return leading + trimmed.replace(re, rep) + trailing;
    }
  }

  // Chuỗi render động hay ghép emoji/ký hiệu ở đầu (📂 Tất cả đề, 🚀 Vào làm bài):
  // tách tiền tố, dịch phần chữ theo từ điển/pattern rồi gắn lại.
  const prefixMatch = trimmed.match(/^([^\p{L}\p{N}]+?)(\p{L}.*)$/u);
  if (prefixMatch) {
    const [, prefix, rest] = prefixMatch;
    const translatedRest = translateTextViToEn(rest);
    if (translatedRest !== rest) {
      const leading = raw.match(/^\s*/)?.[0] || '';
      const trailing = raw.match(/\s*$/)?.[0] || '';
      return leading + prefix + translatedRest + trailing;
    }
  }
  return raw;
}

const origTextMap = new WeakMap();
const origAttrMap = new WeakMap();
let domObserver = null;
let isApplyingDomLang = false;


// Tiêu đề sảnh "Phòng<br>Xương" là 2 text node riêng: dịch từng từ sẽ ra
// "Room Bone" sai thứ tự. Xử lý cả cụm theo ngôn ngữ.
function fixLobbyBoneTitle(el, lang) {
  if (!el || !el.classList || !el.classList.contains('lobby-title')) return false;
  const txt = Array.from(el.childNodes).map((n) => n.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
  if (!['Phòng Xương', 'Room Bone', 'Bone Room'].includes(txt)) return false;
  const html = lang === 'en' ? 'Bone<br>Room' : 'Phòng<br>Xương';
  if (el.innerHTML !== html) el.innerHTML = html;
  return true;
}

function processNodeTree(rootNode, lang) {
  if (!rootNode) return;

  // Bỏ qua bên trong KaTeX hoặc thẻ input/textarea/script/style
  const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);

  if (rootNode.nodeType === Node.TEXT_NODE) {
    const parent = rootNode.parentElement;
    if (!parent || skipTags.has(parent.tagName) || parent.closest('.katex') || parent.hasAttribute('data-no-i18n')) {
      return;
    }
    if (fixLobbyBoneTitle(parent, lang)) return;
    if (!origTextMap.has(rootNode)) {
      origTextMap.set(rootNode, rootNode.nodeValue);
    }
    const baseVi = origTextMap.get(rootNode);
    const target = lang === 'en' ? translateTextViToEn(baseVi) : baseVi;
    if (rootNode.nodeValue !== target) {
      rootNode.nodeValue = target;
    }
    return;
  }

  if (rootNode.nodeType !== Node.ELEMENT_NODE) return;
  if ((skipTags.has(rootNode.tagName) && rootNode.tagName !== 'INPUT') || rootNode.classList.contains('katex') || rootNode.hasAttribute('data-no-i18n')) {
    return;
  }

  if (fixLobbyBoneTitle(rootNode, lang)) return;

  // Dịch các thuộc tính placeholder, title, aria-label, alt
  for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
    if (rootNode.hasAttribute(attr)) {
      let saved = origAttrMap.get(rootNode);
      if (!saved) {
        saved = {};
        origAttrMap.set(rootNode, saved);
      }
      if (!(attr in saved)) {
        saved[attr] = rootNode.getAttribute(attr);
      }
      // App tự đổi title/aria-label động (vd mũi tên sảnh): giá trị hiện tại
      // không còn là bản gốc VI hay bản EN của nó thì lấy làm gốc mới,
      // tránh observer kéo ngược về nhãn khu cũ.
      const currentVal = rootNode.getAttribute(attr);
      if (currentVal !== saved[attr] && currentVal !== translateTextViToEn(saved[attr])) {
        saved[attr] = currentVal;
      }
      const baseVal = saved[attr];
      const nextVal = lang === 'en' ? translateTextViToEn(baseVal) : baseVal;
      if (rootNode.getAttribute(attr) !== nextVal) {
        rootNode.setAttribute(attr, nextVal);
      }
    }
  }

  // Nếu node có [data-i18n], cập nhật từ điển I18N trực tiếp
  const i18nKey = rootNode.getAttribute('data-i18n');
  if (i18nKey && I18N[lang]?.[i18nKey]) {
    const nextTxt = I18N[lang][i18nKey];
    if (rootNode.innerText !== nextTxt) {
      rootNode.innerText = nextTxt;
    }
    return;
  }

  for (let child = rootNode.firstChild; child; child = child.nextSibling) {
    processNodeTree(child, lang);
  }
}

export function applyFullPageLanguage(lang = currentLang) {
  if (isApplyingDomLang) return;
  isApplyingDomLang = true;
  try {
    document.title = lang === 'en'
      ? 'dtgetSinh - Smart Quiz & Exam Practice Platform'
      : 'dtgetSinh — Luyện trắc nghiệm & từ vựng cho sinh viên y dược';
    if (document.body) {
      processNodeTree(document.body, lang);
    }
  } finally {
    isApplyingDomLang = false;
  }
}

function ensureAutoTranslateObserver() {
  if (domObserver || !document.body) return;
  domObserver = new MutationObserver((mutations) => {
    if (isApplyingDomLang || currentLang !== 'en') return;
    isApplyingDomLang = true;
    try {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((node) => processNodeTree(node, 'en'));
        } else if (m.type === 'attributes') {
          processNodeTree(m.target, 'en');
        } else if (m.type === 'characterData') {
          // Cập nhật lại bản gốc nếu nội dung động thay đổi (ví dụ đếm số từ, streak)
          const tNode = m.target;
          const val = tNode.nodeValue || '';
          const translated = translateTextViToEn(val);
          if (translated !== val) {
            origTextMap.set(tNode, val);
            tNode.nodeValue = translated;
          }
        }
      }
    } finally {
      isApplyingDomLang = false;
    }
  });

  domObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['placeholder','title','aria-label','alt']
  });
}

export function applyLanguage(onAfterLangChange = null) {
  const dict = I18N[currentLang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.innerText = dict[key];
  });
  applyFullPageLanguage(currentLang);
  ensureAutoTranslateObserver();
  if (onAfterLangChange) onAfterLangChange();
}

export function applyTheme() {
  const btn = document.getElementById('btn-toggle-theme');
  if (isLightTheme) {
    document.body.classList.add('light-theme');
    if (btn) btn.innerText = currentLang === 'vi' ? '☀️ Sáng' : '☀️ Light';
  } else {
    document.body.classList.remove('light-theme');
    if (btn) btn.innerText = currentLang === 'vi' ? '🌙 Tối' : '🌙 Dark';
  }
}

export function initThemeAndLang(onAfterLangChange = null) {
  const themeBtn = document.getElementById('btn-toggle-theme');
  if (themeBtn) {
    themeBtn.onclick = () => {
      isLightTheme = !isLightTheme;
      localStorage.setItem('dtgetsinh_theme', isLightTheme ? 'light' : 'dark');
      applyTheme();
    };
  }

  window.addEventListener('dtgetsinh:langchange', (e) => {
    const nextLang = e?.detail?.lang === 'en' ? 'en' : 'vi';
    currentLang = nextLang;
    applyLanguage(onAfterLangChange);
    applyTheme();
  });

  applyLanguage(onAfterLangChange);
  applyTheme();
}

export function renderMathIn(element) {
  if (!element) return;
  if (!window.renderMathInElement) {
    if (window.__loadKatex && (element.textContent || '').includes('$')) {
      window.__loadKatex().then(() => renderMathIn(element)).catch(() => {});
    }
    return;
  }
  if (window.renderMathInElement) {
    renderMathInElement(element, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  }
}

export function showGlassModal({
  title = "Thông báo",
  message = "",
  icon = "✨",
  isConfirm = false,
  confirmText = "Đồng ý",
  cancelText = "Hủy bỏ",
  emailPayload = null
}) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('ios-modal-overlay');
    const box = document.getElementById('ios-modal-box');
    const iconEl = document.getElementById('ios-modal-icon');
    if (icon.trim().startsWith('<')) {
      iconEl.innerHTML = icon;
    } else {
      iconEl.innerText = icon;
    }

    document.getElementById('ios-modal-title').innerText = title;
    const rawMessage = String(message).replace(/\n/g, '<br>');
    document.getElementById('ios-modal-message').innerHTML =
      window.DOMPurify ? window.DOMPurify.sanitize(rawMessage) : rawMessage;

    const btnConfirm = document.getElementById('ios-modal-confirm');
    const btnCancel = document.getElementById('ios-modal-cancel');
    const btnEmail = document.getElementById('ios-modal-email');

    btnConfirm.innerText = confirmText;
    btnCancel.innerText = cancelText;

    if (isConfirm) btnCancel.classList.remove('hidden');
    else btnCancel.classList.add('hidden');

    if (emailPayload) {
      btnEmail.classList.remove('hidden');
      btnEmail.onclick = () => {
        const subject = encodeURIComponent(emailPayload.subject);
        const body = encodeURIComponent(emailPayload.body);
        const to = encodeURIComponent(emailPayload.to || '');
        window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${subject}&body=${body}`, '_blank');
      };
    } else {
      btnEmail.classList.add('hidden');
      btnEmail.onclick = null;
    }

    box.classList.remove('card-entrance');
    void box.offsetWidth;
    box.classList.add('card-entrance');
    overlay.classList.remove('hidden');

    const cleanup = (result) => {
      overlay.classList.add('hidden');
      btnConfirm.onclick = null;
      btnCancel.onclick = null;
      resolve(result);
    };

    btnConfirm.onclick = () => cleanup(true);
    btnCancel.onclick = () => cleanup(false);
  });
}


// Trang con (Nihongo / Giải phẫu): áp cùng lựa chọn ngôn ngữ đã lưu,
// nghe thay đổi từ tab khác, không cần nút cài đặt riêng.
export function initSubpageLanguage() {
  const sync = () => {
    currentLang = localStorage.getItem('dtgetsinh_lang_v1') === 'en' ? 'en' : 'vi';
    document.documentElement.lang = currentLang;
    applyLanguage();
  };
  window.addEventListener('storage', (e) => { if (e.key === 'dtgetsinh_lang_v1') sync(); });
  window.addEventListener('dtgetsinh:langchange', sync);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync);
  else sync();
}
