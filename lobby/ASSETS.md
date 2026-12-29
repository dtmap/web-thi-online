# Ảnh sảnh dtgetSinh — file từng khu

Ảnh cảnh/nhân vật đang nhúng base64 trong file JS (kênh push hiện tại chỉ nhận file text, chưa tách `.webp` rời được). Muốn tự thay: gửi ảnh mới cho meo gắn, hoặc thay chuỗi base64 trong đúng file dưới đây rồi bump `?v=` trong `lobby.js`.

| Khu | Cảnh desktop | Cảnh điện thoại | Nhân vật |
|---|---|---|---|
| Azota | `lobby/scene-azota.js` | `lobby/scene-azota-m.js` | `lobby/char-chihiro.js` |
| Quiz | `lobby/scene-quiz.js` | `lobby/scene-quiz-m.js` | `lobby/char-totoro.js` |
| Nihongo | `lobby/scene-nihongo.js` | `lobby/scene-nihongo-m.js` | `lobby/char-kiki.js` |
| Giải phẫu 3D | — (nền chéo) | — | `lobby/char-skull.js` |

Chuẩn ảnh: cảnh desktop 1920px ngang, điện thoại 1080px, WebP; nhân vật PNG/WebP nền trong suốt, nhân vật rõ nguyên đầu, lệch giữa khung. Ảnh gốc nhỏ upscale sẽ mờ — cần ảnh Full HD thật.
