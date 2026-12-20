# CHỢ VINHOMES — Tổng quan hệ thống hiện tại

> Tài liệu được tổng hợp từ mã nguồn thực tế (`apps/api/prisma/schema.prisma`, `apps/api/src/**`, `apps/admin/src/**`, `apps/mobile/lib/**`) ngày 18/12/2026.

## 1. Kiến trúc tổng quan

| Thành phần | Công nghệ | Thư mục |
|---|---|---|
| Mobile (Khách / Người bán) | Flutter, Riverpod, Dio, Material 3 | `apps/mobile/` |
| Admin Web | React + TS + Vite + Ant Design + TanStack Query | `apps/admin/` |
| Backend API | NestJS + Prisma + PostgreSQL + Swagger | `apps/api/` |
| Hạ tầng | Docker Compose, S3-compatible storage | `infrastructure/` |

Backend là modular monolith, gồm các module: `auth`, `users`, `verifications`, `stalls`, `products`, `marketplace`, `payments`, `subscriptions`, `chat`, `orders`, `notifications`, `media`, `admin`, `audit-logs`, `health`, `config`, `prisma`, `common`.

---

## 2. Cơ sở dữ liệu (PostgreSQL / Prisma) — 19 bảng

### 2.1 Sơ đồ quan hệ chính

```mermaid
erDiagram
  users ||--o{ refresh_tokens : has
  users ||--o{ resident_verifications : submits
  users ||--o| stalls : owns
  communities ||--o{ stalls : contains
  communities ||--o{ resident_verifications : belongs
  stalls ||--o{ products : sells
  products ||--o{ product_images : has
  categories ||--o{ products : classifies
  stalls ||--o{ stall_categories : tagged
  categories ||--o{ stall_categories : tagged
  stalls ||--o{ payment_orders : pays
  rental_packages ||--o{ payment_orders : priced
  marketing_packages ||--o{ payment_orders : priced
  payment_orders ||--o| stall_subscriptions : creates
  payment_orders ||--o| stall_boosts : creates
  stalls ||--o{ conversations : chat
  users ||--o{ conversations : buyer
  conversations ||--o{ chat_messages : contains
  conversations ||--o{ orders : generates
  orders ||--o{ order_items : has
  users ||--o{ notifications : receives
  users ||--o{ audit_logs : acts
```

### 2.2 Enum (trạng thái dùng chung)

| Enum | Giá trị | Ý nghĩa |
|---|---|---|
| `UserRole` | CUSTOMER, VENDOR, SUPER_ADMIN, MODERATOR | Vai trò người dùng |
| `VerificationStatus` | PENDING, APPROVED, REJECTED | Trạng thái duyệt xác minh cư dân |
| `StallStatus` | DRAFT, PENDING_PAYMENT, PENDING_APPROVAL, ACTIVE, EXPIRING, EXPIRED, SUSPENDED | Vòng đời sạp |
| `ProductAvailability` | AVAILABLE, SOLD_OUT, HIDDEN | Trạng thái hiển thị sản phẩm |
| `PaymentStatus` | PENDING, SUBMITTED, CONFIRMED, REJECTED, CANCELLED | Trạng thái lệnh thanh toán |
| `PaymentOrderType` | STALL_RENTAL, MARKETING_BOOST | Loại thanh toán: thuê/gia hạn sạp hoặc đẩy top |
| `ChatMessageType` | TEXT, IMAGE, PRODUCT_CARD, ORDER_CREATED | Loại tin nhắn |
| `OrderStatus` | NEW, DELIVERING, COMPLETED, CANCELLED | Trạng thái đơn hàng |

### 2.3 Chi tiết từng bảng

#### Nhóm Người dùng & Xác thực

| Bảng | Ý nghĩa / Tác dụng | Cột/ràng buộc đáng chú ý |
|---|---|---|
| `users` | Tài khoản của mọi vai trò (khách, người bán, admin). Là bảng trung tâm mọi quan hệ. | `phone`/`email` unique, `password_hash` (bcrypt), `role`, `building`, `apartment_code`, `is_resident_verified`, `is_active` |
| `refresh_tokens` | Lưu refresh token (dạng hash) để cấp lại access token, hỗ trợ xoay token và thu hồi khi logout. | `token_hash` unique, `expires_at`, `revoked_at`, `device_info` |
| `communities` | Danh mục khu dân cư Vinhomes (VCP, VGP, VGR…), cấu hình được, không hard-code. | `code` unique, `name`, `city`, `is_active` |
| `resident_verifications` | Hồ sơ xác minh cư dân (tòa, căn hộ, giấy tờ) để người dùng đủ điều kiện/uy tín; Admin duyệt hoặc từ chối. | `document_key` (ảnh giấy tờ trên S3), `status`, `rejection_reason`, `reviewed_by`, `reviewed_at` |

