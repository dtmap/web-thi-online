// Tách models/hand.obj (27 xương bàn tay phải gộp từ BodyParts3D) thành 27 file riêng.
// hand.obj gốc giữ nguyên từng block: dòng "# BP.... <tên> partof_.../FJ....obj"
// rồi tới đỉnh/mặt của đúng xương đó, nên tách là khôi phục nguyên trạng file gốc,
// không nặn/sửa hình học. Chạy: node split-hand.mjs
// Kết quả: models/hand/<slug>.obj + cập nhật "parts" của xương "hand" trong bones.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const src = readFileSync(new URL('./models/hand.obj', dir), 'utf8').split('\n');

// BP id -> [slug, tên Việt, tên Latin, nhóm]. Tên Việt theo thuật ngữ giải phẫu
// thông dụng; xương bàn tay đang needsCheck=true, chờ Trọng dò giáo trình.
const META = {
  BP9926: ['scaphoid', 'Xương thuyền', 'Os scaphoideum', 'carpal'],
  BP10233: ['lunate', 'Xương nguyệt', 'Os lunatum', 'carpal'],
  BP9704: ['triquetral', 'Xương tháp', 'Os triquetrum', 'carpal'],
  BP9957: ['pisiform', 'Xương đậu', 'Os pisiforme', 'carpal'],
  BP9841: ['trapezium', 'Xương thang', 'Os trapezium', 'carpal'],
  BP9408: ['trapezoid', 'Xương thê', 'Os trapezoideum', 'carpal'],
  BP9824: ['capitate', 'Xương cả', 'Os capitatum', 'carpal'],
  BP10220: ['hamate', 'Xương móc', 'Os hamatum', 'carpal'],
  BP9833: ['metacarpal-1', 'Xương bàn I', 'Os metacarpi I', 'metacarpal'],
  BP9671: ['metacarpal-2', 'Xương bàn II', 'Os metacarpi II', 'metacarpal'],
  BP9877: ['metacarpal-3', 'Xương bàn III', 'Os metacarpi III', 'metacarpal'],
  BP9775: ['metacarpal-4', 'Xương bàn IV', 'Os metacarpi IV', 'metacarpal'],
  BP10056: ['metacarpal-5', 'Xương bàn V', 'Os metacarpi V', 'metacarpal'],
  BP9557: ['phalanx-proximal-1', 'Đốt gần ngón I (ngón cái)', 'Phalanx proximalis digiti I', 'phalangeal'],
  BP9772: ['phalanx-distal-1', 'Đốt xa ngón I (ngón cái)', 'Phalanx distalis digiti I', 'phalangeal'],
  BP10051: ['phalanx-proximal-2', 'Đốt gần ngón II (ngón trỏ)', 'Phalanx proximalis digiti II', 'phalangeal'],
  BP9821: ['phalanx-middle-2', 'Đốt giữa ngón II (ngón trỏ)', 'Phalanx media digiti II', 'phalangeal'],
  BP10064: ['phalanx-distal-2', 'Đốt xa ngón II (ngón trỏ)', 'Phalanx distalis digiti II', 'phalangeal'],
  BP10103: ['phalanx-proximal-3', 'Đốt gần ngón III (ngón giữa)', 'Phalanx proximalis digiti III', 'phalangeal'],
  BP10170: ['phalanx-middle-3', 'Đốt giữa ngón III (ngón giữa)', 'Phalanx media digiti III', 'phalangeal'],
  BP9795: ['phalanx-distal-3', 'Đốt xa ngón III (ngón giữa)', 'Phalanx distalis digiti III', 'phalangeal'],
  BP9711: ['phalanx-proximal-4', 'Đốt gần ngón IV (ngón nhẫn)', 'Phalanx proximalis digiti IV', 'phalangeal'],
  BP9777: ['phalanx-middle-4', 'Đốt giữa ngón IV (ngón nhẫn)', 'Phalanx media digiti IV', 'phalangeal'],
  BP9506: ['phalanx-distal-4', 'Đốt xa ngón IV (ngón nhẫn)', 'Phalanx distalis digiti IV', 'phalangeal'],
  BP9612: ['phalanx-proximal-5', 'Đốt gần ngón V (ngón út)', 'Phalanx proximalis digiti V', 'phalangeal'],
  BP9799: ['phalanx-middle-5', 'Đốt giữa ngón V (ngón út)', 'Phalanx media digiti V', 'phalangeal'],
  BP9881: ['phalanx-distal-5', 'Đốt xa ngón V (ngón út)', 'Phalanx distalis digiti V', 'phalangeal'],
};
const GROUP_ORDER = { carpal: 0, metacarpal: 1, phalangeal: 2 };

