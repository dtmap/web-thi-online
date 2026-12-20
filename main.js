import {
  auth, db, googleProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, signInWithPopup, onAuthStateChanged,
  signOut, sendEmailVerification, sendPasswordResetEmail,
  collection, addDoc, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp
} from './firebase.js';
import { currentLang, I18N, initThemeAndLang, showGlassModal } from './ui.js';
import { xuLyFileTaiLen } from './parser.js';
import { moChonCheDoVaTronDe, initExamRoomEvents } from './exam-room.js';
import { initWrongNotebook, renderWrongNotebook, setWrongNotebookAccount } from './wrong-notebook.js';

let initQuizSectionFn = null;
let stopQuizTimersFn = null;
let configureQuizCloudBridgeFn = null;
let applyCloudQuizSnapshotFn = null;
let switchQuizAccountContextFn = null;
let syncFoldersFromExamsFn = null;
let markQuizCloudLoadedFn = null;
let resetQuizCloudLoadedFn = null;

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

async function loadQuizBridge() {
  try {
    const mod = await import('./js/quiz/index.js');
    initQuizSectionFn = mod.initQuizSection || null;
    stopQuizTimersFn = mod.stopAllQuizTimers || null;
    configureQuizCloudBridgeFn = mod.configureQuizCloudBridge || null;
    applyCloudQuizSnapshotFn = mod.applyCloudQuizSnapshot || null;
    switchQuizAccountContextFn = mod.switchQuizAccountContext || null;
    syncFoldersFromExamsFn = mod.syncFoldersFromExams || null;
    markQuizCloudLoadedFn = mod.markQuizCloudLoaded || null;
    resetQuizCloudLoadedFn = mod.resetQuizCloudLoaded || null;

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
    console.warn('Chưa nạp được ./js/quiz/index.js:', err);
  }
}

initExamRoomEvents(() => ({ currentUser, lastEmailRecipient }));
initWrongNotebook();
loadQuizBridge();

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
      themKhungCauHoi();
    }
  }
  if (tabName === 'history') {
    taiLichSuLamBai();
  }
}

function openQuizModeView() {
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

  if (typeof initQuizSectionFn === 'function') {
    initQuizSectionFn();
  }
}

if (modeSwitchAzota) modeSwitchAzota.onclick = () => switchDashboardTab('exams');
function showHome() {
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
          hienThongBao("⚠️ chọng nhập họ và tên trước khi tạo tài khoản nha!", "text-amber-300");
          return;
        }
        if (password.length < 8) {
          hienThongBao("⚠️ mật khẩu mới cần ít nhất 8 ký tự nha chọng!", "text-amber-300");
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
          hienThongBao("⚠️ email này chưa xác nhận! mình vừa gửi lại link xác nhận vào mail, chọng mở mail bấm xác nhận trước nha.", "text-amber-300");
          return;
        }
      }
    } catch (err) {
      let loiDeHieu = err.message;
      if (err.code === 'auth/email-already-in-use') {
        loiDeHieu = "email này đã được đăng ký rồi, chọng chuyển qua tab đăng nhập nha!";
      } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        loiDeHieu = "sai email hoặc mật khẩu (hoặc email này chưa bấm tạo tài khoản)!";
      } else if (err.code === 'auth/weak-password') {
        loiDeHieu = "mật khẩu phải có ít nhất 8 ký tự nha chọng!";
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
    hienThongBao("📩 đã gửi link đặt lại mật khẩu về email! kiểm tra cả mục spam nha chọng.", "text-emerald-300");
  } catch (err) {
    const message = err.code === 'auth/invalid-email'
      ? "email này chưa đúng định dạng nha chọng!"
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
  const selectedCorrect = duLieu && duLieu.correct !== null && duLieu.correct !== undefined ? duLieu.correct : 0;

  const div = document.createElement('div');
  div.className = "p-4 rounded-2xl bg-white/10 border border-white/25 space-y-3 question-item";
  div.dataset.correct = selectedCorrect;

  const labels = ['A', 'B', 'C', 'D'];
  const lineCount = (qText.match(/\n/g) || []).length + 1;
  const rowsAttr = Math.min(Math.max(lineCount, 2), 8);

  div.innerHTML = `
    <div class="flex items-center justify-between">
      <span class="q-number-label text-xs font-bold text-sky-200 text-crisp">Câu ${index}</span>
      <button type="button" class="text-[11px] text-rose-300 hover:underline btn-remove-q">Xóa câu này</button>
    </div>
    <textarea rows="${rowsAttr}" placeholder="Nhập nội dung câu hỏi (có thể gõ LaTeX như $x^2 + y^2 = R^2$)..." class="q-text liquid-input w-full px-3 py-2 rounded-xl text-xs text-white placeholder-white/50 outline-none leading-relaxed">${qText}</textarea>
    
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <input type="url" value="${imgUrl.replace(/"/g, '&quot;')}" placeholder="🖼️ Link hình ảnh minh họa (tùy chọn)..." class="q-img-url liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white placeholder-white/50 outline-none">
      <input type="url" value="${audioUrl.replace(/"/g, '&quot;')}" placeholder="🎧 Link file nghe Audio .mp3/.wav (tùy chọn)..." class="q-audio-url liquid-input px-3 py-1.5 rounded-xl text-[11px] text-white placeholder-white/50 outline-none">
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      ${[0, 1, 2, 3].map(i => `
        <div class="flex items-center gap-2">
          <button type="button" data-opt-idx="${i}" title="Bấm để chọn ${labels[i]} là đáp án đúng"
            class="btn-pick-ans w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-all ${selectedCorrect === i ? 'bg-emerald-500 border-emerald-200 text-white shadow-[0_0_10px_rgba(16,185,129,0.7)]' : 'bg-white/15 border-white/35 text-white/80 hover:bg-white/25'}">
            ${labels[i]}
          </button>
          <input type="text" value="${(opts[i] || '').replace(/"/g, '&quot;')}" placeholder="Đáp án ${labels[i]}" class="q-opt-${i} liquid-input flex-1 px-3 py-1.5 rounded-xl text-xs text-white placeholder-white/50 outline-none">
        </div>
      `).join('')}
    </div>

    <div>
      <textarea rows="2" placeholder="💡 Giải thích đáp án / Lời giải chi tiết (tùy chọn, hỗ trợ LaTeX $...$)..." class="q-explanation liquid-input w-full px-3 py-2 rounded-xl text-xs text-amber-100 placeholder-white/50 outline-none leading-relaxed">${explanation}</textarea>
    </div>
  `;

  const pickBtns = div.querySelectorAll('.btn-pick-ans');
  pickBtns.forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.optIdx, 10);
      div.dataset.correct = idx;
      pickBtns.forEach((b, bIdx) => {
        b.className = bIdx === idx
          ? "btn-pick-ans w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-all bg-emerald-500 border-emerald-200 text-white shadow-[0_0_10px_rgba(16,185,129,0.7)]"
          : "btn-pick-ans w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-all bg-white/15 border-white/35 text-white/80 hover:bg-white/25";
      });
    };
  });

  const removeBtn = div.querySelector('.btn-remove-q');
  if (removeBtn) {
    removeBtn.onclick = () => {
      div.remove();
      capNhatSoThuTuCauHoi();
    };
  }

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

