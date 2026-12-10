# CONSTITUTION: AGENT.MD
## REPOSITORY GOVERNANCE & NON-NEGOTIABLE OPERATIONAL LAWS
### PROJECT: magicswap-automation-48h (DETERMINISTIC FORTRESS × DUAL-TRACK AUTOMATION PIPELINE)

---

### 🛡️ ĐIỀU LỆ 1: DETERMINISTIC VIRTUAL TIME (BẢO TOÀN TRỤC THỜI GIAN TUYỆT ĐỐI)
1. **Mathematical Purity**: 100% chuyển động, camera framing, opacity, và text reveal PHẢI là hàm toán học thuần túy của `frame` thông qua `useCurrentFrame()` trong Remotion.
2. **Absolute Ban on Non-Deterministic Calls**:
   - TUYỆT ĐỐI CẤM `Math.random()`. Nếu cần tạo noise / jitter, phải sử dụng hàm seed ngẫu nhiên xác định theo `frame` (ví dụ: pseudo-random LCG hoặc noise function thuần túy có seed cố định).
   - TUYỆT ĐỐI CẤM `Date.now()`, `performance.now()`, hoặc `new Date()`.
   - TUYỆT ĐỐI CẤM `setTimeout`, `setInterval`, `requestAnimationFrame`.
   - TUYỆT ĐỐI CẤM CSS transitions / CSS animations tự do (`transition: all ...`, `@keyframes` unclocked).
3. **Motion Physics Enforcement**:
   - Mọi hoạt ảnh gia tốc bắt buộc sử dụng `spring({ frame, fps, config: ... })` từ Remotion.
   - Mọi chuyển dịch tuyến tính/phi tuyến phải dùng `interpolate(frame, inputRange, outputRange, { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })`. Tuyệt đối không để giá trị rò rỉ (leak) ra ngoài khoảng khai báo.

---

### 🛡️ ĐIỀU LỆ 2: FAIL-FAST DATA CONTRACTS (SSOT QUA ZOD SCHEMAS)
1. **Zero Hardcoding**:
   - Tuyệt đối CẤM hardcode tên thương hiệu, khẩu hiệu, mã màu Hex, URL asset, hoặc tọa độ tuyệt đối vào thân React components.
   - 100% dữ liệu biến thiên phải được cung cấp qua file JSON trong thư mục `configs/`.
2. **Zod Validation Barrier**:
   - Mọi props truyền vào Composition Remotion PHẢI đi qua Zod Schema tại `configs/schemas/`.
   - Tiến trình build/render lập tức ngắt (`exit 1`) tại khâu validate nếu schema bị vi phạm (thiếu trường, sai kiểu, sai format màu Hex, hoặc asset rỗng).

---

### 🛡️ ĐIỀU LỆ 3: ANTI-POLISH UGC AESTHETIC LOCK (BẢO VỆ CHẤT LIỆU CHÂN THẬT)
1. **Natural Lighting & Realistic Skin Proportions**:
   - Giữ nguyên ánh sáng tự nhiên và tỷ lệ da người thật từ phôi raw AI / plate shoot.
   - CẤM các filter làm bóng nhựa mặt nhân vật, làm mờ lỗ chân lông giả tạo (plastic skin effect) hoặc beauty filters làm biến dạng cấu trúc khuôn mặt.
2. **Authentic UGC Resonance**:
   - Visual và âm thanh giữ đúng nhịp độ nội dung mạng xã hội chân thật (TikTok, Reels, Shorts).

---

### 🛡️ ĐIỀU LỆ 4: SAFE-ZONE ASSURANCE (BẢO TOÀN VÙNG HIỂN THỊ ĐA NỀN TẢNG)
1. **Platform HUD Clamping**:
   - Mọi typography, CTA, subtitle, và app mockups phải tự động điều chỉnh tọa độ thông qua `src/shared/utils/safeZones.ts`.
   - Tuyệt đối không để text hoặc logo bị che khuất bởi:
     - TikTok / Reels HUD (nút Like, Share, Caption, Audio disc phía bên phải và dưới đáy đối với 9:16).
     - Thanh status bar và Home Indicator / Dock của iOS / Android.
     - Viền cắt khung của Feed 4:5 và 1:1.

---

### 🛡️ ĐIỀU LỆ 5: SCRIPT-ENFORCED PIPELINE
1. Mọi tác vụ sinh ảnh/video/TTS bắt buộc chạy qua `scripts/` (không tự gọi API rời).
2. Chỉ đọc đúng `shotId` được giao trong `STATE.json` và `configs/videos/storyboard_master_ep1.json`.
3. Khi script trả về `exit 1`, dừng ngay lập tức và báo cáo nguyên trạng cho người dùng.
