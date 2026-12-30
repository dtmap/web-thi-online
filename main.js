import {
  auth, db, googleProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, signInWithPopup, onAuthStateChanged,
  signOut, sendEmailVerification, sendPasswordResetEmail,
  collection, addDoc, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, query, where
} from './firebase.js';
import { currentLang, I18N, initThemeAndLang, showGlassModal, renderMathIn } from './ui.js?v=8';
import { xuLyFileTaiLen } from './parser.js?v=2';
import { moChonCheDoVaTronDe, initExamRoomEvents, vaoPhongThiThang, isListeningQuestion, stripAnswerMarker, hasAnswerMarker } from './exam-room.js?v=3';
import { initWrongNotebook, renderWrongNotebook, setWrongNotebookAccount } from './wrong-notebook.js';
import { setStudyAccount, getExamDraft, clearExamDraft, refreshStudyStats } from './study-core.js';
import { renderResultReview, bindResultReviewFilters, escapeHtml as escHtml } from './result-review.js';
import { startProgressSync, stopProgressSync } from './progress-sync.js';

let initQuizSectionFn = null;
let stopQuizTimersFn = null;
let configureQuizCloudBridgeFn = null;
let applyCloudQuizSnapshotFn = null;
let switchQuizAccountContextFn = null;
let syncFoldersFromExamsFn = null;
let markQuizCloudLoadedFn = null;
let resetQuizCloudLoadedFn = null;
let openAnatomyDeckFn = null;

window.quizCloudAuth = auth;
window.quizCloudDb = db;
window.quizCloudDoc = doc;
window.quizCloudGetDoc = getDoc;
window.quizCloudSetDoc = setDoc;

let vaiTroHienTai = 'student';
let cheDoHienTai = 'login';
let currentUser = null;
let allCachedExams = [];

let activeFolderFilter = 'ALL';
const DEFAULT_FOLDERS = ["Sinh học", "Hóa học", "Giải phẫu", "Sinh lý học", "Lý sinh", "Tiếng Anh chuyên ngành"];
const EXAM_FOLDERS_STORAGE_KEY = 'dtgetsinh_exam_folders_v1';
let savedExamFolders = [];
let editingExamId = null;
let allCachedResults = [];
let historyDetailFilter = 'all';
let historyDetailRecord = null;

function getExamFoldersStorageKey(uid = currentUser?.uid) {
  return `${EXAM_FOLDERS_STORAGE_KEY}_${uid || 'guest'}`;
}

function loadSavedExamFolders(uid) {
  try {
    const stored = JSON.parse(localStorage.getItem(getExamFoldersStorageKey(uid)) || '[]');
    savedExamFolders = Array.isArray(stored)
      ? [...new Set(stored
        .filter(folder => typeof folder === 'string')
        .map(folder => folder.trim().replace(/\s+/g, ' '))
        .filter(folder => folder && folder !== 'Chưa phân loại' && folder.toUpperCase() !== 'ALL'))]
      : [];
  } catch (error) {
    console.warn('Không thể đọc danh sách thư mục đề thi đã lưu:', error);
    savedExamFolders = [];
  }
}

function saveSavedExamFolders() {
  try {
    localStorage.setItem(getExamFoldersStorageKey(), JSON.stringify(savedExamFolders));
    return true;
  } catch (error) {
    console.error('Không thể lưu danh sách thư mục đề thi:', error);
    return false;
  }
}

function rememberExamFolder(folder) {
  const normalized = String(folder || '').trim().replace(/\s+/g, ' ');
  if (!normalized || normalized === 'Chưa phân loại' || normalized.toUpperCase() === 'ALL') return true;
  if (savedExamFolders.some(name => name.toLocaleLowerCase('vi') === normalized.toLocaleLowerCase('vi'))) {
    return true;
  }

  savedExamFolders.push(normalized);
  if (!saveSavedExamFolders()) {
    savedExamFolders.pop();
    return false;
  }
  return true;
}

let lastEmailRecipient = localStorage.getItem('dtgetsinh_notify_email') || '';
const notifyEmailInput = document.getElementById('notify-email-input');
if (notifyEmailInput) {
  notifyEmailInput.value = lastEmailRecipient;
}

async function fetchUserQuizCloudDoc(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid, 'quizData', 'mainDeck'));
  return snap.exists() ? snap.data() : null;
}

// Chỉ đọc kho Quiz trên cloud 1 lần cho mỗi tài khoản (tránh đọc trùng, tiết kiệm lượt đọc Firestore)
let quizCloudUid = null;
let quizCloudPromise = null;
let quizCloudAppliedUid = null;

function getQuizCloudOnce(uid) {
  if (!uid) return Promise.resolve(null);
  if (quizCloudUid !== uid || !quizCloudPromise) {
    quizCloudUid = uid;
    quizCloudPromise = fetchUserQuizCloudDoc(uid).catch((err) => {
      quizCloudUid = null;
      quizCloudPromise = null;
      throw err;
    });
  }
  return quizCloudPromise;
}

async function applyQuizCloudIfReady(uid) {
  if (!uid || quizCloudAppliedUid === uid || typeof applyCloudQuizSnapshotFn !== 'function') return;
  if (typeof switchQuizAccountContextFn === 'function') {
    switchQuizAccountContextFn(uid);
  }
  quizCloudAppliedUid = uid;
  try {
    const cloudData = await getQuizCloudOnce(uid);
    if (auth.currentUser?.uid !== uid) return;
    if (cloudData) {
      applyCloudQuizSnapshotFn(cloudData, uid);
    } else {
      // Tài khoản mới chưa có kho từ trên cloud -> giữ kho riêng của uid đó (trống nếu mới tạo) và đánh dấu đã tải xong
      if (typeof markQuizCloudLoadedFn === 'function') markQuizCloudLoadedFn();
    }
  } catch (err) {
    quizCloudAppliedUid = null;
    console.warn('Lỗi tải snapshot quiz từ Firestore:', err);
  }
}

function resetQuizCloudState() {
  quizCloudUid = null;
  quizCloudPromise = null;
  quizCloudAppliedUid = null;
  if (typeof switchQuizAccountContextFn === 'function') {
    switchQuizAccountContextFn(null);
  } else if (typeof resetQuizCloudLoadedFn === 'function') {
    resetQuizCloudLoadedFn();
  }
}

async function saveUserQuizCloudDoc(uid, payload) {
  const activeAuthUid = auth.currentUser?.uid;
  if (!uid || !activeAuthUid || uid !== activeAuthUid || quizCloudAppliedUid !== uid) return false;
  await setDoc(doc(db, 'users', uid, 'quizData', 'mainDeck'), {
    items: Array.isArray(payload?.items) ? payload.items : [],
    starred: Array.isArray(payload?.starred) ? payload.starred : [],
    folders: Array.isArray(payload?.folders) ? payload.folders : [],
    updatedAt: payload?.updatedAt || Date.now(),
    syncedAt: serverTimestamp()
  }, { merge: true });
  return true;
}

