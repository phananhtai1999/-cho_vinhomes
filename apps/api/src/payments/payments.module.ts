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
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PaymentOrderType, PaymentStatus, Prisma, StallStatus, UserRole } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { randomBytes } from 'node:crypto';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { loadAppConfig } from '../config/env.config';
import { MediaService } from '../media/media.module';
import { PrismaService } from '../prisma/prisma.service';

export class CreatePaymentOrderDto {
  @ApiPropertyOptional({ enum: PaymentOrderType, default: PaymentOrderType.STALL_RENTAL })
  @IsOptional()
  @IsEnum(PaymentOrderType)
  orderType?: PaymentOrderType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  packageId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  marketingPackageId?: string;
}

export class SubmitPaymentReceiptDto {
  @ApiPropertyOptional({ example: 'private/receipts/user-id/receipt.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  receiptImageKey?: string;

  @ApiPropertyOptional({ example: 'Đã chuyển khoản qua Vietcombank lúc 14:20' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  transferNote?: string;
}

interface BankConfig {
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

@Injectable()
export class PaymentsService {
  private readonly config = loadAppConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  async listActivePackages() {
    return this.prisma.rentalPackage.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async listActiveMarketingPackages() {
    return this.prisma.marketingPackage.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  private async getBankConfig(): Promise<BankConfig> {
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: 'bank_config' } });
    const val = (setting?.valueJson ?? {}) as Partial<BankConfig>;
    return {
      bankBin: val.bankBin || this.config.bankBin,
      bankName: val.bankName || this.config.bankName,
      accountNumber: val.accountNumber || this.config.bankAccountNumber,
      accountName: val.accountName || this.config.bankAccountName,
    };
  }

  async createOrder(userId: string, dto: CreatePaymentOrderDto) {
    const stall = await this.prisma.stall.findUnique({ where: { ownerId: userId } });
    if (!stall) {
      throw new NotFoundException({
        errorCode: 'STALL_NOT_FOUND',
        message: 'Vui lòng tạo thông tin sạp trước khi đăng ký gói.',
      });
    }
    if (stall.status === StallStatus.SUSPENDED) {
      throw new ConflictException({
        errorCode: 'STALL_SUSPENDED',
        message: 'Sạp đang bị tạm khóa. Vui lòng liên hệ quản trị viên.',
      });
    }

    const orderType = dto.orderType ?? PaymentOrderType.STALL_RENTAL;
    const bank = await this.getBankConfig();
    const expiresAt = new Date(Date.now() + this.config.paymentOrderExpiryHours * 3600 * 1000);

    // Block creating another order while a SUBMITTED receipt is awaiting admin review
    const submittedOrder = await this.prisma.paymentOrder.findFirst({
      where: {
        stallId: stall.id,
        orderType,
        status: PaymentStatus.SUBMITTED,
      },
    });
    if (submittedOrder) {
      throw new ConflictException({
        errorCode: 'PAYMENT_ALREADY_SUBMITTED',
        message: 'Bạn đang có đơn thanh toán đã báo chuyển khoản chờ Admin xác nhận.',
      });
    }

    if (orderType === PaymentOrderType.MARKETING_BOOST) {
      if (!dto.marketingPackageId) {
        throw new BadRequestException({
          errorCode: 'MARKETING_PACKAGE_REQUIRED',
          message: 'Vui lòng chọn gói Marketing Đẩy Top.',
        });
      }
      if (stall.status !== StallStatus.ACTIVE && stall.status !== StallStatus.EXPIRING) {
        throw new ConflictException({
          errorCode: 'STALL_NOT_ACTIVE',
          message: 'Sạp cần đang hoạt động (ACTIVE) trước khi mua gói Đẩy Top.',
        });
      }
      const mPkg = await this.prisma.marketingPackage.findFirst({
        where: { id: dto.marketingPackageId, isActive: true },
      });
      if (!mPkg) {
        throw new NotFoundException({
          errorCode: 'MARKETING_PACKAGE_NOT_FOUND',
          message: 'Gói Đẩy Top không tồn tại hoặc đã ngừng áp dụng.',
        });
      }

      const order = await this.createOrderWithUniqueCode(async (transferCode) => {
        return this.prisma.$transaction(async (tx) => {
          await tx.paymentOrder.updateMany({
            where: { stallId: stall.id, orderType: PaymentOrderType.MARKETING_BOOST, status: PaymentStatus.PENDING },
            data: { status: PaymentStatus.CANCELLED },
          });
          return tx.paymentOrder.create({
            data: {
              orderType: PaymentOrderType.MARKETING_BOOST,
              vendorId: userId,
              stallId: stall.id,
              marketingPackageId: mPkg.id,
              expectedAmountVnd: mPkg.priceVnd,
              durationDaysSnapshot: mPkg.durationDays,
              transferCode,
              status: PaymentStatus.PENDING,
              expiresAt,
            },
            include: {
              marketingPackage: true,
              stall: { select: { id: true, name: true, status: true } },
            },
          });
        });
      }, 'DAYTOP');
      return this.attachTransferInstructions(order, bank);
    }

    // STALL_RENTAL
    if (!dto.packageId) {
      throw new BadRequestException({
        errorCode: 'PACKAGE_REQUIRED',
        message: 'Vui lòng chọn gói thuê sạp.',
      });
    }
    const pkg = await this.prisma.rentalPackage.findFirst({
      where: { id: dto.packageId, isActive: true },
    });
    if (!pkg) {
      throw new NotFoundException({
        errorCode: 'PACKAGE_NOT_FOUND',
        message: 'Gói thuê sạp không tồn tại hoặc đã ngừng áp dụng.',
      });
    }

    const order = await this.createOrderWithUniqueCode(async (transferCode) => {
      return this.prisma.$transaction(async (tx) => {
        await tx.paymentOrder.updateMany({
          where: { stallId: stall.id, orderType: PaymentOrderType.STALL_RENTAL, status: PaymentStatus.PENDING },
          data: { status: PaymentStatus.CANCELLED },
        });
        const created = await tx.paymentOrder.create({
          data: {
            orderType: PaymentOrderType.STALL_RENTAL,
            vendorId: userId,
            stallId: stall.id,
            packageId: pkg.id,
            expectedAmountVnd: pkg.priceVnd,
            durationMonthsSnapshot: pkg.durationMonths,
            transferCode,
            status: PaymentStatus.PENDING,
            expiresAt,
          },
          include: {
            package: true,
            stall: { select: { id: true, name: true, status: true } },
          },
        });

        if (stall.status === StallStatus.DRAFT) {
          await tx.stall.update({
            where: { id: stall.id },
            data: { status: StallStatus.PENDING_PAYMENT },
          });
        }

        return created;
      });
    }, 'THUESAP');

    return this.attachTransferInstructions(order, bank);
  }

  private async createOrderWithUniqueCode<T>(
    fn: (transferCode: string) => Promise<T>,
    prefix: string,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const rand = randomBytes(3).toString('hex').toUpperCase();
      try {
        return await fn(`${prefix}${rand}`);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          attempt < 2
        ) {
          continue;
        }
        throw err;
      }
    }
    throw new ConflictException({ errorCode: 'TRANSFER_CODE_COLLISION', message: 'Vui lòng thử lại.' });
  }

  async submitReceipt(userId: string, orderId: string, dto: SubmitPaymentReceiptDto) {
    const order = await this.prisma.paymentOrder.findFirst({
      where: { id: orderId, vendorId: userId },
      include: { stall: true, package: true, marketingPackage: true },
    });
    if (!order) {
      throw new NotFoundException({
        errorCode: 'PAYMENT_ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn thanh toán.',
      });
    }

    if (order.status !== PaymentStatus.PENDING && order.status !== PaymentStatus.SUBMITTED) {
      throw new ConflictException({
        errorCode: 'PAYMENT_NOT_SUBMITTABLE',
        message: 'Đơn thanh toán này không còn ở trạng thái chờ chuyển khoản.',
      });
    }

    if (order.expiresAt <= new Date()) {
      await this.prisma.paymentOrder.update({
        where: { id: order.id },
        data: { status: PaymentStatus.CANCELLED },
      });
      throw new ConflictException({
        errorCode: 'PAYMENT_ORDER_EXPIRED',
        message: 'Đơn thanh toán đã quá hạn. Vui lòng tạo đơn thanh toán mới.',
      });
    }

    const nextReceiptKey = dto.receiptImageKey?.trim() || order.receiptImageKey;
    const nextNote = dto.transferNote?.trim() || order.transferNote;

    if (!nextReceiptKey && !nextNote) {
      throw new BadRequestException({
        errorCode: 'RECEIPT_OR_NOTE_REQUIRED',
        message: 'Vui lòng tải ảnh biên lai hoặc nhập ghi chú chuyển khoản.',
      });
    }

    if (dto.receiptImageKey) {
      if (!this.mediaService.validateScopedObjectKey(dto.receiptImageKey, `private/receipts/${userId}`)) {
        throw new BadRequestException({
          errorCode: 'INVALID_RECEIPT_KEY',
          message: 'Ảnh biên lai không hợp lệ.',
        });
      }
      await this.mediaService.assertObjectExistsIfRequired(dto.receiptImageKey);
    }

    // CRITICAL SECURITY RULE: Receipt upload NEVER activates a stall or marketing boost.
    const updated = await this.prisma.$transaction(async (tx) => {
      const savedOrder = await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: PaymentStatus.SUBMITTED,
          receiptImageKey: nextReceiptKey ?? null,
          transferNote: nextNote ?? null,
          submittedAt: new Date(),
        },
        include: {
          package: true,
          marketingPackage: true,
          stall: { select: { id: true, name: true, status: true } },
        },
      });

      if (
        order.orderType === PaymentOrderType.STALL_RENTAL &&
        (order.stall.status === StallStatus.DRAFT ||
          order.stall.status === StallStatus.PENDING_PAYMENT)
      ) {
        await tx.stall.update({
          where: { id: order.stallId },
          data: { status: StallStatus.PENDING_APPROVAL },
        });
      }

      return savedOrder;
    });

