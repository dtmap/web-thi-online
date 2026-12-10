// Module nuôi Thú cưng (pet/pet.js) - đồng bộ localStorage + Firestore
import { db, doc, getDoc, setDoc } from '../firebase.js';

const EXP_KEY = 'dtgetsinh_learn_exp';
const PET_KEY = (uid) => `dtgetsinh_pet_${uid}`;

let cssInjected = false;
function ensurePetStyles() {
  if (cssInjected) return;
  cssInjected = true;
  if (document.querySelector('link[href*="pet/pet.css"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = './pet/pet.css';
  document.head.appendChild(link);
}

const SPECIES = {
  sakura_cat: {
    id: 'sakura_cat',
    label: 'Mèo Hoa Đào',
    stages: [
      { minExp: 0, title: 'Trứng Hồng', icon: '🥚' },
      { minExp: 40, title: 'Mèo Con', icon: '🐱' },
      { minExp: 150, title: 'Mèo Anh Đào', icon: '🐈' },
      { minExp: 350, title: 'Linh Miêu Sakura', icon: '🦁' }
    ]
  },
  mochi_bunny: {
    id: 'mochi_bunny',
    label: 'Thỏ Mochi',
    stages: [
      { minExp: 0, title: 'Trứng Bông', icon: '🥚' },
      { minExp: 40, title: 'Thỏ Nhỏ', icon: '🐰' },
      { minExp: 150, title: 'Thỏ Dâu Tây', icon: '🐇' },
      { minExp: 350, title: 'Thỏ Ngọc Cung Trăng', icon: '🦄' }
    ]
  },
  baby_dragon: {
    id: 'baby_dragon',
    label: 'Rồng Con',
    stages: [
      { minExp: 0, title: 'Trứng Lửa', icon: '🥚' },
      { minExp: 40, title: 'Rồng Sơ Sinh', icon: '🐣' },
      { minExp: 150, title: 'Tiểu Long', icon: '🐉' },
      { minExp: 350, title: 'Thần Long Tri Thức', icon: '🐲' }
    ]
  }
};

const FOODS = [
  { id: 'dango', icon: '🍡', name: 'Bánh Dango', cost: 15, expGain: 15, hungerGain: 18, moodGain: 8 },
  { id: 'milk', icon: '🧋', name: 'Trà Sữa Dâu', cost: 35, expGain: 40, hungerGain: 35, moodGain: 18 },
  { id: 'bento', icon: '🍱', name: 'Bento Đặc Biệt', cost: 75, expGain: 95, hungerGain: 65, moodGain: 35 }
];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getTotalExp() {
  try { return Math.max(0, parseInt(localStorage.getItem(EXP_KEY) || '0', 10) || 0); } catch (_) { return 0; }
}

function readLocalPet(uid) {
  try {
    const raw = JSON.parse(localStorage.getItem(PET_KEY(uid)) || 'null');
    return raw && typeof raw === 'object' ? raw : null;
  } catch (_) {
    return null;
  }
}

function writeLocalPet(uid, data) {
  try { localStorage.setItem(PET_KEY(uid), JSON.stringify(data)); } catch (_) {}
}

async function loadPetState(uid) {
  const local = readLocalPet(uid);
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'pet', 'main'));
    if (snap.exists()) {
      const cloud = snap.data() || {};
      const merged = !local || (cloud.updatedAt || 0) >= (local.updatedAt || 0) ? cloud : local;
      writeLocalPet(uid, merged);
      return merged;
    }
  } catch (_) {}
  return local;
}

async function savePetState(uid, state) {
  const payload = { ...state, updatedAt: Date.now() };
  writeLocalPet(uid, payload);
  try {
    await setDoc(doc(db, 'users', uid, 'pet', 'main'), payload, { merge: true });
  } catch (_) {}
  return payload;
}

