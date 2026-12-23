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
  "Bật / Tắt nhạc nền sảnh": "Toggle lobby background music"
};

// Mẫu regex dịch các chuỗi có số/biến động khi ở chế độ EN
const VI_TO_EN_PATTERNS = [
  [/^(\d+)\s*ngày streak$/i, "$1-day streak"],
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
  [/^Còn (\d+) EXP lên (.+)$/i, "$1 EXP left to reach $2"]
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
  return raw;
}

const origTextMap = new WeakMap();
const origAttrMap = new WeakMap();
let domObserver = null;
let isApplyingDomLang = false;

function processNodeTree(rootNode, lang) {
  if (!rootNode) return;

  // Bỏ qua bên trong KaTeX hoặc thẻ input/textarea/script/style
  const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);

  if (rootNode.nodeType === Node.TEXT_NODE) {
    const parent = rootNode.parentElement;
    if (!parent || skipTags.has(parent.tagName) || parent.closest('.katex') || parent.hasAttribute('data-no-i18n')) {
      return;
    }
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
  if (skipTags.has(rootNode.tagName) || rootNode.classList.contains('katex') || rootNode.hasAttribute('data-no-i18n')) {
    return;
  }

  // Dịch các thuộc tính placeholder, title, aria-label
  for (const attr of ['placeholder', 'title', 'aria-label']) {
    if (rootNode.hasAttribute(attr)) {
      let saved = origAttrMap.get(rootNode);
      if (!saved) {
        saved = {};
        origAttrMap.set(rootNode, saved);
      }
      if (!(attr in saved)) {
        saved[attr] = rootNode.getAttribute(attr);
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
    characterData: true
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
