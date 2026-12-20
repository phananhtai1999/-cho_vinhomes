import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function formatVnd(amount: number | null | undefined): string {
  const safe = typeof amount === 'number' ? amount : 0;
  return `${safe.toLocaleString('vi-VN')} ₫`;
}

export function formatVnDateTime(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '—';
  return dayjs(isoUtc).tz(VN_TIMEZONE).format('HH:mm · DD/MM/YYYY');
}

export function formatVnDate(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '—';
  return dayjs(isoUtc).tz(VN_TIMEZONE).format('DD/MM/YYYY');
}