function encodeSharePayloadToBase64(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSharePayloadFromBase64(b64) {
  try {
    let norm = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4) norm += '=';
    const bin = atob(norm);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (_) {
    return null;
  }
}

async function createQuizShareDoc(sharePayload) {
  const items = Array.isArray(sharePayload?.items) ? sharePayload.items : [];
  if (items.length === 0) return null;
  const title = String(sharePayload.title || 'Bộ thẻ từ vựng');
  const folders = Array.isArray(sharePayload.folders) ? sharePayload.folders : [];
  const shareId = `sh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('shareDeck', shareId);

  let savedToCloud = false;
  try {
    await setDoc(doc(db, 'sharedDecks', shareId), {
      id: shareId,
      title,
      items,
      folders,
      ownerUid: currentUser?.uid || auth.currentUser?.uid || null,
      createdAt: Date.now(),
      serverCreatedAt: serverTimestamp()
    });
    savedToCloud = true;
  } catch (err) {
    console.warn('Không ghi được sharedDecks lên Firestore, chuyển sang nhúng trực tiếp vào URL:', err);
  }

  // Nhúng dự phòng dữ liệu gọn vào hash (#d=...) để nếu Firestore chưa mở quyền đọc/ghi public thì người nhận vẫn nhận đủ 100% từ
  if (!savedToCloud || items.length <= 80) {
    const compactItems = items.map(it => [
      it.front || '',
      it.back || '',
      it.ipa || '',
      it.explanation || '',
      it.topic || 'Unit 1',
      it.imageUrl || ''
    ]);
    const packed = encodeSharePayloadToBase64({ t: title, i: compactItems });
    if (packed.length <= 14000) {
      url.hash = `d=${packed}`;
    }
  }

  return { id: shareId, url: url.toString(), count: items.length };
}

let __quizBridgePromise = null;
function loadQuizBridge() {
  if (__quizBridgePromise) return __quizBridgePromise;
  __quizBridgePromise = (async () => {
  try {
    const mod = await import('./js/quiz/index.js?v=4');
    initQuizSectionFn = mod.initQuizSection || null;
    stopQuizTimersFn = mod.stopAllQuizTimers || null;
    configureQuizCloudBridgeFn = mod.configureQuizCloudBridge || null;
    applyCloudQuizSnapshotFn = mod.applyCloudQuizSnapshot || null;
    switchQuizAccountContextFn = mod.switchQuizAccountContext || null;
    syncFoldersFromExamsFn = mod.syncFoldersFromExams || null;
    markQuizCloudLoadedFn = mod.markQuizCloudLoaded || null;
    resetQuizCloudLoadedFn = mod.resetQuizCloudLoaded || null;
    openAnatomyDeckFn = mod.openAnatomyDeck || null;

    if (typeof configureQuizCloudBridgeFn === 'function') {
      configureQuizCloudBridgeFn({
        isLoggedIn: () => Boolean(auth.currentUser?.uid),
        getUid: () => auth.currentUser?.uid || null,
        saveDeckToCloud: (payload) => saveUserQuizCloudDoc(auth.currentUser?.uid, payload),
        loadDeckFromCloud: () => getQuizCloudOnce(auth.currentUser?.uid),
        createShareLink: (payload) => createQuizShareDoc(payload)
      });
    }

    if (typeof initQuizSectionFn === 'function') {
      initQuizSectionFn();
    }

    if (typeof syncFoldersFromExamsFn === 'function' && allCachedExams.length > 0) {
      syncFoldersFromExamsFn(allCachedExams);
    }

    if (auth.currentUser) {
      await applyQuizCloudIfReady(auth.currentUser.uid);
    }
  } catch (err) {
    __quizBridgePromise = null;
    console.warn('Chưa nạp được ./js/quiz/index.js:', err);
  }
  })();
  return __quizBridgePromise;
}

initExamRoomEvents(() => ({ currentUser, lastEmailRecipient }));
// Ảnh Mikasa ở banner Azota dùng chung ảnh đăng nhập, khỏi nhúng hai lần.
(() => {
  const loginImg = document.querySelector('.mikasa-img');
  // Vào chức năng học (flashcard, learn...) thì ẩn banner trang trí.
  const quizBox = document.getElementById('quiz-mode-container');
  document.addEventListener('click', (e) => {
    if (!quizBox) return;
    if (e.target.closest('[data-quiz-tab]')) quizBox.classList.add('quiz-focus');
    if (e.target.closest('#fc-exit-card')) quizBox.classList.remove('quiz-focus');
  });
  // Flashcard mở sẵn khi vào Quiz cũng tính là đang học.
  setInterval(() => {
    if (!quizBox || quizBox.classList.contains('hidden')) return;
    const inLibrary = !!quizBox.querySelector('input[placeholder*="Tìm từ"]') || !!document.getElementById('learn-go-lib');
    const inStudy = !!document.getElementById('fc-unit-select') || !!document.getElementById('learn-fit-root') || !!document.getElementById('rnd-fit-root');
    if (document.getElementById('learn-go-lib')) quizBox.classList.add('quiz-summary');
    if (inLibrary) quizBox.classList.remove('quiz-focus');
    else if (inStudy) quizBox.classList.add('quiz-focus');
  }, 500);
  ['azota-hero-img', 'quiz-hero-img'].forEach(id => {
    const img = document.getElementById(id);
    if (img && loginImg) img.src = loginImg.src;
  });
})();
initWrongNotebook();
// Quiz nặng (library/modes/import): deep-link vào thẳng thì nạp ngay,
// còn ở sảnh/Azota thì chờ lúc rảnh để không tranh băng thông với sảnh.
if (/quiz|share|deck/i.test(location.hash || '') || new URLSearchParams(location.search).has('anatomyDeck')) {
  loadQuizBridge();
} else if (window.requestIdleCallback) {
  requestIdleCallback(() => loadQuizBridge(), { timeout: 3000 });
} else {
  setTimeout(loadQuizBridge, 1500);
}

function refreshTodayDashboards() {
}
function handleTodayAction(action) {
  if (action === 'continue-draft') {
    const draft = getExamDraft();
    if (draft) {
      vaoPhongThiThang(
        { id: draft.examId, title: draft.title, duration: draft.duration },
        false, false, draft.sessionMode || 'practice', draft.questions,
        { userAnswers: draft.userAnswers, flaggedQuestions: draft.flaggedQuestions, startedAt: draft.startedAt }
      );
    }
    return;
  }
  if (action === 'review-wrong') { switchDashboardTab('wrong'); return; }
  if (action === 'review-words') { openQuizModeView(); return; }
  if (action === 'open-history') { switchDashboardTab('history'); return; }
  switchDashboardTab('exams');
}
window.addEventListener('dtgetsinh:study-updated', () => refreshTodayDashboards());
window.addEventListener('dtgetsinh:exam-exited', () => {
  refreshTodayDashboards();
  taiDanhSachDeThi().catch(() => {});
});

// --- Làm thử cho khách + trang thông tin ---
const GUEST_TRIAL_EXAM = {
  id: 'guest-trial',
  title: 'Làm thử dtgetSinh (8 câu)',
  duration: 10,
  isGuestTrial: true,
  questions: [
    { text: 'Xương nào sau đây thuộc xương sọ não?', options: ['Xương trán', 'Xương gò má', 'Xương hàm trên', 'Xương mũi'], correct: 0, explanation: '8 xương sọ não gồm trán, đỉnh (2), thái dương (2), chẩm, bướm và sàng. Gò má, hàm trên, mũi là xương mặt.' },
    { text: 'Khớp thái dương – hàm thuộc loại khớp nào?', options: ['Khớp bất động', 'Khớp động (khớp hoạt dịch)', 'Khớp sụn', 'Khớp sợi'], correct: 1, explanation: 'Khớp thái dương – hàm là khớp hoạt dịch, cho phép há miệng, đưa hàm ra trước và sang bên.' },
    { text: 'Đơn vị cấu tạo và chức năng cơ bản của cơ thể sống là gì?', options: ['Mô', 'Cơ quan', 'Tế bào', 'Hệ cơ quan'], correct: 2, explanation: 'Tế bào là đơn vị cấu tạo và chức năng cơ bản; nhiều tế bào giống nhau tạo thành mô.' },
    { text: 'Bào quan nào tạo phần lớn ATP cho tế bào?', options: ['Ribosome', 'Bộ máy Golgi', 'Lưới nội chất trơn', 'Ti thể'], correct: 3, explanation: 'Ti thể thực hiện hô hấp tế bào, tạo phần lớn ATP.' },
    { text: 'In rehabilitation, "range of motion" (ROM) means:', options: ['Tầm vận động của khớp', 'Sức mạnh cơ', 'Thăng bằng đứng', 'Cảm giác sâu'], correct: 0, explanation: 'ROM = range of motion, tầm vận động của một khớp, thường đo bằng thước đo góc (goniometer).' },
    { text: 'Which word means "đau" in a clinical context?', options: ['Edema', 'Pain', 'Fracture', 'Sprain'], correct: 1, explanation: 'Pain = đau. Edema = phù, fracture = gãy xương, sprain = bong gân.' },
    { text: 'Xương móng (hyoid bone) có đặc điểm nào?', options: ['Khớp trực tiếp với xương thái dương', 'Là xương dài nhất cơ thể', 'Không khớp trực tiếp với xương nào khác', 'Nằm trong hộp sọ'], correct: 2, explanation: 'Xương móng treo bởi cơ và dây chằng ở cổ, không khớp trực tiếp với xương nào.' },
    { text: 'Đốt sống cổ điển hình có đặc điểm nhận diện nào?', options: ['Mỏm gai chẻ đôi và lỗ mỏm ngang', 'Thân đốt sống lớn nhất', 'Không có mỏm gai', 'Có hố sườn trên thân'], correct: 0, explanation: 'Đốt sống cổ điển hình có lỗ ở mỏm ngang (cho động mạch đốt sống đi qua) và mỏm gai thường chẻ đôi.' }
  ]
};
document.getElementById('btn-guest-trial')?.addEventListener('click', () => {
  vaoPhongThiThang(GUEST_TRIAL_EXAM, false, true, 'practice');
});
const INFO_PAGES = {
  about: ['Giới thiệu dtgetSinh', 'dtgetSinh là web luyện trắc nghiệm và từ vựng cho sinh viên y dược: soạn đề từ Word/PDF/Markdown, làm bài có lời giải, sổ tay câu sai hẹn ôn theo lịch SRS, và kho flashcard chuyên ngành.'],
  terms: ['Điều khoản sử dụng', 'Dùng dtgetSinh cho mục đích học tập. Nội dung đề và từ vựng do người dùng tự soạn/tải lên và tự chịu trách nhiệm về bản quyền của nội dung đó. Không dùng chế độ Thi thật để gian lận trong kỳ thi chính thức.'],
  privacy: ['Bảo mật', 'dtgetSinh dùng Firebase để đăng nhập và lưu đề, kết quả, kho từ của tài khoản. Dữ liệu học tập chỉ dùng để hiển thị tiến độ cho chính cậu. Liên hệ dev qua Facebook nếu muốn xóa dữ liệu tài khoản.']
};
const __lazyCdn = {};
function loadCdnOnce(key, src, cssHref) {
  if (__lazyCdn[key]) return __lazyCdn[key];
  if (cssHref && !document.querySelector(`link[href="${cssHref}"]`)) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = cssHref; document.head.appendChild(l);
  }
  __lazyCdn[key] = new Promise((resolve, reject) => {
    const sc = document.createElement('script'); sc.src = src;
    sc.onload = resolve; sc.onerror = () => { delete __lazyCdn[key]; reject(new Error('cdn')); };
    document.head.appendChild(sc);
  });
  return __lazyCdn[key];
}
async function startIntroTour() {
  try {
    await loadCdnOnce('driver', 'https://cdn.jsdelivr.net/npm/driver.js@1.3.1/dist/driver.js.iife.js',
      'https://cdn.jsdelivr.net/npm/driver.js@1.3.1/dist/driver.css');
  } catch (_) { return false; }
  const driverFn = window.driver?.js?.driver;
  if (!driverFn) return false;
  const steps = [
    { element: '#lobby', popover: { title: 'Sảnh ba không gian', description: 'Bấm mũi tên hai góc dưới để lướt Azota, Quiz và Nihongo. Ưng khu nào thì bấm nút trắng để vào học khu đó.' } },
    { element: '#lobby-enter', popover: { title: 'Nút vào không gian', description: 'Nút trắng này đưa cậu vào đúng không gian đang hiện trên sảnh.' } },
    { element: '#btn-open-settings', popover: { title: '⚙️ Cài đặt', description: 'Đổi giao diện hồng/sáng/tối, nhạc nền, cỡ chữ và ngôn ngữ ở đây.' } },
    { element: '#btn-guest-trial', popover: { title: '▶ Làm thử ngay', description: 'Chưa có tài khoản vẫn làm thử được 8 câu mẫu để xem web hợp với cậu không.' } }
  ].filter(step => document.querySelector(step.element));
  if (steps.length === 0) return false;
  driverFn({
    showProgress: true, nextBtnText: 'Tiếp →', prevBtnText: '← Lùi', doneBtnText: 'Bắt đầu học thôi',
    steps
  }).drive();
  return true;
}
document.querySelectorAll('[data-info-page]').forEach(btn => {
  btn.onclick = async () => {
    const page = btn.dataset.infoPage;
    if (page === 'about' && await startIntroTour()) return;
    const [title, message] = INFO_PAGES[page] || INFO_PAGES.about;
    showGlassModal({ title, message, icon: '🌸', confirmText: 'Đã hiểu' });
  };
});

// =========================================================
// CHUYỂN TAB TRÊN DASHBOARD (CÁC ĐỀ ĐÃ SOẠN / SOẠN ĐỀ / LỊCH SỬ / QUIZ)
// =========================================================
const homeContainer = document.getElementById('home-container');
const dashContainer = document.getElementById('dashboard-container');
const quizContainer = document.getElementById('quiz-mode-container') || document.getElementById('section-quiz');
const modeSwitchAzota = document.getElementById('mode-switch-azota');
const btnBackToAzota = document.getElementById('btn-back-to-azota');
const navExams = document.getElementById('nav-tab-exams');
const navCreate = document.getElementById('nav-tab-create');
const navHistory = document.getElementById('nav-tab-history');
const navQuiz =
  document.getElementById('mode-switch-quiz') ||
  document.getElementById('nav-tab-quiz') ||
  document.getElementById('btn-open-quiz') ||
  document.querySelector('[data-dashboard-tab="quiz"], [data-tab="quiz"], [data-nav="quiz"]');

const secExams = document.getElementById('section-exams');
const secCreate = document.getElementById('section-create');
const secHistory = document.getElementById('section-history');
const navWrong = document.getElementById('nav-tab-wrong');
const secWrong = document.getElementById('section-wrong');

const questionsBuilder = document.getElementById('questions-builder');
const dropZone = document.getElementById('file-drop-zone');
const fileInput = document.getElementById('file-upload-input');
const parseStatus = document.getElementById('parse-status');

function capNhatTrangThaiCheDoSoan() {
  const banner = document.getElementById('editing-banner');
  const navLabel = document.getElementById('nav-create-label');
  const saveText = document.getElementById('btn-save-exam-text');

  if (editingExamId) {
    banner?.classList.remove('hidden');
    if (navLabel) navLabel.innerText = currentLang === 'vi' ? "Đang sửa đề" : "Editing Exam";
    if (saveText) saveText.innerText = currentLang === 'vi' ? "Cập nhật & Lưu thay đổi" : "Update & Save Changes";
  } else {
    banner?.classList.add('hidden');
    if (navLabel) navLabel.innerText = I18N[currentLang].navCreate;
    if (saveText) saveText.innerText = I18N[currentLang].publishBtn;
  }
}

initThemeAndLang(capNhatTrangThaiCheDoSoan);

function resetKhungSoanDeMoi() {
  editingExamId = null;
  const titleEl = document.getElementById('exam-title');
  const folderEl = document.getElementById('exam-folder');
  const durationEl = document.getElementById('exam-duration');
  const shuffleQEl = document.getElementById('opt-shuffle-questions');
  const shuffleAEl = document.getElementById('opt-shuffle-answers');

  if (titleEl) titleEl.value = "";
  if (folderEl) {
    folderEl.value = activeFolderFilter !== 'ALL' && activeFolderFilter !== 'Chưa phân loại' ? activeFolderFilter : "";
  }
  if (durationEl) durationEl.value = 45;
  if (shuffleQEl) shuffleQEl.checked = true;
  if (shuffleAEl) shuffleAEl.checked = true;
  if (questionsBuilder) questionsBuilder.innerHTML = "";
  parseStatus?.classList.add('hidden');
  capNhatTrangThaiCheDoSoan();
}

function switchDashboardTab(tabName) {
  window.__dtgSetRoute?.(`azota/${tabName}`);
  document.querySelectorAll('#exams-list details[open]').forEach(d => d.removeAttribute('open'));
  if (tabName !== 'exams') {
    const searchInput = document.getElementById('search-exam-input');
    if (searchInput && searchInput.value) {
      searchInput.value = '';
      document.getElementById('btn-clear-search-exam')?.classList.add('hidden');
    }
  }
  if (navWrong) {
    navWrong.className = tabName === 'wrong'
      ? "liquid-pill liquid-pill-active px-4 py-2.5 rounded-2xl text-xs font-bold text-amber-200 border-amber-300/60 text-crisp flex items-center gap-1.5"
      : "liquid-pill px-4 py-2.5 rounded-2xl text-xs font-bold text-amber-200 border-amber-300/40 text-crisp flex items-center gap-1.5";
  }
  secWrong?.classList.toggle('hidden', tabName !== 'wrong');
  if (tabName === 'wrong') renderWrongNotebook();
  const activeCls = "liquid-pill liquid-pill-active px-4 py-2.5 rounded-2xl text-xs font-bold text-white text-crisp";
  const inactiveCls = "liquid-pill px-4 py-2.5 rounded-2xl text-xs font-bold text-white text-crisp";

  if (modeSwitchAzota) {
    modeSwitchAzota.className = "liquid-pill liquid-pill-active px-4 py-2 rounded-2xl text-xs font-extrabold text-white text-crisp";
  }
  if (navQuiz) {
    navQuiz.className = "liquid-pill px-4 py-2 rounded-2xl text-xs font-extrabold text-white text-crisp";
  }

  if (navExams) navExams.className = tabName === 'exams' ? activeCls : inactiveCls;
  if (navCreate) navCreate.className = tabName === 'create' ? activeCls : inactiveCls;
  if (navHistory) navHistory.className = tabName === 'history' ? activeCls : inactiveCls;

  homeContainer?.classList.add('hidden');
  dashContainer?.classList.remove('hidden');
  quizContainer?.classList.add('hidden');
  window.__syncAppFocusUI?.();
  secExams?.classList.toggle('hidden', tabName !== 'exams');
  secCreate?.classList.toggle('hidden', tabName !== 'create');
  secHistory?.classList.toggle('hidden', tabName !== 'history');

  if (tabName === 'create') {
    const folderEl = document.getElementById('exam-folder');
    if (folderEl && !editingExamId && !folderEl.value.trim() && activeFolderFilter !== 'ALL' && activeFolderFilter !== 'Chưa phân loại') {
      folderEl.value = activeFolderFilter;
    }
    if (questionsBuilder && questionsBuilder.children.length === 0) {
      if (!restoreExamBuilderDraft()) themKhungCauHoi();
    }
  }
  if (tabName === 'history') {
    taiLichSuLamBai();
  }
}

function openQuizModeView() {
  window.__dtgSetRoute?.('quiz');
  if (modeSwitchAzota) {
    modeSwitchAzota.className = "liquid-pill px-4 py-2 rounded-2xl text-xs font-extrabold text-white text-crisp";
  }
  if (navQuiz) {
    navQuiz.className = "liquid-pill liquid-pill-active px-4 py-2 rounded-2xl text-xs font-extrabold text-white text-crisp";
  }

  document.getElementById('exam-room-container')?.classList.add('hidden');
  homeContainer?.classList.add('hidden');
  dashContainer?.classList.add('hidden');
  quizContainer?.classList.remove('hidden');
  window.__syncAppFocusUI?.();
  loadQuizBridge(); // vào Quiz trước lúc idle: nạp ngay tại đây

  if (typeof initQuizSectionFn === 'function') {
    initQuizSectionFn();
  }
}

if (modeSwitchAzota) modeSwitchAzota.onclick = () => switchDashboardTab('exams');
function showHome() {
  window.__dtgSetRoute?.('home');
  if (typeof stopQuizTimersFn === 'function') stopQuizTimersFn();
  document.getElementById('exam-room-container')?.classList.add('hidden');
  dashContainer?.classList.add('hidden');
  quizContainer?.classList.add('hidden');
  homeContainer?.classList.remove('hidden');
  window.__syncAppFocusUI?.();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

if (btnBackToAzota) btnBackToAzota.onclick = showHome;
document.getElementById('btn-home-from-dash')?.addEventListener('click', showHome);
document.getElementById('home-go-azota')?.addEventListener('click', () => switchDashboardTab('exams'));
document.getElementById('home-go-quiz')?.addEventListener('click', () => openQuizModeView());
if (navExams) navExams.onclick = () => switchDashboardTab('exams');
if (navCreate) navCreate.onclick = () => switchDashboardTab('create');
if (navHistory) navHistory.onclick = () => switchDashboardTab('history');
if (navWrong) navWrong.onclick = () => switchDashboardTab('wrong');
if (navQuiz) navQuiz.onclick = () => openQuizModeView();

const btnCancelEdit = document.getElementById('btn-cancel-edit');
if (btnCancelEdit) {
  btnCancelEdit.onclick = () => {
    resetKhungSoanDeMoi();
    themKhungCauHoi();
  };
}

// =========================================================
// ĐĂNG NHẬP / ĐĂNG KÝ VỚI XÁC THỰC EMAIL
// =========================================================
const authContainer = document.getElementById('auth-container');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const fieldName = document.getElementById('field-name');
const btnSubmit = document.getElementById('btn-submit');

if (tabLogin) {
  tabLogin.onclick = () => {
    cheDoHienTai = 'login';
    tabLogin.className = "py-2 rounded-xl text-xs font-semibold bg-white/30 text-white border border-white/50 shadow-sm transition-all duration-300 text-crisp";
    if (tabRegister) {
      tabRegister.className = "py-2 rounded-xl text-xs font-semibold text-white/85 hover:text-white transition-all duration-300 text-crisp";
    }
    fieldName?.classList.add('hidden');
    document.getElementById('forgot-password-row')?.classList.remove('hidden');
    if (btnSubmit) btnSubmit.innerText = "Đăng nhập vào hệ thống";
  };
}

if (tabRegister) {
  tabRegister.onclick = () => {
    cheDoHienTai = 'register';
    tabRegister.className = "py-2 rounded-xl text-xs font-semibold bg-white/30 text-white border border-white/50 shadow-sm transition-all duration-300 text-crisp";
    if (tabLogin) {
      tabLogin.className = "py-2 rounded-xl text-xs font-semibold text-white/85 hover:text-white transition-all duration-300 text-crisp";
    }
    fieldName?.classList.remove('hidden');
    document.getElementById('forgot-password-row')?.classList.add('hidden');
    if (btnSubmit) btnSubmit.innerText = "Tạo tài khoản & Gửi mail xác nhận";
  };
}

function hienThongBao(text, colorClass) {
  const msg = document.getElementById('status-msg');
  if (!msg) return;
  msg.innerText = text;
  msg.className = `mt-3 text-center text-xs font-medium text-crisp leading-relaxed ${colorClass}`;
  msg.classList.remove('hidden');
}

const authForm = document.getElementById('auth-form');
if (authForm) {
  authForm.onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('email')?.value.trim() || '';
    const password = document.getElementById('password')?.value || '';
    const fullname = document.getElementById('fullname')?.value.trim() || '';

    try {
      hienThongBao("⏳ đang xử lý...", "text-sky-200");

      if (cheDoHienTai === 'register') {
        if (!fullname) {
          hienThongBao("⚠️ cậu nhập họ và tên trước khi tạo tài khoản nha!", "text-amber-300");
          return;
        }
        if (password.length < 8) {
          hienThongBao("⚠️ mật khẩu mới cần ít nhất 8 ký tự nha cậu!", "text-amber-300");
          return;
        }
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCred.user, { displayName: fullname });

        await sendEmailVerification(userCred.user);
        await signOut(auth);

        hienThongBao("📩 đã gửi link xác nhận về email! mở gmail (kiểm tra cả mục spam) bấm xác nhận xong rồi đăng nhập nha.", "text-emerald-300");
        tabLogin?.click();
      } else {
        const userCred = await signInWithEmailAndPassword(auth, email, password);

        if (!userCred.user.emailVerified) {
          await sendEmailVerification(userCred.user);
          await signOut(auth);
          hienThongBao("⚠️ email này chưa xác nhận! mình vừa gửi lại link xác nhận vào mail, cậu mở mail bấm xác nhận trước nha.", "text-amber-300");
          return;
        }
      }
    } catch (err) {
      let loiDeHieu = err.message;
      if (err.code === 'auth/email-already-in-use') {
        loiDeHieu = "email này đã được đăng ký rồi, cậu chuyển qua tab đăng nhập nha!";
      } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        loiDeHieu = "sai email hoặc mật khẩu (hoặc email này chưa bấm tạo tài khoản)!";
      } else if (err.code === 'auth/weak-password') {
        loiDeHieu = "mật khẩu phải có ít nhất 8 ký tự nha cậu!";
      } else if (err.code === 'auth/operation-not-allowed') {
        loiDeHieu = "chưa bật đăng nhập Email/Password trong Firebase Console (Authentication -> Sign-in method)!";
      }
      hienThongBao("❌ " + loiDeHieu, "text-rose-300");
    }
  };
}

document.getElementById('btn-toggle-password')?.addEventListener('click', (event) => {
  const passwordInput = document.getElementById('password');
  if (!passwordInput) return;
  const willShow = passwordInput.type === 'password';
  passwordInput.type = willShow ? 'text' : 'password';
  event.currentTarget.textContent = willShow ? 'Ẩn' : 'Hiện';
  passwordInput.focus();
});

document.getElementById('btn-forgot-password')?.addEventListener('click', async () => {
  const email = document.getElementById('email')?.value.trim() || '';
  if (!email) {
    hienThongBao("⚠️ nhập email ở ô trên trước, rồi bấm Quên mật khẩu để tớ gửi link đặt lại nha.", "text-amber-300");
    document.getElementById('email')?.focus();
    return;
  }
  try {
    hienThongBao("⏳ đang gửi link đặt lại mật khẩu...", "text-sky-200");
    await sendPasswordResetEmail(auth, email);
    hienThongBao("📩 đã gửi link đặt lại mật khẩu về email! kiểm tra cả mục spam nha cậu.", "text-emerald-300");
  } catch (err) {
    const message = err.code === 'auth/invalid-email'
      ? "email này chưa đúng định dạng nha cậu!"
      : err.code === 'auth/too-many-requests'
        ? "gửi hơi nhiều lần rồi, chờ một lúc rồi thử lại nha."
        : "không gửi được link đặt lại mật khẩu: " + err.message;
    hienThongBao("❌ " + message, "text-rose-300");
  }
});

const btnGoogle = document.getElementById('btn-google');
if (btnGoogle) {
  btnGoogle.onclick = async () => {
    try {
      hienThongBao("⏳ đang mở cửa sổ Google...", "text-sky-200");
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      hienThongBao("❌ lỗi đăng nhập Google: " + err.message, "text-rose-300");
    }
  };
}

// Nút đăng xuất đã được chuyển gọn vào modal Hồ sơ cá nhân (profile.js)
document.getElementById('btn-logout')?.addEventListener('click', () => signOut(auth));
document.getElementById('home-btn-logout')?.addEventListener('click', () => signOut(auth));

// Bấm avatar ở màn hình chính: mở hồ sơ (tên, năm sinh, thành tích)
const homeAvatarBtn = document.getElementById('home-avatar-btn');
if (homeAvatarBtn) {
  const openProfileModal = () => import('./profile.js').then(m => m.openProfile()).catch(err => console.error('Không mở được hồ sơ:', err));
  homeAvatarBtn.addEventListener('click', openProfileModal);
  const warm = () => import('./profile.js').then(m => m.preloadProfile()).catch(() => {});
  homeAvatarBtn.addEventListener('pointerenter', warm, { once: true });
  homeAvatarBtn.addEventListener('touchstart', warm, { once: true, passive: true });
  homeAvatarBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfileModal(); }
  });
}

// =========================================================
// MỤC 2: SOẠN ĐỀ & CHỈNH SỬA ĐỀ ĐÃ XUẤT BẢN
// =========================================================
function capNhatSoThuTuCauHoi() {
  if (!questionsBuilder) return;
  Array.from(questionsBuilder.children).forEach((el, idx) => {
    const labelEl = el.querySelector('.q-number-label');
    if (labelEl) labelEl.innerText = `Câu ${idx + 1}`;
  });
}

function themKhungCauHoi(duLieu = null) {
  if (!questionsBuilder) return;
  const index = questionsBuilder.children.length + 1;
  const qText = duLieu ? duLieu.text : "";
  const opts = duLieu ? duLieu.options : ["", "", "", ""];
  const imgUrl = duLieu ? (duLieu.imageUrl || "") : "";
  const audioUrl = duLieu ? (duLieu.audioUrl || "") : "";
  const explanation = duLieu ? (duLieu.explanation || "") : "";
  const chapter = duLieu ? (duLieu.chapter || "") : "";
  const topic = duLieu ? (duLieu.topic || "") : "";
  const difficulty = duLieu ? (duLieu.difficulty || "") : "";
  const optCount = Math.min(5, Math.max(4, Array.isArray(opts) ? opts.length : 4));
  const hasCorrect = Boolean(duLieu && Number.isInteger(duLieu.correct) && duLieu.correct >= 0 && duLieu.correct < optCount);
  const selectedCorrect = hasCorrect ? duLieu.correct : -1;

  const labels = ['A', 'B', 'C', 'D', 'E'];
  const div = document.createElement('div');
  div.className = "p-4 rounded-2xl bg-white/10 border border-white/25 space-y-3 question-item";
  div.dataset.correct = selectedCorrect;
  div.dataset.correctChosen = hasCorrect ? '1' : '';

  const lineCount = (qText.match(/\n/g) || []).length + 1;
  const rowsAttr = Math.min(Math.max(lineCount, 2), 8);

  div.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="q-number-label text-xs font-bold text-sky-200 text-crisp">Câu ${index}</span>
      <span class="q-correct-status text-[11px] font-bold ${hasCorrect ? 'text-emerald-300' : 'text-amber-300'} text-crisp">${hasCorrect ? `✓ Đáp án đúng: ${labels[selectedCorrect]}` : '⚠ Chưa chọn đáp án đúng — bấm A/B/C/D'}</span>
      <button type="button" class="text-[11px] text-rose-300 hover:underline btn-remove-q shrink-0">Xóa câu này</button>
    </div>
    <textarea rows="${rowsAttr}" placeholder="Nhập nội dung câu hỏi (có thể gõ LaTeX như $x^2 + y^2 = R^2$)..." class="q-text liquid-input w-full px-3 py-2 rounded-xl text-xs text-white placeholder-white/50 outline-none leading-relaxed">${escHtml(qText)}</textarea>
    
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <input type="url" value="${escHtml(imgUrl)}" placeholder="🖼️ Link hình ảnh minh họa (tùy chọn)..." class="q-img-url liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white placeholder-white/50 outline-none">
      <input type="url" value="${escHtml(audioUrl)}" placeholder="🎧 Link file nghe Audio .mp3/.wav (tùy chọn)..." class="q-audio-url liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white placeholder-white/50 outline-none">
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      ${Array.from({ length: optCount }, (_, i) => i).map(i => `
        <div class="flex items-center gap-2">
          <button type="button" data-opt-idx="${i}" title="Bấm để chọn ${labels[i]} là đáp án đúng"
            class="btn-pick-ans w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-all ${selectedCorrect === i ? 'bg-emerald-500 border-emerald-200 text-white shadow-[0_0_10px_rgba(16,185,129,0.7)]' : 'bg-white/15 border-white/35 text-white/80 hover:bg-white/25'}">
            ${labels[i]}
          </button>
          <input type="text" value="${escHtml(opts[i] || '')}" placeholder="Đáp án ${labels[i]}" class="q-opt-${i} liquid-input flex-1 px-3 py-1.5 rounded-xl text-xs text-white placeholder-white/50 outline-none">
        </div>
      `).join('')}
    </div>

    <div>
      <textarea rows="2" placeholder="💡 Giải thích đáp án / Lời giải chi tiết (tùy chọn, hỗ trợ LaTeX $...$)..." class="q-explanation liquid-input w-full px-3 py-2 rounded-xl text-xs text-amber-100 placeholder-white/50 outline-none leading-relaxed">${escHtml(explanation)}</textarea>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input type="text" value="${escHtml(chapter)}" placeholder="📚 Chương (vd: Xương đầu mặt)" class="q-chapter liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white placeholder-white/50 outline-none">
        <input type="text" value="${escHtml(topic)}" placeholder="🏷️ Chủ đề (vd: Xương sọ não)" class="q-topic liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white placeholder-white/50 outline-none">
        <select class="q-difficulty liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white outline-none" aria-label="Độ khó">
          <option value="" ${difficulty === '' ? 'selected' : ''}>Độ khó: chưa gắn</option>
          <option value="easy" ${difficulty === 'easy' ? 'selected' : ''}>Dễ</option>
          <option value="medium" ${difficulty === 'medium' ? 'selected' : ''}>Trung bình</option>
          <option value="hard" ${difficulty === 'hard' ? 'selected' : ''}>Khó</option>
        </select>
      </div>
    </div>
  `;

  const pickBtns = div.querySelectorAll('.btn-pick-ans');
  pickBtns.forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.optIdx, 10);
      div.dataset.correct = idx;
      div.dataset.correctChosen = '1';
      const statusEl = div.querySelector('.q-correct-status');
      if (statusEl) {
        statusEl.textContent = `✓ Đáp án đúng: ${labels[idx]}`;
        statusEl.className = 'q-correct-status text-[11px] font-bold text-emerald-300 text-crisp';
      }
      scheduleExamDraftSave();
      pickBtns.forEach((b, bIdx) => {
        b.className = bIdx === idx
          ? "btn-pick-ans w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-all bg-emerald-500 border-emerald-200 text-white shadow-[0_0_10px_rgba(16,185,129,0.7)]"
          : "btn-pick-ans w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-all bg-white/15 border-white/35 text-white/80 hover:bg-white/25";
      });
    };
  });

  const removeBtn = div.querySelector('.btn-remove-q');
  if (removeBtn) {
    removeBtn.onclick = async () => {
      const ok = await showGlassModal({
        title: 'Xóa câu hỏi này?',
        message: 'Câu hỏi sẽ bị gỡ khỏi đề đang soạn. Nháp tự động vẫn giữ bản trước khi xóa trong ít phút.',
        icon: '🗑️', isConfirm: true, confirmText: 'Xóa câu', cancelText: 'Giữ lại'
      });
      if (!ok) return;
      div.remove();
      capNhatSoThuTuCauHoi();
      scheduleExamDraftSave();
    };
  }
  div.addEventListener('input', scheduleExamDraftSave);

  questionsBuilder.appendChild(div);
}