#### Nhóm Sạp hàng & Sản phẩm

| Bảng | Ý nghĩa / Tác dụng | Cột/ràng buộc đáng chú ý |
|---|---|---|
| `categories` | Danh mục ngành hàng (Thực phẩm, Đồ ăn chín, Gia dụng, Thời trang, Mỹ phẩm, Mẹ & bé, Điện tử, Dịch vụ cư dân). | `slug` unique, `sort_order`, `is_active` |
| `stalls` | Sạp hàng — mỗi người bán đúng 1 sạp. Lưu thông tin gian hàng, hạn thuê và hạn đẩy top. | `owner_id` **unique** (1 sạp/vendor), `slug` unique, `status`, `subscription_starts_at/expires_at`, `featured_until`, `suspended_reason`, liên hệ công khai |
| `stall_categories` | Bảng nối N-N sạp ↔ danh mục (sạp bán thuộc nhóm nào). | PK ghép (`stall_id`, `category_id`) |
| `products` | Sản phẩm của sạp, giá VND số nguyên, soft-delete (xóa mềm giải phóng quota 100 sản phẩm). | `price_vnd` (int), `stock_quantity`, `availability`, `deleted_at` |
| `product_images` | Ảnh sản phẩm (key S3) có thứ tự. | `image_key`, `sort_order` |

#### Nhóm Gói dịch vụ & Thanh toán

| Bảng | Ý nghĩa / Tác dụng | Cột/ràng buộc đáng chú ý |
|---|---|---|
| `rental_packages` | Gói thuê sạp theo tháng, cấu hình từ DB (seed: 1/3/6/12 tháng = 250k / 700k / 1.3tr / 2tr VND). | `code` unique, `duration_months`, `price_vnd`, `discount_percent` |
| `marketing_packages` | Gói đẩy top (Push-to-Top) theo ngày (seed: 3/7/30 ngày = 50k / 100k / 300k). | `duration_days`, `price_vnd` |
| `payment_orders` | Lệnh thanh toán chuyển khoản VietQR (thuê sạp hoặc đẩy top). Lưu số tiền kỳ vọng, mã chuyển khoản, ảnh biên lai, người xác nhận. **Tải biên lai KHÔNG kích hoạt sạp**; chỉ SUPER_ADMIN xác nhận. | `transfer_code` unique, `expected_amount_vnd`, `receipt_image_key`, `status`, `confirmed_by/at`, `rejection_reason`, `expires_at` |
| `stall_subscriptions` | Lịch sử các kỳ thuê/gia hạn sạp được tạo sau khi Admin xác nhận thanh toán. | `payment_order_id` unique (1-1), `starts_at`, `expires_at`, `is_renewal` |
| `stall_boosts` | Lịch sử các lượt đẩy top được kích hoạt. | `payment_order_id` unique, `starts_at`, `expires_at` |

#### Nhóm Chat & Đơn hàng

| Bảng | Ý nghĩa / Tác dụng | Cột/ràng buộc đáng chú ý |
|---|---|---|
| `conversations` | Cuộc hội thoại giữa 1 người mua và 1 sạp. | unique (`stall_id`, `buyer_id`), `last_message_at`, `last_preview` |
| `chat_messages` | Tin nhắn trong hội thoại: văn bản, ảnh, thẻ sản phẩm, thông báo đơn tạo. | `type`, `content`, `image_key`, `product_json`, `order_id` |
| `orders` | Đơn hàng được ghi nhận ngay trong chat (chưa có cổng thanh toán online). | `order_code` unique, `status`, `total_amount_vnd`, `delivery_address`, `note` |
| `order_items` | Dòng hàng của đơn; lưu **snapshot** tên và giá tại thời điểm đặt. | `product_name`, `unit_price_vnd`, `quantity`, `line_total_vnd` |

#### Nhóm Hệ thống

| Bảng | Ý nghĩa / Tác dụng | Cột/ràng buộc đáng chú ý |
|---|---|---|
| `notifications` | Thông báo trong ứng dụng (xác nhận thanh toán, nhắc hết hạn 7/3/1 ngày…). | `type`, `is_read`, `dedup_key` unique (chống gửi trùng) |
| `audit_logs` | Nhật ký bất biến mọi hành động nhạy cảm (duyệt, xác nhận thanh toán, khóa sạp, đổi cài đặt). | `actor_id`, `action`, `entity_type/id`, `before_json`, `after_json`, `ip_address`, `user_agent` |
| `system_settings` | Cấu hình động dạng key–JSON do Admin chỉnh. | Key: `max_active_stalls` (100), `max_products_per_stall` (100), `bank_config` (VietQR), `support_config` (Zalo/Facebook/hotline) |