// Tính độ đói / vui vẻ giảm nhẹ theo thời gian thực để pet sống động hơn
function applyTimeDecay(pet) {
  if (!pet) return null;
  const now = Date.now();
  const last = pet.lastTickAt || pet.updatedAt || now;
  const elapsedHours = Math.max(0, (now - last) / 3600000);
  if (elapsedHours < 0.25) return { ...pet };
  const hungerDrop = Math.floor(elapsedHours * 3);
  const moodDrop = Math.floor(elapsedHours * 2);
  return {
    ...pet,
    hunger: Math.max(15, (pet.hunger ?? 80) - hungerDrop),
    mood: Math.max(20, (pet.mood ?? 85) - moodDrop),
    lastTickAt: now
  };
}

function getStageInfo(speciesId, petExp) {
  const sp = SPECIES[speciesId] || SPECIES.sakura_cat;
  let stageIdx = 0;
  for (let i = 0; i < sp.stages.length; i++) {
    if (petExp >= sp.stages[i].minExp) stageIdx = i;
  }
  const current = sp.stages[stageIdx];
  const next = sp.stages[stageIdx + 1] || null;
  const baseExp = current.minExp;
  const targetExp = next ? next.minExp : current.minExp;
  const pct = next
    ? Math.min(100, Math.max(0, Math.round(((petExp - baseExp) / (targetExp - baseExp)) * 100)))
    : 100;
  return { sp, stageIdx, current, next, pct };
}

function getSpeechLine(pet, stageInfo) {
  if (pet.hunger <= 30) return 'Bụng bé đang kêu rột rột rồi nè... cho bé ăn nhé! 🥺';
  if (pet.mood <= 35) return 'Hôm nay cậu chưa xoa đầu bé đó nha~ 💕';
  if (stageInfo.stageIdx === 0) return 'Trứng đang ấm dần lên rồi! Cho bé ăn EXP để nở nha ✨';
  if (stageInfo.stageIdx === 3) return `${pet.name} đã đạt dạng tối thượng! Cùng chinh phục mọi đề thi nào 👑`;
  return `Cố lên cậu ơi! Học thêm từ vựng để ${pet.name} mau tiến hóa nhé 🌸`;
}