function moChinhSuaDeThi(examId, examData) {
  editingExamId = examId;
  const titleEl = document.getElementById('exam-title');
  const folderEl = document.getElementById('exam-folder');
  const durationEl = document.getElementById('exam-duration');
  const shuffleQEl = document.getElementById('opt-shuffle-questions');
  const shuffleAEl = document.getElementById('opt-shuffle-answers');
  const bannerTextEl = document.getElementById('editing-banner-text');

  if (titleEl) titleEl.value = examData.title || "";
  if (folderEl) folderEl.value = examData.folder || "";
  if (durationEl) durationEl.value = examData.duration || 45;
  if (shuffleQEl) shuffleQEl.checked = examData.shuffleQuestions !== false;
  if (shuffleAEl) shuffleAEl.checked = examData.shuffleAnswers !== false;
  parseStatus?.classList.add('hidden');

  if (questionsBuilder) {
    questionsBuilder.innerHTML = "";
    (examData.questions || []).forEach(q => themKhungCauHoi(q));
  }

  if (bannerTextEl) {
    bannerTextEl.innerText = `Đang chỉnh sửa đề: "${examData.title}" (${(examData.questions || []).length} câu)`;
  }
  capNhatTrangThaiCheDoSoan();
  switchDashboardTab('create');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const handleFileUpload = (file) => xuLyFileTaiLen(file, {
  parseStatus,
  titleInput: document.getElementById('exam-title'),
  questionsBuilder,
  themKhungCauHoi
});

if (dropZone && fileInput) {
  dropZone.onclick = () => fileInput.click();
  fileInput.onchange = (e) => {
    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
  };
  dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add('drop-zone-active'); };
  dropZone.ondragleave = () => dropZone.classList.remove('drop-zone-active');
  dropZone.ondrop = (e) => {
    e.preventDefault();
    dropZone.classList.remove('drop-zone-active');
    if (e.dataTransfer.files.length > 0) handleFileUpload(e.dataTransfer.files[0]);
  };
}

