// Mục lục Giải phẫu 3D: hero + lưới thẻ vùng ảnh render model BodyParts3D, tìm không dấu.
import { THUMBS } from './thumbs.js?v=1';
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const shortDesc = (s) => (s || '').split('—')[0].trim().replace(/\.$/, '') + '.';
const grid = document.getElementById('grid');
document.getElementById('btn-source')?.addEventListener('click', () => document.getElementById('source-dialog')?.showModal());
const heroImg = document.getElementById('hero-img');
if (heroImg && THUMBS['upper-limb']) heroImg.src = THUMBS['upper-limb'];
let regions = [];
function render(q = '') {
  const nq = fold(q);
  grid.innerHTML = '';
  for (const r of regions) {
    const hay = fold(`${r.nameVi} ${r.nameEn} ${r.description} ${(r.topics || []).join(' ')}`);
    if (nq && !nq.split(' ').every((t) => hay.includes(t))) continue;
    const card = document.createElement('article');
    card.className = 'card' + (r.status === 'ready' ? ' ready' : '');
    const thumb = THUMBS[r.id];
    const topics = (r.topics || []).length;
    card.innerHTML = `
    <div class="stage">${thumb ? `<img src="${thumb}" alt="${r.nameVi}" loading="lazy">` : `<span class="stage-empty">${r.nameEn}</span>`}</div>
    <h2>${r.nameVi}</h2>
    <p class="card-desc">${shortDesc(r.description)}</p>
    <p class="card-meta">${topics} chủ đề</p>
    <div class="card-foot">${r.status === 'ready'
      ? `<a class="open" href="${r.href}">Mở khu vực</a><a class="arrow-btn" href="${r.href}" aria-label="Mở khu vực: ${r.nameVi}">→</a>`
      : '<span class="soon">Đang dựng</span>'}</div>`;
    grid.appendChild(card);
  }
  if (!grid.children.length) grid.innerHTML = '<p class="muted">Không thấy vùng khớp.</p>';
}
try {
  const data = await fetch('./regions.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  regions = data.regions || [];
  render();
} catch (e) {
  console.error('regions.json', e);
  grid.innerHTML = '<p class="muted">Chưa tải được mục lục. <button type="button" onclick="location.reload()">Thử lại</button></p>';
}
document.getElementById('cat-search')?.addEventListener('input', (e) => render(e.target.value));
