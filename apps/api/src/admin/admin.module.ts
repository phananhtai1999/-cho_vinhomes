import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  PaymentOrderType,
  PaymentStatus,
  Prisma,
  ProductAvailability,
  StallStatus,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Request } from 'express';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { loadAppConfig } from '../config/env.config';
import { MediaService } from '../media/media.module';
import { NotificationsModule, NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';
import { computeSubscriptionWindow } from '../subscriptions/subscription-math';

export class AdminReasonDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class AdminOptionalReasonDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AdminUserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}

export class AdminVerificationQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: VerificationStatus })
  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;
}

export class AdminPaymentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @ApiPropertyOptional({ enum: PaymentOrderType })
  @IsOptional()
  @IsEnum(PaymentOrderType)
  orderType?: PaymentOrderType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  transferCode?: string;
}

export class AdminStallQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: StallStatus })
  @IsOptional()
  @IsEnum(StallStatus)
  status?: StallStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class AdminProductQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ProductAvailability })
  @IsOptional()
  @IsEnum(ProductAvailability)
  availability?: ProductAvailability;
}

export class AdminModerateProductDto {
  @ApiProperty({ enum: [ProductAvailability.AVAILABLE, ProductAvailability.HIDDEN] })
  @IsEnum(ProductAvailability)
  availability!: ProductAvailability;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AdminCreatePackageDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(60)
  durationMonths!: number;

  @ApiProperty()
  @IsInt()
  @Min(1000)
  @Max(1_000_000_000)
  priceVnd!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  discountPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class AdminUpdatePackageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  durationMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(1_000_000_000)
  priceVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  discountPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class AdminCreateMarketingPackageDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays!: number;

  @ApiProperty()
  @IsInt()
  @Min(1000)
  @Max(1_000_000_000)
  priceVnd!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class AdminUpdateMarketingPackageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(1_000_000_000)
  priceVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class AdminUpdateSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  maxActiveStalls?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  maxProductsPerStall?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  bankBin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  accountNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  accountName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  zaloUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  facebookUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  hotline?: string;
}

@Injectable()
export class AdminService {
  private readonly config = loadAppConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  private readNumericSetting(val: unknown, fallback: number): number {
    if (
      typeof val === 'object' &&
      val !== null &&
      typeof (val as { value?: unknown }).value === 'number'
    ) {
      return (val as { value: number }).value;
    }
    return fallback;
  }