const btnAddQuestion = document.getElementById('btn-add-question');
if (btnAddQuestion) {
  btnAddQuestion.onclick = () => themKhungCauHoi();
}

function collectBuilderQuestions({ forPreview = false } = {}) {
  const items = document.querySelectorAll('.question-item');
  const questions = [];
  const warnings = [];
  const seenPrompts = new Set();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const qText = item.querySelector('.q-text')?.value.trim() || '';
    const imageUrl = item.querySelector('.q-img-url')?.value.trim() || '';
    const audioUrl = item.querySelector('.q-audio-url')?.value.trim() || '';
    const explanation = item.querySelector('.q-explanation')?.value.trim() || '';
    const rawOpts = [...item.querySelectorAll('[class*="q-opt-"]')].map(el => el.value.trim());
    const opts = rawOpts.map(o => stripAnswerMarker(o));
    const correct = parseInt(item.dataset.correct || '-1', 10);
    const fail = (msg) => ({ error: `Câu ${i + 1}: ${msg}`, questionIndex: i });
    if (!qText) return fail('thiếu nội dung câu hỏi.');
    if (opts.length < 2 || opts.some(o => !o)) return fail('thiếu phương án (cần đủ A–' + 'ABCDE'[opts.length - 1] + ').');
    if (!item.dataset.correctChosen || correct < 0 || correct >= opts.length) return fail('chưa chọn đáp án đúng (bấm nút chữ cái cạnh phương án đúng).');
    const normOpts = opts.map(o => o.toLowerCase().replace(/\s+/g, ' '));
    if (new Set(normOpts).size !== normOpts.length) return fail('có hai phương án trùng nhau.');
    if (rawOpts.some(hasAnswerMarker)) warnings.push(`Câu ${i + 1}: phương án còn dấu * đánh dấu đáp án — hệ thống sẽ tự bỏ dấu khi lưu.`);
    const promptKey = qText.toLowerCase().replace(/\s+/g, ' ');
    if (seenPrompts.has(promptKey)) warnings.push(`Câu ${i + 1}: trùng nội dung với một câu trước đó.`);
    seenPrompts.add(promptKey);
    if (isListeningQuestion(qText) && !audioUrl) warnings.push(`Câu ${i + 1}: câu nghe nhưng chưa gắn link audio.`);
    if ((imageUrl && !/^https?:\/\//i.test(imageUrl)) || (audioUrl && !/^https?:\/\//i.test(audioUrl))) {
      return fail('link ảnh/audio phải bắt đầu bằng http:// hoặc https://');
    }
    questions.push({
      text: qText, options: opts, correct, imageUrl, audioUrl, explanation,
      chapter: item.querySelector('.q-chapter')?.value.trim() || '',
      topic: item.querySelector('.q-topic')?.value.trim() || '',
      difficulty: item.querySelector('.q-difficulty')?.value || ''
    });
  }
  if (questions.length === 0) return { error: 'Đề thi trống — cần ít nhất 1 câu hỏi.', questionIndex: -1 };
  return { questions, warnings };
}

function focusBuilderQuestion(index) {
  const item = document.querySelectorAll('.question-item')[index];
  if (item) {
    item.scrollIntoView({ behavior: 'smooth', block: 'center' });
    item.classList.add('ring-2', 'ring-rose-400');
    setTimeout(() => item.classList.remove('ring-2', 'ring-rose-400'), 2400);
  }
}

