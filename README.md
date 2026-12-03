# Sâm Lốc Hoàng Gia — Đánh Bài Sâm Trực Tuyến

Game đánh bài Sâm Lốc trực tuyến nhiều người chơi (Express + WebSocket) hỗ trợ iOS, Android và trình duyệt máy tính, tích hợp bảo mật chia bài công bằng SHA-256, phòng đặt mật khẩu, duyệt cấp chip bởi chủ phòng, bảng xếp hạng số ván thắng và lịch sử ván cược minh bạch.

## Đưa game lên trực tuyến qua GitHub

> **Lưu ý quan trọng:** Vì game sử dụng máy chủ trực tuyến **Node.js + WebSocket** để đồng bộ người chơi và chống gian lận, **GitHub Pages** (chỉ chạy web tĩnh) sẽ không chạy được phần chơi nhiều người. Bạn hãy đẩy mã nguồn lên **GitHub**, sau đó kết nối kho GitHub đó với **Render** (có gói miễn phí), **Railway**, hoặc **Google Cloud Run**.

### Bước 1: Đẩy mã nguồn lên GitHub
- Trong giao diện Google AI Studio, bấm nút **Export / Save to GitHub** để tạo kho mã nguồn mới trên tài khoản GitHub của bạn (hoặc tải mã nguồn về rồi chạy `git init && git add . && git commit -m "Initial commit"` và đẩy lên repo GitHub).

### Bước 2: Triển khai trực tuyến (Khuyên dùng Render — miễn phí, tự động đọc `render.yaml`)
1. Truy cập [render.com](https://render.com) và đăng nhập bằng tài khoản **GitHub**.
2. Chọn **New +** → **Blueprint** (hoặc **Web Service**) rồi chọn kho GitHub `sam-loc-hoang-gia` vừa tạo.
3. Render sẽ tự động nhận cấu hình từ tệp `render.yaml`:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `NODE_ENV=production npx tsx server.ts`
4. Bấm **Apply / Create Web Service** và đợi khoảng 1–2 phút. Sau khi xong, bạn sẽ nhận đường link `https://...onrender.com` để gửi cho bạn bè chơi ngay trên iOS, Android và máy tính!

### Triển khai bằng Docker (Railway / Fly.io / Google Cloud Run)
Dự án đã có sẵn tệp `Dockerfile` chuẩn chạy cổng `PORT` động, bạn chỉ cần kết nối kho GitHub với Railway hoặc Google Cloud Run để tự động build và phát hành.

## Chạy thử trên máy cá nhân
```bash
npm install
npm run dev
```
Sau đó mở trình duyệt tại `http://localhost:3000`.