---

## 3. Vai trò (Roles) & phân quyền

| Role | Mô tả | Cách có được | Nền tảng |
|---|---|---|---|
| **Khách (không đăng nhập)** | Duyệt chợ công khai | — | Mobile |
| **CUSTOMER** | Người mua; có thể nộp xác minh cư dân, chat, đặt đơn | Tự đăng ký (`/auth/register`) | Mobile |
| **VENDOR** | Người bán, sở hữu 1 sạp | CUSTOMER tự tạo sạp → tự động nâng lên VENDOR | Mobile |
| **SUPER_ADMIN** | Quản trị toàn quyền | Seed tài khoản đầu tiên | Admin Web |
| **MODERATOR** | Kiểm duyệt xác minh cư dân, danh sách người dùng, tạm khóa sạp và ẩn/mở sản phẩm vi phạm (`/admin/verifications`, `/admin/stalls`, `/admin/products`, `/admin/users`) | Admin Web | — |

### Ma trận quyền tóm tắt

| Chức năng | Khách | CUSTOMER | VENDOR | SUPER_ADMIN |
|---|:-:|:-:|:-:|:-:|
| Xem chợ, sạp, sản phẩm, tìm kiếm | ✅ | ✅ | ✅ | ✅ |
| Đăng ký / đăng nhập | ✅ | ✅ | ✅ | ✅ |
| Hồ sơ cá nhân, thông báo | — | ✅ | ✅ | ✅ |
| Nộp xác minh cư dân | — | ✅ | — | — |
| Tạo sạp (tự nâng thành VENDOR) | — | ✅ | — | — |
| Chat với sạp / đặt đơn / xem đơn đã mua | — | ✅ | ✅ | — |
| Quản lý sạp, sản phẩm, thanh toán, đơn nhận, CRM | — | — | ✅ | — |
| Duyệt xác minh, xác nhận thanh toán, khóa sạp, gói, cài đặt, báo cáo, audit | — | — | — | ✅ |

---

## 4. Chức năng hiện có theo vai trò

### 4.1 Chức năng chung / công khai

| Chức năng | Endpoint | Tác dụng |
|---|---|---|
| Health check | `GET /health` | Kiểm tra API và kết nối DB còn sống (phục vụ giám sát/Docker) |
| Đăng ký | `POST /auth/register` | Tạo tài khoản CUSTOMER |
| Đăng nhập | `POST /auth/login` | Đăng nhập bằng email hoặc SĐT + mật khẩu, trả access/refresh token |
| Làm mới token | `POST /auth/refresh` | Xoay refresh token, cấp access token mới |
| Đăng xuất | `POST /auth/logout` | Thu hồi refresh token |
| Cấu hình chợ | `GET /marketplace/config` | Trả danh mục, gói thuê, gói đẩy top, thông tin ngân hàng/hỗ trợ cho app |
| Danh sách sạp | `GET /marketplace/stalls` | Duyệt sạp ACTIVE; sạp đang đẩy top được xoay vòng công bằng lên đầu |
| Chi tiết sạp | `GET /marketplace/stalls/:id` | Xem thông tin sạp công khai |
| Sản phẩm của sạp | `GET /marketplace/stalls/:id/products` | Xem hàng của một sạp |
| Tìm kiếm sản phẩm | `GET /marketplace/products` | Tìm/lọc sản phẩm toàn chợ (chỉ sạp ACTIVE) |
| Chi tiết sản phẩm | `GET /marketplace/products/:id` | Xem một sản phẩm |
| Danh sách gói | `GET /packages`, `GET /marketing-packages` | Lấy gói thuê sạp / gói đẩy top đang bật |

### 4.2 CUSTOMER (và mọi user đã đăng nhập)

