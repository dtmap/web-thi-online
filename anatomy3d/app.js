// Giải phẫu 3D — xương chi trên. Three.js chỉ tải khi mở trang này.
// Model .glb đặt trong anatomy3d/models/ (xem CREDITS.md). Thiếu model nào
// thì trang báo rõ và vẫn dùng được danh sách/tìm kiếm/kiểm tra bằng danh sách.
// Three.js import động ở init3D(): CDN lỗi thì danh sách/tìm kiếm/kiểm tra vẫn sống.
let THREE, OrbitControls, GLTFLoader, DRACOLoader, OBJLoader;

const $ = (id) => document.getElementById(id);
const stage = $('stage'), statusEl = $('status'), labelsEl = $('labels');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const data = await fetch('./bones.json').then(r => r.json());
const bones = data.bones;
let selected = null, isolate = false, showLabels = false;
let quiz = null, quizIndex = 0, quizScore = 0, quizTotal = 0;
const meshes = new Map(); // boneId -> THREE.Object3D

// --- Danh sách + tìm kiếm (không dấu) ---
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
function renderList(filter = '') {
  const q = fold(filter.trim());
  $('bone-list').innerHTML = '';
  for (const b of bones) {
    const hay = fold(`${b.nameVi} ${b.nameLatin} ${b.landmarks.join(' ')}`);
    if (q && !hay.includes(q)) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${b.nameVi} · ${b.nameLatin}${b.needsCheck ? ' · cần kiểm tra' : ''}`;
    btn.setAttribute('aria-current', selected?.id === b.id ? 'true' : 'false');
    btn.addEventListener('click', () => pick(b.id, 'list'));
    $('bone-list').appendChild(btn);
  }
}
$('search').addEventListener('input', (e) => renderList(e.target.value));

function showInfo(b) {
  $('bone-name').textContent = b.nameVi;
  $('bone-latin').textContent = b.nameLatin + (b.needsCheck ? ' · cần kiểm tra với giáo trình' : '');
  $('bone-desc').textContent = b.description;
  const c = $('bone-clinical');
  c.hidden = !b.clinical; c.textContent = b.clinical ? 'Lâm sàng: ' + b.clinical : '';
  $('bone-landmarks').innerHTML = b.landmarks.map(m => `<li>${m}</li>`).join('');
}

function highlight() {
  if (!THREE) { renderLabels(); return; }
  for (const [id, obj] of meshes) {
    obj.visible = isolate && selected ? id === selected.id : obj.userData.userVisible !== false;
    obj.traverse((n) => {
      if (n.isMesh) {
        n.material = n.material.clone();
        n.material.color.set(selected && id === selected.id ? 0xd9a05b : 0xf3ead8);
        n.material.emissive?.set(selected && id === selected.id ? 0x6b4420 : 0x000000);
      }
    });
  }
  renderLabels();
}

function pick(id, source) {
  const b = bones.find(x => x.id === id);
  if (!b) return;
  if (quiz) return answerQuiz(b);
  selected = b; showInfo(b); renderList($('search').value); highlight();
  if (meshes.has(id)) statusEl.textContent = `Đang xem: ${b.nameVi} (${b.nameLatin})`;
}

// --- Kiểm tra: câu sai ghi vào sổ tay SRS đang có (localStorage dùng chung) ---
function saveWrongToSrs(item, picked) {
  try {
    const key = 'dtg-anatomy3d-wrong';
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    arr.push({ prompt: item.prompt, boneId: item.boneId, landmark: item.landmark, picked: picked.id, at: new Date().toISOString(), due: Date.now() });
    localStorage.setItem(key, JSON.stringify(arr.slice(-200)));
  } catch { /* trình duyệt chặn lưu trữ thì bỏ qua, không làm hỏng bài kiểm tra */ }
}
function startQuiz() {
  quiz = data.quiz; quizIndex = 0; quizScore = 0; quizTotal = 0;
  $('quiz-box').hidden = false; nextQuiz();
}
function nextQuiz() {
  if (quizIndex >= quiz.length) {
    $('quiz-prompt').textContent = `Xong: đúng ${quizScore}/${quizTotal}. Câu sai đã vào sổ tay ôn.`;
    quiz = null; $('btn-quiz').setAttribute('aria-pressed', 'false'); return;
  }
  $('quiz-prompt').textContent = quiz[quizIndex].prompt + ' (bấm trên mô hình hoặc danh sách)';
  $('quiz-score').textContent = `Điểm: ${quizScore}/${quizTotal}`;
}
function answerQuiz(b) {
  const item = quiz[quizIndex]; quizTotal++;
  if (b.id === item.boneId) { quizScore++; statusEl.textContent = 'Đúng rồi.'; }
  else { statusEl.textContent = `Chưa đúng — đáp án là ${bones.find(x => x.id === item.boneId).nameVi}. Đã ghi vào sổ tay ôn.`; saveWrongToSrs(item, b); }
  selected = bones.find(x => x.id === item.boneId); showInfo(selected); highlight();
  quizIndex++; nextQuiz();
}
$('quiz-next').addEventListener('click', () => { if (quiz) { quizIndex++; nextQuiz(); } });
$('btn-quiz').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  if (on) startQuiz(); else { quiz = null; $('quiz-box').hidden = true; }
});
$('btn-isolate').addEventListener('click', (e) => {
  isolate = !isolate; e.currentTarget.setAttribute('aria-pressed', String(isolate)); highlight();
});
$('btn-hide').addEventListener('click', () => {
  if (!selected || !meshes.has(selected.id)) { statusEl.textContent = 'Chọn một xương có model trước đã.'; return; }
  const o = meshes.get(selected.id);
  o.userData.userVisible = o.userData.userVisible === false ? true : false; highlight();
});
$('btn-labels').addEventListener('click', (e) => {
  showLabels = !showLabels; e.currentTarget.setAttribute('aria-pressed', String(showLabels)); renderLabels();
});


// Nhãn mốc: chiếu tâm xương lên màn hình (mốc chi tiết nằm trong bảng thông tin)
function renderLabels() {
  labelsEl.innerHTML = '';
  if (!showLabels || !THREE || !window.__cam) return;
  for (const [id, obj] of meshes) {
    if (!obj.visible) continue;
    const b = bones.find(x => x.id === id);
    const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()).project(window.__cam);
    const tag = document.createElement('span');
    tag.className = 'tag'; tag.textContent = b.nameVi;
    tag.style.left = ((c.x * 0.5 + 0.5) * 100) + '%';
    tag.style.top = ((-c.y * 0.5 + 0.5) * 100) + '%';
    labelsEl.appendChild(tag);
  }
}

// --- Three.js (import động, lỗi CDN không làm chết UI) ---
async function init3D() {
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'));
    ({ DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js'));
    ({ OBJLoader } = await import('three/addons/loaders/OBJLoader.js'));
  } catch (e) {
    statusEl.textContent = 'Chưa tải được thư viện 3D (mạng/CDN). Danh sách, tìm kiếm và kiểm tra vẫn dùng được.'; console.error('init3D', e);
    return;
  }
  
// Nhãn mốc: chiếu tâm xương lên màn hình (mốc chi tiết nằm trong bảng thông tin)
function renderLabels() {
  labelsEl.innerHTML = '';
  if (!showLabels || !THREE || !window.__cam) return;
  for (const [id, obj] of meshes) {
    if (!obj.visible) continue;
    const b = bones.find(x => x.id === id);
    const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()).project(window.__cam);
    const tag = document.createElement('span');
    tag.className = 'tag'; tag.textContent = b.nameVi;
    tag.style.left = ((c.x * 0.5 + 0.5) * 100) + '%';
    tag.style.top = ((-c.y * 0.5 + 0.5) * 100) + '%';
    labelsEl.appendChild(tag);
  }
}

// --- Three.js ---
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000); window.__cam = camera;
  const HOME = new THREE.Vector3(0, 0.15, 3.2);
  camera.position.copy(HOME);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reduced;
  scene.add(new THREE.HemisphereLight(0xfff6e0, 0xcbb894, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffe9c9, 0.5); fill.position.set(-3, -1, -2); scene.add(fill);
  const root = new THREE.Group(); scene.add(root);

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  $('btn-reset').addEventListener('click', () => { camera.position.copy(HOME); controls.target.set(0, 0, 0); });

  const draco = new DRACOLoader();
  draco.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/');
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);

  async function loadBones() {
    let loaded = 0; const missing = [];
    // Xương cánh tay tải trước, còn lại tải lười lần lượt cho nhẹ máy.
    const order = [...bones].sort((a, b) => (a.id === 'humerus' ? -1 : b.id === 'humerus' ? 1 : 0));
    for (const b of order) {
      try {
        let obj;
        if (b.model.endsWith('.obj')) {
          obj = await Promise.race([new OBJLoader().loadAsync('./' + b.model),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
        } else {
          obj = (await loader.loadAsync('./' + b.model)).scene;
        }
        obj.userData.boneId = b.id;
        // BodyParts3D: giữ tọa độ mm khung toàn thân để xương khớp đúng vị trí;
        // fitCamera() dời cả cụm về gốc và dựng trục đứng.
        const wrap = new THREE.Group(); wrap.add(obj); obj = wrap; obj.userData.boneId = b.id;
        obj.traverse(n => { if (n.isMesh) { n.userData.boneId = b.id; n.material = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.65, metalness: 0.02 }); } });
        root.add(obj); meshes.set(b.id, obj); loaded++;
      } catch (e) { console.error('load', b.model, e); missing.push(b.model); }
    }
    statusEl.textContent = loaded
      ? `Đã tải ${loaded}/${bones.length} xương. Bấm vào xương để xem thông tin.${missing.length ? ' Thiếu: ' + missing.join(', ') : ''}`
      : 'Chưa có file model trong anatomy3d/models/ — xem CREDITS.md để tải xương cánh tay trước. Danh sách, tìm kiếm và kiểm tra vẫn dùng được.';
    fitCamera(); highlight();
  }

  function fitCamera() {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()).length();
    const center = box.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -center.z, center.y); root.rotation.x = -Math.PI / 2;
    HOME.set(0, 0, size * 1.45);
    camera.position.copy(HOME); controls.target.set(0, 0, 0);
  }

  // Bấm chọn xương (phân biệt kéo xoay với bấm: chỉ tính khi chuột gần như đứng yên)
  const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(root.children, true).find(h => h.object.visible);
    if (hit?.object.userData.boneId) pick(hit.object.userData.boneId, 'model');
  });


  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); if (showLabels) renderLabels(); });
  loadBones();
}
renderList();
pick('humerus', 'init');
init3D();