const btnSaveExam = document.getElementById('btn-save-exam');
if (btnSaveExam) {
  btnSaveExam.onclick = async () => {
    if (!currentUser) {
      await showGlassModal({ title: "Chưa đăng nhập", message: "chọng đăng nhập trước khi lưu đề thi nha!", icon: "⚠️" });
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
      await showGlassModal({ title: "Thiếu tên đề thi", message: "chọng nhập tên đề thi trước khi lưu nha!", icon: "⚠️" });
      return;
    }

    const items = document.querySelectorAll('.question-item');
    const questions = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const qText = item.querySelector('.q-text')?.value.trim() || '';
      const imageUrl = item.querySelector('.q-img-url')?.value.trim() || '';
      const audioUrl = item.querySelector('.q-audio-url')?.value.trim() || '';
      const explanation = item.querySelector('.q-explanation')?.value.trim() || '';
      const opts = [
        item.querySelector('.q-opt-0')?.value.trim() || '',
        item.querySelector('.q-opt-1')?.value.trim() || '',
        item.querySelector('.q-opt-2')?.value.trim() || '',
        item.querySelector('.q-opt-3')?.value.trim() || ''
      ];
      const correct = parseInt(item.dataset.correct || "0", 10);
      if (!qText || opts.some(o => !o)) {
        await showGlassModal({
          title: `Thiếu dữ liệu ở Câu ${i + 1}`,
          message: `câu ${i + 1} đang thiếu nội dung hoặc thiếu đáp án A, B, C, D. chọng điền đủ rồi lưu nha!`,
          icon: "⚠️"
        });
        return;
      }
      questions.push({ text: qText, options: opts, correct, imageUrl, audioUrl, explanation });
    }

    if (questions.length === 0) {
      await showGlassModal({ title: "Đề thi trống", message: "cần ít nhất 1 câu hỏi để lưu!", icon: "⚠️" });
      return;
    }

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

function renderFilteredExams() {
  const listEl = document.getElementById('exams-list');
  if (!listEl) return;
  const keyword = document.getElementById('search-exam-input')?.value.trim().toLowerCase() || '';

  const filtered = allCachedExams.filter(ex => {
    const matchFolder = activeFolderFilter === 'ALL' || getNormalizedFolder(ex) === activeFolderFilter;
    const matchKeyword = (ex.title || '').toLowerCase().includes(keyword);
    return matchFolder && matchKeyword;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-white/80 text-crisp">hongg có đề thi nào trong ngăn thư mục này.</p>`;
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
    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-400/30 border border-indigo-300/45 text-indigo-100 font-semibold text-crisp">📂 ${folderName}</span>
            <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-400/25 border border-sky-300/40 text-sky-100 font-medium text-crisp">⏱ ${data.duration}p • ${(data.questions || []).length} câu</span>
            ${hasExp ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-100 text-crisp">💡 Giải thích</span>` : ''}
          </div>
          ${canManage ? `
            <div class="flex items-center gap-2 shrink-0">
              <button class="btn-move-folder text-[11px] font-semibold text-sky-200 hover:underline text-crisp" title="Chuyển sang thư mục khác">📂 Ngăn</button>
              <button class="btn-edit-exam text-[11px] font-semibold text-amber-200 hover:underline text-crisp">✏️ Sửa</button>
              <button class="btn-del-exam text-[11px] text-rose-300 hover:underline text-crisp">Xóa</button>
            </div>
          ` : ''}
        </div>
        <h4 class="text-sm font-bold text-white mt-2 text-crisp">${data.title}</h4>
        <p class="text-[11px] text-white/75 mt-0.5 text-crisp">Người tạo: ${data.authorName || 'Thành viên'}</p>
      </div>
      <div class="flex items-center gap-2 pt-2">
        <button class="btn-start-exam liquid-btn-primary flex-1 py-2 rounded-xl text-xs font-semibold text-white text-crisp">
          🚀 Vào làm bài
        </button>
        <button class="btn-copy-link liquid-pill px-3 py-2 rounded-xl text-xs font-medium text-white text-crisp" title="Copy link gửi cho người khác cùng làm">
          🔗 Copy link
        </button>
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
          message: `chọng có chắc chắn muốn xóa vĩnh viễn đề <strong>"${data.title}"</strong> không?`,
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
          await deleteDoc(doc(db, "exams", examId));
          await taiDanhSachDeThi();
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
    const snap = await getDocs(collection(db, "exams"));
    allCachedExams = [];
    snap.forEach(docSnap => allCachedExams.push({ id: docSnap.id, ...docSnap.data() }));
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

const btnRefreshExams = document.getElementById('btn-refresh-exams');
if (btnRefreshExams) btnRefreshExams.onclick = () => taiDanhSachDeThi();

// =========================================================
// MỤC 3: LỊCH SỬ & KẾT QUẢ LÀM BÀI
// =========================================================
async function taiLichSuLamBai() {
  const histEl = document.getElementById('history-list');
  if (!histEl) return;
  histEl.innerHTML = `<p class="text-xs text-white/75 text-crisp">⏳ Đang tải lịch sử làm bài...</p>`;
  try {
    const snap = await getDocs(collection(db, "results"));
    const records = [];
    snap.forEach(d => {
      const item = d.data();
      if (!currentUser || item.userId === currentUser.uid) {
        records.push({ id: d.id, ...item });
      }
    });
    records.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));

    if (records.length === 0) {
      histEl.innerHTML = `<p class="text-xs text-white/80 text-crisp">Chưa có bài làm nào được ghi nhận.</p>`;
      return;
    }

    histEl.innerHTML = "";
    records.slice(0, 30).forEach(r => {
      const dateStr = r.timestampMs ? new Date(r.timestampMs).toLocaleString('vi-VN') : '';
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
          <h4 class="text-sm font-bold text-white mt-1 text-crisp">${r.examTitle}</h4>
          <p class="text-[11px] text-white/80 text-crisp">Thí sinh: ${r.userName || 'Khách'} • Đúng ${r.correctCount}/${r.totalQuestions} câu • Rời tab: ${r.tabSwitches || 0} lần</p>
        </div>
        <div class="text-right">
          <span class="text-lg font-extrabold text-sky-300 text-crisp">${r.mode === 'practice' ? `${r.correctCount}/${r.totalQuestions}` : `${r.score} đ`}</span>
        </div>
      `;
      histEl.appendChild(row);
    });
  } catch (err) {
    histEl.innerHTML = `<p class="text-xs text-rose-300 text-crisp">❌ Lỗi tải lịch sử: ${err.message}</p>`;
  }
}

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

  const stateMod = await import('./state.js');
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

onAuthStateChanged(auth, async (user) => {
  const roomContainer = document.getElementById('exam-room-container');

  if (user) {
    const isPasswordProvider = user.providerData.some(p => p.providerId === 'password');
    if (isPasswordProvider && !user.emailVerified) {
      await signOut(auth);
      return;
    }

    currentUser = user;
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
      applyQuizCloudIfReady(user.uid)
    ]);

    const openedDirect = await kiemTraLinkThiTrucTiep();
    if (openedDirect) {
      homeContainer?.classList.add('hidden');
      dashContainer?.classList.add('hidden');
    }
  } else {
    currentUser = null;
    savedExamFolders = [];
    setWrongNotebookAccount(null);
    resetQuizCloudState();
    homeContainer?.classList.add('hidden');
    dashContainer?.classList.add('hidden');
    roomContainer?.classList.add('hidden');
    quizContainer?.classList.add('hidden');
    window.__syncAppFocusUI?.();
    const openedDirect = await kiemTraLinkThiTrucTiep();
    if (openedDirect) {
      authContainer?.classList.add('hidden');
    } else {
      authContainer?.classList.remove('hidden');
    }
  }
});