| Chức năng | Endpoint | Tác dụng |
|---|---|---|
| Xem/sửa hồ sơ | `GET/PATCH /me` | Quản lý thông tin cá nhân, tòa/căn hộ, kèm tóm tắt sạp |
| Thông báo | `GET /notifications`, `PATCH /notifications/:id/read` | Xem và đánh dấu đã đọc thông báo trong app |
| Upload ảnh | `POST /media/presign-upload` | Cấp URL upload S3 (kiểm tra MIME & dung lượng) cho ảnh sạp/sản phẩm/biên lai/chat/giấy tờ |
| Nộp xác minh cư dân | `POST /verifications` | Gửi hồ sơ (tòa, căn hộ, giấy tờ) chờ Admin duyệt (chỉ CUSTOMER chưa xác minh) |
| Xem hồ sơ xác minh | `GET /verifications/me` | Theo dõi trạng thái duyệt |
| Tạo sạp | `POST /vendor/stall` | Mở sạp trực tiếp: giới hạn 1 sạp/người và trần 100 sạp (khóa advisory chống đua); sạp ở `PENDING_PAYMENT`; user tự lên VENDOR |
| Mở/lấy chat | `POST /chat/conversations` | Mở hội thoại với 1 sạp |
| Danh sách chat | `GET /chat/conversations` | Hội thoại của người mua *và* người bán |
| Xem/gửi tin nhắn | `GET/POST /chat/conversations/:id/messages` | Gửi văn bản, ảnh, thẻ sản phẩm |
| Tạo đơn trong chat | `POST /orders` | Ghi nhận đơn hàng (snapshot giá) ngay trong hội thoại |
| Đơn đã mua | `GET /orders/me` | Xem lịch sử đơn của người mua |

### 4.3 VENDOR (người bán)

| Chức năng | Endpoint | Tác dụng |
|---|---|---|
| Xem/sửa sạp | `GET/PATCH /vendor/stall` | Quản lý thông tin, ảnh, giờ mở cửa, liên hệ công khai |
| Danh sách sản phẩm | `GET /vendor/products` | Xem toàn bộ hàng kể cả HIDDEN |
| Thêm sản phẩm | `POST /vendor/products` | Tạo hàng, giới hạn 100 sản phẩm/sạp (kiểm tra nguyên tử) |
| Sửa sản phẩm | `PATCH /vendor/products/:id` | Cập nhật thông tin/giá/ảnh |
| Đổi trạng thái hàng | `PATCH /vendor/products/:id/availability` | Còn hàng / Hết hàng / Ẩn |
| Xóa sản phẩm | `DELETE /vendor/products/:id` | Xóa mềm, giải phóng quota |
| Tạo lệnh thanh toán | `POST /vendor/payments` | Tạo lệnh VietQR để thuê/gia hạn sạp hoặc mua gói đẩy top (số tiền lấy từ DB, không tin client) |
| Báo đã chuyển khoản | `POST /vendor/payments/:id/submit` | Gửi biên lai/ghi chú; **không** kích hoạt sạp |
| Lịch sử thanh toán | `GET /vendor/payments`, `GET /vendor/payments/:id` | Theo dõi trạng thái các lệnh |
| Đơn nhận | `GET /vendor/orders` | Xem đơn khách đặt tại sạp |
| Cập nhật đơn | `PATCH /vendor/orders/:id/status` | NEW → DELIVERING → COMPLETED / CANCELLED |
| Mini-CRM | `GET /vendor/customers` | Báo cáo khách hàng: tổng chi tiêu, đơn, hỗ trợ nhắn tin lại |
| Chat bán hàng | `/chat/*` | Trả lời khách, gửi thẻ sản phẩm |

### 4.4 SUPER_ADMIN (Admin Web — prefix `/admin`)

| Trang Admin | Endpoint | Tác dụng |
|---|---|---|
| Tổng quan (`/dashboard`) | `GET /admin/overview` | Số liệu: sạp ACTIVE/EXPIRING/EXPIRED, sạp đang đẩy top, hàng chờ duyệt… |
| Xác minh cư dân (`/verifications`) | `GET /admin/verifications`, `POST …/:id/approve`, `POST …/:id/reject` | Duyệt/từ chối hồ sơ, ghi lý do và audit |
| Thanh toán (`/payments`) | `GET /admin/payments`, `POST …/:id/confirm`, `POST …/:id/reject` | **Điểm kích hoạt duy nhất**: xác nhận trong 1 transaction → kích hoạt/gia hạn sạp (tạo `stall_subscriptions`) hoặc bật đẩy top (`stall_boosts`, set `featured_until`), gửi thông báo, ghi audit |
| Quản lý sạp (`/stalls`) | `GET /admin/stalls`, `POST …/:id/suspend`, `POST …/:id/reactivate` | Khóa sạp có lý do / mở lại (về ACTIVE, EXPIRED hoặc PENDING_PAYMENT tùy hạn) |
| Gói thuê sạp (`/packages`) | `GET/POST/PATCH /admin/packages`, `/admin/marketing-packages` | Tạo/sửa gói thuê và gói đẩy top, bật/tắt, chỉnh giá |
| Người dùng (`/users`) | `GET /admin/users` | Tra cứu danh sách người dùng |
| Báo cáo & Audit (`/reports`) | `GET /admin/reports/revenue`, `GET /admin/audit-logs` | Doanh thu và nhật ký kiểm toán |
| Cài đặt (`/settings`) | `GET/PUT /admin/settings` | Chỉnh trần số sạp, trần sản phẩm, tài khoản ngân hàng VietQR, liên kết hỗ trợ |

