// Block Blast: trả lời đúng 1 câu từ vựng để nhận bộ 3 khối mới, kéo thả khối vào bảng 8x8
import {
  quizItems,
  setCurrentQuizTab,
  stopAllQuizTimers,
  resetInteractiveModes,
  setCardMastery,
  renderMathIfReady,
  escapeHtml,
  getActivePlayPool,
  renderEmptyPoolCard,
  returnToLibrary,
  triggerQuizRender,
  triggerSubTabSync
} from '../state.js';
import { recordStudyActivity } from '../../../study-core.js';

const SIZE = 8;
const BEST_KEY = 'dtgetsinh_blast_best_v1';
const EXP_PER_CORRECT = 5;
const COLORS = ['#ff8fb3', '#ffb86b', '#7ad6a4', '#7cc4ff', '#c59bff', '#ff7a7a', '#ffd95e'];

// Các hình khối (toạ độ [hàng, cột])
const SHAPES = [
  [[0, 0]],
  [[0, 0], [0, 1]], [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  [[0, 0], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 0]], [[0, 1], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 1], [1, 1], [2, 1], [2, 0]],
  [[0, 0], [0, 1], [0, 2], [1, 0]], [[0, 0], [0, 1], [0, 2], [1, 2]],
  [[0, 0], [0, 1], [0, 2], [1, 1]], [[0, 1], [1, 0], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [1, 1], [1, 2]], [[0, 1], [0, 2], [1, 0], [1, 1]]
];

let B = null; // trạng thái ván chơi

const reducedMotion = () => document.documentElement.classList.contains('dtg-reduce-motion');
function vibrate(pattern) { try { navigator.vibrate?.(pattern); } catch (_) {} }

let audioCtx = null;
function blastSound(kind) {
  try {
    if (localStorage.getItem('dtgetsinh_blast_sound_v1') === '0') return;
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const notes = {
      pick: [520], place: [330, 440], invalid: [180],
      clear1: [660, 880], clear2: [660, 880, 1100], clear3: [660, 880, 1100, 1320],
      combo: [880, 1100, 1320, 1560], over: [392, 330, 262]
    }[kind] || [440];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = audioCtx.currentTime + i * 0.07;
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.24);
    });
  } catch (_) {}
}

// Khối bóng 3D kiểu Block Blast: sáng trên, đậm dưới, viền trong.
function blockBg(color) {
  return `linear-gradient(180deg, ${color} 0%, ${color} 55%, rgba(0,0,0,.22) 130%)`;
}
const BLOCK_SHADOW = 'inset 0 2px 0 rgba(255,255,255,.55), inset 0 -4px 0 rgba(0,0,0,.22), inset 2px 0 0 rgba(255,255,255,.18), 0 2px 4px rgba(0,0,0,.25)';

