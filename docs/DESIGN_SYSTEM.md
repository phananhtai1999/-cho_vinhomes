# DESIGN SYSTEM & UX SPECIFICATION — CHỢ VINHOMES

**Owner**: AGENT 03 (UI/UX Designer)  
**Version**: 1.0 (Phase 0 Baseline)  

---

## 1. Brand Identity & Independence Guidelines
- **Application Name**: **CHỢ VINHOMES** (configurable via app/env theme config).
- **Legal Independence**: Design an independent, warm, trustworthy digital community market aesthetic. Never use official Vinhomes corporate logos, wordmarks, or trademarked visual assets.
- **Default Language**: Vietnamese (`vi-VN`), clear everyday marketplace tone ("Sạp hàng", "Còn hàng", "Bán hết", "Xác minh cư dân", "Gia hạn sạp").

---

## 2. Color Tokens

| Token | Hex | Usage |
|---|---|---|
| `brand.primary` | `#C91D22` | AppBar, primary CTAs, active indicators, key price highlights |
| `brand.primaryDark` | `#9F1018` | Hero banner gradient end, pressed states |
| `brand.secondary` | `#FFD34E` | Gold accent icons, hero eyebrow text, premium highlight badges |
| `brand.secondarySoft` | `#FFF0D2` | Stat cards, icon containers, soft highlights |
| `surface.background` | `#FFFBF5` | Warm cream mobile scaffold background |
| `surface.card` | `#FFFFFF` | Cards, list tiles, sheets |
| `text.primary` | `#1F1A17` | Primary headings & body copy |
| `text.secondary` | `#6B5E57` | Subtitles, metadata, timestamps |
| `status.activeBg` / `Text` | `#E1F4E5` / `#136F36` | `ACTIVE` stall, `AVAILABLE` product, `CONFIRMED` payment |
| `status.warningBg` / `Text` | `#FFF4D6` / `#945B00` | `PENDING_PAYMENT`, `PENDING_APPROVAL`, `EXPIRING` |
| `status.dangerBg` / `Text` | `#FFE2E2` / `#B41E22` | `SOLD_OUT`, `EXPIRED`, `SUSPENDED`, `REJECTED` |
| `status.neutralBg` / `Text` | `#F0ECE9` / `#5A524C` | `DRAFT`, `HIDDEN`, `CANCELLED` |

---

## 3. Typography, Currency & Time Formatting
- **Mobile Font**: System clean sans-serif (Roboto on Android, SF Pro on iOS) with Material 3 type scale.
- **Admin Font**: Inter / Ant Design default sans-serif stack with tabular numbers (`font-variant-numeric: tabular-nums`) for VND amounts and dates.
- **Currency Format**: Dot-separated thousands + `₫` or `đ` suffix, e.g., `250.000 ₫`, `2.000.000 ₫`.
- **Timezone Format**: Convert UTC API values to `Asia/Ho_Chi_Minh`:
  - Short date: `dd/MM/yyyy` (e.g., `17/12/2026`)
  - Date & time: `HH:mm · dd/MM/yyyy`

---

## 4. Mobile Information Architecture (Prototype Evolution)

Reviewing the existing `lib/main.dart` prototype:
- **Keep & Elevate**: Red/Gold palette, `#FFFBF5` warm background, hero banner, capacity stat cards, stall cards with `X/100 sản phẩm`, rental package comparison cards.
- **Scope Alignment (`Tin nhắn` tab)**: Because live in-app chat is **deferred**, replace the prototype's `Tin nhắn` tab in MVP with either **4 focused bottom tabs** (`Trang chủ`, `Sạp hàng`, `Quản lý sạp`, `Tài khoản`) + AppBar Notification bell, or make the 4th tab **`Thông báo`** (subject to `OD-05` confirmation).
- **Mandatory Screen States**:
  - **Resident Verification Banner**: Clear step indicator (`Chưa xác minh` -> `Đang chờ duyệt` -> `Đã duyệt cư dân` / `Bị từ chối` with reason).
  - **Vendor Stall Dashboard**: Shows current status badge, remaining subscription days, `X/100` product quota meter, quick actions (`Thêm sản phẩm`, `Gia hạn gói thuê`).
  - **Manual Bank Transfer Screen**: Displays bank name, account number (copy button), account holder, exact VND amount, **unique `transferCode` (copy button)**, VietQR image, warning *"Sạp chỉ kích hoạt sau khi quản trị viên xác nhận đã nhận tiền"*, and receipt upload button.
  - **Expired Stall State**: Vendor sees preserved products + prominent `"Gia hạn ngay để mở lại sạp"` CTA; Customers no longer see the stall in search/listings.

---

## 5. Admin Dashboard UX (React + Ant Design)
- **Theme**: Ant Design `ConfigProvider` customized with `colorPrimary: '#C91D22'`, `colorInfo: '#C91D22'`, gold accent tags, left collapsible sidebar.
- **Key Operational Views**:
  - **Verification Queue**: Side-by-side layout showing submitted apartment info + private proof image preview + `Duyệt` / `Từ chối` (requires reason).
  - **Payment Confirmation Queue**: Highlights `transferCode`, expected VND amount, receipt thumbnail preview, stall name, and requires a confirmation modal repeating the `transferCode` & amount before calling `CONFIRM PAYMENT`.
  - **Audit Log Viewer**: Read-only table showing actor, timestamp (`Asia/Ho_Chi_Minh`), action, entity ID, and JSON diff drawer.
