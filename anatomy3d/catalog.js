// Mục lục Giải phẫu 3D theo vùng — thẻ mở chủ đề, vùng chưa xong ghi rõ.
const data = await fetch('./regions.json').then(r => r.json());
const grid = document.getElementById('grid');
for (const r of data.regions) {
  const card = document.createElement('article');
  card.className = 'card' + (r.status === 'ready' ? ' ready' : '');
  const topics = r.topics.map(t => `<li>${t}</li>`).join('');
  card.innerHTML = `
    <div class="stage" aria-hidden="true"><span>${r.nameEn}</span></div>
    <h2>${r.nameVi}</h2>
    <p>${r.description}</p>
    <ul>${topics}</ul>
    ${r.status === 'ready'
      ? `<a class="open" href="${r.href}">Mở chủ đề →</a>`
      : '<span class="soon">Đang dựng — chưa mở</span>'}`;
  grid.appendChild(card);
}
