# CHỢ VINHOMES — Hướng dẫn Cài đặt, Sử dụng & Build App

**CHỢ VINHOMES** là nền tảng chợ cư dân đa nhà bán hàng (Multi-Vendor Residential Marketplace) phục vụ cộng đồng cư dân tại TP.HCM (mục tiêu khởi đầu 100 sạp hàng × tối đa 100 sản phẩm/sạp = 10.000 sản phẩm).

> **Lưu ý thương hiệu**: CHỢ VINHOMES là nền tảng cộng đồng độc lập, không đại diện cho ứng dụng chính thức của Vinhomes và không sử dụng logo/nhãn hiệu bên thứ ba trái phép.

---

## 1. Cấu trúc Monorepo

```text
cho_vinhomes/
├── apps/
│   ├── api/                 # Backend NestJS + Prisma ORM + PostgreSQL + Swagger + Cron
│   ├── admin/               # Admin Web Dashboard (React + TypeScript + Vite + Ant Design)
│   └── mobile/              # Mobile App Android & iOS (Flutter + Material 3 + Riverpod + Dio)
├── packages/
│   └── shared-types/        # Kiểu dữ liệu, enum và tokens dùng chung (api <-> admin)
├── infrastructure/
│   ├── docker/              # docker-compose.yml (PostgreSQL 16, MinIO S3)
│   └── scripts/             # Script sao lưu PostgreSQL (backup-db.sh)
├── .agent/                  # Hệ thống Multi-Agent (11 agent, 5 workflow, 6 bộ quy tắc)
└── docs/                    # Bộ tài liệu đặc tả, kiến trúc, DB, API, bảo mật, lộ trình
```

---

## 2. Yêu cầu môi trường (Prerequisites)

- **Node.js** `>= 20.x` (khuyến nghị `22.x` hoặc `24.x`) & **npm** `>= 10.x`
- **Docker Desktop** (đang chạy để khởi động PostgreSQL 16 và MinIO S3)
- **Flutter SDK** `>= 3.24` (khuyến nghị `3.50.3` stable) + **Dart SDK** `>= 3.3`
- **Android Studio** + **Android SDK** (API 34/35) & máy ảo AVD (cho Android)
- **Xcode** (chỉ cần trên macOS nếu build phát hành iOS)

---

## 3. Cài đặt lần đầu (First-Time Setup)

Mở **Windows PowerShell** tại thư mục gốc dự án `C:\bu5_projects\cho_vinhomes`:

### 3.1. Tạo file biến môi trường
```powershell
Copy-Item apps\api\.env.example apps\api\.env -Force
Copy-Item apps\admin\.env.example apps\admin\.env -Force
```
*(Lưu ý: với Docker Compose trong repo này, PostgreSQL ánh xạ ra cổng `5433` để tránh xung đột nếu máy đã cài sẵn Postgres ở cổng `5432`. Trong `apps/api/.env`, đặt `DATABASE_URL="postgresql://chovinhomes:chovinhomes_dev_pass@127.0.0.1:5433/cho_vinhomes?schema=public"`).*

### 3.2. Khởi chạy Database (PostgreSQL) & Object Storage (MinIO S3)
```powershell
# Khởi động PostgreSQL (bắt buộc)
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres

# Khởi động MinIO S3 (cần khi test upload ảnh thật)
docker compose -f infrastructure/docker/docker-compose.yml up -d minio minio-init
```

### 3.3. Cài dependencies, migrate & seed dữ liệu mẫu
```powershell
# 1. Cài gói npm cho toàn bộ workspace
npm install

# 2. Sinh Prisma Client và tạo bảng trong PostgreSQL
npx --workspace=@cho-vinhomes/api prisma generate
npx --workspace=@cho-vinhomes/api prisma migrate deploy

# 3. Seed dữ liệu ban đầu (4 gói thuê sạp, 3 khu dân cư, 7 danh mục, Super Admin)
npm --workspace=@cho-vinhomes/api run prisma:seed

# 4. (Tùy chọn) Nạp thêm nhiều dữ liệu demo để test (8 sạp, 35+ sản phẩm, nhiều trạng thái)
npm --workspace=@cho-vinhomes/api run prisma:seed:demo
```

### 3.4. Cài đặt gói cho Flutter Mobile
```powershell
cd apps\mobile
flutter pub get
cd ..\..
```

---

## 4. Hướng dẫn chạy phát triển (Local Development)

Mở các cửa sổ PowerShell riêng cho từng thành phần:

### 4.1. Chạy Backend API (cổng `3000`)
```powershell
cd C:\bu5_projects\cho_vinhomes
npm run dev:api
```
- Kiểm tra API sống: `http://localhost:3000/api/v1/health`
- Tài liệu Swagger UI: `http://localhost:3000/api/docs`

### 4.2. Chạy Admin Web Dashboard (cổng `5173`)
```powershell
cd C:\bu5_projects\cho_vinhomes
npm run dev:admin
```
- Mở trình duyệt: `http://localhost:5173/` (hoặc `http://127.0.0.1:5173/`)
- **Tài khoản Quản trị viên seed mặc định**:
  - Email: `admin@chovinhomes.local`
  - Mật khẩu: `Admin@123456`

