// Thư mục flashcard theo vùng — chỉ khung điều hướng, nội dung thẻ sắp mở.
import { THUMBS } from '../thumbs.js?v=1';
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const grid = document.getElementById('fc-grid');
document.getElementById('btn-source')?.addEventListener('click', () => document.getElementById('source-dialog')?.showModal());
let regions = [];
function render(q = '') {
  const nq = fold(q);
  grid.innerHTML = '';
  for (const r of regions) {
    const hay = fold(`${r.nameVi} ${r.nameEn} ${(r.topics || []).join(' ')}`);
    if (nq && !nq.split(' ').every((t) => hay.includes(t))) continue;
    const card = document.createElement('article');
    card.className = 'card folder';
    const all = r.topics || []; const decks = all.slice(0, 3).map((t) => `<li><span class="deck-name">${t}</span><span class="deck-state">Sắp mở</span></li>`).join('') + (all.length > 3 ? `<li><span class="deck-name">+${all.length - 3} bộ nữa</span></li>` : '');
    const thumb = THUMBS[r.id]
      ? `<img class="card-thumb" src="${THUMBS[r.id]}" alt="" loading="lazy">`
      : `<span class="card-thumb-empty" aria-hidden="true">Đang dựng</span>`;
    card.innerHTML = `
    <div class="stage">${thumb}</div>
    <h2>${r.nameVi}</h2>
    <ul class="deck-list">${decks}</ul>
    <span class="soon">Sắp mở</span>
    ${r.status === 'ready' ? `<a class="open" href="../${r.href.replace('./', '')}">Học 3D →</a>` : ''}`;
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
