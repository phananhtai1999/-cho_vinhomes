import { addMonthsInVnTimezone, computeSubscriptionWindow } from './subscription-math';

describe('subscription-math', () => {
  it('adds calendar months in Asia/Ho_Chi_Minh clamping Jan 31 -> Feb 28 (non-leap year)', () => {
    // 2026-01-31 10:00 VN = 2026-01-31T03:00:00Z
    const jan31 = new Date('2026-01-31T03:00:00.000Z');
    const result = addMonthsInVnTimezone(jan31, 1);
    expect(result.toISOString()).toBe('2026-02-28T03:00:00.000Z');
  });

  it('extends from existing expiry date when subscription is still active', () => {
    const existingStart = new Date('2026-12-01T00:00:00.000Z');
    const existingExpiry = new Date('2027-01-01T00:00:00.000Z');
    const approvalNow = new Date('2026-12-20T00:00:00.000Z');

    const res = computeSubscriptionWindow(existingStart, existingExpiry, 3, approvalNow);
    expect(res.isRenewal).toBe(true);
    expect(res.startsAt.toISOString()).toBe(existingStart.toISOString());
    expect(res.expiresAt.toISOString()).toBe('2027-04-01T00:00:00.000Z');
  });

  it('starts fresh from approval timestamp when subscription has expired', () => {
    const oldStart = new Date('2026-10-01T00:00:00.000Z');
    const oldExpiry = new Date('2026-11-01T00:00:00.000Z');
    const approvalNow = new Date('2026-12-17T10:00:00.000Z');

    const res = computeSubscriptionWindow(oldStart, oldExpiry, 1, approvalNow);
    expect(res.isRenewal).toBe(true);
    expect(res.startsAt.toISOString()).toBe(approvalNow.toISOString());
    expect(res.expiresAt.toISOString()).toBe('2027-01-17T10:00:00.000Z');
  });
});