  private async assertStallCapacityForActivation(
    tx: Prisma.TransactionClient,
    currentStallStatus: StallStatus,
  ) {
    const alreadyOccupyingSlot =
      currentStallStatus === StallStatus.ACTIVE ||
      currentStallStatus === StallStatus.EXPIRING ||
      currentStallStatus === StallStatus.PENDING_APPROVAL;
    if (alreadyOccupyingSlot) {
      return;
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(737601)`;
    const setting = await tx.systemSetting.findUnique({ where: { key: 'max_active_stalls' } });
    const maxStalls = this.readNumericSetting(setting?.valueJson, this.config.maxActiveStalls);

    const occupiedCount = await tx.stall.count({
      where: {
        status: {
          in: [StallStatus.PENDING_APPROVAL, StallStatus.ACTIVE, StallStatus.EXPIRING],
        },
      },
    });
    if (occupiedCount >= maxStalls) {
      throw new ConflictException({
        errorCode: 'MARKETPLACE_CAPACITY_REACHED',
        message: `Chợ đã đạt giới hạn tối đa ${maxStalls} sạp hoạt động.`,
      });
    }
  }

  async getOverview() {
    const now = new Date();
    const [
      totalUsers,
      totalVendors,
      activeStalls,
      expiringStalls,
      expiredStalls,
      boostedStalls,
      pendingVerifications,
      pendingPayments,
      rentalRevAgg,
      marketingRevAgg,
      maxStallsSetting,
      maxProductsSetting,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: UserRole.VENDOR } }),
      this.prisma.stall.count({ where: { status: StallStatus.ACTIVE } }),
      this.prisma.stall.count({ where: { status: StallStatus.EXPIRING } }),
      this.prisma.stall.count({ where: { status: StallStatus.EXPIRED } }),
      this.prisma.stall.count({
        where: { status: { in: [StallStatus.ACTIVE, StallStatus.EXPIRING] }, featuredUntil: { gt: now } },
      }),
      this.prisma.residentVerification.count({ where: { status: VerificationStatus.PENDING } }),
      this.prisma.paymentOrder.count({
        where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.SUBMITTED] } },
      }),
      this.prisma.paymentOrder.aggregate({
        where: { status: PaymentStatus.CONFIRMED, orderType: PaymentOrderType.STALL_RENTAL },
        _sum: { expectedAmountVnd: true },
        _count: true,
      }),
      this.prisma.paymentOrder.aggregate({
        where: { status: PaymentStatus.CONFIRMED, orderType: PaymentOrderType.MARKETING_BOOST },
        _sum: { expectedAmountVnd: true },
        _count: true,
      }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_active_stalls' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_products_per_stall' } }),
    ]);

    const rentalRevenueVnd = rentalRevAgg._sum.expectedAmountVnd ?? 0;
    const marketingRevenueVnd = marketingRevAgg._sum.expectedAmountVnd ?? 0;

    return {
      totalUsers,
      totalVendors,
      activeStalls,
      expiringStalls,
      expiredStalls,
      boostedStalls,
      pendingVerifications,
      pendingPayments,
      confirmedPaymentsCount: rentalRevAgg._count + marketingRevAgg._count,
      rentalRevenueVnd,
      marketingRevenueVnd,
      totalRevenueVnd: rentalRevenueVnd + marketingRevenueVnd,
      maxActiveStalls: this.readNumericSetting(maxStallsSetting?.valueJson, this.config.maxActiveStalls),
      maxProductsPerStall: this.readNumericSetting(
        maxProductsSetting?.valueJson,
        this.config.maxProductsPerStall,
      ),
    };
  }

  async listUsers(query: AdminUserQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const q = query.q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(query.role ? { role: query.role } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          building: true,
          apartmentCode: true,
          role: true,
          isResidentVerified: true,
          isActive: true,
          createdAt: true,
          stall: { select: { id: true, name: true, status: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async toggleUserActive(
    actor: AuthenticatedUser,
    userId: string,
    reason?: string,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    if (actor.id === userId) {
      throw new ConflictException({
        errorCode: 'CANNOT_DISABLE_SELF',
        message: 'Không thể tự khóa tài khoản đang đăng nhập.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: userId } });
      if (!target) {
        throw new NotFoundException({ errorCode: 'USER_NOT_FOUND', message: 'Không tìm thấy người dùng.' });
      }
      if (target.role === UserRole.SUPER_ADMIN) {
        throw new ConflictException({
          errorCode: 'CANNOT_DISABLE_SUPER_ADMIN',
          message: 'Không thể vô hiệu hóa tài khoản SUPER_ADMIN.',
        });
      }

      const nextActive = !target.isActive;
      const updated = await tx.user.update({
        where: { id: userId },
        data: { isActive: nextActive },
        select: {
          id: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      if (!nextActive) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: nextActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
          entityType: 'User',
          entityId: userId,
          beforeJson: { isActive: target.isActive },
          afterJson: { isActive: nextActive, reason: reason?.trim() },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      return updated;
    });
  }

  async listVerifications(query: AdminVerificationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.ResidentVerificationWhereInput = query.status ? { status: query.status } : {};
    const [items, total] = await Promise.all([
      this.prisma.residentVerification.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip,
        take: query.limit,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          community: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.residentVerification.count({ where }),
    ]);

    const withSignedDocs = await Promise.all(
      items.map(async (v) => ({
        ...v,
        documentViewUrl: await this.mediaService.getPrivateReadUrl(v.documentKey),
      })),
    );

    return { data: withSignedDocs, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async approveVerification(actor: AuthenticatedUser, id: string, reqMeta?: { ip?: string; ua?: string }) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string; user_id: string; status: VerificationStatus }[]>`
        SELECT id, user_id, status FROM resident_verifications WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({
          errorCode: 'VERIFICATION_NOT_FOUND',
          message: 'Không tìm thấy yêu cầu xác minh.',
        });
      }
      if (locked[0].status !== VerificationStatus.PENDING) {
        throw new ConflictException({
          errorCode: 'VERIFICATION_ALREADY_REVIEWED',
          message: 'Yêu cầu xác minh này đã được xử lý trước đó.',
        });
      }

      const updatedVerification = await tx.residentVerification.update({
        where: { id },
        data: {
          status: VerificationStatus.APPROVED,
          reviewedBy: actor.id,
          reviewedAt: new Date(),
        },
      });

      const updatedUser = await tx.user.update({
        where: { id: locked[0].user_id },
        data: { isResidentVerified: true },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'VERIFICATION_APPROVED',
          entityType: 'ResidentVerification',
          entityId: id,
          afterJson: { userId: updatedUser.id, isResidentVerified: true },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: locked[0].user_id,
          type: 'VERIFICATION_APPROVED',
          title: 'Xác minh cư dân thành công',
          body: 'Hồ sơ cư dân của bạn đã được xác nhận.',
          metadataJson: { verificationId: id },
        },
        tx,
      );

      return updatedVerification;
    });
  }

  async rejectVerification(
    actor: AuthenticatedUser,
    id: string,
    reason: string,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string; user_id: string; status: VerificationStatus }[]>`
        SELECT id, user_id, status FROM resident_verifications WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({
          errorCode: 'VERIFICATION_NOT_FOUND',
          message: 'Không tìm thấy yêu cầu xác minh.',
        });
      }
      if (locked[0].status !== VerificationStatus.PENDING) {
        throw new ConflictException({
          errorCode: 'VERIFICATION_ALREADY_REVIEWED',
          message: 'Yêu cầu xác minh này đã được xử lý trước đó.',
        });
      }

      const updated = await tx.residentVerification.update({
        where: { id },
        data: {
          status: VerificationStatus.REJECTED,
          rejectionReason: reason.trim(),
          reviewedBy: actor.id,
          reviewedAt: new Date(),
        },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'VERIFICATION_REJECTED',
          entityType: 'ResidentVerification',
          entityId: id,
          afterJson: { reason: reason.trim() },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: locked[0].user_id,
          type: 'VERIFICATION_REJECTED',
          title: 'Yêu cầu xác minh cư dân bị từ chối',
          body: `Lý do: ${reason.trim()}. Bạn có thể cập nhật và gửi lại thông tin xác minh.`,
          metadataJson: { verificationId: id },
        },
        tx,
      );

      return updated;
    });
  }

  async listStalls(query: AdminStallQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const q = query.q?.trim();
    const where: Prisma.StallWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { owner: { fullName: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total, maxProductsSetting] = await Promise.all([
      this.prisma.stall.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          owner: { select: { id: true, fullName: true, phone: true, email: true } },
          community: { select: { id: true, code: true, name: true } },
          _count: { select: { products: { where: { deletedAt: null } } } },
        },
      }),
      this.prisma.stall.count({ where }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_products_per_stall' } }),
    ]);

    const maxProducts = this.readNumericSetting(
      maxProductsSetting?.valueJson,
      this.config.maxProductsPerStall,
    );

    return {
      data: items.map((s) => ({
        ...s,
        avatarUrl: this.mediaService.getPublicUrl(s.avatarKey),
        coverUrl: this.mediaService.getPublicUrl(s.coverKey),
        maxProducts,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async listProductsForModeration(query: AdminProductQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const q = query.q?.trim();
    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...(query.availability ? { availability: query.availability } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { stall: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          stall: { select: { id: true, name: true, ownerId: true, status: true } },
          category: { select: { id: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map((p) => ({
        ...p,
        imageUrl: p.images[0] ? this.mediaService.getPublicUrl(p.images[0].imageKey) : null,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async moderateProduct(
    actor: AuthenticatedUser,
    productId: string,
    dto: AdminModerateProductDto,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    if (
      dto.availability !== ProductAvailability.HIDDEN &&
      dto.availability !== ProductAvailability.AVAILABLE
    ) {
      throw new BadRequestException({
        errorCode: 'INVALID_MODERATION_STATUS',
        message: 'Chỉ hỗ trợ ẩn (HIDDEN) hoặc mở lại (AVAILABLE) sản phẩm.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        include: { stall: { select: { name: true, ownerId: true } } },
      });
      if (!product) {
        throw new NotFoundException({ errorCode: 'PRODUCT_NOT_FOUND', message: 'Không tìm thấy sản phẩm.' });
      }

      const updated = await tx.product.update({
        where: { id: productId },
        data: { availability: dto.availability },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: dto.availability === ProductAvailability.HIDDEN ? 'PRODUCT_HIDDEN_BY_ADMIN' : 'PRODUCT_RESTORED_BY_ADMIN',
          entityType: 'Product',
          entityId: productId,
          beforeJson: { availability: product.availability },
          afterJson: { availability: dto.availability, reason: dto.reason?.trim() },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: product.stall.ownerId,
          type: 'PRODUCT_MODERATED',
          title:
            dto.availability === ProductAvailability.HIDDEN
              ? 'Sản phẩm đã bị ẩn bởi quản trị viên'
              : 'Sản phẩm đã được mở lại',
          body:
            dto.availability === ProductAvailability.HIDDEN
              ? `Sản phẩm "${product.name}" đã bị ẩn. ${dto.reason ? `Lý do: ${dto.reason.trim()}` : ''}`
              : `Sản phẩm "${product.name}" đã được khôi phục trạng thái hiển thị.`,
          metadataJson: { productId },
        },
        tx,
      );

      return updated;
    });
  }

  async suspendStall(
    actor: AuthenticatedUser,
    stallId: string,
    reason: string,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const stall = await tx.stall.findUnique({ where: { id: stallId } });
      if (!stall) {
        throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Không tìm thấy sạp.' });
      }

      const updated = await tx.stall.update({
        where: { id: stallId },
        data: { status: StallStatus.SUSPENDED, suspendedReason: reason.trim() },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'STALL_SUSPENDED',
          entityType: 'Stall',
          entityId: stallId,
          beforeJson: { status: stall.status },
          afterJson: { status: StallStatus.SUSPENDED, reason: reason.trim() },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: stall.ownerId,
          type: 'STALL_SUSPENDED',
          title: 'Sạp hàng đã bị tạm khóa',
          body: `Sạp "${stall.name}" đã bị tạm khóa. Lý do: ${reason.trim()}`,
          metadataJson: { stallId },
        },
        tx,
      );

      return updated;
    });
  }

  async reactivateStall(actor: AuthenticatedUser, stallId: string, reqMeta?: { ip?: string; ua?: string }) {
    return this.prisma.$transaction(async (tx) => {
      const stall = await tx.stall.findUnique({ where: { id: stallId } });
      if (!stall) {
        throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Không tìm thấy sạp.' });
      }
      if (stall.status !== StallStatus.SUSPENDED) {
        throw new ConflictException({
          errorCode: 'STALL_NOT_SUSPENDED',
          message: 'Sạp hàng không ở trạng thái bị tạm khóa.',
        });
      }

      const now = new Date();
      let targetStatus: StallStatus = StallStatus.PENDING_PAYMENT;
      if (stall.subscriptionExpiresAt) {
        targetStatus = stall.subscriptionExpiresAt > now ? StallStatus.ACTIVE : StallStatus.EXPIRED;
      }

      if (targetStatus === StallStatus.ACTIVE) {
        await this.assertStallCapacityForActivation(tx, stall.status);
      }

      const updated = await tx.stall.update({
        where: { id: stallId },
        data: { status: targetStatus, suspendedReason: null },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'STALL_REACTIVATED',
          entityType: 'Stall',
          entityId: stallId,
          beforeJson: { status: stall.status },
          afterJson: { status: targetStatus },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: stall.ownerId,
          type: 'STALL_REACTIVATED',
          title: 'Sạp hàng đã được mở khóa',
          body: `Sạp "${stall.name}" đã được quản trị viên mở khóa (trạng thái: ${targetStatus}).`,
          metadataJson: { stallId, status: targetStatus },
        },
        tx,
      );

      return updated;
    });
  }

  async listPayments(query: AdminPaymentQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.PaymentOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.orderType ? { orderType: query.orderType } : {}),
      ...(query.transferCode
        ? { transferCode: { contains: query.transferCode.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.paymentOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          vendor: { select: { id: true, fullName: true, phone: true, email: true } },
          stall: { select: { id: true, name: true, status: true, subscriptionExpiresAt: true, featuredUntil: true } },
          package: { select: { id: true, code: true, name: true, durationMonths: true, priceVnd: true } },
          marketingPackage: { select: { id: true, code: true, name: true, durationDays: true, priceVnd: true } },
        },
      }),
      this.prisma.paymentOrder.count({ where }),
    ]);

    const withReceipts = await Promise.all(
      items.map(async (p) => ({
        ...p,
        receiptViewUrl: p.receiptImageKey
          ? await this.mediaService.getPrivateReadUrl(p.receiptImageKey)
          : null,
      })),
    );

    return { data: withReceipts, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async confirmPayment(actor: AuthenticatedUser, paymentId: string, reqMeta?: { ip?: string; ua?: string }) {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const lockedOrders = await tx.$queryRaw<
        {
          id: string;
          order_type: PaymentOrderType;
          vendor_id: string;
          stall_id: string;
          package_id: string | null;
          marketing_package_id: string | null;
          expected_amount_vnd: number;
          duration_months_snapshot: number | null;
          duration_days_snapshot: number | null;
          status: PaymentStatus;
          transfer_code: string;
        }[]
      >`
        SELECT id, order_type, vendor_id, stall_id, package_id, marketing_package_id,
               expected_amount_vnd, duration_months_snapshot, duration_days_snapshot, status, transfer_code
        FROM payment_orders
        WHERE id = ${paymentId}::uuid
        FOR UPDATE
      `;

      if (lockedOrders.length === 0) {
        throw new NotFoundException({
          errorCode: 'PAYMENT_ORDER_NOT_FOUND',
          message: 'Không tìm thấy đơn thanh toán.',
        });
      }

      const order = lockedOrders[0];
      if (order.status !== PaymentStatus.PENDING && order.status !== PaymentStatus.SUBMITTED) {
        throw new ConflictException({
          errorCode: 'PAYMENT_ALREADY_FINALIZED',
          message: `Không thể xác nhận đơn thanh toán đang ở trạng thái ${order.status}.`,
        });
      }

      const lockedStalls = await tx.$queryRaw<
        {
          id: string;
          name: string;
          status: StallStatus;
          subscription_starts_at: Date | null;
          subscription_expires_at: Date | null;
          featured_until: Date | null;
        }[]
      >`
        SELECT id, name, status, subscription_starts_at, subscription_expires_at, featured_until
        FROM stalls
        WHERE id = ${order.stall_id}::uuid
        FOR UPDATE
      `;
      const stall = lockedStalls[0];
      if (!stall) {
        throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Không tìm thấy sạp hàng.' });
      }
      if (stall.status === StallStatus.SUSPENDED) {
        throw new ConflictException({
          errorCode: 'STALL_SUSPENDED',
          message: 'Không thể kích hoạt thanh toán cho sạp đang bị tạm khóa.',
        });
      }

      if (order.order_type === PaymentOrderType.STALL_RENTAL) {
        await this.assertStallCapacityForActivation(tx, stall.status);
      }

      const confirmedOrder = await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: PaymentStatus.CONFIRMED,
          confirmedBy: actor.id,
          confirmedAt: now,
        },
      });

      // Cancel other stale PENDING orders of same type on this stall
      await tx.paymentOrder.updateMany({
        where: {
          stallId: stall.id,
          orderType: order.order_type,
          status: PaymentStatus.PENDING,
          id: { not: order.id },
        },
        data: { status: PaymentStatus.CANCELLED },
      });

      if (order.order_type === PaymentOrderType.MARKETING_BOOST) {
        if (!order.marketing_package_id) {
          throw new BadRequestException('Missing marketing package');
        }
        const mPkg = await tx.marketingPackage.findUnique({ where: { id: order.marketing_package_id } });
        if (!mPkg) {
          throw new NotFoundException({ errorCode: 'MARKETING_PACKAGE_NOT_FOUND', message: 'Gói Đẩy Top không tồn tại.' });
        }

        const durationDays = order.duration_days_snapshot ?? mPkg.durationDays;
        const baseTime =
          stall.featured_until && stall.featured_until.getTime() > now.getTime()
            ? stall.featured_until
            : now;
        const boostExpiresAt = new Date(baseTime.getTime() + durationDays * 24 * 60 * 60 * 1000);

        const boost = await tx.stallBoost.create({
          data: {
            stallId: stall.id,
            paymentOrderId: order.id,
            marketingPackageId: mPkg.id,
            startsAt: baseTime,
            expiresAt: boostExpiresAt,
          },
        });

        const updatedStall = await tx.stall.update({
          where: { id: stall.id },
          data: { featuredUntil: boostExpiresAt },
        });

        await this.auditLogs.record(
          {
            actorId: actor.id,
            actorRole: actor.role,
            action: 'MARKETING_BOOST_CONFIRMED',
            entityType: 'PaymentOrder',
            entityId: order.id,
            afterJson: {
              transferCode: order.transfer_code,
              amountVnd: order.expected_amount_vnd,
              durationDays,
              featuredUntil: boostExpiresAt.toISOString(),
            },
            ipAddress: reqMeta?.ip,
            userAgent: reqMeta?.ua,
          },
          tx,
        );

        await this.notifications.create(
          {
            userId: order.vendor_id,
            type: 'MARKETING_BOOST_ACTIVE',
            title: 'Gói Đẩy Top đã được kích hoạt',
            body: `Sạp "${stall.name}" đã được gắn nhãn Nổi bật đầu trang chủ (${mPkg.name}).`,
            metadataJson: { paymentOrderId: order.id, stallId: stall.id, featuredUntil: boostExpiresAt.toISOString() },
          },
          tx,
        );

        return { paymentOrder: confirmedOrder, boost, stall: updatedStall };
      }

      // STALL_RENTAL
      if (!order.package_id) {
        throw new BadRequestException('Missing rental package');
      }
      const pkg = await tx.rentalPackage.findUnique({ where: { id: order.package_id } });
      if (!pkg) {
        throw new NotFoundException({ errorCode: 'PACKAGE_NOT_FOUND', message: 'Gói thuê không tồn tại.' });
      }

      const durationMonths = order.duration_months_snapshot ?? pkg.durationMonths;
      const window = computeSubscriptionWindow(
        stall.subscription_starts_at,
        stall.subscription_expires_at,
        durationMonths,
        now,
      );

      const subscription = await tx.stallSubscription.create({
        data: {
          stallId: stall.id,
          paymentOrderId: order.id,
          packageId: pkg.id,
          startsAt: window.startsAt,
          expiresAt: window.expiresAt,
          isRenewal: window.isRenewal,
        },
      });

      const updatedStall = await tx.stall.update({
        where: { id: stall.id },
        data: {
          status: StallStatus.ACTIVE,
          subscriptionStartsAt: window.startsAt,
          subscriptionExpiresAt: window.expiresAt,
        },
      });

      // Ensure user holds VENDOR role upon confirmed rental
      await tx.user.update({
        where: { id: order.vendor_id },
        data: { role: UserRole.VENDOR },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'PAYMENT_CONFIRMED',
          entityType: 'PaymentOrder',
          entityId: order.id,
          beforeJson: { paymentStatus: order.status, stallStatus: stall.status },
          afterJson: {
            paymentStatus: PaymentStatus.CONFIRMED,
            stallStatus: StallStatus.ACTIVE,
            transferCode: order.transfer_code,
            amountVnd: order.expected_amount_vnd,
            durationMonths,
            startsAt: window.startsAt.toISOString(),
            expiresAt: window.expiresAt.toISOString(),
            isRenewal: window.isRenewal,
          },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: order.vendor_id,
          type: window.isRenewal ? 'SUBSCRIPTION_RENEWED' : 'PAYMENT_CONFIRMED',
          title: window.isRenewal ? 'Gia hạn sạp thành công' : 'Thanh toán đã được xác nhận',
          body: `Sạp "${stall.name}" đã được ${window.isRenewal ? 'gia hạn' : 'kích hoạt'} với gói ${pkg.name}.`,
          metadataJson: {
            paymentOrderId: order.id,
            stallId: stall.id,
            expiresAt: window.expiresAt.toISOString(),
          },
        },
        tx,
      );

      return { paymentOrder: confirmedOrder, subscription, stall: updatedStall };
    });
  }

  async rejectPayment(
    actor: AuthenticatedUser,
    paymentId: string,
    reason: string,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const lockedOrders = await tx.$queryRaw<
        { id: string; order_type: PaymentOrderType; vendor_id: string; stall_id: string; status: PaymentStatus; transfer_code: string }[]
      >`
        SELECT id, order_type, vendor_id, stall_id, status, transfer_code
        FROM payment_orders
        WHERE id = ${paymentId}::uuid
        FOR UPDATE
      `;
      if (lockedOrders.length === 0) {
        throw new NotFoundException({ errorCode: 'PAYMENT_ORDER_NOT_FOUND', message: 'Không tìm thấy đơn thanh toán.' });
      }
      const order = lockedOrders[0];
      if (order.status !== PaymentStatus.PENDING && order.status !== PaymentStatus.SUBMITTED) {
        throw new ConflictException({
          errorCode: 'PAYMENT_ALREADY_FINALIZED',
          message: 'Đơn thanh toán này đã được xử lý trước đó.',
        });
      }

      const rejected = await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: PaymentStatus.REJECTED,
          rejectionReason: reason.trim(),
          confirmedBy: actor.id,
          confirmedAt: new Date(),
        },
      });

      if (order.order_type === PaymentOrderType.STALL_RENTAL) {
        const stall = await tx.stall.findUnique({ where: { id: order.stall_id } });
        if (stall && stall.status === StallStatus.PENDING_APPROVAL) {
          await tx.stall.update({
            where: { id: stall.id },
            data: { status: StallStatus.PENDING_PAYMENT },
          });
        }
      }

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'PAYMENT_REJECTED',
          entityType: 'PaymentOrder',
          entityId: order.id,
          beforeJson: { status: order.status },
          afterJson: { status: PaymentStatus.REJECTED, reason: reason.trim() },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      await this.notifications.create(
        {
          userId: order.vendor_id,
          type: 'PAYMENT_REJECTED',
          title: 'Đơn thanh toán bị từ chối',
          body: `Mã CK ${order.transfer_code} bị từ chối. Lý do: ${reason.trim()}`,
          metadataJson: { paymentOrderId: order.id },
        },
        tx,
      );

      return rejected;
    });
  }

  async listAllPackages() {
    return this.prisma.rentalPackage.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async createPackage(actor: AuthenticatedUser, dto: AdminCreatePackageDto, reqMeta?: { ip?: string; ua?: string }) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.rentalPackage.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException({ errorCode: 'PACKAGE_CODE_EXISTS', message: 'Mã gói thuê đã tồn tại.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.rentalPackage.create({
        data: {
          code,
          name: dto.name.trim(),
          durationMonths: dto.durationMonths,
          priceVnd: dto.priceVnd,
          discountPercent: dto.discountPercent ?? 0,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'PACKAGE_CREATED',
          entityType: 'RentalPackage',
          entityId: created.id,
          afterJson: created,
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );
      return created;
    });
  }

  async updatePackage(
    actor: AuthenticatedUser,
    id: string,
    dto: AdminUpdatePackageDto,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.rentalPackage.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException({ errorCode: 'PACKAGE_NOT_FOUND', message: 'Không tìm thấy gói thuê.' });
      }
      const updated = await tx.rentalPackage.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          durationMonths: dto.durationMonths,
          priceVnd: dto.priceVnd,
          discountPercent: dto.discountPercent,
          isActive: dto.isActive,
          sortOrder: dto.sortOrder,
        },
      });
      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'PACKAGE_UPDATED',
          entityType: 'RentalPackage',
          entityId: id,
          beforeJson: existing,
          afterJson: updated,
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );
      return updated;
    });
  }

  async listAllMarketingPackages() {
    return this.prisma.marketingPackage.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async createMarketingPackage(
    actor: AuthenticatedUser,
    dto: AdminCreateMarketingPackageDto,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.marketingPackage.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException({ errorCode: 'PACKAGE_CODE_EXISTS', message: 'Mã gói Đẩy Top đã tồn tại.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.marketingPackage.create({
        data: {
          code,
          name: dto.name.trim(),
          durationDays: dto.durationDays,
          priceVnd: dto.priceVnd,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'MARKETING_PACKAGE_CREATED',
          entityType: 'MarketingPackage',
          entityId: created.id,
          afterJson: created,
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );
      return created;
    });
  }

  async updateMarketingPackage(
    actor: AuthenticatedUser,
    id: string,
    dto: AdminUpdateMarketingPackageDto,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.marketingPackage.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException({ errorCode: 'MARKETING_PACKAGE_NOT_FOUND', message: 'Không tìm thấy gói Đẩy Top.' });
      }
      const updated = await tx.marketingPackage.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          durationDays: dto.durationDays,
          priceVnd: dto.priceVnd,
          isActive: dto.isActive,
          sortOrder: dto.sortOrder,
        },
      });
      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'MARKETING_PACKAGE_UPDATED',
          entityType: 'MarketingPackage',
          entityId: id,
          beforeJson: existing,
          afterJson: updated,
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );
      return updated;
    });
  }

  async getSystemSettings() {
    const [bankSetting, supportSetting, maxStallsSetting, maxProductsSetting] = await Promise.all([
      this.prisma.systemSetting.findUnique({ where: { key: 'bank_config' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'support_config' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_active_stalls' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_products_per_stall' } }),
    ]);

    return {
      maxActiveStalls: this.readNumericSetting(maxStallsSetting?.valueJson, this.config.maxActiveStalls),
      maxProductsPerStall: this.readNumericSetting(
        maxProductsSetting?.valueJson,
        this.config.maxProductsPerStall,
      ),
      bankConfig: bankSetting?.valueJson ?? {},
      supportConfig: supportSetting?.valueJson ?? {},
    };
  }

  async updateSystemSettings(
    actor: AuthenticatedUser,
    dto: AdminUpdateSettingsDto,
    reqMeta?: { ip?: string; ua?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.getSystemSettings();
      const prevBank = (current.bankConfig ?? {}) as Record<string, unknown>;
      const prevSupport = (current.supportConfig ?? {}) as Record<string, unknown>;

      const nextMaxActiveStalls = dto.maxActiveStalls ?? current.maxActiveStalls;
      const nextMaxProductsPerStall = dto.maxProductsPerStall ?? current.maxProductsPerStall;

      const nextBank = {
        bankBin: dto.bankBin?.trim() || prevBank.bankBin || this.config.bankBin,
        bankName: dto.bankName?.trim() || prevBank.bankName || this.config.bankName,
        accountNumber: dto.accountNumber?.trim() || prevBank.accountNumber || this.config.bankAccountNumber,
        accountName: dto.accountName?.trim() || prevBank.accountName || this.config.bankAccountName,
      };

      const nextSupport = {
        zaloUrl: dto.zaloUrl !== undefined ? dto.zaloUrl.trim() : (prevSupport.zaloUrl ?? ''),
        facebookUrl: dto.facebookUrl !== undefined ? dto.facebookUrl.trim() : (prevSupport.facebookUrl ?? ''),
        hotline: dto.hotline !== undefined ? dto.hotline.trim() : (prevSupport.hotline ?? ''),
      };

      await tx.systemSetting.upsert({
        where: { key: 'max_active_stalls' },
        update: { valueJson: { value: nextMaxActiveStalls }, updatedBy: actor.id },
        create: { key: 'max_active_stalls', valueJson: { value: nextMaxActiveStalls }, updatedBy: actor.id },
      });

      await tx.systemSetting.upsert({
        where: { key: 'max_products_per_stall' },
        update: { valueJson: { value: nextMaxProductsPerStall }, updatedBy: actor.id },
        create: { key: 'max_products_per_stall', valueJson: { value: nextMaxProductsPerStall }, updatedBy: actor.id },
      });

      await tx.systemSetting.upsert({
        where: { key: 'bank_config' },
        update: { valueJson: nextBank, updatedBy: actor.id },
        create: { key: 'bank_config', valueJson: nextBank, updatedBy: actor.id },
      });

      await tx.systemSetting.upsert({
        where: { key: 'support_config' },
        update: { valueJson: nextSupport, updatedBy: actor.id },
        create: { key: 'support_config', valueJson: nextSupport, updatedBy: actor.id },
      });

      await this.auditLogs.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'SYSTEM_SETTINGS_UPDATED',
          entityType: 'SystemSetting',
          entityId: actor.id,
          beforeJson: current,
          afterJson: {
            maxActiveStalls: nextMaxActiveStalls,
            maxProductsPerStall: nextMaxProductsPerStall,
            bankConfig: nextBank,
            supportConfig: nextSupport,
          },
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.ua,
        },
        tx,
      );

      return {
        maxActiveStalls: nextMaxActiveStalls,
        maxProductsPerStall: nextMaxProductsPerStall,
        bankConfig: nextBank,
        supportConfig: nextSupport,
      };
    });
  }

  async getRevenueReport(from?: string, to?: string) {
    const dateFilter: Prisma.DateTimeFilter = {};
    if (from) {
      const d = new Date(from);
      if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid from date');
      dateFilter.gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid to date');
      dateFilter.lte = d;
    }

    const where: Prisma.PaymentOrderWhereInput = {
      status: PaymentStatus.CONFIRMED,
      ...(from || to ? { confirmedAt: dateFilter } : {}),
    };

    const [rentalTotals, marketingTotals, groupedRental, groupedMarketing, rentalPkgs, mktPkgs] =
      await Promise.all([
        this.prisma.paymentOrder.aggregate({
          where: { ...where, orderType: PaymentOrderType.STALL_RENTAL },
          _sum: { expectedAmountVnd: true },
          _count: true,
        }),
        this.prisma.paymentOrder.aggregate({
          where: { ...where, orderType: PaymentOrderType.MARKETING_BOOST },
          _sum: { expectedAmountVnd: true },
          _count: true,
        }),
        this.prisma.paymentOrder.groupBy({
          by: ['packageId'],
          where: { ...where, orderType: PaymentOrderType.STALL_RENTAL, packageId: { not: null } },
          _sum: { expectedAmountVnd: true },
          _count: true,
        }),
        this.prisma.paymentOrder.groupBy({
          by: ['marketingPackageId'],
          where: {
            ...where,
            orderType: PaymentOrderType.MARKETING_BOOST,
            marketingPackageId: { not: null },
          },
          _sum: { expectedAmountVnd: true },
          _count: true,
        }),
        this.prisma.rentalPackage.findMany(),
        this.prisma.marketingPackage.findMany(),
      ]);

    const pkgMap = new Map(rentalPkgs.map((p) => [p.id, p]));
    const mktMap = new Map(mktPkgs.map((p) => [p.id, p]));
    const rentalRevenueVnd = rentalTotals._sum.expectedAmountVnd ?? 0;
    const marketingRevenueVnd = marketingTotals._sum.expectedAmountVnd ?? 0;

    return {
      totalRevenueVnd: rentalRevenueVnd + marketingRevenueVnd,
      rentalRevenueVnd,
      marketingRevenueVnd,
      confirmedCount: rentalTotals._count + marketingTotals._count,
      byPackage: [
        ...groupedRental.map((g) => ({
          packageId: g.packageId!,
          orderType: PaymentOrderType.STALL_RENTAL,
          packageCode: pkgMap.get(g.packageId!)?.code ?? 'UNKNOWN',
          packageName: pkgMap.get(g.packageId!)?.name ?? 'Unknown',
          count: g._count,
          revenueVnd: g._sum.expectedAmountVnd ?? 0,
        })),
        ...groupedMarketing.map((g) => ({
          packageId: g.marketingPackageId!,
          orderType: PaymentOrderType.MARKETING_BOOST,
          packageCode: mktMap.get(g.marketingPackageId!)?.code ?? 'UNKNOWN',
          packageName: mktMap.get(g.marketingPackageId!)?.name ?? 'Unknown',
          count: g._count,
          revenueVnd: g._sum.expectedAmountVnd ?? 0,
        })),
      ],
    };
  }

  async listAuditLogs(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }
}

@ApiTags('Admin Dashboard')
@ApiBearerAuth()
@Roles(UserRole.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  private reqMeta(req: Request) {
    return { ip: req.ip, ua: req.headers['user-agent'] };
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Get('overview')
  overview() {
    return this.adminService.getOverview();
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Get('users')
  listUsers(@Query() query: AdminUserQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Post('users/:id/toggle-active')
  toggleUserActive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminOptionalReasonDto,
    @Req() req: Request,
  ) {
    return this.adminService.toggleUserActive(actor, id, dto.reason, this.reqMeta(req));
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Get('verifications')
  listVerifications(@Query() query: AdminVerificationQueryDto) {
    return this.adminService.listVerifications(query);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Post('verifications/:id/approve')
  approveVerification(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.adminService.approveVerification(actor, id, this.reqMeta(req));
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Post('verifications/:id/reject')
  rejectVerification(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ) {
    return this.adminService.rejectVerification(actor, id, dto.reason, this.reqMeta(req));
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Get('stalls')
  listStalls(@Query() query: AdminStallQueryDto) {
    return this.adminService.listStalls(query);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Get('products')
  listProducts(@Query() query: AdminProductQueryDto) {
    return this.adminService.listProductsForModeration(query);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Patch('products/:id/moderate')
  moderateProduct(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminModerateProductDto,
    @Req() req: Request,
  ) {
    return this.adminService.moderateProduct(actor, id, dto, this.reqMeta(req));
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Post('stalls/:id/suspend')
  suspendStall(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ) {
    return this.adminService.suspendStall(actor, id, dto.reason, this.reqMeta(req));
  }

  @Post('stalls/:id/reactivate')
  reactivateStall(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.adminService.reactivateStall(actor, id, this.reqMeta(req));
  }

  @Get('payments')
  listPayments(@Query() query: AdminPaymentQueryDto) {
    return this.adminService.listPayments(query);
  }

  @Post('payments/:id/confirm')
  confirmPayment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.adminService.confirmPayment(actor, id, this.reqMeta(req));
  }

  @Post('payments/:id/reject')
  rejectPayment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminReasonDto,
    @Req() req: Request,
  ) {
    return this.adminService.rejectPayment(actor, id, dto.reason, this.reqMeta(req));
  }

  @Get('packages')
  listPackages() {
    return this.adminService.listAllPackages();
  }

  @Post('packages')
  createPackage(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: AdminCreatePackageDto,
    @Req() req: Request,
  ) {
    return this.adminService.createPackage(actor, dto, this.reqMeta(req));
  }

  @Patch('packages/:id')
  updatePackage(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdatePackageDto,
    @Req() req: Request,
  ) {
    return this.adminService.updatePackage(actor, id, dto, this.reqMeta(req));
  }

  @Get('marketing-packages')
  listMarketingPackages() {
    return this.adminService.listAllMarketingPackages();
  }

  @Post('marketing-packages')
  createMarketingPackage(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: AdminCreateMarketingPackageDto,
    @Req() req: Request,
  ) {
    return this.adminService.createMarketingPackage(actor, dto, this.reqMeta(req));
  }

  @Patch('marketing-packages/:id')
  updateMarketingPackage(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateMarketingPackageDto,
    @Req() req: Request,
  ) {
    return this.adminService.updateMarketingPackage(actor, id, dto, this.reqMeta(req));
  }

  @Get('settings')
  getSettings() {
    return this.adminService.getSystemSettings();
  }

  @Put('settings')
  updateSettings(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: AdminUpdateSettingsDto,
    @Req() req: Request,
  ) {
    return this.adminService.updateSystemSettings(actor, dto, this.reqMeta(req));
  }

  @Get('reports/revenue')
  revenue(@Query('from') from?: string, @Query('to') to?: string) {
    return this.adminService.getRevenueReport(from, to);
  }

  @Get('audit-logs')
  auditLogs(@Query() query: PaginationQueryDto) {
    return this.adminService.listAuditLogs(query);
  }
}

@Module({
  imports: [NotificationsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
