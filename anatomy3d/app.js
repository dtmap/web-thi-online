// Giải phẫu 3D — xương chi trên. Three.js chỉ tải khi mở trang này.
// 5 xương dài/dẹt + bàn tay tách 27 xương riêng (models/hand/, xem split-hand.mjs).
// CDN/model lỗi: báo rõ + nút Thử lại; danh sách/tìm kiếm/quiz chữ vẫn dùng được.
let THREE, OrbitControls, OBJLoader;

const $ = (id) => document.getElementById(id);
const stage = $('stage'), statusEl = $('status'), labelsEl = $('labels');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GROUP_VI = { carpal: 'Xương cổ tay (8)', metacarpal: 'Xương bàn (5)', phalangeal: 'Xương đốt ngón (14)' };

let bones = [], handParts = [];
let selected = null, selectedPart = null, isolate = false, showLabels = false;
let quiz = null;
const layers = { skin: false, muscle: true, bone: true, organ: true };
const meshes = new Map(); // key: boneId hoặc "hand:<partId>" -> Object3D
const missing = new Map(); // key -> model path chưa tải được
let sceneRefs = null; // {renderer, scene, camera, controls, root, HOME}
let initRunning = false;

function setStatus(msg, retryFn) {
  statusEl.textContent = '';
  const span = document.createElement('span'); span.textContent = msg; statusEl.appendChild(span);
  if (retryFn) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'retry'; btn.textContent = 'Thử lại';
    btn.addEventListener('click', retryFn);
    statusEl.appendChild(btn);
  }
}

