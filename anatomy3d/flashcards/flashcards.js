// Flashcard Giải phẫu: hero + lưới thẻ vùng ảnh render model BodyParts3D, nội dung thẻ sắp mở.
import { THUMBS } from '../thumbs.js?v=1';
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const shortDesc = (s) => (s || '').split('—')[0].trim().replace(/\.$/, '') + '.';
const grid = document.getElementById('fc-grid');
document.getElementById('btn-source')?.addEventListener('click', () => document.getElementById('source-dialog')?.showModal());
document.getElementById('btn-mixed')?.addEventListener('click', () => document.getElementById('mixed-dialog')?.showModal());
const heroImg = document.getElementById('hero-img');
if (heroImg && THUMBS['head-neck']) heroImg.src = THUMBS['head-neck'];
let regions = [];
function render(q = '') {
  const nq = fold(q);
  grid.innerHTML = '';
  for (const r of regions) {
    const hay = fold(`${r.nameVi} ${r.nameEn} ${r.description} ${(r.topics || []).join(' ')}`);
    if (nq && !nq.split(' ').every((t) => hay.includes(t))) continue;
    const card = document.createElement('article');
    card.className = 'card folder';
    const thumb = THUMBS[r.id];
    const decks = (r.topics || []).length;
    card.innerHTML = `
    <div class="stage">${thumb ? `<img src="${thumb}" alt="${r.nameVi}" loading="lazy">` : `<span class="stage-empty">${r.nameEn}</span>`}</div>
    <h2>${r.nameVi}</h2>
    <p class="card-desc">${shortDesc(r.description)}</p>
    <p class="card-meta">${decks} bộ con · sắp mở</p>
    <div class="card-foot">${r.status === 'ready'
      ? `<a class="open" href="../${r.href.replace('./', '')}">Học 3D trước</a><a class="arrow-btn" href="../${r.href.replace('./', '')}" aria-label="Học 3D trước: ${r.nameVi}">→</a>`
      : '<span class="soon">Đang dựng</span>'}</div>`;
    grid.appendChild(card);
  }
  if (!grid.children.length) grid.innerHTML = '<p class="muted">Không thấy vùng khớp.</p>';
}
try {
  const data = await fetch('../regions.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  regions = data.regions || [];
  render();
} catch (e) {
  console.error('regions.json', e);
  grid.innerHTML = '<p class="muted">Chưa tải được thư mục. <button type="button" onclick="location.reload()">Thử lại</button></p>';
}
document.getElementById('fc-search')?.addEventListener('input', (e) => render(e.target.value));
