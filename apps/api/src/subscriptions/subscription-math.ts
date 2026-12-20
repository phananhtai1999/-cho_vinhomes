const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Adds calendar months in Asia/Ho_Chi_Minh (UTC+7), clamping overflow days
 * to the target month's last day (e.g., Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsInVnTimezone(baseUtc: Date, durationMonths: number): Date {
  const vnTime = new Date(baseUtc.getTime() + VN_OFFSET_MS);
  const year = vnTime.getUTCFullYear();
  const month = vnTime.getUTCMonth();
  const day = vnTime.getUTCDate();
  const hours = vnTime.getUTCHours();
  const minutes = vnTime.getUTCMinutes();
  const seconds = vnTime.getUTCSeconds();
  const ms = vnTime.getUTCMilliseconds();

  const totalMonths = year * 12 + month + durationMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);

  const targetVnMs = Date.UTC(targetYear, targetMonth, clampedDay, hours, minutes, seconds, ms);
  return new Date(targetVnMs - VN_OFFSET_MS);
}

export interface SubscriptionWindowResult {
  startsAt: Date;
  expiresAt: Date;
  isRenewal: boolean;
}

/**
 * Computes subscription start & expiry timestamps:
 * - Active subscription (existingExpiresAt > now): extends from existingExpiresAt.
 * - New or expired subscription: starts from approval timestamp (now).
 */
export function computeSubscriptionWindow(
  existingStartsAt: Date | null,
  existingExpiresAt: Date | null,
  durationMonths: number,
  now: Date = new Date(),
): SubscriptionWindowResult {
  if (existingExpiresAt && existingExpiresAt.getTime() > now.getTime()) {
    return {
      startsAt: existingStartsAt ?? now,
      expiresAt: addMonthsInVnTimezone(existingExpiresAt, durationMonths),
      isRenewal: true,
    };
  }

  return {
    startsAt: now,
    expiresAt: addMonthsInVnTimezone(now, durationMonths),
    isRenewal: Boolean(existingExpiresAt),
  };
}
