# Tiêu Chuẩn Chọn Người Yêu — Sài Gòn Edition (PWA)

Ứng dụng Web App chuẩn **PWA (Progressive Web App)** mô hình hóa xác suất thống kê khoa học để ước lượng số lượng người đáp ứng bộ tiêu chuẩn chọn người yêu tại **TP. Hồ Chí Minh**.

## Tính năng nổi bật

- **Chế độ kép (Dual Mode):** Chuyển đổi tức thì giữa **Tìm Bạn Trai (Nam)** (Dark Mode tông Xanh dương/Tím) và **Tìm Bạn Gái (Nữ)** (Dark Mode tông Hồng/Rose-Violet), tự động cập nhật toàn bộ phân phối thống kê và mô tả theo giới tính.
- **2 mốc quy mô dân số ($N$):**
  - **TP.HCM mới (sau sáp nhập 2025):** ~14,05 triệu dân (TP.HCM + Bình Dương + Bà Rịa - Vũng Tàu).
  - **Sài Gòn cũ:** ~9,54 triệu dân (22 quận, huyện & TP. Thủ Đức).
- **Mô hình thống kê khoa học (không nhân độc lập ngây thơ):**
  - **Tích phân theo từng năm tuổi:** Dựa trên tháp dân số TP.HCM (GSO 2024: 74,2% dân số ở độ tuổi 15–64).
  - **Hàm sống còn độc thân (Logistic Survival):** Khớp tuổi kết hôn trung bình lần đầu TP.HCM cao nhất cả nước (Nam 31,5t; Nữ 28,8t — GSO 2024).
  - **Chiều cao — Phân phối chuẩn Gaussian $\mathcal{N}(\mu(a), \sigma^2)$:** Viện Dinh dưỡng Quốc gia & NCD-RisC, tích hợp hiệu ứng thế hệ (secular trend) và biểu đồ hình chuông trực tiếp.
  - **Thu nhập — Hỗn hợp Log-Normal – Pareto & Đường cong Mincer:** Khớp GSO VHLSS 2024–2025 (Gini đô thị ~0,41), điều chỉnh theo tuổi, giới tính, khu vực và tương quan học vấn ↔ thu nhập.
  - **Vóc dáng & Lối sống:** HCDC TP.HCM (37,1% thừa cân/béo phì theo BMI ≥ 23 WHO châu Á; 42,4% thiếu vận động; nam hút thuốc 36,1%) và WHO STEPS 2021 (nam uống rượu bia 64%, nữ 10%).
  - **Chống phạt kép (Copula Adjustment):** Tính tương quan dương giữa Nhan sắc–Vóc dáng–Grooming, Thu nhập–Tài sản, và Vóc dáng–Tập thể dục.
- **4 Preset chọn nhanh:** *Dễ tính thực tế*, *Gu Gen Z Sài Gòn*, *Ổn định cưới liền*, *Tổng tài / Bạch phú mỹ ngôn tình*.
- **Phễu lọc dân số 7 bước** + **Delulu Meter** + **Gợi ý "Nới tiêu chuẩn" thông minh Top 3** (nút *Áp dụng thử* 1 chạm + *Hoàn tác*).
- **Share Card (Canvas 2D thuần):** Xuất ảnh PNG độ phân giải cao (Story 9:16 `1080×1920` và Threads/Feed 4:5 `1080×1350`), chạy 100% offline.
- **Chuẩn PWA:** Đầy đủ `manifest.json`, `service-worker.js`, icon đa kích thước — hỗ trợ cài ra màn hình chính trên iOS/Android & hoạt động offline.

## Deploy nhanh (Zero-build Static Site)

Ứng dụng thuần HTML/CSS/JS không cần bước build, có thể deploy trực tiếp lên **GitHub Pages**, **Netlify** hoặc **Vercel** từ thư mục gốc.
