// Nạp lười mammoth/pdf.js chỉ khi người dùng nhập file Word/PDF.
const CDN = {
  mammoth: 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js',
  pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
};
const pending = {};
function loadScript(src, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const timer = setTimeout(() => { s.remove(); reject(new Error('Tải thư viện đọc file quá lâu — kiểm tra mạng rồi thử lại.')); }, timeoutMs);
    s.src = src;
    s.onload = () => { clearTimeout(timer); resolve(); };
    s.onerror = () => { clearTimeout(timer); reject(new Error('Không tải được thư viện đọc file — kiểm tra mạng rồi thử lại.')); };
    document.head.appendChild(s);
  });
}
export async function loadMammoth() {
  if (window.mammoth) return window.mammoth;
  pending.mammoth ??= loadScript(CDN.mammoth).then(() => {
    if (!window.mammoth) throw new Error('Thư viện đọc Word tải xong nhưng không dùng được — thử lại giúp tớ.');
    return window.mammoth;
  }).catch((e) => { pending.mammoth = null; throw e; });
  return pending.mammoth;
}
export async function loadPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  pending.pdfjs ??= loadScript(CDN.pdfjs).then(() => {
    if (!window.pdfjsLib) throw new Error('Thư viện đọc PDF tải xong nhưng không dùng được — thử lại giúp tớ.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
    return window.pdfjsLib;
  }).catch((e) => { pending.pdfjs = null; throw e; });
  return pending.pdfjs;
}

// Gom text item PDF thành dòng theo tọa độ Y, xử lý 2 cột:
// cột trái đọc hết rồi mới cột phải khi trang có khoảng trống dọc rõ ở giữa.
export function pdfItemsToLines(items, pageWidth = 0) {
  const clean = (items || []).filter((i) => i && typeof i.str === 'string' && i.str.trim());
  if (!clean.length) return [];
  const rows = new Map();
  for (const item of clean) {
    const x = item.transform?.[4] ?? 0;
    const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x, str: item.str });
  }
  const sortedY = [...rows.keys()].sort((a, b) => b - a);
  // Nhận diện 2 cột: nhiều dòng bắt đầu ở nửa phải và ít dòng vắt qua giữa trang.
  let twoCol = false, mid = pageWidth / 2;
  if (pageWidth > 0) {
    const starts = clean.map((i) => i.transform?.[4] ?? 0);
    const rightStarts = starts.filter((x) => x > mid * 0.92 && x < mid * 1.35).length;
    twoCol = rightStarts >= Math.max(4, clean.length * 0.18);
  }
  const lineOf = (cells) => cells.sort((a, b) => a.x - b.x).map((c) => c.str.trim()).join(' ').replace(/\s+/g, ' ').trim();
  if (!twoCol) return sortedY.map((y) => lineOf(rows.get(y))).filter(Boolean);
  const left = [], right = [];
  for (const y of sortedY) {
    const cells = rows.get(y);
    const l = cells.filter((c) => c.x < mid), r = cells.filter((c) => c.x >= mid);
    if (l.length) left.push(lineOf(l));
    if (r.length) right.push(lineOf(r));
  }
  return [...left, ...right].filter(Boolean);
}

// Bỏ header/footer lặp và số trang đứng một mình.
export function stripPdfChrome(pagesLines) {
  const counts = new Map();
  for (const lines of pagesLines) {
    for (const line of [lines[0], lines[lines.length-1]].filter(Boolean)) counts.set(line, (counts.get(line) || 0) + 1);
  }
  const repeated = new Set([...counts].filter(([, n]) => pagesLines.length > 2 && n >= Math.ceil(pagesLines.length * 0.6)).map(([l]) => l));
  return pagesLines.map((lines) => lines.filter((l) => !repeated.has(l) && !/^(trang|page)?\s*\d+\s*(\/\s*\d+)?$/i.test(l)));
}

export async function extractPdfText(file) {
  const pdfjsLib = await loadPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(pdfItemsToLines(content.items, page.getViewport({ scale: 1 }).width));
  }
  return stripPdfChrome(pages).map((lines) => lines.join('\n')).join('\n');
}
