// Mục lục Giải phẫu: thẻ vùng có hình render từ model sẵn có, tìm không dấu.
import { THUMBS } from './thumbs.js?v=1';
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const grid = document.getElementById('grid');
document.getElementById('btn-source')?.addEventListener('click', () => document.getElementById('source-dialog')?.showModal());
let regions = [];
function render(q = '') {
  const nq = fold(q);
  grid.innerHTML = '';
  for (const r of regions) {
    const hay = fold(`${r.nameVi} ${r.nameEn} ${r.description} ${(r.topics || []).join(' ')}`);
    if (nq && !nq.split(' ').every((t) => hay.includes(t))) continue;
    const card = document.createElement('article');
    card.className = 'card' + (r.status === 'ready' ? ' ready' : '');
    const topics = (r.topics || []).map((t) => `<li>${t}</li>`).join('');
    const thumb = THUMBS[r.id]
      ? `<img class="card-thumb" src="${THUMBS[r.id]}" alt="" loading="lazy">`
      : `<span class="card-thumb-empty" aria-hidden="true">Đang dựng</span>`;
    card.innerHTML = `
    <div class="stage">${thumb}<span class="stage-en">${r.nameEn}</span></div>
    <h2>${r.nameVi}</h2>
    <p>${r.description}</p>
    <ul class="chips">${topics}</ul>
    ${r.status === 'ready'
      ? `<a class="open" href="${r.href}">Mở mô hình 3D →</a>`
      : '<span class="soon">Đang dựng — chưa mở</span>'}`;
    grid.appendChild(card);
  }
  if (!grid.children.length) grid.innerHTML = '<p class="muted">Không thấy vùng/hệ khớp tìm kiếm.</p>';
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
