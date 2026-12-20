export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  VENDOR = 'VENDOR',
  SUPER_ADMIN = 'SUPER_ADMIN',
  MODERATOR = 'MODERATOR',
}

export enum VerificationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum StallStatus {
  DRAFT = 'DRAFT',
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  ACTIVE = 'ACTIVE',
  EXPIRING = 'EXPIRING',
  EXPIRED = 'EXPIRED',
  SUSPENDED = 'SUSPENDED',
}

export enum ProductAvailability {
  AVAILABLE = 'AVAILABLE',
  SOLD_OUT = 'SOLD_OUT',
  HIDDEN = 'HIDDEN',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUBMITTED = 'SUBMITTED',
  CONFIRMED = 'CONFIRMED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

export enum PaymentOrderType {
  STALL_RENTAL = 'STALL_RENTAL',
  MARKETING_BOOST = 'MARKETING_BOOST',
}

export enum ChatMessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  PRODUCT_CARD = 'PRODUCT_CARD',
  ORDER_CREATED = 'ORDER_CREATED',
}

export enum OrderStatus {
  NEW = 'NEW',
  DELIVERING = 'DELIVERING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum MediaPurpose {
  STALL_AVATAR = 'STALL_AVATAR',
  STALL_COVER = 'STALL_COVER',
  PRODUCT_IMAGE = 'PRODUCT_IMAGE',
  VERIFICATION_DOC = 'VERIFICATION_DOC',
  PAYMENT_RECEIPT = 'PAYMENT_RECEIPT',
  CHAT_IMAGE = 'CHAT_IMAGE',
}

export const BRAND_TOKENS = {
  primaryRed: '#C91D22',
  secondaryGold: '#FFD34E',
  backgroundCream: '#FFFBF5',
  timezone: 'Asia/Ho_Chi_Minh',
  currency: 'VND',
  defaultLocale: 'vi-VN',
} as const;

export const MARKETPLACE_DEFAULTS = {
  maxActiveStalls: 100,
  maxProductsPerStall: 100,
  expiringReminderDays: [7, 3, 1] as const,
} as const;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}