// --- Nháp soạn đề tự động ---
let examDraftSaveTimer = null;
function examDraftKey() {
  return `dtgetsinh_exam_builder_draft_${currentUser?.uid || 'guest'}_${editingExamId || 'new'}`;
}
function scheduleExamDraftSave() {
  clearTimeout(examDraftSaveTimer);
  examDraftSaveTimer = setTimeout(saveExamBuilderDraft, 700);
}
function saveExamBuilderDraft() {
  try {
    const title = document.getElementById('exam-title')?.value || '';
    const items = [...document.querySelectorAll('.question-item')].map(item => ({
      text: item.querySelector('.q-text')?.value || '',
      options: [...item.querySelectorAll('[class*="q-opt-"]')].map(el => el.value || ''),
      correct: item.dataset.correctChosen ? parseInt(item.dataset.correct, 10) : null,
      imageUrl: item.querySelector('.q-img-url')?.value || '',
      audioUrl: item.querySelector('.q-audio-url')?.value || '',
      explanation: item.querySelector('.q-explanation')?.value || '',
      chapter: item.querySelector('.q-chapter')?.value || '',
      topic: item.querySelector('.q-topic')?.value || '',
      difficulty: item.querySelector('.q-difficulty')?.value || ''
    }));
    const hasContent = title.trim() || items.some(q => q.text.trim() || q.options.some(o => o.trim()));
    const statusEl = document.getElementById('exam-draft-status');
    if (!hasContent) {
      localStorage.removeItem(examDraftKey());
      if (statusEl) statusEl.textContent = '';
      return;
    }
    localStorage.setItem(examDraftKey(), JSON.stringify({
      title,
      folder: document.getElementById('exam-folder')?.value || '',
      duration: document.getElementById('exam-duration')?.value || 45,
      questions: items,
      savedAt: Date.now()
    }));
    if (statusEl) statusEl.textContent = `💾 Đã lưu nháp tự động lúc ${new Date().toLocaleTimeString('vi-VN')}`;
  } catch (_) {}
}
function restoreExamBuilderDraft() {
  try {
    const raw = localStorage.getItem(examDraftKey());
    if (!raw) return false;
    const draft = JSON.parse(raw);
    if (!draft || !Array.isArray(draft.questions) || draft.questions.length === 0) return false;
    if (Date.now() - (draft.savedAt || 0) > 7 * 86400000) return false;
    const titleEl = document.getElementById('exam-title');
    if (titleEl && !titleEl.value) titleEl.value = draft.title || '';
    const folderEl = document.getElementById('exam-folder');
    if (folderEl && !folderEl.value) folderEl.value = draft.folder || '';
    const durationEl = document.getElementById('exam-duration');
    if (durationEl && draft.duration) durationEl.value = draft.duration;
    if (questionsBuilder) {
      questionsBuilder.innerHTML = '';
      draft.questions.forEach(q => themKhungCauHoi(q));
    }
    const statusEl = document.getElementById('exam-draft-status');
    if (statusEl) statusEl.textContent = `↩ Đã khôi phục nháp lưu lúc ${new Date(draft.savedAt).toLocaleString('vi-VN')}`;
    return true;
  } catch (_) { return false; }
}
function clearExamBuilderDraft() {
  try { localStorage.removeItem(examDraftKey()); } catch (_) {}
  const statusEl = document.getElementById('exam-draft-status');
  if (statusEl) statusEl.textContent = '';
}
['exam-title', 'exam-folder', 'exam-duration'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', scheduleExamDraftSave);
});

document.getElementById('btn-preview-exam')?.addEventListener('click', async () => {
  const title = document.getElementById('exam-title')?.value.trim() || 'Đề xem trước';
  const result = collectBuilderQuestions({ forPreview: true });
  if (result.error) {
    await showGlassModal({ title: 'Đề chưa hợp lệ', message: result.error, icon: '⚠️' });
    focusBuilderQuestion(result.questionIndex);
    return;
  }
  vaoPhongThiThang(
    { id: 'preview', title: `👀 Xem trước: ${title}`, duration: parseInt(document.getElementById('exam-duration')?.value, 10) || 45, isPreview: true, questions: result.questions },
    false, false, 'practice'
  );
});