    const bank = await this.getBankConfig();
    return this.attachTransferInstructions(updated, bank);
  }

  async listVendorOrders(userId: string, query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const where = { vendorId: userId };
    const [items, total, bank] = await Promise.all([
      this.prisma.paymentOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          package: { select: { id: true, code: true, name: true, durationMonths: true, priceVnd: true } },
          marketingPackage: { select: { id: true, code: true, name: true, durationDays: true, priceVnd: true } },
          stall: { select: { id: true, name: true, status: true } },
        },
      }),
      this.prisma.paymentOrder.count({ where }),
      this.getBankConfig(),
    ]);

    return {
      data: items.map((o) => this.attachTransferInstructions(o, bank)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getVendorOrder(userId: string, orderId: string) {
    const order = await this.prisma.paymentOrder.findFirst({
      where: { id: orderId, vendorId: userId },
      include: {
        package: true,
        marketingPackage: true,
        stall: { select: { id: true, name: true, status: true } },
      },
    });
    if (!order) {
      throw new NotFoundException({
        errorCode: 'PAYMENT_ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn thanh toán.',
      });
    }
    const [receiptViewUrl, bank] = await Promise.all([
      order.receiptImageKey
        ? this.mediaService.getPrivateReadUrl(order.receiptImageKey)
        : Promise.resolve(null),
      this.getBankConfig(),
    ]);

    return {
      ...this.attachTransferInstructions(order, bank),
      receiptViewUrl,
    };
  }

  private attachTransferInstructions<
    T extends { expectedAmountVnd: number; transferCode: string },
  >(order: T, bank: BankConfig) {
    const qrUrl = `https://img.vietqr.io/image/${bank.bankBin}-${bank.accountNumber}-compact2.png?amount=${order.expectedAmountVnd}&addInfo=${encodeURIComponent(order.transferCode)}&accountName=${encodeURIComponent(bank.accountName)}`;
    return {
      ...order,
      bankTransfer: {
        bankBin: bank.bankBin,
        bankName: bank.bankName,
        accountNumber: bank.accountNumber,
        accountName: bank.accountName,
        amountVnd: order.expectedAmountVnd,
        transferCode: order.transferCode,
        qrImageUrl: qrUrl,
      },
    };
  }
}

@ApiTags('Rental & Marketing Packages')
@ApiBearerAuth()
@Controller()
export class PackagesController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('packages')
  @ApiOperation({ summary: 'List active DB-driven stall rental packages' })
  listRental() {
    return this.paymentsService.listActivePackages();
  }

  @Get('marketing-packages')
  @ApiOperation({ summary: 'List active DB-driven Marketing Push-to-Top packages' })
  listMarketing() {
    return this.paymentsService.listActiveMarketingPackages();
  }
}

@ApiTags('Vendor Payments')
@ApiBearerAuth()
@Roles(UserRole.VENDOR)
@Controller('vendor/payments')
export class VendorPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post()
  @ApiOperation({ summary: 'Create VietQR payment order (rental or marketing boost)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePaymentOrderDto) {
    return this.paymentsService.createOrder(user.id, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit payment notification or receipt screenshot (never activates stall)' })
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitPaymentReceiptDto,
  ) {
    return this.paymentsService.submitReceipt(user.id, id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List authenticated vendor payment history' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.paymentsService.listVendorOrders(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get authenticated vendor payment order details' })
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.getVendorOrder(user.id, id);
  }
}

@Module({
  controllers: [PackagesController, VendorPaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