// Đọc từng block theo comment nguồn.
const blocks = [];
let cur = null, vOffset = 0;
for (const line of src) {
  const m = line.match(/^# (BP\d+) (.+?) (partof_\S+)$/);
  if (m) { cur = { bp: m[1], nameEn: m[2], sourceFile: m[3], verts: [], faces: [], base: vOffset }; blocks.push(cur); continue; }
  if (!cur) continue;
  if (line.startsWith('v ')) { cur.verts.push(line); vOffset++; }
  else if (line.startsWith('f ')) cur.faces.push(line);
}
if (blocks.length !== 27) throw new Error(`Kỳ vọng 27 block, thấy ${blocks.length}`);

mkdirSync(new URL('./models/hand/', dir), { recursive: true });
const parts = [];
for (const b of blocks) {
  const meta = META[b.bp];
  if (!meta) throw new Error(`Thiếu META cho ${b.bp} (${b.nameEn})`);
  const [slug, nameVi, nameLatin, group] = meta;
  // Đánh lại chỉ số mặt về 1..n trong file riêng (giữ nguyên tọa độ mm khung toàn thân).
  const faces = b.faces.map((f) => 'f ' + f.slice(2).trim().split(/\s+/).map((tok) => {
    const [i, ...rest] = tok.split('/');
    return [Number(i) - b.base, ...rest].join('/');
  }).join(' '));
  const header = [
    '# BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
    '# https://creativecommons.org/licenses/by/4.0/',
    `# Source: ${b.bp} ${b.nameEn} ${b.sourceFile}`,
    '# Change: split out of merged hand.obj, face indices renumbered; geometry unchanged.',
  ].join('\n');
  writeFileSync(new URL(`./models/hand/${slug}.obj`, dir), `${header}\n${b.verts.join('\n')}\n${faces.join('\n')}\n`);
  parts.push({ id: slug, nameVi, nameLatin, nameEn: b.nameEn, group, model: `models/hand/${slug}.obj`, source: `${b.bp} ${b.sourceFile}`, vertices: b.verts.length, faces: b.faces.length });
  console.log(slug, b.verts.length, 'verts', b.faces.length, 'faces');
}
// Thứ tự học: cổ tay hàng gần (thuyền→đậu) rồi hàng xa (thang→móc), bàn I→V, đốt ngón I→V gần→xa.
const ORDER = ['scaphoid','lunate','triquetral','pisiform','trapezium','trapezoid','capitate','hamate',
  'metacarpal-1','metacarpal-2','metacarpal-3','metacarpal-4','metacarpal-5',
  'phalanx-proximal-1','phalanx-distal-1',
  ...[2,3,4,5].flatMap((d) => [`phalanx-proximal-${d}`, `phalanx-middle-${d}`, `phalanx-distal-${d}`])];
parts.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
const counts = parts.reduce((acc, p) => ((acc[p.group] = (acc[p.group] || 0) + 1), acc), {});
console.log('parts:', parts.length, counts);
if (counts.carpal !== 8 || counts.metacarpal !== 5 || counts.phalangeal !== 14) throw new Error('Sai số lượng 8/5/14');

const bonesPath = new URL('./bones.json', dir);
const data = JSON.parse(readFileSync(bonesPath, 'utf8'));
const hand = data.bones.find((x) => x.id === 'hand');
hand.parts = parts;
writeFileSync(bonesPath, JSON.stringify(data, null, 1) + '\n');
console.log('bones.json: hand.parts =', parts.length);