document.getElementById('btn-download-template')?.addEventListener('click', () => {
  const template = [
    '# Tên đề thi của cậu',
    '',
    'Câu 1: Nội dung câu hỏi?',
    'Chương: Tên chương (tùy chọn, để báo cáo điểm yếu)',
    'Chủ đề: Tên chủ đề (tùy chọn)',
    'Độ khó: Trung bình',
    'A. Phương án A',
    'B. Phương án B',
    '*C. Phương án đúng (đánh dấu * ở đầu)',
    'D. Phương án D',
    'Giải thích: Vì sao đáp án đúng...',
    '',
    'Câu 2: You will hear a conversation. What does the man mean?',
    'A. ...',
    '*B. ...',
    'C. ...',
    'D. ...',
    'Giải thích: ...',
    '',
    '<!-- Câu nghe nhớ gắn link audio ở khung soạn đề sau khi tải file lên. -->'
  ].join('\n');
  const blob = new Blob([template], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'mau-soan-de-dtgetsinh.md';
  a.click();
  URL.revokeObjectURL(url);
});

const btnSaveExam = document.getElementById('btn-save-exam');
if (btnSaveExam) {
  btnSaveExam.onclick = async () => {
    if (!currentUser) {
      await showGlassModal({ title: "Chưa đăng nhập", message: "cậu đăng nhập trước khi lưu đề thi nha!", icon: "⚠️" });
      return;
    }

    const title = document.getElementById('exam-title')?.value.trim() || '';
    const folder = document.getElementById('exam-folder')?.value.trim().replace(/\s+/g, ' ') || "Chưa phân loại";
    const duration = parseInt(document.getElementById('exam-duration')?.value, 10) || 45;
    const shuffleQuestions = Boolean(document.getElementById('opt-shuffle-questions')?.checked);
    const shuffleAnswers = Boolean(document.getElementById('opt-shuffle-answers')?.checked);
    const notifyEmail = document.getElementById('notify-email-input')?.value.trim() || '';
    if (notifyEmail) {
      lastEmailRecipient = notifyEmail;
      localStorage.setItem('dtgetsinh_notify_email', notifyEmail);
    }

    if (!title) {
      await showGlassModal({ title: "Thiếu tên đề thi", message: "cậu nhập tên đề thi trước khi lưu nha!", icon: "⚠️" });
      return;
    }

    const collected = collectBuilderQuestions();
    if (collected.error) {
      await showGlassModal({ title: 'Đề chưa hợp lệ', message: collected.error, icon: '⚠️' });
      focusBuilderQuestion(collected.questionIndex);
      return;
    }
    if (collected.warnings.length > 0) {
      const proceed = await showGlassModal({
        title: 'Đề có điểm cần kiểm tra',
        message: collected.warnings.map(w => `• ${escHtml(w)}`).join('<br>') + '<br><br>Vẫn lưu đề chứ cậu?',
        icon: '⚠️', isConfirm: true, confirmText: 'Vẫn lưu', cancelText: 'Quay lại sửa'
      });
      if (!proceed) return;
    }
    const questions = collected.questions;

    const saveTextEl = document.getElementById('btn-save-exam-text');
    if (saveTextEl) saveTextEl.innerText = "⏳ đang lưu lên đám mây...";
    btnSaveExam.disabled = true;

    try {
      let savedId = editingExamId;
      if (!rememberExamFolder(folder)) {
        throw new Error('Không thể lưu tên thư mục vào trình duyệt này.');
      }

      if (editingExamId) {
        await updateDoc(doc(db, "exams", editingExamId), {
          title,
          folder,
          duration,
          questions,
          shuffleQuestions,
          shuffleAnswers,
          updatedAt: serverTimestamp()
        });

        const examUrl = `${window.location.origin}${window.location.pathname}?exam=${savedId}`;
        await showGlassModal({
          title: "Đã cập nhật đề thi!",
          message: `đề <strong>"${title}"</strong> (ngăn <strong>${folder}</strong> • ${questions.length} câu) đã được cập nhật thành công!`,
          icon: "✅",
          confirmText: "Xem danh sách đề",
          emailPayload: {
            to: notifyEmail,
            subject: `[dtgetSinh] Cập nhật đề thi: ${title}`,
            body: `Chào bạn,\n\nĐề thi "${title}" (${questions.length} câu - ${duration} phút) vừa được cập nhật nội dung mới trên dtgetSinh.\n\nLink vào làm bài:\n${examUrl}`
          }
        });
      } else {
        const docRef = await addDoc(collection(db, "exams"), {
          title,
          folder,
          duration,
          questions,
          shuffleQuestions,
          shuffleAnswers,
          authorName: currentUser?.displayName || currentUser?.email || 'Người dùng',
          authorId: currentUser?.uid || '',
          createdAt: serverTimestamp()
        });
        savedId = docRef.id;

        const examUrl = `${window.location.origin}${window.location.pathname}?exam=${savedId}`;
        await showGlassModal({
          title: "Xuất bản thành công!",
          message: `đề thi <strong>"${title}"</strong> đã lưu vào ngăn <strong>"${folder}"</strong> (${questions.length} câu). bấm <strong>Gửi Email</strong> hoặc <strong>Copy link</strong> để chia sẻ ngay!`,
          icon: '<img src="avatar.png" class="w-full h-full object-cover" onerror="this.outerHTML=\'🎉\'">',
          confirmText: "Xem danh sách đề",
          emailPayload: {
            to: notifyEmail,
            subject: `[dtgetSinh] Đề thi mới: ${title}`,
            body: `Chào bạn,\n\nĐề thi trắc nghiệm mới "${title}" (${questions.length} câu - ${duration} phút) vừa được xuất bản trên dtgetSinh.\n\nLink vào làm bài ngay:\n${examUrl}\n\nChúc bạn làm bài tốt!`
          }
        });
      }

      activeFolderFilter = folder;
      clearExamBuilderDraft();
      resetKhungSoanDeMoi();
      switchDashboardTab('exams');
      await taiDanhSachDeThi();
    } catch (err) {
      await showGlassModal({ title: "Lỗi lưu đề thi", message: err.message, icon: "❌" });
    } finally {
      btnSaveExam.disabled = false;
      capNhatTrangThaiCheDoSoan();
    }
  };
}

// =========================================================
// MỤC 1: NGĂN THƯ MỤC + TẢI & LỌC DANH SÁCH ĐỀ ĐÃ SOẠN
// =========================================================
function getNormalizedFolder(exam) {
  return (exam.folder && exam.folder.trim())
    ? exam.folder.trim().replace(/\s+/g, ' ')
    : "Chưa phân loại";
}

function updateFolderDatalistAndTabs() {
  const folderCounts = {};
  allCachedExams.forEach(ex => {
    const f = getNormalizedFolder(ex);
    folderCounts[f] = (folderCounts[f] || 0) + 1;
  });
  const foldersForTabs = new Set([...Object.keys(folderCounts), ...savedExamFolders]);

  const datalistEl = document.getElementById('folder-suggestions');
  if (datalistEl) {
    const allKnownFolders = Array.from(new Set([
      ...DEFAULT_FOLDERS,
      ...foldersForTabs
    ]));
    datalistEl.innerHTML = allKnownFolders
      .filter(folder => folder !== "Chưa phân loại")
      .map(f => `<option value="${f.replace(/"/g, '&quot;')}">`)
      .join('');
  }

  if (activeFolderFilter !== 'ALL' && !foldersForTabs.has(activeFolderFilter)) {
    activeFolderFilter = 'ALL';
  }

  const bar = document.getElementById('folder-tabs-bar');
  if (!bar) return;
  bar.innerHTML = "";

  const createTabBtn = (folderKey, labelText, count) => {
    const isActive = activeFolderFilter === folderKey;
    const btn = document.createElement('button');
    btn.type = "button";
    btn.className = isActive
      ? "liquid-pill liquid-pill-active px-3.5 py-1.5 rounded-xl text-xs font-bold text-white text-crisp flex items-center gap-1.5"
      : "liquid-pill px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white/85 text-crisp flex items-center gap-1.5";
    btn.innerHTML = `<span>${isActive ? '📂' : '📁'} ${labelText}</span><span class="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px]">${count}</span>`;
    if (folderKey !== 'ALL' && folderKey !== 'Chưa phân loại') {
      const del = document.createElement('span');
      del.textContent = '✕';
      del.title = `Xóa thư mục ${folderKey}`;
      del.className = 'ml-0.5 px-1 rounded-full hover:bg-rose-200 hover:text-rose-700 cursor-pointer';
      del.onclick = async (e) => {
        e.stopPropagation();
        const examsIn = allCachedExams.filter(ex => getNormalizedFolder(ex) === folderKey);
        const ok = await showGlassModal({
          title: 'Xóa thư mục?',
          message: examsIn.length
            ? `Xóa thư mục <strong>${folderKey}</strong> hả cậu? ${examsIn.length} đề trong đó sẽ chuyển về <strong>Chưa phân loại</strong>, không mất đề đâu.`
            : `Xóa thư mục trống <strong>${folderKey}</strong> hả cậu?`,
          icon: '🗑️', isConfirm: true, confirmText: 'Xóa luôn', cancelText: 'Giữ lại'
        });
        if (!ok) return;
        try {
          for (const ex of examsIn) await updateDoc(doc(db, 'exams', ex.id), { folder: 'Chưa phân loại' });
          savedExamFolders = savedExamFolders.filter(f => f !== folderKey);
          saveSavedExamFolders();
          if (activeFolderFilter === folderKey) activeFolderFilter = 'ALL';
          await taiDanhSachDeThi();
        } catch (err) {
          await showGlassModal({ title: 'Lỗi xóa thư mục', message: err.message, icon: '❌' });
        }
      };
      btn.appendChild(del);
    }
    btn.onclick = () => {
      activeFolderFilter = folderKey;
      updateFolderDatalistAndTabs();
      renderFilteredExams();
    };
    return btn;
  };

  bar.appendChild(createTabBtn('ALL', 'Tất cả đề', allCachedExams.length));

  [...foldersForTabs].filter(folder => folder !== "Chưa phân loại").sort((a, b) => {
    if (a === "Chưa phân loại") return 1;
    if (b === "Chưa phân loại") return -1;
    return a.localeCompare(b, 'vi');
  }).forEach(folderName => {
    bar.appendChild(createTabBtn(folderName, folderName, folderCounts[folderName] || 0));
  });
  if (foldersForTabs.has("Chưa phân loại")) {
    bar.appendChild(createTabBtn("Chưa phân loại", "Chưa phân loại", folderCounts["Chưa phân loại"] || 0));
  }
}

function moChuyenThuMucNhanh(examId, examData) {
  const overlay = document.getElementById('move-folder-overlay');
  const box = document.getElementById('move-folder-box');
  const inputEl = document.getElementById('move-folder-input');
  const chipsEl = document.getElementById('move-folder-quick-chips');
  const examNameEl = document.getElementById('move-folder-exam-name');

  if (!overlay || !box || !inputEl || !chipsEl) return;

  if (examNameEl) examNameEl.innerText = `"${examData.title}"`;
  inputEl.value = examData.folder && examData.folder !== "Chưa phân loại" ? examData.folder : "";

  const existingFolders = Array.from(new Set([
    ...DEFAULT_FOLDERS,
    ...allCachedExams.map(e => getNormalizedFolder(e)).filter(f => f !== "Chưa phân loại")
  ]));

  chipsEl.innerHTML = "";
  existingFolders.forEach(fName => {
    const chip = document.createElement('button');
    chip.type = "button";
    chip.className = "liquid-pill px-2.5 py-1 rounded-lg text-[11px] font-medium text-sky-200 text-crisp";
    chip.innerText = `📂 ${fName}`;
    chip.onclick = () => { inputEl.value = fName; };
    chipsEl.appendChild(chip);
  });

  box.classList.remove('card-entrance');
  void box.offsetWidth;
  box.classList.add('card-entrance');
  overlay.classList.remove('hidden');

  const btnCancelMove = document.getElementById('btn-move-folder-cancel');
  if (btnCancelMove) {
    btnCancelMove.onclick = () => {
      overlay.classList.add('hidden');
    };
  }

  const btnSaveMove = document.getElementById('btn-move-folder-save');
  if (btnSaveMove) {
    btnSaveMove.onclick = async () => {
      const newFolder = inputEl.value.trim().replace(/\s+/g, ' ') || "Chưa phân loại";
      btnSaveMove.innerText = "⏳ đang chuyển...";
      btnSaveMove.disabled = true;
      try {
        if (!rememberExamFolder(newFolder)) {
          throw new Error('Không thể lưu tên thư mục vào trình duyệt này.');
        }
        await updateDoc(doc(db, "exams", examId), { folder: newFolder });
        overlay.classList.add('hidden');
        activeFolderFilter = newFolder;
        await taiDanhSachDeThi();
      } catch (err) {
        await showGlassModal({ title: "Lỗi chuyển thư mục", message: err.message, icon: "❌" });
      } finally {
        btnSaveMove.innerText = "Lưu thư mục";
        btnSaveMove.disabled = false;
      }
    };
  }
}

function examResultStats(examId) {
  const mine = allCachedResults.filter(r => r.examId === examId);
  if (!mine.length) return null;
  const best = Math.max(...mine.map(r => Number(r.score) || 0));
  const last = mine.reduce((a, b) => ((b.timestampMs || 0) > (a.timestampMs || 0) ? b : a));
  return { attempts: mine.length, best, lastAt: last.timestampMs || 0, lastScore: Number(last.score) || 0 };
}

async function taiCacheKetQua() {
  try {
    if (!currentUser) { allCachedResults = []; return allCachedResults; }
    const snap = await getDocs(query(collection(db, "results"), where("userId", "==", currentUser.uid)));
    const records = [];
    snap.forEach(d => records.push({ id: d.id, ...d.data() }));
    records.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    allCachedResults = records;
  } catch (_) { /* giữ cache cũ */ }
  return allCachedResults;
}

function renderFilteredExams() {
  const listEl = document.getElementById('exams-list');
  if (!listEl) return;
  const keyword = document.getElementById('search-exam-input')?.value.trim().toLowerCase() || '';
  const sortMode = document.getElementById('exam-sort-select')?.value || 'recent';
  const statusFilter = document.getElementById('exam-status-filter')?.value || 'ALL';
  document.getElementById('btn-clear-search-exam')?.classList.toggle('hidden', !keyword);

  // Fuse.js: tìm mờ, gõ sai/thiếu dấu vẫn ra đề. Chỉ tải CDN khi thật sự tìm kiếm.
  let fuzzyIds = null;
  if (keyword && !window.Fuse) {
    loadCdnOnce('fuse', 'https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js')
      .then(() => renderFilteredExams()).catch(() => {});
  }
  if (keyword && window.Fuse) {
    const norm = (t) => String(t || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[-_]+/g, ' ');
    const pool = allCachedExams.map(ex => ({
      id: ex.id,
      hay: norm(`${ex.title || ''} ${getNormalizedFolder(ex)} ${ex.authorName || ''}`)
    }));
    const fuse = new window.Fuse(pool, { keys: ['hay'], threshold: 0.4, ignoreLocation: true });
    fuzzyIds = new Set(fuse.search(norm(keyword)).map(r => r.item.id));
    // Khớp từng từ không dấu cũng tính, vd "xuong khop" khớp "de-50-cau-xuong-khop".
    const words = norm(keyword).split(/\s+/).filter(Boolean);
    pool.forEach(item => {
      if (words.every(w => item.hay.includes(w))) fuzzyIds.add(item.id);
    });
  }
  const filtered = allCachedExams.filter(ex => {
    const matchFolder = activeFolderFilter === 'ALL' || getNormalizedFolder(ex) === activeFolderFilter;
    const hay = `${ex.title || ''} ${getNormalizedFolder(ex)} ${ex.authorName || ''}`.toLowerCase();
    const matchKeyword = !keyword || hay.includes(keyword) || (fuzzyIds && fuzzyIds.has(ex.id));
    const stats = examResultStats(ex.id);
    const matchStatus = statusFilter === 'ALL'
      || (statusFilter === 'done' && stats)
      || (statusFilter === 'not-done' && !stats)
      || (statusFilter === 'mine' && currentUser && ex.authorId === currentUser.uid);
    return matchFolder && matchKeyword && matchStatus;
  });
  filtered.sort((a, b) => {
    if (sortMode === 'name') return (a.title || '').localeCompare(b.title || '', 'vi');
    if (sortMode === 'best') return (examResultStats(b.id)?.best ?? -1) - (examResultStats(a.id)?.best ?? -1);
    if (sortMode === 'not-done') return (examResultStats(a.id) ? 1 : 0) - (examResultStats(b.id) ? 1 : 0);
    const ta = a.createdAt?.seconds || a.updatedAt?.seconds || 0;
    const tb = b.createdAt?.seconds || b.updatedAt?.seconds || 0;
    return tb - ta;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-5 rounded-2xl panel-glass text-center space-y-2.5 md:col-span-2">
        <p class="text-xs text-white/85 text-crisp">${keyword ? `Không tìm thấy đề nào khớp “${escHtml(keyword)}”.` : 'Chưa có đề thi nào trong ngăn thư mục này.'}</p>
        ${keyword ? '<button type="button" id="btn-clear-search-empty" class="liquid-pill px-4 py-2 rounded-xl text-xs font-bold text-sky-200 text-crisp">✕ Xóa từ khóa</button>' : ''}
      </div>`;
    document.getElementById('btn-clear-search-empty')?.addEventListener('click', () => {
      const input = document.getElementById('search-exam-input');
      if (input) input.value = '';
      renderFilteredExams();
    });
    return;
  }

  listEl.innerHTML = "";
  filtered.forEach((data) => {
    const examId = data.id;
    const folderName = getNormalizedFolder(data);
    const hasExp = (data.questions || []).some(q => q.explanation && q.explanation.trim());
    const canManage = Boolean(currentUser && data.authorId === currentUser.uid);

    const card = document.createElement('div');
    card.className = "liquid-pill p-4 rounded-2xl flex flex-col justify-between gap-3";
    const st = examResultStats(examId);
    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2">
          <h4 class="text-[15px] font-extrabold text-white leading-snug text-crisp">${escHtml(data.title)}</h4>
          ${canManage ? `
            <details class="relative shrink-0">
              <summary class="list-none cursor-pointer px-2 py-1 rounded-lg text-white/80 hover:bg-white/10 font-extrabold" title="Tùy chọn đề" aria-label="Tùy chọn đề">···</summary>
              <div class="absolute right-0 top-full mt-1 z-20 w-40 p-1.5 rounded-xl bg-slate-900/95 border border-white/20 shadow-xl space-y-0.5">
                <button class="btn-move-folder block w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-sky-200 hover:bg-white/10 text-crisp">📂 Chuyển ngăn</button>
                <button class="btn-edit-exam block w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-amber-200 hover:bg-white/10 text-crisp">✏️ Sửa đề</button>
                <button class="btn-del-exam block w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 hover:bg-white/10 text-crisp">🗑️ Xóa đề</button>
              </div>
            </details>
          ` : ''}
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button class="btn-start-exam liquid-btn-primary flex-1 py-2.5 rounded-xl text-xs font-bold text-white text-crisp">
          🚀 Vào làm bài
        </button>
        <button class="btn-copy-link liquid-pill px-3 py-2.5 rounded-xl text-xs font-medium text-white text-crisp" title="Copy link gửi cho người khác cùng làm">🔗</button>
      </div>
    `;

    const startBtn = card.querySelector('.btn-start-exam');
    if (startBtn) startBtn.onclick = () => moChonCheDoVaTronDe(examId, data);

    const copyBtn = card.querySelector('.btn-copy-link');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const shareUrl = `${window.location.origin}${window.location.pathname}?exam=${examId}`;
        try {
          await navigator.clipboard?.writeText(shareUrl);
        } catch (_) {}
        await showGlassModal({
          title: "Đã sao chép link làm bài!",
          message: `gửi đường dẫn này cho người khác — họ mở lên là chọn chế độ Thi thật hoặc Luyện tập và làm bài được ngay:\n\n<span class="text-sky-300 select-all">${shareUrl}</span>`,
          icon: "🔗",
          confirmText: "Đã hiểu",
          emailPayload: {
            to: lastEmailRecipient,
            subject: `[dtgetSinh] Mời làm đề: ${data.title}`,
            body: `Chào bạn,\n\nMời bạn vào làm đề "${data.title}" (${(data.questions || []).length} câu) tại:\n${shareUrl}`
          }
        });
      };
    }

    const moveBtn = card.querySelector('.btn-move-folder');
    if (moveBtn) moveBtn.onclick = () => moChuyenThuMucNhanh(examId, data);

    const editBtn = card.querySelector('.btn-edit-exam');
    if (editBtn) editBtn.onclick = () => moChinhSuaDeThi(examId, data);

    const delBtn = card.querySelector('.btn-del-exam');
    if (delBtn) {
      delBtn.onclick = async () => {
        const ok = await showGlassModal({
          title: "Xác nhận xóa đề thi",
          message: `cậu có chắc chắn muốn xóa vĩnh viễn đề <strong>"${data.title}"</strong> không?`,
          icon: "🗑️",
          isConfirm: true,
          confirmText: "Xóa đề",
          cancelText: "Giữ lại"
        });
        if (ok) {
          if (!rememberExamFolder(getNormalizedFolder(data))) {
            await showGlassModal({
              title: "Không thể giữ thư mục",
              message: "Chưa xóa đề thi vì không thể lưu thư mục vào trình duyệt này.",
              icon: "⚠️"
            });
            return;
          }
          if (editingExamId === examId) resetKhungSoanDeMoi();
          const backup = { ...data };
          delete backup.id;
          await deleteDoc(doc(db, "exams", examId));
          await taiDanhSachDeThi();
          const undo = await showGlassModal({
            title: "Đã xóa đề thi",
            message: `Đề <strong>"${escHtml(data.title)}"</strong> đã bị xóa. Bấm nhầm thì hoàn tác ngay nha!`,
            icon: "🗑️",
            isConfirm: true,
            confirmText: "↩ Hoàn tác",
            cancelText: "Đã hiểu"
          });
          if (undo) {
            await addDoc(collection(db, "exams"), { ...backup, restoredAt: serverTimestamp() });
            await taiDanhSachDeThi();
          }
        }
      };
    }
    listEl.appendChild(card);
  });
}

