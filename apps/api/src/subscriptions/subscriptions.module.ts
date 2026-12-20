import { Injectable, Logger, Module } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PaymentStatus, Prisma, StallStatus } from '@prisma/client';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async handleScheduledLifecycle(): Promise<void> {
    await this.runLifecycleTick(new Date());
  }

  /**
   * Idempotent batch lifecycle processor:
   * 1) Transitions expired ACTIVE/EXPIRING stalls to EXPIRED while preserving all data.
   * 2) Clears expired marketing featuredUntil flags.
   * 3) Transitions stalls within 7 days of expiry to EXPIRING and dispatches deduplicated 7d, 3d & 1d reminders.
   * 4) Cancels overdue PENDING payment orders and purges stale refresh tokens.
   */
  async runLifecycleTick(now: Date = new Date()): Promise<{
    expiredCount: number;
    expiringCount: number;
    boostExpiredCount: number;
    cancelledOrdersCount: number;
  }> {
    let expiredCount = 0;
    let expiringCount = 0;
    let boostExpiredCount = 0;
    let cancelledOrdersCount = 0;

    const lockResult = await this.prisma.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_lock(737602) AS locked
    `;
    if (!lockResult[0]?.locked) {
      return { expiredCount: 0, expiringCount: 0, boostExpiredCount: 0, cancelledOrdersCount: 0 };
    }

    try {
      // 1. Batch expire overdue stalls (preserve all stall, product, image, and payment records)
      const overdueStalls = await this.prisma.stall.findMany({
        where: {
          status: { in: [StallStatus.ACTIVE, StallStatus.EXPIRING] },
          subscriptionExpiresAt: { lte: now },
        },
        select: { id: true, ownerId: true, name: true, subscriptionExpiresAt: true },
      });

      if (overdueStalls.length > 0) {
        await this.prisma.$transaction(async (tx) => {
          const updated = await tx.stall.updateMany({
            where: {
              id: { in: overdueStalls.map((s) => s.id) },
              status: { in: [StallStatus.ACTIVE, StallStatus.EXPIRING] },
              subscriptionExpiresAt: { lte: now },
            },
            data: { status: StallStatus.EXPIRED },
          });
          expiredCount = updated.count;

          const notifRows: Prisma.NotificationCreateManyInput[] = overdueStalls
            .filter((s) => s.subscriptionExpiresAt !== null)
            .map((s) => ({
              userId: s.ownerId,
              type: 'SUBSCRIPTION_EXPIRED',
              title: 'Sạp hàng đã hết hạn thuê',
              body: `Sạp "${s.name}" đã hết hạn và tạm ẩn khỏi chợ. Toàn bộ sản phẩm vẫn được giữ nguyên — hãy gia hạn để mở lại sạp.`,
              metadataJson: { stallId: s.id },
              dedupKey: `EXPIRED:${s.id}:${s.subscriptionExpiresAt!.toISOString()}`,
            }));

          if (notifRows.length > 0) {
            await tx.notification.createMany({ data: notifRows, skipDuplicates: true });
          }
        });
      }

      // 2. Clear expired Marketing Push-to-Top boosts
      const clearedBoosts = await this.prisma.stall.updateMany({
        where: {
          featuredUntil: { lte: now },
        },
        data: { featuredUntil: null },
      });
      boostExpiredCount = clearedBoosts.count;

      // 3. Warn stalls expiring within 7 days, 3 days, and 1 day using batch operations
      const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const threeDaysAhead = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      const oneDayAhead = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);

      const soonExpiring = await this.prisma.stall.findMany({
        where: {
          status: { in: [StallStatus.ACTIVE, StallStatus.EXPIRING] },
          subscriptionExpiresAt: { gt: now, lte: sevenDaysAhead },
        },
        select: { id: true, ownerId: true, name: true, status: true, subscriptionExpiresAt: true },
      });

      const activeToExpiringIds = soonExpiring
        .filter((s) => s.status === StallStatus.ACTIVE)
        .map((s) => s.id);
      if (activeToExpiringIds.length > 0) {
        const res = await this.prisma.stall.updateMany({
          where: { id: { in: activeToExpiringIds }, status: StallStatus.ACTIVE },
          data: { status: StallStatus.EXPIRING },
        });
        expiringCount = res.count;
      }

      const reminderRows: Prisma.NotificationCreateManyInput[] = [];
      for (const stall of soonExpiring) {
        if (!stall.subscriptionExpiresAt) continue;
        const expiryIso = stall.subscriptionExpiresAt.toISOString();

        reminderRows.push({
          userId: stall.ownerId,
          type: 'SUBSCRIPTION_EXPIRING_7D',
          title: 'Sạp hàng sắp hết hạn (còn dưới 7 ngày)',
          body: `Sạp "${stall.name}" sắp hết hạn thuê. Vui lòng gia hạn sớm để tránh bị tạm ẩn.`,
          metadataJson: { stallId: stall.id, expiresAt: expiryIso },
          dedupKey: `EXPIRY_7D:${stall.id}:${expiryIso}`,
        });

        if (stall.subscriptionExpiresAt <= threeDaysAhead) {
          reminderRows.push({
            userId: stall.ownerId,
            type: 'SUBSCRIPTION_EXPIRING_3D',
            title: 'Nhắc gia hạn: Còn dưới 3 ngày',
            body: `Sạp "${stall.name}" chỉ còn dưới 3 ngày hoạt động. Gia hạn ngay để giữ sạp luôn hiển thị.`,
            metadataJson: { stallId: stall.id, expiresAt: expiryIso },
            dedupKey: `EXPIRY_3D:${stall.id}:${expiryIso}`,
          });
        }

        if (stall.subscriptionExpiresAt <= oneDayAhead) {
          reminderRows.push({
            userId: stall.ownerId,
            type: 'SUBSCRIPTION_EXPIRING_1D',
            title: 'Khẩn: Sạp hàng chỉ còn dưới 1 ngày',
            body: `Sạp "${stall.name}" sẽ hết hạn trong vòng 24 giờ tới. Hãy thanh toán gia hạn ngay hôm nay.`,
            metadataJson: { stallId: stall.id, expiresAt: expiryIso },
            dedupKey: `EXPIRY_1D:${stall.id}:${expiryIso}`,
          });
        }
      }

      if (reminderRows.length > 0) {
        await this.prisma.notification.createMany({ data: reminderRows, skipDuplicates: true });
      }

      // 4. Auto-cancel overdue unpaid PENDING payment orders
      const cancelledOrders = await this.prisma.paymentOrder.updateMany({
        where: {
          status: PaymentStatus.PENDING,
          expiresAt: { lte: now },
        },
        data: { status: PaymentStatus.CANCELLED },
      });
      cancelledOrdersCount = cancelledOrders.count;

      // 5. Purge expired or long-revoked refresh tokens (>30 days old)
      const tokenCleanupCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      await this.prisma.refreshToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lte: now } },
            { revokedAt: { lte: tokenCleanupCutoff } },
          ],
        },
      });

      if (expiredCount > 0 || expiringCount > 0 || boostExpiredCount > 0 || cancelledOrdersCount > 0) {
        this.logger.log(
          `Lifecycle tick: expired=${expiredCount}, expiring=${expiringCount}, boostExpired=${boostExpiredCount}, cancelledOrders=${cancelledOrdersCount}`,
        );
      }
      return { expiredCount, expiringCount, boostExpiredCount, cancelledOrdersCount };
    } finally {
      await this.prisma.$queryRaw`SELECT pg_advisory_unlock(737602)`;
    }
  }
}

@Module({
  imports: [NotificationsModule],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