### 4.5 Tác vụ nền (tự động)

| Tác vụ | Lịch | Tác dụng |
|---|---|---|
| Lifecycle sạp (`SubscriptionsService`) | Mỗi giờ (cron, có advisory lock chống chạy trùng) | (1) Sạp quá hạn → `EXPIRED` (giữ nguyên dữ liệu); (2) xóa `featured_until` đã hết; (3) sạp còn ≤ 7 ngày → `EXPIRING` và gửi nhắc 7/3/1 ngày có chống trùng |

---

## 5. Màn hình Mobile hiện có (`apps/mobile/lib/features`)

| Module | Màn hình | Tác dụng |
|---|---|---|
| `auth` | Đăng nhập/đăng ký | Xác thực người dùng |
| `marketplace` | Chợ, chi tiết sạp, sản phẩm, tìm kiếm | Duyệt và mua sắm |
| `chat` | Danh sách hội thoại, khung chat | Nhắn tin mua–bán, gửi thẻ sản phẩm, tạo đơn |
| `verification` | Xác minh cư dân | Nộp hồ sơ xác minh |
| `vendor_stall` | Quản lý sạp | Tạo/sửa sạp, xem trạng thái/hạn thuê |
| `vendor_products` | Quản lý sản phẩm | CRUD hàng, trạng thái còn/hết/ẩn |
| `payments` | Thanh toán | Chọn gói, mã VietQR, gửi biên lai, lịch sử |
| `orders_crm` | Đơn hàng & CRM | Xử lý đơn nhận, xem khách hàng |
| `notifications` | Thông báo | Xem thông báo hệ thống |
| `support` | Trung tâm hỗ trợ | Liên kết Zalo/Facebook/hotline lấy từ cài đặt Admin |

## 6. Vòng đời sạp (luồng cốt lõi)

```mermaid
stateDiagram-v2
  [*] --> PENDING_PAYMENT: Tạo sạp
  PENDING_PAYMENT --> ACTIVE: Admin xác nhận thanh toán
  ACTIVE --> EXPIRING: Còn ≤ 7 ngày (cron)
  EXPIRING --> ACTIVE: Gia hạn được xác nhận
  ACTIVE --> EXPIRED: Quá hạn (cron)
  EXPIRING --> EXPIRED: Quá hạn (cron)
  EXPIRED --> ACTIVE: Gia hạn được xác nhận
  ACTIVE --> SUSPENDED: Admin khóa
  SUSPENDED --> ACTIVE: Admin mở lại (còn hạn)
```

> Ghi chú: các trạng thái `DRAFT` và `PENDING_APPROVAL` tồn tại trong enum; `PENDING_APPROVAL` được tính vào trần 100 sạp và được hoàn về `PENDING_PAYMENT` khi từ chối thanh toán, nhưng luồng tạo sạp hiện tại đi thẳng vào `PENDING_PAYMENT`.

## 7. Quy tắc nghiệp vụ bắt buộc đang được thực thi

1. Không tin client về thanh toán: biên lai không kích hoạt sạp; chỉ SUPER_ADMIN xác nhận trong transaction và ghi `audit_logs`.
2. 1 sạp/người bán; tối đa 100 sản phẩm/sạp; trần 100 sạp (cấu hình trong `system_settings`).
3. Giá VND số nguyên; đơn hàng lưu snapshot giá.
4. Sạp hết hạn chỉ bị ẩn, không xóa dữ liệu.
5. Thông báo nhắc hạn có `dedup_key` để không gửi trùng.

## 8. Nhận xét / điểm cần lưu ý

- `MODERATOR` chưa được dùng — cần quyết định bỏ hoặc xây quyền kiểm duyệt riêng.
- Trong `seed.ts` hiển thị tiếng Việt bị lỗi mã hóa (mojibake) khi xem qua terminal; nên kiểm tra file được lưu UTF-8.
- Chưa có: cổng thanh toán online, điều phối tài xế giao hàng, hoa hồng, đồng bộ ngân hàng tự động, SMS/FCM (đúng phạm vi hoãn theo AGENTS.md); chat hiện theo kiểu gọi API (chưa xác nhận WebSocket real-time trong lần rà soát này).
- Endpoint `POST /vendor/stall` không gắn `@Roles` vì cho phép CUSTOMER tạo sạp (cố ý).