async function taiDanhSachDeThi() {
  const listEl = document.getElementById('exams-list');
  if (!listEl) return;
  listEl.innerHTML = `<p class="text-xs text-white/75 text-crisp">⏳ Đang tải danh sách đề thi...</p>`;
  try {
    // Đề riêng tư mặc định: chỉ tải đề của mình + đề được bật chia sẻ.
    const queries = [query(collection(db, "exams"), where("shared", "==", true))];
    if (currentUser) queries.push(query(collection(db, "exams"), where("authorId", "==", currentUser.uid)));
    const snaps = await Promise.all(queries.map((q) => getDocs(q)));
    const byId = new Map();
    snaps.forEach((snap) => snap.forEach((docSnap) => byId.set(docSnap.id, { id: docSnap.id, ...docSnap.data() })));
    allCachedExams = [...byId.values()];
    allCachedExams
      .filter(exam => exam.authorId === currentUser?.uid)
      .forEach(exam => rememberExamFolder(getNormalizedFolder(exam)));
    updateFolderDatalistAndTabs();
    renderFilteredExams();
    if (typeof syncFoldersFromExamsFn === 'function') {
      syncFoldersFromExamsFn(allCachedExams);
    }
  } catch (err) {
    listEl.innerHTML = `<p class="text-xs text-rose-300 text-crisp">❌ Lỗi tải đề: ${err.message}</p>`;
  }
}

const searchExamInput = document.getElementById('search-exam-input');
if (searchExamInput) searchExamInput.oninput = () => renderFilteredExams();
document.getElementById('btn-clear-search-exam')?.addEventListener('click', () => {
  if (searchExamInput) searchExamInput.value = '';
  renderFilteredExams();
  searchExamInput?.focus();
});
document.getElementById('exam-sort-select')?.addEventListener('change', () => renderFilteredExams());
document.getElementById('exam-status-filter')?.addEventListener('change', () => renderFilteredExams());

const btnRefreshExams = document.getElementById('btn-refresh-exams');
if (btnRefreshExams) btnRefreshExams.onclick = () => taiDanhSachDeThi();

