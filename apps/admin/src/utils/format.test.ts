import { describe, expect, it } from 'vitest';
import { formatVnDateTime, formatVnd } from './format';

describe('Admin format utilities', () => {
  it('formats integer VND properly', () => {
    expect(formatVnd(250000)).toBe('250.000 ₫');
    expect(formatVnd(2000000)).toBe('2.000.000 ₫');
  });

  it('converts UTC timestamp to Asia/Ho_Chi_Minh', () => {
    expect(formatVnDateTime('2026-12-17T02:30:00.000Z')).toBe('09:30 · 17/12/2026');
  });
});