export async function renderPetTab(container, { user, onExpUpdated } = {}) {
  ensurePetStyles();
  if (!container || !user?.uid) return;

  container.innerHTML = '<div class="pf-skel"></div><div class="pf-skel"></div>';
  let pet = applyTimeDecay(await loadPetState(user.uid));
  let isRenaming = false;
  let statusMsg = '';

  const getAvailableExp = () => {
    const total = getTotalExp();
    const spent = pet ? (pet.spentExp || 0) : 0;
    return Math.max(0, total - spent);
  };

  const render = () => {
    const totalExp = getTotalExp();
    const availExp = getAvailableExp();

    // Chưa nhận thú cưng -> màn hình chọn trứng
    if (!pet) {
      container.innerHTML = `
        <div class="pet-wrap">
          <div class="pet-top-bar">
            <div class="pet-wallet">✨ Quỹ EXP học tập: <span class="pet-wallet-badge">${availExp} EXP</span></div>
            <span class="pet-stage-pill">Nhận nuôi miễn phí</span>
          </div>
          <div class="pet-arena">
            <div class="pet-speech">Chọn một quả trứng đồng hành cùng cậu trên dtgetSinh nhé! 🎀</div>
            <div class="pet-sprite">🥚</div>
            <div class="pet-shadow"></div>
            <div class="pet-name-row">
              <span class="pet-name-text">Chọn người bạn đồng hành</span>
            </div>
          </div>
          <div class="pet-species-grid">
            ${Object.values(SPECIES).map(sp => `
              <button type="button" class="pet-species-card" data-adopt="${sp.id}">
                <div style="font-size:32px;line-height:1.1">${sp.stages[1].icon}</div>
                <div style="font-size:12px;font-weight:800;color:#831843;margin-top:6px">${esc(sp.label)}</div>
                <div style="font-size:10px;color:#be185d;margin-top:2px">Bấm để nhận</div>
              </button>
            `).join('')}
          </div>
        </div>
      `;

      container.querySelectorAll('[data-adopt]').forEach(btn => {
        btn.onclick = async () => {
          const spId = btn.getAttribute('data-adopt');
          const sp = SPECIES[spId] || SPECIES.sakura_cat;
          pet = await savePetState(user.uid, {
            species: sp.id,
            name: sp.label,
            petExp: 0,
            spentExp: 0,
            hunger: 85,
            mood: 90,
            lastPetAt: 0,
            lastTickAt: Date.now()
          });
          statusMsg = `🎉 Đã nhận trứng ${sp.label}! Cho bé ăn EXP để nở nhé!`;
          render();
        };
      });
      return;
    }

    const stage = getStageInfo(pet.species, pet.petExp || 0);
    const speech = getSpeechLine(pet, stage);

    container.innerHTML = `
      <div class="pet-wrap">
        <div class="pet-top-bar">
          <div class="pet-wallet">
            ✨ EXP khả dụng: <span class="pet-wallet-badge">${availExp} EXP</span>
          </div>
          <span class="pet-stage-pill">Bậc ${stage.stageIdx + 1}/4 • ${esc(stage.current.title)}</span>
        </div>

        <div class="pet-arena" id="pet-arena">
          <div class="pet-speech">${esc(speech)}</div>
          <button type="button" class="pet-avatar-btn" id="pet-tap-btn" title="Bấm để xoa đầu thú cưng">
            <div class="pet-sprite" id="pet-sprite">${stage.current.icon}</div>
            <div class="pet-shadow"></div>
          </button>

          ${isRenaming ? `
            <form class="pet-rename-form" id="pet-rename-form">
              <input type="text" class="pet-rename-input" id="pet-rename-input" maxlength="24" value="${esc(pet.name)}" placeholder="Tên thú cưng...">
              <button type="submit" class="pet-rename-btn">Lưu</button>
              <button type="button" class="pet-rename-btn" id="pet-rename-cancel">Hủy</button>
            </form>
          ` : `
            <div class="pet-name-row">
              <span class="pet-name-text">${esc(pet.name)}</span>
              <button type="button" class="pet-rename-btn" id="pet-rename-open">✎ Đổi tên</button>
            </div>
          `}

          <div class="pet-exp-box">
            <div class="pet-exp-meta">
              <span>Tiến hóa: ${pet.petExp || 0} EXP</span>
              <span>${stage.next ? `Còn ${stage.next.minExp - (pet.petExp || 0)} EXP lên ${esc(stage.next.title)}` : 'Đã tiến hóa tối đa ✨'}</span>
            </div>
            <div class="pet-bar-track">
              <div class="pet-bar-fill" style="width:${stage.pct}%"></div>
            </div>
          </div>
        </div>

        <div class="pet-meters">
          <div class="pet-meter-card">
            <div class="pet-meter-head"><span>🍚 Độ no</span><span>${pet.hunger}%</span></div>
            <div class="pet-bar-track"><div class="pet-bar-fill pet-meter-fill-hunger" style="width:${pet.hunger}%"></div></div>
          </div>
          <div class="pet-meter-card">
            <div class="pet-meter-head"><span>💖 Vui vẻ</span><span>${pet.mood}%</span></div>
            <div class="pet-bar-track"><div class="pet-bar-fill pet-meter-fill-mood" style="width:${pet.mood}%"></div></div>
          </div>
        </div>

        <div class="pet-actions-title">🍽️ Dùng EXP học được để cho ăn (tổng đã tích: ${totalExp} EXP)</div>
        <div class="pet-food-grid">
          ${FOODS.map(f => {
            const canAfford = availExp >= f.cost;
            return `
              <button type="button" class="pet-food-btn" data-food="${f.id}" ${canAfford ? '' : 'disabled'}>
                <span class="pet-food-ic">${f.icon}</span>
                <span class="pet-food-name">${esc(f.name)}</span>
                <span class="pet-food-cost">-${f.cost} EXP</span>
                <span class="pet-food-bonus">+${f.expGain} EXP pet • +${f.hungerGain}% no</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="pet-msg" id="pet-msg">${esc(statusMsg)}</div>
      </div>
    `;

    // Xoa đầu / chạm vào pet
    const tapBtn = container.querySelector('#pet-tap-btn');
    const arena = container.querySelector('#pet-arena');
    tapBtn?.addEventListener('click', async () => {
      tapBtn.classList.remove('is-bouncing');
      void tapBtn.offsetWidth;
      tapBtn.classList.add('is-bouncing');

      if (arena) {
        const heart = document.createElement('span');
        heart.className = 'pet-float-heart';
        heart.textContent = '💖 +2';
        heart.style.left = `${44 + Math.round(Math.random() * 14)}%`;
        heart.style.top = '48%';
        arena.appendChild(heart);
        setTimeout(() => heart.remove(), 950);
      }

      const now = Date.now();
      // Cộng điểm vui vẻ (giới hạn lưu cloud mỗi 8 giây để tiết kiệm lượt ghi)
      pet.mood = Math.min(100, (pet.mood || 80) + 2);
      pet.lastTickAt = now;
      statusMsg = `${pet.name} dụi đầu vào tay cậu đầy thích thú! 💖`;
      writeLocalPet(user.uid, pet);
      if (now - (pet.lastPetAt || 0) > 8000) {
        pet.lastPetAt = now;
        pet = await savePetState(user.uid, pet);
      }
      render();
    });

    // Đổi tên pet
    container.querySelector('#pet-rename-open')?.addEventListener('click', () => {
      isRenaming = true;
      render();
      container.querySelector('#pet-rename-input')?.focus();
    });
    container.querySelector('#pet-rename-cancel')?.addEventListener('click', () => {
      isRenaming = false;
      render();
    });
    container.querySelector('#pet-rename-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = container.querySelector('#pet-rename-input')?.value.trim();
      if (!val) return;
      pet.name = val;
      isRenaming = false;
      statusMsg = `✨ Đã đổi tên bé thành "${val}"!`;
      pet = await savePetState(user.uid, pet);
      render();
    });

    // Cho ăn bằng EXP
    container.querySelectorAll('[data-food]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const foodId = btn.getAttribute('data-food');
        const food = FOODS.find(x => x.id === foodId);
        if (!food) return;
        const currentAvail = getAvailableExp();
        if (currentAvail < food.cost) {
          statusMsg = '⚠️ Cậu chưa đủ EXP, học thêm bài để kiếm EXP nhé!';
          render();
          return;
        }

        const prevStage = getStageInfo(pet.species, pet.petExp || 0).stageIdx;
        pet.spentExp = (pet.spentExp || 0) + food.cost;
        pet.petExp = (pet.petExp || 0) + food.expGain;
        pet.hunger = Math.min(100, (pet.hunger || 0) + food.hungerGain);
        pet.mood = Math.min(100, (pet.mood || 0) + food.moodGain);
        pet.lastTickAt = Date.now();

        const nextStage = getStageInfo(pet.species, pet.petExp).stageIdx;
        if (nextStage > prevStage) {
          const newTitle = SPECIES[pet.species]?.stages[nextStage]?.title || 'cấp mới';
          statusMsg = `🎊 Chúc mừng! ${pet.name} đã tiến hóa thành ${newTitle}!`;
        } else {
          statusMsg = `${food.icon} ${pet.name} ăn ngon lành (+${food.expGain} EXP tiến hóa)!`;
        }

        pet = await savePetState(user.uid, pet);
        if (typeof onExpUpdated === 'function') onExpUpdated();
        render();
      });
    });
  };

  render();
}