// =========================================================
// MỤC 3: LỊCH SỬ & KẾT QUẢ LÀM BÀI
// =========================================================
function renderHistoryDetail() {
  const box = document.getElementById('history-detail');
  if (!box || !historyDetailRecord) return;
  const r = historyDetailRecord;
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="p-4 sm:p-5 rounded-3xl panel-glass border border-sky-300/30 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 class="text-sm font-extrabold text-white text-crisp">${escHtml(r.examTitle || 'Bài làm')}</h4>
          <p class="text-[11px] text-white/75 text-crisp">${r.mode === 'practice' ? '📖 Luyện tập' : '🎯 Thi thật'} • ${r.timestampMs ? new Date(r.timestampMs).toLocaleString('vi-VN') : ''} • Đúng ${r.correctCount}/${r.totalQuestions}</p>
        </div>
        <button type="button" id="btn-close-history-detail" class="liquid-pill px-3.5 py-2 rounded-xl text-xs font-bold text-white text-crisp">✕ Đóng</button>
      </div>
      <div id="history-detail-body"></div>
    </div>`;
  const body = box.querySelector('#history-detail-body');
  body.innerHTML = renderResultReview(r, historyDetailFilter);
  bindResultReviewFilters(body, (f) => { historyDetailFilter = f; renderHistoryDetail(); });
  renderMathIn(body);
  box.querySelector('#btn-close-history-detail').onclick = () => {
    historyDetailRecord = null;
    box.classList.add('hidden');
    box.innerHTML = '';
  };
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function taiLichSuLamBai() {
  const histEl = document.getElementById('history-list');
  if (!histEl) return;
  histEl.innerHTML = `<p class="text-xs text-white/75 text-crisp">⏳ Đang tải lịch sử làm bài...</p>`;
  try {
    const records = await taiCacheKetQua();
    renderWeaknessReport();
    if (records.length === 0) {
      histEl.innerHTML = `<p class="text-xs text-white/80 text-crisp">Chưa có bài làm nào được ghi nhận.</p>`;
      return;
    }
    histEl.innerHTML = "";
    records.slice(0, 30).forEach(r => {
      const dateStr = r.timestampMs ? new Date(r.timestampMs).toLocaleString('vi-VN') : '';
      const hasDetail = Array.isArray(r.questions) && r.questions.length > 0;
      const row = document.createElement('div');
      row.className = "liquid-pill p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3";
      row.innerHTML = `
        <div>
          <div class="flex items-center gap-2">
            <span class="text-[10px] px-2 py-0.5 rounded-full ${r.mode === 'practice' ? 'bg-amber-400/25 text-amber-200 border border-amber-300/40' : 'bg-emerald-400/25 text-emerald-200 border border-emerald-300/40'} font-semibold text-crisp">
              ${r.mode === 'practice' ? '📖 Luyện tập' : '🎯 Thi thật'}
            </span>
            <span class="text-[11px] text-white/70 text-crisp">${dateStr}</span>
          </div>
          <h4 class="text-sm font-bold text-white mt-1 text-crisp">${escHtml(r.examTitle || '')}</h4>
          <p class="text-[11px] text-white/80 text-crisp">Đúng ${r.correctCount}/${r.totalQuestions} câu${r.percent !== undefined ? ` (${r.percent}%)` : ''} • Rời tab: ${r.tabSwitches || 0} lần${hasDetail ? '' : ' • bài cũ chưa có chi tiết'}</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-lg font-extrabold text-sky-300 text-crisp">${r.mode === 'practice' ? `${r.correctCount}/${r.totalQuestions}` : `${r.score} đ`}</span>
          <button type="button" class="btn-history-detail liquid-pill px-3.5 py-2 rounded-xl text-xs font-bold text-sky-200 text-crisp">👀 Xem lại</button>
          <button type="button" class="btn-history-delete liquid-pill px-3 py-2 rounded-xl text-xs font-bold text-rose-300 border-rose-300/40 text-crisp" title="Xóa lượt làm bài này khỏi Firebase">🗑️</button>
        </div>
      `;
      row.querySelector('.btn-history-detail').onclick = () => {
        historyDetailRecord = r;
        historyDetailFilter = 'all';
        renderHistoryDetail();
      };
      row.querySelector('.btn-history-delete').onclick = async () => {
        const ok = await showGlassModal({
          title: 'Xóa lượt làm bài này?',
          message: `Kết quả đề <strong>"${escHtml(r.examTitle || '')}"</strong> sẽ bị xóa khỏi Firebase để đỡ tốn dữ liệu. Không khôi phục được nha cậu.`,
          icon: '🗑️', isConfirm: true, confirmText: 'Xóa luôn', cancelText: 'Giữ lại'
        });
        if (!ok) return;
        try {
          await deleteDoc(doc(db, 'results', r.id));
          allCachedResults = allCachedResults.filter(x => x.id !== r.id);
          if (historyDetailRecord?.id === r.id) {
            historyDetailRecord = null;
            const box = document.getElementById('history-detail');
            if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
          }
          renderWeaknessReport();
          renderFilteredExams();
          taiLichSuLamBai();
        } catch (err) {
          await showGlassModal({ title: 'Chưa xóa được', message: escHtml(err.message), icon: '⚠️' });
        }
      };
      histEl.appendChild(row);
    });
  } catch (err) {
    histEl.innerHTML = `<p class="text-xs text-rose-300 text-crisp">❌ Lỗi tải lịch sử: ${escHtml(err.message)}</p>`;
  }
}

document.getElementById('btn-delete-all-history')?.addEventListener('click', async () => {
  const records = await taiCacheKetQua();
  if (records.length === 0) {
    await showGlassModal({ title: 'Lịch sử đang trống', message: 'Chưa có lượt làm bài nào để xóa đâu cậu.', icon: '🌸' });
    return;
  }
  const ok = await showGlassModal({
    title: 'Xóa toàn bộ lịch sử?',
    message: `Toàn bộ <strong>${records.length} lượt làm bài</strong> của cậu sẽ bị xóa khỏi Firebase để đỡ tốn dữ liệu. Điểm yếu theo chủ đề cũng mất theo. Không khôi phục được nha.`,
    icon: '🗑️', isConfirm: true, confirmText: 'Xóa tất cả', cancelText: 'Giữ lại'
  });
  if (!ok) return;
  try {
    for (const r of records) {
      await deleteDoc(doc(db, 'results', r.id));
    }
    allCachedResults = [];
    historyDetailRecord = null;
    const box = document.getElementById('history-detail');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
    renderWeaknessReport();
    renderFilteredExams();
    taiLichSuLamBai();
  } catch (err) {
    await showGlassModal({ title: 'Chưa xóa hết được', message: escHtml(err.message), icon: '⚠️' });
    taiLichSuLamBai();
  }
});

const btnRefreshHistory = document.getElementById('btn-refresh-history');
if (btnRefreshHistory) btnRefreshHistory.onclick = () => taiLichSuLamBai();

// =========================================================
// KHỞI ĐỘNG & KIỂM TRA LINK THI TRỰC TIẾP
// =========================================================
let handledShareDeckKey = null;

async function nhanBoTheTuLinkChiaSe() {
  const url = new URL(window.location.href);
  const shareId = url.searchParams.get('shareDeck');
  const hashMatch = (url.hash || '').match(/(?:^#|&)d=([A-Za-z0-9\-_]+)/);
  const inlineEncoded = hashMatch ? hashMatch[1] : null;

  if (!shareId && !inlineEncoded) return false;
  const dedupKey = `${shareId || ''}_${(inlineEncoded || '').slice(0, 24)}`;
  if (handledShareDeckKey === dedupKey) return true;
  handledShareDeckKey = dedupKey;

  let sharedData = null;

  // Ưu tiên 1: Đọc từ Firestore collection sharedDecks
  if (shareId) {
    try {
      const snap = await getDoc(doc(db, 'sharedDecks', shareId));
      if (snap.exists()) {
        sharedData = snap.data();
      }
    } catch (err) {
      console.warn('Lỗi đọc sharedDecks từ Firestore:', err);
    }
  }

  // Ưu tiên 2: Giải mã trực tiếp từ URL hash (#d=...) nếu Firestore không đọc được
  if (!sharedData && inlineEncoded) {
    const decoded = decodeSharePayloadFromBase64(inlineEncoded);
    if (decoded && Array.isArray(decoded.i)) {
      sharedData = {
        title: decoded.t || 'Bộ thẻ được chia sẻ',
        items: decoded.i.map(arr => ({
          front: arr[0] || '',
          back: arr[1] || '',
          ipa: arr[2] || '',
          explanation: arr[3] || '',
          topic: arr[4] || 'Unit 1',
          imageUrl: arr[5] || ''
        }))
      };
    }
  }

  // Xóa tham số trên thanh địa chỉ để F5 không bị hỏi lại
  try {
    url.searchParams.delete('shareDeck');
    if (hashMatch) url.hash = '';
    window.history.replaceState({}, document.title, url.pathname + (url.search || ''));
  } catch (_) {}

  if (!sharedData || !Array.isArray(sharedData.items) || sharedData.items.length === 0) {
    await showGlassModal({
      title: 'Không tải được bộ từ vựng',
      message: 'Link chia sẻ này không tồn tại, đã hết hạn hoặc chưa được cấp quyền truy cập.',
      icon: '⚠️'
    });
    return false;
  }

  const stateMod = await import('./js/quiz/state.js');
  const existingKeys = new Set(
    (stateMod.quizItems || []).map(it =>
      `${String(it.front || '').trim().toLowerCase()}||${String(it.back || '').trim().toLowerCase()}`
    )
  );

  const incomingCards = sharedData.items
    .map(raw => stateMod.sanitizeCard({
      ...raw,
      id: stateMod.nextCardId(),
      sourceLabel: `Chia sẻ: ${sharedData.title || 'Bộ thẻ'}`,
      mastery: 0
    }))
    .filter(c => c.front.trim() || c.back.trim());

  const newCards = incomingCards.filter(c => {
    const k = `${c.front.trim().toLowerCase()}||${c.back.trim().toLowerCase()}`;
    if (existingKeys.has(k)) return false;
    existingKeys.add(k);
    return true;
  });

  if (newCards.length > 0) {
    stateMod.setQuizItems([...newCards, ...(stateMod.quizItems || [])]);
    const mergedFolders = stateMod.normalizeFolders(
      [...(stateMod.customFolders || []), ...(sharedData.folders || [])],
      stateMod.quizItems
    );
    stateMod.setCustomFolders(mergedFolders);
    stateMod.saveQuizDeck(true);
    stateMod.saveCustomFolders(true);
  }

  // Chọn thư mục của bộ thẻ vừa nhận nếu chỉ thuộc 1 thư mục duy nhất
  const uniqueTopics = [...new Set(incomingCards.map(c => c.topic).filter(Boolean))];
  if (uniqueTopics.length === 1) {
    stateMod.setActiveUnitFolder(uniqueTopics[0]);
  } else {
    stateMod.setActiveUnitFolder('ALL');
  }

  openQuizModeView();
  stateMod.triggerQuizRender();

  await showGlassModal({
    title: '🎉 Đã nhận bộ thẻ từ vựng!',
    message: newCards.length > 0
      ? `Đã thêm <strong>${newCards.length} từ mới</strong>${incomingCards.length > newCards.length ? ` (bỏ qua ${incomingCards.length - newCards.length} từ đã có sẵn)` : ''} vào kho Quiz của bạn!`
      : `Bộ thẻ gồm <strong>${incomingCards.length} từ</strong> này đều đã có sẵn trong kho Quiz của bạn rồi nha!`,
    icon: '🧠',
    confirmText: 'Học ngay'
  });

  return true;
}

async function kiemTraLinkThiTrucTiep() {
  const urlParams = new URLSearchParams(window.location.search);
  const directExamId = urlParams.get('exam');
  if (directExamId) {
    try {
      const docSnap = await getDoc(doc(db, "exams", directExamId));
      if (docSnap.exists()) {
        moChonCheDoVaTronDe(directExamId, docSnap.data());
        return true;
      }
    } catch (_) {}
  }
  return await nhanBoTheTuLinkChiaSe();
}

let anatomyDeckOpened = false;
async function openAnatomyDeckFromUrl() {
  const q = new URLSearchParams(location.search);
  if (!q.has('anatomyDeck') || anatomyDeckOpened) return false;
  anatomyDeckOpened = true;
  const topic = q.get('anatomyDeck') || '__ANATOMY_ALL__';
  const action = q.get('anatomyAction') || 'study';
  const cardId = q.get('card') || '';
  const region = q.get('region') || '';
  const back = region ? `./anatomy3d/flashcards/?region=${encodeURIComponent(region)}` : './anatomy3d/flashcards/';
  try { sessionStorage.setItem('dtg_anatomy_flashcard_return', back); } catch (_) {}
  authContainer?.classList.add('hidden');
  homeContainer?.classList.add('hidden');
  dashContainer?.classList.add('hidden');
  document.getElementById('exam-room-container')?.classList.add('hidden');
  quizContainer?.classList.remove('hidden');
  window.__syncAppFocusUI?.();
  await loadQuizBridge();
  if (!document.getElementById('anatomy-return-bar')) {
    const bar = document.createElement('div');
    bar.id = 'anatomy-return-bar';
    bar.style.cssText = 'position:sticky;top:8px;z-index:60;display:flex;justify-content:space-between;align-items:center;gap:12px;margin:8px auto;max-width:960px;padding:10px 14px;border-radius:999px;background:#0d2148;color:#eaf2fe;border:1px solid rgba(125,180,255,.45);font-weight:700';
    bar.innerHTML = `<span>Flashcard Giải phẫu</span><a href="${back}" style="color:#9cc4ff;text-decoration:none">← Quay lại bộ giải phẫu</a>`;
    quizContainer?.prepend(bar);
  }
  if (typeof openAnatomyDeckFn === 'function') openAnatomyDeckFn(topic, action, cardId);
  return true;
}

onAuthStateChanged(auth, async (user) => {
  document.getElementById('boot-loading')?.setAttribute('hidden','');
  const roomContainer = document.getElementById('exam-room-container');

  if (user) {
    const isPasswordProvider = user.providerData.some(p => p.providerId === 'password');
    if (isPasswordProvider && !user.emailVerified) {
      await signOut(auth);
      return;
    }

    currentUser = user;
    setStudyAccount(user.uid);
    startProgressSync(user.uid);
    loadSavedExamFolders(user.uid);
    setWrongNotebookAccount(user.uid);
    if (typeof switchQuizAccountContextFn === 'function') {
      switchQuizAccountContextFn(user.uid);
    }
    authContainer?.classList.add('hidden');

    const userNameEl = document.getElementById('user-name');
    const userEmailEl = document.getElementById('user-email');
    if (userNameEl) userNameEl.innerText = "Xin chào, " + (user.displayName || user.email.split('@')[0]) + "!";
    if (userEmailEl) userEmailEl.innerText = user.email;
    if (user.photoURL) {
      const avatarImg = document.getElementById('user-avatar');
      if (avatarImg) {
        avatarImg.src = user.photoURL;
        avatarImg.classList.remove('hidden');
      }
      document.getElementById('user-emoji')?.classList.add('hidden');
    }

    const homeNameEl = document.getElementById('home-user-name');
    if (homeNameEl) homeNameEl.innerText = "Xin chào, " + (user.displayName || user.email.split('@')[0]) + "!";
    const homeEmailEl = document.getElementById('home-user-email');
    if (homeEmailEl) homeEmailEl.innerText = user.email;
    if (user.photoURL) {
      const homeAvatar = document.getElementById('home-avatar');
      if (homeAvatar) {
        homeAvatar.src = user.photoURL;
        homeAvatar.classList.remove('hidden');
      }
      document.getElementById('home-emoji')?.classList.add('hidden');
    }

    homeContainer?.classList.remove('hidden');
    dashContainer?.classList.add('hidden');
    roomContainer?.classList.add('hidden');
    quizContainer?.classList.add('hidden');
    window.__syncAppFocusUI?.();

    // Tải kho Quiz và danh sách đề SONG SONG thay vì chờ lần lượt
    getQuizCloudOnce(user.uid).catch(() => {});
    await Promise.all([
      taiDanhSachDeThi(),
      taiCacheKetQua(),
      applyQuizCloudIfReady(user.uid)
    ]);
    refreshTodayDashboards();
    window.__dtgRenderWeakness?.();
    window.__dtgApplyRoute?.();

    const openedDirect = await kiemTraLinkThiTrucTiep();
    if (openedDirect) {
      homeContainer?.classList.add('hidden');
      dashContainer?.classList.add('hidden');
    }
    await openAnatomyDeckFromUrl();
  } else {
    currentUser = null;
    stopProgressSync();
    setStudyAccount(null);
    savedExamFolders = [];
    allCachedResults = [];
    setWrongNotebookAccount(null);
    resetQuizCloudState();
    homeContainer?.classList.add('hidden');
    dashContainer?.classList.add('hidden');
    roomContainer?.classList.add('hidden');
    quizContainer?.classList.add('hidden');
    window.__syncAppFocusUI?.();
    const openedAnatomy = await openAnatomyDeckFromUrl();
    const openedDirect = openedAnatomy ? true : await kiemTraLinkThiTrucTiep();
    if (openedDirect) {
      authContainer?.classList.add('hidden');
    } else {
      authContainer?.classList.remove('hidden');
    }
  }
});

// =========================================================
// P3: BÁO CÁO ĐIỂM YẾU + FUNNEL + ĐỊNH TUYẾN URL (hash)
// =========================================================
export function computeWeakness(records) {
  const groups = new Map();
  (records || []).forEach(r => {
    if (!Array.isArray(r.questions) || !Array.isArray(r.answers)) return;
    r.questions.forEach((q, i) => {
      const label = (q.topic || q.chapter || r.folder || 'Chưa gắn chủ đề').trim() || 'Chưa gắn chủ đề';
      const g = groups.get(label) || { label, total: 0, correct: 0, wrong: 0, unanswered: 0 };
      g.total += 1;
      if (r.answers[i] === q.correct) g.correct += 1;
      else if (r.answers[i] === -1 || r.answers[i] === undefined) g.unanswered += 1;
      else g.wrong += 1;
      groups.set(label, g);
    });
  });
  return [...groups.values()]
    .map(g => ({ ...g, accuracy: g.total ? Math.round((g.correct / g.total) * 100) : 0 }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
}

function renderWeaknessReport() {
  const box = document.getElementById('weakness-report');
  if (!box) return;
  const rows = computeWeakness(allCachedResults).filter(g => g.total >= 3);
  if (rows.length === 0) {
    box.innerHTML = `<div class="p-4 rounded-2xl panel-glass text-xs text-white/80 text-crisp">📊 <strong>Báo cáo điểm yếu:</strong> làm thêm vài đề có gắn chương/chủ đề, tớ sẽ chỉ ra phần cậu yếu nhất ở đây.</div>`;
    return;
  }
  box.innerHTML = `
    <div class="p-4 sm:p-5 rounded-3xl panel-glass space-y-3">
      <h4 class="text-sm font-extrabold text-white text-crisp">📊 Điểm yếu theo chủ đề <span class="text-[11px] font-semibold text-white/70">(yếu nhất lên đầu)</span></h4>
      ${rows.slice(0, 8).map(g => `
        <div class="space-y-1">
          <div class="flex items-center justify-between gap-2 text-[11px] text-crisp">
            <span class="font-bold text-white">${escHtml(g.label)}</span>
            <span class="text-white/80">Đúng ${g.correct}/${g.total} • ${g.accuracy}%${g.wrong ? ` • sai ${g.wrong}` : ''}${g.unanswered ? ` • bỏ ${g.unanswered}` : ''}</span>
          </div>
          <div class="h-2 rounded-full bg-white/15 overflow-hidden">
            <div class="h-full rounded-full ${g.accuracy < 50 ? 'bg-rose-400' : g.accuracy < 75 ? 'bg-amber-400' : 'bg-emerald-400'}" style="width:${g.accuracy}%"></div>
          </div>
        </div>`).join('')}
    </div>`;
}
window.addEventListener('dtgetsinh:exam-exited', () => renderWeaknessReport());

// Funnel cục bộ: đếm các mốc chính trên máy này (không gửi đi đâu).
function trackFunnel(event) {
  try {
    const key = 'dtgetsinh_funnel_v1';
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    data[event] = (data[event] || 0) + 1;
    data.lastEventAt = Date.now();
    localStorage.setItem(key, JSON.stringify(data));
  } catch (_) {}
}
document.getElementById('btn-guest-trial')?.addEventListener('click', () => trackFunnel('guest_trial_start'));
window.addEventListener('dtgetsinh:exam-submitted', (e) => {
  trackFunnel(e.detail?.isGuestTrial ? 'guest_trial_submit' : 'exam_submit');
});

// Định tuyến hash: #/home, #/azota/exams|create|history|wrong, #/quiz
let applyingRoute = false;
function setRoute(route) {
  if (applyingRoute) return;
  const target = `#/${route}`;
  if (location.hash !== target) history.replaceState(null, '', target);
}
function applyRoute() {
  if (!currentUser) return;
  const route = location.hash.replace(/^#\//, '');
  applyingRoute = true;
  try {
    if (route.startsWith('azota/')) {
      const tab = route.split('/')[1];
      switchDashboardTab(['exams', 'create', 'history', 'wrong'].includes(tab) ? tab : 'exams');
    } else if (route === 'quiz') {
      openQuizModeView();
    } else if (route === 'home') {
      showHome();
    }
  } finally {
    applyingRoute = false;
  }
}
window.addEventListener('hashchange', applyRoute);
window.__dtgSetRoute = setRoute;
window.__dtgApplyRoute = applyRoute;
window.__dtgRenderWeakness = renderWeaknessReport;