### 4.3. Chạy máy ảo Android & Mobile App (Flutter)
```powershell
# Tab 1: Xem danh sách và bật máy ảo Android
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -list-avds
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Pixel_6a_API_35

# Tab 2: Kiểm tra thiết bị đã kết nối và chạy Flutter (có Hot Reload)
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
cd C:\bu5_projects\cho_vinhomes\apps\mobile
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```
> Trên máy ảo Android, `10.0.2.2` trỏ thẳng về `localhost` của máy tính host. Nếu test trên điện thoại thật cùng Wi-Fi, thay `10.0.2.2` bằng IP LAN của máy tính (vd: `http://192.168.1.15:3000/api/v1`).

---

## 5. Chạy kiểm thử (Testing)

```powershell
cd C:\bu5_projects\cho_vinhomes

# Kiểm tra TypeScript toàn bộ Backend & Admin
npm --workspace=@cho-vinhomes/shared-types run typecheck
npm --workspace=@cho-vinhomes/api run typecheck
npm --workspace=@cho-vinhomes/admin run typecheck

# Unit test Backend + E2E test trên PostgreSQL thật
npm --workspace=@cho-vinhomes/api test
npm --workspace=@cho-vinhomes/api run test:e2e

# Unit test Admin Web
npm --workspace=@cho-vinhomes/admin test

# Phân tích tĩnh & Unit/Widget test Flutter Mobile
cd apps\mobile
flutter analyze --no-fatal-infos
flutter test
```
*(Lưu ý: `test:e2e` xóa và tạo lại dữ liệu giao dịch test, sau khi chạy E2E nên chạy lại `npm --workspace=@cho-vinhomes/api run prisma:seed` nếu cần dữ liệu dev sạch).*

---

## 6. Hướng dẫn Build Production

### 6.1. Build Backend API & Admin Web
```powershell
cd C:\bu5_projects\cho_vinhomes
npm run build
```
- Kết quả build Backend nằm tại `apps/api/dist/`.
- Kết quả build Admin Web nằm tại `apps/admin/dist/`.
- Hoặc build Docker image production:
  ```powershell
  docker build -f apps/api/Dockerfile -t cho-vinhomes-api:latest .
  docker build -f apps/admin/Dockerfile -t cho-vinhomes-admin:latest .
  ```

### 6.2. Build Android (APK / Google Play App Bundle `.aab`)
```powershell
cd C:\bu5_projects\cho_vinhomes\apps\mobile

# Build file APK debug để cài test trực tiếp
flutter build apk --debug --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1

# Build Android App Bundle (.aab) phát hành Google Play Store (thay URL HTTPS thật)
flutter build appbundle --release --dart-define=API_BASE_URL=https://api.example.com/api/v1
```
- File `.aab` xuất ra tại: `apps/mobile/build/app/outputs/bundle/release/app-release.aab`.
- File `.apk` debug xuất ra tại: `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`.

### 6.3. Build iOS (App Store `.ipa` — chạy trên macOS có Xcode)
```bash
cd apps/mobile
flutter create . --platforms=ios --org vn.chovinhomes --project-name cho_vinhomes
flutter pub get
flutter build ipa --release --dart-define=API_BASE_URL=https://api.example.com/api/v1
```

---

## 7. Xử lý sự cố thường gặp (Troubleshooting)

| Vấn đề | Nguyên nhân | Cách khắc phục |
|---|---|---|
| Không mở được `http://localhost:5173/` | Vite mặc định chỉ bind IPv6 `::1` trên một số cấu hình Windows | Đảm bảo `host: '0.0.0.0'` trong `apps/admin/vite.config.ts` và thử `http://127.0.0.1:5173/` hoặc `http://localhost:5173/` |
| Prisma báo lỗi `P1001` tại `localhost:5432` | Máy có Postgres local chiếm cổng `5432` | Dùng cổng `5433` trong `docker-compose.yml` và `DATABASE_URL` (`127.0.0.1:5433`) |
| App Android không gọi được API | Dùng `localhost` trong máy ảo Android | Truyền `--dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1` khi chạy/build |
| Terminal báo `flutter` not found | Chưa nạp `PATH` mới | Mở cửa sổ PowerShell mới hoặc kiểm tra `C:\flutter\bin` có trong Environment Variables `Path` |

---

## 8. Tài liệu kiến trúc & vận hành chi tiết
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — Đặc tả nghiệp vụ & phân quyền RBAC
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Kiến trúc tổng thể & Modular Monolith
- [docs/DATABASE.md](docs/DATABASE.md) — Thiết kế PostgreSQL & Prisma locking
- [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) — Danh sách REST endpoints
- [docs/SECURITY.md](docs/SECURITY.md) — Bảo mật thanh toán, RBAC & upload
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Triển khai Production & phát hành Store