function ensureBlastCss() {
  if (document.getElementById('blast-fx-css')) return;
  const style = document.createElement('style');
  style.id = 'blast-fx-css';
  style.textContent = `
    @keyframes blast-pop { 0% { transform: scale(.4); } 60% { transform: scale(1.18); } 100% { transform: scale(1); } }
    @keyframes blast-clear { 0% { transform: scale(1); filter: brightness(2.2); } 45% { transform: scale(1.22); filter: brightness(2.8); opacity: 1; } 100% { transform: scale(0); opacity: 0; } }
    @keyframes blast-particle { 0% { transform: translate(0,0) scale(1); opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)) scale(.2); opacity: 0; } }
    @keyframes blast-float { 0% { transform: translate(-50%,-50%) scale(.6); opacity: 0; } 25% { transform: translate(-50%,-70%) scale(1.15); opacity: 1; } 100% { transform: translate(-50%,-160%) scale(1); opacity: 0; } }
    @keyframes blast-tray-in { 0% { transform: translateY(26px) scale(.7); opacity: 0; } 60% { transform: translateY(-6px) scale(1.06); opacity: 1; } 100% { transform: translateY(0) scale(1); } }
    @keyframes blast-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
    @keyframes blast-score-pop { 0% { transform: scale(1); } 40% { transform: scale(1.35); } 100% { transform: scale(1); } }
    .blast-cell-pop { animation: blast-pop .28s cubic-bezier(.34,1.56,.64,1) both; }
    .blast-cell-clear { animation: blast-clear .34s ease-in both; z-index: 3; }
    .blast-particle { position: absolute; width: 9px; height: 9px; border-radius: 3px; pointer-events: none; z-index: 6; animation: blast-particle .55s ease-out both; }
    .blast-float-text { position: absolute; left: 50%; top: 46%; z-index: 8; pointer-events: none; font-weight: 900; text-align: center; text-shadow: 0 3px 0 rgba(0,0,0,.25), 0 6px 18px rgba(0,0,0,.35); animation: blast-float 1.05s ease-out both; white-space: nowrap; }
    .blast-tray-in { animation: blast-tray-in .45s cubic-bezier(.34,1.56,.64,1) both; }
    .blast-shake { animation: blast-shake .3s ease both; }
    .blast-score-pop { display: inline-block; animation: blast-score-pop .35s ease both; }
    html.dtg-reduce-motion .blast-cell-pop, html.dtg-reduce-motion .blast-cell-clear,
    html.dtg-reduce-motion .blast-particle, html.dtg-reduce-motion .blast-float-text,
    html.dtg-reduce-motion .blast-tray-in, html.dtg-reduce-motion .blast-shake { animation: none !important; }
  `;
  document.head.appendChild(style);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function bestScore() {
  try { return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { return 0; }
}
function saveBest(s) {
  try { if (s > bestScore()) localStorage.setItem(BEST_KEY, String(s)); } catch (e) {}
}
function addExp(n) {
  recordStudyActivity({ exp: n, actions: 1, source: 'blast' });
}

function newPiece() {
  const cells = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  return { cells, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
}

function canPlace(board, piece, r, c) {
  return piece.cells.every(([dr, dc]) => {
    const rr = r + dr, cc = c + dc;
    return rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && !board[rr][cc];
  });
}
function fitsAnywhere(board, piece) {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (canPlace(board, piece, r, c)) return true;
  return false;
}

function newTray() {
  // Cố gắng cho bộ khối mà ít nhất 1 khối đặt được
  let tray = [];
  for (let i = 0; i < 30; i++) {
    tray = [newPiece(), newPiece(), newPiece()];
    if (tray.some(p => fitsAnywhere(B.board, p))) break;
  }
  return tray;
}

// 5. Nhịp độ hỏi từ vựng thông minh (ưu tiên từ chưa thuộc & chèn lại từ vừa sai)
function buildSmartQueue(pool, wrongSet) {
  const priority = [];
  const learning = [];
  const mastered = [];
  for (const it of shuffle(pool)) {
    const m = Number(it.mastery || 0);
    if (wrongSet && wrongSet.has(it.id)) priority.push(it);
    else if (m === 0) priority.push(it);
    else if (m === 1) learning.push(it);
    else mastered.push(it);
  }
  return [...priority, ...learning, ...mastered];
}

function nextQuestion() {
  if (B.queue.length === 0) {
    B.queue = buildSmartQueue(B.pool, B.wrongIds);
  }
  const target = B.queue.shift();
  const same = B.pool.filter(it => it.id !== target.id && it.back);
  const other = quizItems.filter(it => it.id !== target.id && it.back && !B.pool.some(p => p.id === it.id));
  const seenBacks = new Set([target.back]);
  const distractors = [];
  for (const it of shuffle([...same, ...other])) {
    if (seenBacks.has(it.back)) continue;
    seenBacks.add(it.back);
    distractors.push(it);
    if (distractors.length >= 3) break;
  }
  B.question = { target, options: shuffle([target, ...distractors]), pickedId: null, wrong: false };
}

function startNewGame() {
  B = {
    pool: getActivePlayPool() || [],
    queue: [],
    wrongIds: new Set(),
    board: Array.from({ length: SIZE }, () => Array(SIZE).fill(null)),
    tray: [null, null, null],
    score: 0,
    combo: 0,
    maxCombo: 0,
    clearStreak: 0,
    correct: 0,
    wrong: 0,
    lines: 0,
    over: false,
    rescueAvailable: true,
    rescueMode: false,
    bannerText: '',
    bannerSub: '',
    flash: '',
    question: null,
    drag: null,
    placedCells: new Set(),
    clearingCells: new Set(),
    clearing: false,
    floatText: '',
    floatSub: '',
    trayAnimAt: Date.now(),
    shakeAt: 0
  };
  nextQuestion();
}

export function startBlastMode() {
  stopAllQuizTimers();
  setCurrentQuizTab('blast');
  resetInteractiveModes();
  const pool = getActivePlayPool();
  if (!pool || pool.length === 0) {
    B = null;
    triggerSubTabSync();
    triggerQuizRender();
    return;
  }
  startNewGame();
  triggerSubTabSync();
  triggerQuizRender();
}

function trayEmpty() { return B.tray.every(p => !p); }

// 1. Tự động giải cứu bàn cờ khi người chơi trả lời đúng câu hỏi cứu nguy
function applyRescueClear() {
  // Tìm hàng hoặc cột có nhiều ô đầy nhất để xóa bớt, giải phóng khoảng trống
  let bestType = 'row', bestIdx = 0, bestCount = -1;
  for (let i = 0; i < SIZE; i++) {
    const rCount = B.board[i].filter(Boolean).length;
    if (rCount > bestCount) { bestCount = rCount; bestType = 'row'; bestIdx = i; }
    let cCount = 0;
    for (let r = 0; r < SIZE; r++) if (B.board[r][i]) cCount++;
    if (cCount > bestCount) { bestCount = cCount; bestType = 'col'; bestIdx = i; }
  }
  if (bestCount > 0) {
    if (bestType === 'row') {
      for (let j = 0; j < SIZE; j++) B.board[bestIdx][j] = null;
    } else {
      for (let i = 0; i < SIZE; i++) B.board[i][bestIdx] = null;
    }
  }
  // Đổi luôn 3 khối mới vừa vặn với bàn cờ hiện tại
  B.tray = newTray();
}

function answer(optionId) {
  const q = B.question;
  if (!q || q.pickedId) return;
  q.pickedId = optionId;
  if (optionId === q.target.id) {
    B.correct += 1;
    B.wrongIds.delete(q.target.id);
    addExp(EXP_PER_CORRECT);
    setCardMastery(q.target.id, Math.max(q.target.mastery || 0, 2));
    q.wrong = false;

    if (B.rescueMode) {
      B.rescueMode = false;
      B.rescueAvailable = false;
      applyRescueClear();
      B.flash = '💖 Cứu nguy thành công! Đã dọn 1 hàng/cột & đổi bộ khối mới';
      B.bannerText = 'RESCUE!';
      B.bannerSub = 'Tiếp tục chiến nào ✨';
      nextQuestion();
      if (B.tray.every(p => !p || !fitsAnywhere(B.board, p))) {
        endGame();
        return;
      }
      triggerQuizRender();
      return;
    }

    B.tray = newTray();
    B.trayAnimAt = Date.now();
    blastSound('clear1');
    B.flash = '✓ Chính xác! +' + EXP_PER_CORRECT + ' EXP — nhận 3 khối mới';
    nextQuestion();
    if (B.tray.every(p => !p || !fitsAnywhere(B.board, p))) {
      triggerRescueOrEndGame();
      return;
    }
    triggerQuizRender();
  } else {
    B.wrong += 1;
    B.wrongIds.add(q.target.id);
    q.wrong = true;
    setCardMastery(q.target.id, 1);

    if (B.rescueMode) {
      B.rescueMode = false;
      B.rescueAvailable = false;
      triggerQuizRender();
      setTimeout(() => {
        if (B && !B.over) endGame();
      }, 1000);
      return;
    }

    // Chèn từ sai quay lại sau 2 lượt câu hỏi
    B.queue.splice(Math.min(2, B.queue.length), 0, q.target);
    triggerQuizRender();
    setTimeout(() => {
      if (B && B.question === q && !B.over) { nextQuestion(); triggerQuizRender(); }
    }, 1100);
  }
}

function triggerRescueOrEndGame() {
  if (B.rescueAvailable && B.pool.length > 0) {
    B.rescueMode = true;
    B.bannerText = '⚠️ HẾT CHỖ ĐẶT!';
    B.bannerSub = 'Trả lời đúng 1 câu cứu nguy để dọn hàng & đổi khối!';
    nextQuestion();
    triggerQuizRender();
  } else {
    endGame();
  }
}

function endGame() {
  B.over = true;
  B.rescueMode = false;
  saveBest(B.score);
  triggerQuizRender();
}

function getMultiClearLabel(linesCleared, combo) {
  const labels = [];
  if (linesCleared >= 4) labels.push('UNBELIEVABLE! 🌟');
  else if (linesCleared === 3) labels.push('AMAZING! ✨');
  else if (linesCleared === 2) labels.push('DOUBLE CLEAR! 💥');
  if (combo >= 2) labels.push(`COMBO x${combo}! 🔥`);
  return labels.join(' • ');
}

function place(pieceIdx, r, c) {
  const piece = B.tray[pieceIdx];
  if (!piece || B.clearing || !canPlace(B.board, piece, r, c)) return false;
  B.placedCells = new Set(piece.cells.map(([dr, dc]) => `${r + dr}-${c + dc}`));
  piece.cells.forEach(([dr, dc]) => { B.board[r + dr][c + dc] = piece.color; });
  B.tray[pieceIdx] = null;
  if (trayEmpty()) B.flash = '';
  blastSound('place');
  vibrate(12);

  const fullRows = [], fullCols = [];
  for (let i = 0; i < SIZE; i++) {
    if (B.board[i].every(Boolean)) fullRows.push(i);
    if (B.board.every(row => row[i])) fullCols.push(i);
  }
  const n = fullRows.length + fullCols.length;
  let gained = piece.cells.length;

  const finishTurn = () => {
    B.clearing = false;
    B.clearingCells = new Set();
    B.placedCells = new Set();
    if (trayEmpty()) {
      triggerQuizRender();
    } else if (B.tray.every(p => !p || !fitsAnywhere(B.board, p))) {
      triggerRescueOrEndGame();
    } else {
      triggerQuizRender();
    }
  };

  if (n > 0) {
    B.combo += 1;
    if (B.combo > B.maxCombo) B.maxCombo = B.combo;
    const multiBonus = n === 1 ? 10 : (n === 2 ? 30 : (n === 3 ? 60 : n * 30));
    const comboBonus = (B.combo - 1) * 15;
    gained += multiBonus + comboBonus;
    B.lines += n;
    B.floatText = getMultiClearLabel(n, B.combo) || `+${gained}`;
    B.floatSub = `+${gained} điểm`;
    B.bannerText = '';
    B.bannerSub = '';
    B.score += gained;
    saveBest(B.score);
    blastSound(B.combo >= 2 ? 'combo' : n >= 3 ? 'clear3' : n === 2 ? 'clear2' : 'clear1');
    vibrate(n >= 2 || B.combo >= 2 ? [25, 40, 45] : 30);

    const clearing = new Set();
    fullRows.forEach(i => { for (let j = 0; j < SIZE; j++) clearing.add(`${i}-${j}`); });
    fullCols.forEach(j => { for (let i = 0; i < SIZE; i++) clearing.add(`${i}-${j}`); });
    B.clearingCells = clearing;
    B.clearing = true;
    triggerQuizRender();
    spawnParticles(clearing);
    setTimeout(() => {
      if (!B) return;
      clearing.forEach(key => {
        const [rr, cc] = key.split('-').map(Number);
        B.board[rr][cc] = null;
      });
      const allClear = B.board.every(row => row.every(cell => !cell));
      if (allClear) {
        B.score += 100;
        B.floatText = 'ALL CLEAR! 🌈';
        B.floatSub = '+100 điểm thưởng';
        saveBest(B.score);
        blastSound('combo');
        vibrate([30, 50, 30, 50, 80]);
      }
      finishTurn();
    }, reducedMotion() ? 30 : 360);
  } else {
    B.combo = 0;
    B.bannerText = '';
    B.bannerSub = '';
    B.floatText = '';
    B.floatSub = '';
    B.score += gained;
    saveBest(B.score);
    triggerQuizRender();
    setTimeout(() => { if (B) { B.placedCells = new Set(); } }, 320);
    if (!trayEmpty() && B.tray.every(p => !p || !fitsAnywhere(B.board, p))) {
      triggerRescueOrEndGame();
    }
  }
  return true;
}

function spawnParticles(clearing) {
  if (reducedMotion()) return;
  const boardEl = document.getElementById('blast-board');
  if (!boardEl) return;
  const rect = boardEl.getBoundingClientRect();
  const cs = rect.width / SIZE;
  clearing.forEach(key => {
    const [rr, cc] = key.split('-').map(Number);
    const color = B.board[rr][cc] || '#ffd95e';
    for (let i = 0; i < 3; i++) {
      const p = document.createElement('div');
      p.className = 'blast-particle';
      const angle = Math.random() * Math.PI * 2;
      const dist = 26 + Math.random() * 44;
      p.style.left = `${(cc + 0.5) * cs - 4}px`;
      p.style.top = `${(rr + 0.5) * cs - 4}px`;
      p.style.background = color;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist - 18}px`);
      boardEl.appendChild(p);
      setTimeout(() => p.remove(), 600);
    }
  });
}

// ----- 3. Kéo thả + Bóng mờ Preview + Highlight hàng/cột sắp nổ -----
function cellFromPoint(x, y) {
  const boardEl = document.getElementById('blast-board');
  if (!boardEl) return null;
  const rect = boardEl.getBoundingClientRect();
  const cs = rect.width / SIZE;
  return { r: Math.floor((y - rect.top) / cs), c: Math.floor((x - rect.left) / cs), cs, rect };
}

function clearPreview() {
  document.querySelectorAll('#blast-board [data-cell]').forEach(el => {
    el.style.outline = '';
    el.style.boxShadow = el.dataset.shadow || '';
    el.style.background = el.dataset.bg || '';
    el.style.transform = '';
    el.style.filter = '';
    el.style.opacity = '';
  });
}

function showPreview(piece, r, c, ok) {
  clearPreview();
  const hoverSet = new Set();
  piece.cells.forEach(([dr, dc]) => {
    const rr = r + dr, cc = c + dc;
    hoverSet.add(`${rr}-${cc}`);
    const el = document.querySelector(`#blast-board [data-cell="${rr}-${cc}"]`);
    if (el) {
      el.style.background = ok ? blockBg(piece.color) : 'rgba(244, 63, 94, 0.35)';
      el.style.opacity = ok ? '0.75' : '0.9';
      el.style.boxShadow = ok ? BLOCK_SHADOW : '';
      el.style.outline = ok ? '2px solid rgba(255,255,255,.9)' : '2px dashed #fb7185';
      el.style.transform = ok ? 'scale(1.04)' : '';
    }
  });

  // Nếu đặt hợp lệ, kiểm tra trước hàng/cột nào sẽ đầy để tô sáng viền báo hiệu sắp nổ
  if (ok) {
    const sim = B.board.map(row => [...row]);
    piece.cells.forEach(([dr, dc]) => { sim[r + dr][c + dc] = piece.color; });
    const willClearRows = new Set();
    const willClearCols = new Set();
    for (let i = 0; i < SIZE; i++) {
      if (sim[i].every(Boolean)) willClearRows.add(i);
      if (sim.every(row => row[i])) willClearCols.add(i);
    }
    if (willClearRows.size > 0 || willClearCols.size > 0) {
      for (let rr = 0; rr < SIZE; rr++) {
        for (let cc = 0; cc < SIZE; cc++) {
          if (willClearRows.has(rr) || willClearCols.has(cc)) {
            const cellEl = document.querySelector(`#blast-board [data-cell="${rr}-${cc}"]`);
            if (cellEl) {
              cellEl.style.outline = '2px solid #ffffff';
              cellEl.style.boxShadow = '0 0 14px rgba(255,255,255,.95), inset 0 0 12px rgba(255,255,255,.75)';
              cellEl.style.filter = 'brightness(1.45)';
              if (!hoverSet.has(`${rr}-${cc}`)) {
                cellEl.style.transform = 'scale(1.05)';
              }
            }
          }
        }
      }
    }
  } else {
    document.querySelectorAll('#blast-board [data-cell]').forEach(el => {
      if (!hoverSet.has(el.dataset.cell)) el.style.opacity = '';
    });
  }
}

function startDrag(e, idx) {
  if (!B || B.over || B.rescueMode || !B.tray[idx]) return;
  e.preventDefault();
  const piece = B.tray[idx];
  const boardEl = document.getElementById('blast-board');
  if (!boardEl) return;
  const cs = boardEl.getBoundingClientRect().width / SIZE;
  const maxR = Math.max(...piece.cells.map(c => c[0])) + 1;
  const maxC = Math.max(...piece.cells.map(c => c[1])) + 1;

  const ghost = document.createElement('div');
  blastSound('pick');
  ghost.style.cssText = `position:fixed;left:0;top:0;z-index:99999;pointer-events:none;width:${maxC * cs}px;height:${maxR * cs}px;will-change:transform;opacity:.97;filter:drop-shadow(0 14px 20px rgba(0,0,0,.4))`;
  piece.cells.forEach(([dr, dc]) => {
    const cell = document.createElement('div');
    cell.style.cssText = `position:absolute;left:${dc * cs}px;top:${dr * cs}px;width:${cs - 2}px;height:${cs - 2}px;border-radius:7px;background:${blockBg(piece.color)};box-shadow:${BLOCK_SHADOW}`;
    ghost.appendChild(cell);
  });
  document.body.appendChild(ghost);
  const srcEl = e.currentTarget;
  if (srcEl) srcEl.style.opacity = '.3';

  const touch = e.pointerType !== 'mouse';
  // Nâng khối lên cao hơn ngón tay ~48px (hoặc 1.8 ô) trên màn hình cảm ứng để không bị che khuất
  const liftY = touch ? Math.max(48, cs * 1.8) : cs * 0.45;

  let last = null;
  const move = (ev) => {
    const x = ev.clientX, y = ev.clientY - liftY;
    ghost.style.transform = `translate(${x - (maxC * cs) / 2}px, ${y - (maxR * cs) / 2}px) scale(1.07)`;
    const topLeftX = x - (maxC * cs) / 2 + cs / 2;
    const topLeftY = y - (maxR * cs) / 2 + cs / 2;
    const cell = cellFromPoint(topLeftX, topLeftY);
    if (cell) {
      last = { r: cell.r, c: cell.c };
      showPreview(piece, cell.r, cell.c, canPlace(B.board, piece, cell.r, cell.c));
    } else {
      last = null;
      clearPreview();
    }
  };
  const up = () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', up);
    ghost.remove();
    document.querySelectorAll('#blast-board [data-cell]').forEach(el => { el.style.opacity = ''; });
    clearPreview();
    if (srcEl) srcEl.style.opacity = '';
    if (last && B && !B.over && !B.rescueMode) {
      const placed = place(idx, last.r, last.c);
      if (!placed && B.tray[idx]) {
        blastSound('invalid');
        vibrate([20, 30, 20]);
        B.shakeAt = Date.now();
        triggerQuizRender();
      }
    }
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  move(e);
}

// ----- Giao diện -----
function trayPieceHtml(piece, idx) {
  if (!piece) return `<div style="width:92px;height:92px"></div>`;
  const cs = 18;
  const maxR = Math.max(...piece.cells.map(c => c[0])) + 1;
  const maxC = Math.max(...piece.cells.map(c => c[1])) + 1;
  const canFit = fitsAnywhere(B.board, piece);
  const cells = piece.cells.map(([r, c]) =>
    `<div style="position:absolute;left:${c * cs}px;top:${r * cs}px;width:${cs - 2}px;height:${cs - 2}px;border-radius:5px;background:${blockBg(piece.color)};box-shadow:${BLOCK_SHADOW}"></div>`
  ).join('');
  return `
    <div data-blast-piece="${idx}" class="${Date.now() - (B.trayAnimAt || 0) < 600 ? 'blast-tray-in' : ''}" title="${canFit ? 'Kéo thả vào bảng' : 'Không còn chỗ đặt khối này'}" style="width:92px;height:92px;display:flex;align-items:center;justify-content:center;cursor:${canFit ? 'grab' : 'not-allowed'};opacity:${canFit ? '1' : '0.38'};filter:${canFit ? 'none' : 'grayscale(.7)'};touch-action:none;user-select:none;animation-delay:${idx * 0.09}s">
      <div style="position:relative;width:${maxC * cs}px;height:${maxR * cs}px">${cells}</div>
    </div>`;
}

export function renderBlastMode() {
  ensureBlastCss();
  const stage = document.getElementById('quiz-stage');
  const statusEl = document.getElementById('quiz-status-text');
  if (!stage) return;

  if (!B || !B.pool.length) {
    if (statusEl) statusEl.innerText = 'Block Blast • Chưa có từ';
    stage.innerHTML = renderEmptyPoolCard('Chưa có từ vựng nào để chơi Block Blast.', 'blast-back-lib');
    document.getElementById('blast-back-lib').onclick = returnToLibrary;
    return;
  }

  if (statusEl) statusEl.innerText = `Block Blast • ${B.score} điểm • Đúng ${B.correct}${B.combo > 1 ? ` • Combo x${B.combo}` : ''}`;

  if (B.over) {
    const best = bestScore();
    stage.innerHTML = `
      <div class="p-6 rounded-3xl bg-slate-950/50 border border-white/20 text-center space-y-4">
        <div class="text-3xl">💥</div>
        <h4 class="text-lg font-extrabold text-white text-crisp">Hết chỗ đặt khối!</h4>
        <p class="text-sm text-white/85">Điểm: <strong class="text-amber-200">${B.score}</strong> • Kỷ lục: <strong class="text-amber-200">${best}</strong></p>
        <p class="text-xs text-white/75">
          Trả lời đúng <strong class="text-emerald-300">${B.correct}</strong> câu (+${B.correct * EXP_PER_CORRECT} EXP)
          • Sai <strong class="text-rose-300">${B.wrong}</strong>
          • Xoá <strong class="text-sky-200">${B.lines}</strong> hàng/cột
          ${B.maxCombo > 1 ? `• Combo cao nhất <strong class="text-amber-200">x${B.maxCombo}</strong>` : ''}
        </p>
        <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button type="button" id="blast-again" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold bg-sky-200 text-slate-950">↻ Chơi lại</button>
          <button type="button" id="blast-go-lib" class="liquid-pill px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white">← Từ của tuii</button>
        </div>
      </div>`;
    document.getElementById('blast-again').onclick = () => { startNewGame(); triggerQuizRender(); };
    document.getElementById('blast-go-lib').onclick = returnToLibrary;
    return;
  }

  const boardHtml = B.board.map((row, r) => row.map((col, c) => {
    const key = `${r}-${c}`;
    const bg = col ? blockBg(col) : 'rgba(255,255,255,.09)';
    const shadow = col ? BLOCK_SHADOW : 'inset 0 2px 5px rgba(0,0,0,.35)';
    const cls = B.clearingCells?.has(key) ? 'blast-cell-clear' : B.placedCells?.has(key) ? 'blast-cell-pop' : '';
    return `<div data-cell="${key}" data-bg="${bg}" data-shadow="${shadow}" class="${cls}" style="background:${bg};border-radius:7px;aspect-ratio:1;box-shadow:${shadow}"></div>`;
  }).join('')).join('');

  const q = B.question;
  const needQuestion = trayEmpty() || B.rescueMode;
  const optsHtml = needQuestion ? q.options.map((opt, i) => {
    let st = 'background:#fff;border:1.5px solid #ffc2d6;color:#6b2f45';
    if (q.pickedId) {
      if (opt.id === q.target.id) st = 'background:#d6f5e4;border:1.5px solid #4cc58b;color:#17603f';
      else if (opt.id === q.pickedId) st = 'background:#ffe0e0;border:1.5px solid #ff7a7a;color:#9b2c2c';
      else st = 'background:#fff;border:1.5px solid #f3d6df;color:#b08a98;opacity:.7';
    }
    return `<button type="button" data-blast-opt="${escapeHtml(opt.id)}" ${q.pickedId ? 'disabled' : ''} style="${st};text-align:left;padding:10px 12px;border-radius:14px;font-size:13px;font-weight:700;cursor:pointer" class="fc-math-target">${String.fromCharCode(65 + i)}. ${escapeHtml(opt.back)}</button>`;
  }).join('') : '';

  const bannerHtml = B.bannerText ? `
    <div style="margin-bottom:8px;padding:6px 12px;border-radius:14px;background:${B.rescueMode ? 'rgba(244,63,94,0.18)' : 'rgba(251,191,36,0.22)'};border:1.5px solid ${B.rescueMode ? '#fb7185' : '#fcd34d'};display:flex;align-items:center;justify-content:space-between;gap:8px">
      <span style="font-size:12px;font-weight:900;color:${B.rescueMode ? '#e11d48' : '#b45309'}">${escapeHtml(B.bannerText)}</span>
      <span style="font-size:11px;font-weight:700;color:#6b2f45">${escapeHtml(B.bannerSub)}</span>
    </div>` : '';

  stage.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:18px;justify-content:center;align-items:flex-start">
      <div style="flex:0 1 420px;min-width:260px;width:100%;max-width:420px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-weight:800">
          <span class="text-white blast-score-pop" key="${B.score}" style="font-size:22px">⭐ ${B.score}</span>
          <span class="text-white/75" style="font-size:12px">Kỷ lục ${bestScore()}${B.combo > 1 ? ` • 🔥 Combo x${B.combo}` : ''}</span>
        </div>
        ${bannerHtml}
        <div style="position:relative">
          <div id="blast-board" class="${Date.now() - (B.shakeAt || 0) < 350 ? 'blast-shake' : ''}" style="position:relative;display:grid;grid-template-columns:repeat(${SIZE},1fr);gap:4px;padding:8px;border-radius:18px;background:linear-gradient(180deg,#2b3a67,#1d2749);border:2px solid rgba(255,255,255,.25);box-shadow:inset 0 2px 14px rgba(0,0,0,.45), 0 12px 28px rgba(29,39,73,.35);touch-action:none;user-select:none">${boardHtml}</div>
          ${B.floatText ? `<div class="blast-float-text" style="color:#fde047;font-size:${B.combo >= 2 ? 34 : 28}px">${escapeHtml(B.floatText)}<div style="font-size:15px;color:#fff">${escapeHtml(B.floatSub)}</div></div>` : ''}
        </div>
        <div id="blast-tray" style="display:flex;justify-content:space-around;align-items:center;margin-top:12px;min-height:100px;border-radius:16px;background:rgba(255,255,255,.35);border:1.5px dashed #ffc2d6;padding:4px">
          ${B.rescueMode
            ? `<span class="text-rose-500" style="font-size:12px;font-weight:800;padding:8px;text-align:center">🆘 Hết chỗ đặt! Trả lời đúng câu cứu nguy bên cạnh để dọn 1 hàng & đổi khối mới 👉</span>`
            : (trayEmpty()
                ? `<span class="text-white/80" style="font-size:12px;font-weight:700;padding:8px;text-align:center">Hết khối rùi — trả lời đúng câu hỏi bên cạnh để nhận 3 khối mới ná 👉</span>`
                : B.tray.map((p, i) => trayPieceHtml(p, i)).join(''))}
        </div>
      </div>

      <div style="flex:1 1 260px;min-width:240px;max-width:420px">
        <div class="p-4 rounded-3xl bg-slate-950/45 border ${B.rescueMode ? 'border-rose-400/70' : 'border-white/15'}" style="${needQuestion ? '' : 'opacity:.85'}">
          <div class="text-[11px] font-bold uppercase tracking-wider ${B.rescueMode ? 'text-rose-400' : 'text-sky-200/80'}">
            ${B.rescueMode ? '🆘 CÂU HỎI CỨU NGUY (1 LẦN DUY NHẤT)' : (needQuestion ? 'Trả lời đúng để nhận khối mới' : 'Câu hỏi tiếp theo (mở khi hết khối)')}
          </div>
          <div class="text-xl font-extrabold text-white text-crisp fc-math-target" style="margin:8px 0">${escapeHtml(q.target.front)}</div>
          ${q.pickedId && q.wrong ? `<div style="font-size:12px;font-weight:800;margin-bottom:6px;color:#ff9e9e">${B.rescueMode ? '✕ Sai mất rồi — kết thúc ván!' : '✕ Chưa đúng — từ này sẽ quay lại sau 2 lượt'}</div>` : ''}
          ${!needQuestion && B.flash ? `<div style="font-size:12px;font-weight:800;margin-bottom:6px;color:#7ee0ad">${B.flash}</div>` : ''}
          <div style="display:grid;gap:8px">${needQuestion ? optsHtml : '<div class="text-xs text-white/70">Đặt hết 3 khối để mở câu hỏi.</div>'}</div>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button type="button" id="blast-restart" class="liquid-pill px-4 py-2 rounded-full text-xs font-bold text-white">↻ Ván mới</button>
          <button type="button" id="blast-sound" class="liquid-pill px-4 py-2 rounded-full text-xs font-bold text-white">${localStorage.getItem('dtgetsinh_blast_sound_v1') === '0' ? '🔇 Tiếng: Tắt' : '🔊 Tiếng: Bật'}</button>
          <button type="button" id="blast-go-lib2" class="liquid-pill px-4 py-2 rounded-full text-xs font-bold text-white/80">← Quay lại</button>
        </div>
      </div>
    </div>`;

  renderMathIfReady(stage);

  stage.querySelectorAll('[data-blast-piece]').forEach(el => {
    el.addEventListener('pointerdown', (e) => startDrag(e, parseInt(el.dataset.blastPiece, 10)));
  });
  stage.querySelectorAll('[data-blast-opt]').forEach(btn => {
    btn.onclick = () => answer(btn.dataset.blastOpt);
  });
  document.getElementById('blast-restart').onclick = () => { startNewGame(); triggerQuizRender(); };
  document.getElementById('blast-sound').onclick = () => {
    const off = localStorage.getItem('dtgetsinh_blast_sound_v1') === '0';
    localStorage.setItem('dtgetsinh_blast_sound_v1', off ? '1' : '0');
    triggerQuizRender();
  };
  document.getElementById('blast-go-lib2').onclick = returnToLibrary;
}