// --- Danh sách + tìm kiếm (không dấu), gồm cả 27 xương bàn tay ---
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
function renderList(filter = '') {
  const q = fold(filter.trim());
  const toks = q.split(' ').filter(Boolean);
  const match = (hay) => !toks.length || toks.every((t) => hay.includes(t));
  const list = $('bone-list'); list.innerHTML = '';
  for (const b of bones) {
    const hay = fold(`${b.nameVi} ${b.nameLatin} ${b.landmarks.map((m) => m.nameVi || m).join(' ')}`);
    if (match(hay)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${b.nameVi} · ${b.nameLatin}${b.needsCheck ? ' · cần kiểm tra' : ''}`;
      btn.setAttribute('aria-current', selected?.id === b.id && !selectedPart ? 'true' : 'false');
      btn.addEventListener('click', () => pick(b.id, null, 'list'));
      list.appendChild(btn);
    }
    if (q && b.parts) for (const p of b.parts) {
      if (!match(fold(`${p.nameVi} ${p.nameLatin} ${p.nameEn}`))) continue;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'part-hit';
      btn.textContent = `↳ ${p.nameVi} · ${p.nameLatin}`;
      btn.setAttribute('aria-current', selectedPart?.id === p.id ? 'true' : 'false');
      btn.addEventListener('click', () => pick(b.id, p.id, 'list'));
      list.appendChild(btn);
    }
  }
  if (!list.children.length) list.innerHTML = '<p class="muted">Không thấy xương nào khớp.</p>';
}
$('search').addEventListener('input', (e) => renderList(e.target.value));
$('btn-source')?.addEventListener('click', () => $('source-dialog')?.showModal());

function showInfo(b, part) {
  $('bone-name').textContent = part ? part.nameVi : b.nameVi;
  $('bone-latin').textContent = (part ? `${part.nameLatin} · ${part.nameEn}` : b.nameLatin)
    + (b.needsCheck ? ' · cần kiểm tra với giáo trình' : '');
  $('bone-desc').textContent = part
    ? `${GROUP_VI[part.group]} — thuộc ${b.nameVi.toLowerCase()}. Nguồn model: ${part.source}.`
    : b.description;
  const c = $('bone-clinical');
  c.hidden = !b.clinical || !!part; c.textContent = b.clinical ? 'Lâm sàng: ' + b.clinical : '';
  renderLandmarks(b);
  renderPartList(b);
}

function renderPartList(b) {
  const box = $('part-box');
  if (!b.parts) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false; box.innerHTML = '<h3>27 xương bàn tay — bấm để tô sáng từng xương</h3>';
  for (const group of Object.keys(GROUP_VI)) {
    const h = document.createElement('p'); h.className = 'part-group'; h.textContent = GROUP_VI[group]; box.appendChild(h);
    const wrap = document.createElement('div'); wrap.className = 'part-list';
    for (const p of b.parts.filter((x) => x.group === group)) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = p.nameVi.replace(/ \(.*\)$/, '');
      btn.title = `${p.nameVi} · ${p.nameLatin}`;
      btn.setAttribute('aria-current', selectedPart?.id === p.id ? 'true' : 'false');
      btn.addEventListener('click', () => pick(b.id, p.id, 'part-list'));
      wrap.appendChild(btn);
    }
    box.appendChild(wrap);
  }
}

const keyOf = (boneId, partId) => (partId ? `${boneId}:${partId}` : boneId);
function isHighlighted(key) {
  if (quiz?.current?.type === 'name' && !quiz.current.answered) return key === quiz.current.targetKey;
  if (selectedPart) return key === keyOf(selected.id, selectedPart.id);
  return !!selected && (key === selected.id || key.startsWith(selected.id + ':'));
}
function highlight() {
  for (const [key, obj] of meshes) {
    const boneId = obj.userData.boneId;
    let visible = obj.userData.userVisible !== false;
    if (isolate && selected) {
      visible = selectedPart ? key === keyOf(selected.id, selectedPart.id)
        : boneId === selected.id;
    }
    if (layers[bones.find((x) => x.id === boneId)?.layer || 'bone'] === false) visible = false;
    obj.visible = visible;
    const hot = isHighlighted(key);
    const dim = selectedPart && boneId === selected.id && !hot;
    obj.traverse((n) => {
      if (n.isMesh) {
        n.material.color.set(hot ? 0xe8cf9e : dim ? 0xd8cdb4 : (bones.find((x) => x.id === boneId)?.color || 0xf3ead8));
        n.material.emissive?.set(hot ? 0x4a3820 : 0x000000);
      }
    });
  }
  scheduleLabels();
}

function pick(boneId, partId, source) {
  const b = bones.find((x) => x.id === boneId);
  if (!b) return;
  const part = partId ? b.parts?.find((p) => p.id === partId) : null;
  if (quiz && !quiz.current?.answered && quiz.current?.type === 'click') return answerQuiz(b, part);
  if (quiz && !quiz.current?.answered && quiz.current?.type === 'landmark') {
    setStatus('Câu này bấm đúng tên mốc trong danh sách Mốc giải phẫu bên trái nhé.'); return;
  }
  if (quiz && !quiz.current?.answered) { setStatus('Đang kiểm tra: chọn đáp án trong hộp Kiểm tra bên trái.'); return; }
  selected = b; selectedPart = part || null;
  hideLandmarkMarker();
  showInfo(b, selectedPart); renderList($('search').value); highlight();
  if (sceneRefs && (source === 'list' || source === 'part-list')) frameSelected();
  setStatus(`Đang xem: ${selectedPart ? selectedPart.nameVi : b.nameVi} (${selectedPart ? selectedPart.nameLatin : b.nameLatin})`);
}


// --- Mốc giải phẫu: bấm mốc -> điểm sáng trên bề mặt + camera khung xương ---
let landmarkMarker = null, landmarkRing = null, activeLandmark = null;
function hideLandmarkMarker() {
  if (landmarkMarker) landmarkMarker.visible = false;
  if (landmarkRing) landmarkRing.visible = false;
  const tag = $('landmark-tag'); if (tag) tag.hidden = true;
}
function renderLandmarks(b) {
  const box = $('bone-landmarks'); box.innerHTML = '';
  $('landmark-info').hidden = true; activeLandmark = null;
  if (!b.landmarks?.length) { box.innerHTML = '<p class="muted">Chưa soạn mốc cho cấu trúc này.</p>'; return; }
  for (const m of b.landmarks) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'landmark-btn';
    btn.textContent = (m.nameVi || m) + (m.nameLatin ? ` · ${m.nameLatin}` : '');
    btn.setAttribute('aria-current', 'false');
    btn.addEventListener('click', () => pickLandmark(b, m, btn));
    box.appendChild(btn);
  }
}
// Chiếu điểm mốc lên bề mặt mesh thật: đỉnh gần nhất (thay tỉ lệ hộp bao thuần,
// vốn đặt điểm lơ lửng dưới/trong xương, vd củ nón xương đòn lệch ~26mm).
function snapToSurface(objs, point) {
  let best = null, bestD = Infinity;
  const v = new THREE.Vector3();
  for (const o of objs) o.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const stride = Math.max(1, Math.floor(pos.count / 8000));
    n.updateWorldMatrix(true, false);
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld);
      const d = v.distanceToSquared(point);
      if (d < bestD) { bestD = d; best = v.clone(); }
    }
  });
  return best || point;
}
function pickLandmark(b, m, btn) {
  if (quiz && !quiz.current?.answered && quiz.current?.type === 'landmark') return answerLandmarkQuiz(b, m, btn);
  activeLandmark = m;
  for (const el of $('bone-landmarks').children) el.setAttribute('aria-current', String(el === btn));
  const info = $('landmark-info');
  info.hidden = false;
  info.innerHTML = '';
  const t = document.createElement('strong'); t.textContent = `${m.nameVi || m}${m.nameLatin ? ' · ' + m.nameLatin : ''}`;
  const d = document.createElement('p'); d.textContent = m.desc || 'Mô tả đang soạn theo giáo trình.';
  info.append(t, d);
  if (m.needsCheck) { const n = document.createElement('p'); n.className = 'muted'; n.textContent = 'Vị trí điểm mốc cần kiểm tra với giáo trình/model.'; info.appendChild(n); }
  if (!sceneRefs || !THREE || !m.anchor) { setStatus(`Mốc: ${m.nameVi || m} (model chưa tải xong nên chưa đánh dấu điểm).`); return; }
  const objs = [...meshes.entries()]
    .filter(([k]) => m.part ? k === keyOf(b.id, m.part) : k === b.id || k.startsWith(b.id + ':'))
    .map(([, o]) => o);
  if (!objs.length) { setStatus(`Mốc: ${m.nameVi || m} (chưa có model để đánh dấu).`); return; }
  const box = new THREE.Box3();
  for (const o of objs) box.union(new THREE.Box3().setFromObject(o));
  const min = box.min, size = box.getSize(new THREE.Vector3());
  const seed = new THREE.Vector3(min.x + m.anchor[0] * size.x, min.y + m.anchor[1] * size.y, min.z + m.anchor[2] * size.z);
  const point = snapToSurface(objs, seed);
  if (!landmarkMarker) {
    landmarkMarker = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb454, depthTest: false, transparent: true, opacity: 0.95 }));
    landmarkMarker.renderOrder = 10;
    landmarkRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd28a, depthTest: false, transparent: true, opacity: 0.9 }));
    landmarkRing.renderOrder = 10;
    sceneRefs.scene.add(landmarkMarker, landmarkRing);
  }
  const markerScale = Math.max(size.length() * 0.018, 1.8);
  landmarkMarker.visible = true;
  landmarkMarker.position.copy(point);
  landmarkMarker.scale.setScalar(markerScale);
  landmarkMarker.userData.baseScale = markerScale;
  landmarkRing.visible = true;
  landmarkRing.position.copy(point);
  landmarkRing.scale.setScalar(markerScale);
  const tag = $('landmark-tag');
  if (tag) { tag.hidden = false; tag.textContent = m.nameVi || m; tag.dataset.point = JSON.stringify([point.x, point.y, point.z]); }
  const center = box.getCenter(new THREE.Vector3());
  const dir = sceneRefs.camera.position.clone().sub(sceneRefs.controls.target).normalize();
  sceneRefs.controls.target.copy(point);
  sceneRefs.camera.position.copy(point).add(dir.multiplyScalar(Math.max(size.length() * 1.15, 90)));
  setStatus(`Mốc: ${m.nameVi || m} — điểm cam trên ${b.nameVi}.`);
}
// --- Góc nhìn atlas: Trước/Sau/Bên/Trong + thu phóng + sáng/tối + toàn màn hình ---
function setView(name) {
  if (!sceneRefs) { setStatus('Model chưa tải xong.'); return; }
  const { camera, controls, root, HOME } = sceneRefs;
  // Về khung toàn cảnh vùng đang xem, không giữ zoom cận mốc/xương.
  const box = new THREE.Box3().setFromObject(root);
  const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  const size = box.isEmpty() ? 600 : box.getSize(new THREE.Vector3()).length();
  const dist = Math.max(HOME.length(), size * 1.5, 300);
  const dirs = { front: [0, 0, 1], back: [0, 0, -1], lateral: [-1, 0, 0], medial: [1, 0, 0] };
  const d = dirs[name] || dirs.front;
  controls.target.copy(center);
  camera.position.set(center.x + d[0] * dist, center.y + d[1] * dist, center.z + d[2] * dist);
  camera.up.set(0, 1, 0); camera.lookAt(center);
  scheduleLabels(true);
}
for (const btn of document.querySelectorAll('[data-view]')) btn.addEventListener('click', () => setView(btn.dataset.view));
function zoomBy(f) {
  if (!sceneRefs) return;
  const { camera, controls } = sceneRefs;
  const v = camera.position.clone().sub(controls.target).multiplyScalar(f);
  camera.position.copy(controls.target).add(v);
}
$('btn-zoom-in')?.addEventListener('click', () => zoomBy(0.8));
$('btn-zoom-out')?.addEventListener('click', () => zoomBy(1.25));
$('btn-theme')?.addEventListener('click', (e) => {
  const light = document.body.classList.toggle('light');
  e.currentTarget.textContent = light ? 'Tối' : 'Sáng';
  e.currentTarget.setAttribute('aria-pressed', String(light));
});
$('btn-full')?.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.();
});
for (const btn of document.querySelectorAll('[data-syslayer]')) {
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    const k = btn.dataset.syslayer; layers[k] = !layers[k];
    btn.setAttribute('aria-pressed', String(layers[k])); highlight();
  });
}
// Lớp chỉ bật khi vùng đang xem có model thật; không có thì khóa + ghi chưa mở
// như các lớp mô liên kết/cơ/mạch/thần kinh. Vỏ da hiện chỉ là vỏ trừu tượng,
// chưa có model da thật nên luôn khóa.
function refreshLayerButtons() {
  const has = { bone: bones.some((b) => (b.layer || 'bone') === 'bone'),
    organ: bones.some((b) => b.layer === 'organ'), skin: false };
  const label = { bone: 'Xương', organ: 'Cơ quan', skin: 'Vỏ da' };
  for (const btn of document.querySelectorAll('[data-syslayer], [data-layer]')) {
    const k = btn.dataset.syslayer || btn.dataset.layer;
    if (!(k in has)) continue;
    btn.disabled = !has[k];
    btn.textContent = has[k] ? label[k] : `${label[k]} · chưa mở`;
    btn.title = has[k] ? '' : `Vùng này chưa có model ${label[k].toLowerCase()} thật`;
    btn.setAttribute('aria-pressed', String(has[k] && layers[k] !== false));
  }
  if (sceneRefs?.skinShell) sceneRefs.skinShell.visible = false;
}
// --- Cây vùng/hệ bên trái ---
async function renderRegionTree(current) {
  try {
    const data = await fetch('./regions.json').then((r) => r.json());
    const regions = data.regions || data;
    const nav = $('region-tree'); nav.innerHTML = '<strong>Vùng / hệ</strong>';
    for (const r of regions) {
      const planned = r.status && r.status !== 'ready';
      const a = document.createElement(planned ? 'span' : 'a');
      a.textContent = r.nameVi || r.name || r.id;
      if (planned) { a.className = 'tree-planned'; a.textContent += ' · đang dựng'; a.setAttribute('aria-disabled', 'true'); }
      else a.href = r.href || `./index.html?system=${encodeURIComponent(r.id)}`;
      if (r.id === current) a.setAttribute('aria-current', 'page');
      nav.appendChild(a);
    }
  } catch { /* catalog vẫn vào được từ sảnh */ }
}

// --- Quiz: 3 kiểu câu (bấm mốc/xương, gọi tên phần tô sáng, trắc nghiệm chữ) + tổng kết ---
const shuffle = (arr) => arr.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const sample = (arr, n, exclude) => shuffle(arr.filter((x) => x !== exclude)).slice(0, n);

function buildQuiz() {
  const handBone = bones.find((b) => b.id === 'hand');
  const clickTargets = [
    ...bones.map((b) => ({ bone: b, part: null, label: b.nameVi })),
    ...(handBone ? handParts.filter((p) => ['scaphoid', 'lunate', 'capitate', 'hamate', 'metacarpal-1', 'metacarpal-3'].includes(p.id))
      .map((p) => ({ bone: handBone, part: p, label: p.nameVi })) : []),
  ];
  const mcPool = bones.flatMap((b) => (b.landmarks || []).map((m) => ({ b, m: m.nameVi || m })));
  const lmPool = bones.flatMap((b) => (b.landmarks || [])
    .filter((m) => typeof m === 'object' && m.anchor)
    .map((m) => ({ b, m })));
  const types = ['click'];
  if (lmPool.length >= 2) types.push('landmark');
  if (clickTargets.length >= 2) types.push('name');
  if (mcPool.length && bones.length >= 2) types.push('mc');
  const total = Math.min(9, Math.max(types.length, clickTargets.length * types.length));
  const clickBag = shuffle(clickTargets), nameBag = shuffle(clickTargets), mcBag = shuffle(mcPool), lmBag = shuffle(lmPool);
  const qs = [];
  for (let i = 0; qs.length < total; i++) {
    const type = types[i % types.length];
    if (type === 'landmark') {
      const { b, m } = lmBag[Math.floor(i / types.length) % lmBag.length];
      qs.push({ type, bone: b, part: null, landmark: m, targetKey: b.id,
        prompt: `Bấm vào mốc: ${m.nameVi} (trên ${b.nameVi.toLowerCase()})`,
        answerLabel: m.nameVi });
    } else if (type === 'mc') {
      const { b, m } = mcBag[qs.length % mcBag.length] || mcBag[0];
      qs.push({ type, bone: b, part: null, targetKey: b.id,
        prompt: `Mốc “${m}” thuộc cấu trúc nào?`, answerLabel: b.nameVi,
        options: shuffle([b.nameVi, ...sample(bones, 3, b).map((x) => x.nameVi)]) });
    } else {
      const bag = type === 'click' ? clickBag : nameBag;
      const t = bag[Math.floor(i / types.length) % bag.length];
      if (type === 'click') {
        qs.push({ type, bone: t.bone, part: t.part, targetKey: keyOf(t.bone.id, t.part?.id),
          prompt: `Bấm vào: ${t.label}`, answerLabel: t.label });
      } else {
        const pool = t.part ? handParts : bones;
        const wrong = sample(pool, 3, t.part || t.bone).map((x) => x.nameVi).filter((x) => x !== t.label);
        qs.push({ type, bone: t.bone, part: t.part, targetKey: keyOf(t.bone.id, t.part?.id),
          prompt: 'Phần đang tô sáng là cấu trúc nào?', answerLabel: t.label,
          options: shuffle([t.label, ...new Set(wrong)]) });
      }
    }
  }
  return qs;
}

function saveWrongToSrs(q, pickedLabel) {
  try {
    const key = 'dtg-anatomy3d-wrong';
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    arr.push({ prompt: q.prompt, boneId: q.bone.id, partId: q.part?.id || null, answer: q.answerLabel, picked: pickedLabel, at: new Date().toISOString(), due: Date.now() });
    localStorage.setItem(key, JSON.stringify(arr.slice(-200)));
  } catch { /* trình duyệt chặn lưu trữ thì bỏ qua */ }
}

function startQuiz() {
  if (bones.length < 2) { setStatus('Vùng này mới có 1 cấu trúc nên chưa mở kiểm tra.'); return; }
  quiz = { qs: buildQuiz(), i: 0, score: 0, wrong: [], current: null };
  $('quiz-box').hidden = false;
  $('quiz-box').scrollIntoView({ block: 'start', behavior: 'smooth' });
  renderQuestion();
}
function endQuiz() {
  const total = quiz.qs.length, score = quiz.score, wrong = quiz.wrong;
  quiz = null; hideLandmarkMarker();
  $('btn-quiz').setAttribute('aria-pressed', 'false');
  $('quiz-prompt').textContent = `Tổng kết: đúng ${score}/${total}`;
  $('quiz-score').textContent = wrong.length
    ? 'Câu sai đã ghi vào sổ tay ôn. Xem lại đáp án đúng ở dưới rồi làm lại một lượt nữa nhé.'
    : 'Đúng hết, ngon. Làm lại để trộn câu khác.';
  const box = $('quiz-options'); box.innerHTML = '';
  for (const w of wrong) {
    const p = document.createElement('p'); p.className = 'quiz-wrong';
    p.textContent = `✗ ${w.prompt} — cậu chọn “${w.picked}”, đáp án đúng: ${w.answer}.`;
    box.appendChild(p);
  }
  const again = document.createElement('button');
  again.type = 'button'; again.textContent = 'Làm lại lượt mới';
  again.addEventListener('click', () => { $('btn-quiz').setAttribute('aria-pressed', 'true'); startQuiz(); });
  box.appendChild(again);
  $('quiz-next').hidden = true;
  highlight();
}
function renderQuestion() {
  if (quiz.i >= quiz.qs.length) return endQuiz();
  const q = quiz.qs[quiz.i]; q.answered = false; quiz.current = q;
  $('quiz-prompt').textContent = `Câu ${quiz.i + 1}/${quiz.qs.length}: ${q.prompt}`;
  $('quiz-score').textContent = `Điểm: ${quiz.score}/${quiz.i}`;
  const box = $('quiz-options'); box.innerHTML = '';
  $('quiz-next').hidden = true;
  if (q.type === 'landmark') {
    const hint = document.createElement('p'); hint.className = 'muted';
    hint.textContent = 'Bấm đúng tên mốc trong danh sách Mốc giải phẫu bên dưới. Bấm sai là tính sai luôn, nên nhìn kỹ nhé.';
    box.appendChild(hint);
    selected = q.bone; selectedPart = null; hideLandmarkMarker();
    showInfo(q.bone, null); renderList($('search').value);
  } else if (q.type === 'click') {
    const hint = document.createElement('p'); hint.className = 'muted';
    hint.textContent = q.part
      ? 'Bấm đúng xương đó trên mô hình, hoặc chọn trong danh sách 27 xương bàn tay bên dưới.'
      : 'Bấm đúng xương đó trên mô hình hoặc trong danh sách.';
    box.appendChild(hint);
    if (q.part) { selected = q.bone; selectedPart = null; showInfo(q.bone, null); }
  } else {
    for (const opt of q.options) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'quiz-option'; btn.textContent = opt;
      btn.addEventListener('click', () => answerQuiz(null, null, opt));
      box.appendChild(btn);
    }
    if (q.type === 'name') { selected = q.bone; selectedPart = q.part; }
  }
  highlight();
}
function answerLandmarkQuiz(b, m, btn) {
  const q = quiz.current;
  if (!q || q.answered) return;
  const pickedLabel = m.nameVi || m;
  const correct = b.id === q.bone.id && pickedLabel === q.answerLabel;
  q.answered = true;
  if (correct) quiz.score++;
  else { quiz.wrong.push({ prompt: q.prompt, picked: pickedLabel, answer: q.answerLabel }); saveWrongToSrs(q, pickedLabel); }
  quizFeedback(correct, q);
  for (const el of $('bone-landmarks').children) {
    el.disabled = true;
    if (el.textContent.startsWith(q.answerLabel)) el.classList.add('correct');
    else if (el === btn) el.classList.add('wrong');
  }
  // Hiện điểm mốc đúng trên mô hình để nhớ vị trí (dù đúng hay sai).
  const correctBtn = [...$('bone-landmarks').children].find((el) => el.textContent.startsWith(q.answerLabel));
  const savedQuiz = quiz; quiz = null;
  pickLandmark(q.bone, q.landmark, correctBtn);
  quiz = savedQuiz;
  $('quiz-next').hidden = false;
  $('quiz-next').textContent = quiz.i + 1 >= quiz.qs.length ? 'Xem tổng kết' : 'Câu tiếp';
  $('quiz-next').focus();
  highlight();
}
function quizFeedback(correct, q) {
  $('quiz-score').textContent = correct
    ? `Đúng rồi. Điểm: ${quiz.score}/${quiz.i + 1}`
    : `Chưa đúng — đáp án là ${q.answerLabel}. Đã ghi vào sổ tay ôn. Điểm: ${quiz.score}/${quiz.i + 1}`;
  stage.classList.remove('flash-correct', 'flash-wrong');
  void stage.offsetWidth;
  stage.classList.add(correct ? 'flash-correct' : 'flash-wrong');
  setStatus(correct ? `Đúng: ${q.answerLabel}.` : `Chưa đúng. Đáp án đúng: ${q.answerLabel}.`);
}
function answerQuiz(bone, part, optionLabel) {
  const q = quiz.current;
  if (!q || q.answered) return;
  q.answered = true;
  const pickedLabel = optionLabel ?? (part ? part.nameVi : bone.nameVi);
  const correct = q.type === 'click'
    ? bone.id === q.bone.id && (!q.part || (part?.id || null) === q.part.id)
    : optionLabel === q.answerLabel;
  if (correct) quiz.score++;
  else { quiz.wrong.push({ prompt: q.prompt, picked: pickedLabel, answer: q.answerLabel }); saveWrongToSrs(q, pickedLabel); }
  quizFeedback(correct, q);
  for (const btn of $('quiz-options').querySelectorAll('.quiz-option')) {
    btn.disabled = true;
    if (btn.textContent === q.answerLabel) btn.classList.add('correct');
    else if (btn.textContent === pickedLabel) btn.classList.add('wrong');
  }
  selected = q.bone; selectedPart = q.part;
  showInfo(q.bone, q.part); renderList($('search').value);
  $('quiz-next').hidden = false;
  $('quiz-next').textContent = quiz.i + 1 >= quiz.qs.length ? 'Xem tổng kết' : 'Câu tiếp';
  $('quiz-next').focus();
  highlight();
}
$('quiz-next').addEventListener('click', () => { if (quiz) { hideLandmarkMarker(); quiz.i++; renderQuestion(); } });
$('btn-quiz').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  if (on) startQuiz(); else { quiz = null; $('quiz-box').hidden = true; highlight(); }
});
$('btn-isolate').addEventListener('click', (e) => {
  isolate = !isolate; e.currentTarget.setAttribute('aria-pressed', String(isolate)); highlight();
  if (sceneRefs) { if (isolate && selected) frameSelected(); else fitCamera(); }
});
// Tách riêng thì đưa camera lại gần đúng xương/phần đang chọn cho dễ nhìn mốc.
function frameSelected() {
  const { camera, controls } = sceneRefs;
  const objs = [...meshes.entries()]
    .filter(([k]) => selectedPart ? k === keyOf(selected.id, selectedPart.id) : k === selected.id || k.startsWith(selected.id + ':'))
    .map(([, o]) => o);
  if (!objs.length) return;
  const box = new THREE.Box3();
  for (const o of objs) box.union(new THREE.Box3().setFromObject(o));
  const center = box.getCenter(new THREE.Vector3());
  const size = Math.max(box.getSize(new THREE.Vector3()).length(), 30);
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(center);
  camera.position.copy(center).add(dir.multiplyScalar(size * 1.6));
  scheduleLabels(true);
}
$('btn-hide').addEventListener('click', () => {
  if (!selected) { setStatus('Chọn một xương trước đã.'); return; }
  const keys = selectedPart ? [keyOf(selected.id, selectedPart.id)]
    : [...meshes.keys()].filter((k) => k === selected.id || k.startsWith(selected.id + ':'));
  if (!keys.length) { setStatus('Xương này chưa có model để ẩn/hiện.'); return; }
  const hide = keys.some((k) => meshes.get(k).userData.userVisible !== false);
  for (const k of keys) meshes.get(k).userData.userVisible = !hide;
  highlight();
});
$('btn-labels').addEventListener('click', (e) => {
  showLabels = !showLabels; e.currentTarget.setAttribute('aria-pressed', String(showLabels)); scheduleLabels(true);
});

// --- Nhãn: ẩn khi bị xương khác che (raycast), không đè nhau (lọc chồng lấn) ---
const labelPool = new Map(); // key -> span
let labelTimer = 0;
function scheduleLabels(now = false) {
  if (!showLabels) { for (const el of labelPool.values()) el.style.display = 'none'; return; }
  const t = performance.now();
  if (!now && t - labelTimer < 120) return;
  labelTimer = t;
  renderLabels();
}
function labelTargets() {
  // Đang chọn bàn tay (hoặc tách riêng bàn tay): nhãn 27 xương; còn lại nhãn 6 vùng xương.
  if (selected?.id === 'hand' && handParts.length) {
    return handParts.map((p) => ({ key: keyOf('hand', p.id), text: p.nameVi.replace(/ \(.*\)$/, ''), prio: selectedPart?.id === p.id ? 0 : 2 }));
  }
  return bones.map((b) => ({ key: b.id, text: b.nameVi, prio: selected?.id === b.id ? 0 : 1 }));
}
function renderLabels() {
  if (!showLabels || !THREE || !sceneRefs) return;
  const { camera, root } = sceneRefs;
  const W = stage.clientWidth, H = stage.clientHeight;
  const ray = new THREE.Raycaster();
  const placed = [];
  const targets = labelTargets().sort((a, b) => a.prio - b.prio);
  const seen = new Set();
  for (const t of targets) {
    seen.add(t.key);
    let el = labelPool.get(t.key);
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.className = 'tag';
      el.addEventListener('click', () => {
        const [boneId, partId] = el.dataset.key.split(':');
        pick(boneId, partId || null, 'label');
      });
      labelsEl.appendChild(el); labelPool.set(t.key, el);
    }
    el.dataset.key = t.key;
    el.setAttribute('aria-label', `Chọn ${t.text}`);
    el.textContent = t.text;
    // Tâm của xương (bàn tay gộp = tâm cả 27 phần)
    const objs = t.key === 'hand'
      ? [...meshes.entries()].filter(([k]) => k.startsWith('hand:')).map(([, o]) => o)
      : [meshes.get(t.key)].filter(Boolean);
    if (!objs.length || objs.every((o) => !o.visible)) { el.style.display = 'none'; continue; }
    const box = new THREE.Box3();
    for (const o of objs) box.union(new THREE.Box3().setFromObject(o));
    const center = box.getCenter(new THREE.Vector3());
    const proj = center.clone().project(camera);
    if (proj.z > 1 || proj.z < -1) { el.style.display = 'none'; continue; }
    // Che khuất: tia từ camera tới tâm, xương khác chắn trước tâm thì ẩn nhãn.
    const dir = center.clone().sub(camera.position);
    const dist = dir.length();
    ray.set(camera.position, dir.normalize());
    ray.far = dist;
    const ownKeys = new Set(t.key === 'hand' ? [...meshes.keys()].filter((k) => k.startsWith('hand:')) : [t.key]);
    const blocker = ray.intersectObjects(root.children, true)
      .find((h) => h.object.visible && !ownKeys.has(h.object.userData.key) && h.distance < dist - 6);
    if (blocker) { el.style.display = 'none'; continue; }
    const x = (proj.x * 0.5 + 0.5) * W, y = (-proj.y * 0.5 + 0.5) * H;
    const w = t.text.length * 7 + 18, h = 22;
    const rect = { x1: x - w / 2, x2: x + w / 2, y1: y - h - 8, y2: y - 8 };
    if (placed.some((r) => rect.x1 < r.x2 + 4 && rect.x2 > r.x1 - 4 && rect.y1 < r.y2 + 2 && rect.y2 > r.y1 - 2)) {
      el.style.display = 'none'; continue; // đè nhãn ưu tiên cao hơn thì ẩn, xoay góc khác sẽ hiện
    }
    placed.push(rect);
    el.style.display = '';
    el.style.left = x + 'px'; el.style.top = y + 'px';
  }
  for (const [key, el] of labelPool) if (!seen.has(key)) el.style.display = 'none';
}

// --- Three.js (import động, lỗi CDN không làm chết UI, có nút thử lại) ---
async function init3D() {
  if (initRunning || sceneRefs) return;
  initRunning = true;
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    ({ OBJLoader } = await import('three/addons/loaders/OBJLoader.js'));
  } catch (e) {
    console.error('init3D', e);
    initRunning = false;
    setStatus('Chưa tải được thư viện 3D (mạng/CDN). Danh sách, tìm kiếm và quiz trắc nghiệm vẫn dùng được.', init3D);
    return;
  }
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
    stage.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000);
    const HOME = new THREE.Vector3(0, 0, 900);
    camera.position.copy(HOME);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reduced;
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0x33424e, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffe9c9, 0.5); fill.position.set(-3, -1, -2); scene.add(fill);
    const rim = new THREE.DirectionalLight(0x9fc8e8, 0.9); rim.position.set(-2, 2, -4); scene.add(rim);
    const root = new THREE.Group(); scene.add(root);
    const skinShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.5, 32, 64),
      new THREE.MeshStandardMaterial({ color: 0xe8c4a8, transparent: true, opacity: 0.06, roughness: 0.9, flatShading: false, depthWrite: false }));
    skinShell.visible = false; scene.add(skinShell); sceneRefs = { skinShell };
    sceneRefs = { renderer, scene, camera, controls, root, HOME, skinShell };

    function resize() {
      const w = stage.clientWidth, h = stage.clientHeight;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      scheduleLabels(true);
    }
    addEventListener('resize', resize); resize();
    if (!$('btn-reset').dataset.wired) { $('btn-reset').dataset.wired = '1';
      $('btn-reset').addEventListener('click', () => {
        isolate = false; showLabels = false;
        layers.bone = true; layers.organ = true; layers.skin = false;
        refreshLayerButtons();
        $('btn-isolate').setAttribute('aria-pressed', 'false');
        $('btn-labels').setAttribute('aria-pressed', 'false');
        hideLandmarkMarker();
        for (const o of meshes.values()) o.userData.userVisible = true;
        if (sceneRefs?.skinShell) sceneRefs.skinShell.visible = false;
        highlight(); fitCamera(); scheduleLabels(true);
      }); }
    controls.addEventListener('change', () => scheduleLabels());

    // Bấm chọn xương (phân biệt kéo xoay với bấm: chuột gần như đứng yên)
    const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); let downAt = null;
    renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(root.children, true).find((h) => h.object.visible);
      if (hit?.object.userData.boneId) pick(hit.object.userData.boneId, hit.object.userData.partId || null, 'model');
    });

    renderer.setAnimationLoop(() => {
      controls.update();
      if (landmarkMarker?.visible && !reduced) {
        const pulse = 1 + Math.sin(performance.now() / 280) * 0.18;
        landmarkMarker.scale.setScalar(landmarkMarker.userData.baseScale * pulse);
        landmarkRing?.lookAt(camera.position);
      }
      const tag = $('landmark-tag');
      if (tag && !tag.hidden && landmarkMarker?.visible) {
        const proj = landmarkMarker.position.clone().project(camera);
        tag.style.left = ((proj.x * 0.5 + 0.5) * stage.clientWidth) + 'px';
        tag.style.top = ((-proj.y * 0.5 + 0.5) * stage.clientHeight) + 'px';
        tag.style.display = proj.z > 1 ? 'none' : '';
      }
      renderer.render(scene, camera); scheduleLabels();
    });
    await loadModels();
  } catch (e) {
    console.error('init3D scene', e);
    sceneRefs = null;
    setStatus('Không dựng được cảnh 3D trên máy này. Danh sách, tìm kiếm và quiz trắc nghiệm vẫn dùng được.', init3D);
  } finally { initRunning = false; }
}

function modelJobs() {
  const jobs = [];
  for (const b of bones) {
    if (b.parts?.length) for (const p of b.parts) jobs.push({ key: keyOf(b.id, p.id), boneId: b.id, partId: p.id, model: p.model });
    else jobs.push({ key: b.id, boneId: b.id, partId: null, model: b.model });
  }
  return jobs;
}

// Làm mịn bề mặt: OBJ giảm đa giác là geometry không chỉ số nên mặt phẳng thô.
// Gộp đỉnh trùng vị trí rồi tính lại normal mịn (smooth shading).
function smoothGeometry(geo) {
  const pos = geo.attributes.position; if (!pos) return geo;
  const map = new Map(); const verts = []; const idx = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = `${Math.round(x*1000)},${Math.round(y*1000)},${Math.round(z*1000)}`;
    let id = map.get(k);
    if (id === undefined) { id = verts.length/3; map.set(k, id); verts.push(x, y, z); }
    idx.push(id);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

async function loadModels(onlyMissing = false) {
  const { root } = sceneRefs;
  const jobs = modelJobs().filter((j) => !meshes.has(j.key) && (!onlyMissing || missing.has(j.key)));
  if (!jobs.length) return;
  setStatus(`Đang tải mô hình… (${meshes.size}/${modelJobs().length})`);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        const obj = await Promise.race([
          new OBJLoader().loadAsync('./' + job.model),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 15s')), 15000)),
        ]);
        // BodyParts3D: giữ tọa độ mm khung toàn thân để xương khớp đúng vị trí;
        // fitCamera() dời cả cụm về gốc và dựng trục đứng.
        const wrap = new THREE.Group(); wrap.add(obj);
        wrap.userData = { boneId: job.boneId, partId: job.partId, key: job.key, userVisible: true };
        obj.traverse((n) => {
          if (n.isMesh) {
            n.geometry = smoothGeometry(n.geometry);
            n.userData = { boneId: job.boneId, partId: job.partId, key: job.key };
            n.material = new THREE.MeshStandardMaterial({ color: bones.find((x) => x.id === job.boneId)?.color || 0xf3ead8, roughness: 0.68, metalness: 0.0, flatShading: false });
          }
        });
        root.add(wrap); meshes.set(job.key, wrap); missing.delete(job.key);
      } catch (e) { console.error('load', job.model, e); missing.set(job.key, job.model); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, jobs.length) }, worker));
  const total = modelJobs().length;
  fitCamera(); highlight();
  if (missing.size) {
    setStatus(`Đã tải ${meshes.size}/${total} phần xương. Thiếu ${missing.size}: ${[...missing.values()].slice(0, 4).join(', ')}${missing.size > 4 ? '…' : ''}`,
      () => loadModels(true));
  } else {
    const handCount = [...meshes.keys()].filter((k) => k.startsWith('hand:')).length;
    setStatus(handCount
      ? `Đã tải đủ ${total}/${total} phần xương (gồm ${handCount}/27 xương bàn tay). Bấm vào xương để xem thông tin.`
      : `Đã tải đủ ${total}/${total} cấu trúc. Bấm vào cấu trúc để xem thông tin.`);
  }
}

function fitCamera() {
  const { root, camera, controls, HOME } = sceneRefs;
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()).length();
  const center = box.getCenter(new THREE.Vector3());
  root.position.set(-center.x, -center.z, center.y); root.rotation.x = -Math.PI / 2;
  const aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
  const dims = box.getSize(new THREE.Vector3());
  HOME.set(0, 0, Math.max(dims.z, dims.x / aspect) * 1.55 + dims.y * 0.5 + 10);
  if (sceneRefs.skinShell) sceneRefs.skinShell.scale.setScalar(size * 0.30);
  camera.position.copy(HOME); controls.target.set(0, 0, 0);
}

// --- Khởi động ---
try {
  const systemId = new URLSearchParams(location.search).get('system') || 'upper-limb';
  const regionsData = await fetch('./regions.json').then((r) => (r.ok ? r.json() : { regions: [] })).catch(() => ({ regions: [] }));
  const region = (regionsData.regions || []).find((r) => r.id === systemId);
  if (!region || (region.status && region.status !== 'ready')) {
    renderRegionTree(systemId);
    setStatus(region ? `Vùng “${region.nameVi}” đang dựng, chưa mở. Chọn vùng khác trong cây bên trái hoặc về mục lục.` : 'Không thấy vùng này. Chọn vùng trong cây bên trái hoặc về mục lục.');
    $('bone-list').innerHTML = '<p class="muted">Chưa có cấu trúc cho vùng này.</p>';
    $('btn-quiz').disabled = true; $('btn-quiz').textContent = 'Kiểm tra · chưa mở';
    throw new Error('region-not-ready');
  }
  document.querySelector('header h1').textContent = `Giải phẫu 3D · ${region.nameVi}`;
  document.title = `Giải phẫu 3D · ${region.nameVi} · dtgetSinh`;
  if (systemId !== 'upper-limb') {
    const organs = await fetch('./organs.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    bones = organs.filter((o) => o.system === systemId).map((o) => ({ ...o,
      description: o.description || 'Cấu trúc thuộc hệ đang học. Nội dung chi tiết đang soạn theo giáo trình, chưa bịa thêm.',
      clinical: o.clinical || '', landmarks: o.landmarks || [],
      layer: ['lower-limb','head-neck','spine-thorax','pelvis'].includes(systemId) ? 'bone' : 'organ' }));
    document.querySelector('label[for="search"] strong').textContent = 'Tìm cấu trúc';
  } else {
    const data = await fetch('./bones.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    bones = data.bones.map((b) => ({ ...b, layer: 'bone' }));
  }
  handParts = bones.find((b) => b.id === 'hand')?.parts || [];
  refreshLayerButtons();
  if (bones.length < 2) { $('btn-quiz').disabled = true; $('btn-quiz').textContent = 'Kiểm tra · chưa mở'; $('btn-quiz').title = 'Vùng này mới có 1 cấu trúc'; }
  renderRegionTree(systemId);
  renderList();
  pick(bones.find((b) => b.id === 'humerus')?.id || bones[0]?.id, null, 'init');
  setStatus('Đang tải mô hình…');
  init3D();
} catch (e) {
  if (e.message !== 'region-not-ready') {
    console.error('anatomy data', e);
    setStatus('Chưa tải được dữ liệu giải phẫu. Kiểm tra mạng rồi thử lại.', () => location.reload());
  }
}

// Lớp nhân vật gốc: vỏ da trừu tượng tự dựng, bóc da -> cơ -> xương -> cơ quan.
for (const btn of document.querySelectorAll('[data-layer]')) {
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    const k = btn.dataset.layer; layers[k] = !layers[k];
    btn.setAttribute('aria-pressed', String(layers[k]));
    if (sceneRefs?.skinShell) sceneRefs.skinShell.visible = layers.skin;
    if (k === 'muscle' && layers.muscle) setStatus('Lớp cơ chi tiết đang dựng — cần model cơ gốc tách sạch (xem REPORT-2.md).');
    highlight();
  });
}
