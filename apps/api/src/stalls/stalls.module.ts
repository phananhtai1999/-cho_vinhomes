import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { StallStatus, UserRole } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { randomBytes } from 'node:crypto';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { loadAppConfig } from '../config/env.config';
import { MediaService } from '../media/media.module';
import { PrismaService } from '../prisma/prisma.service';

export class CreateStallDto {
  @ApiProperty({ example: 'Sạp Đồ Nhà Minh Anh' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Chuyên đồ ăn nhà làm và trái cây sạch mỗi ngày.' })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description!: string;

  @ApiPropertyOptional({ example: '07:00 - 21:00 hằng ngày' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  openingHours?: string;

  @ApiProperty()
  @IsUUID()
  communityId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({ example: '0901234567' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  publicPhone?: string;

  @ApiPropertyOptional({ example: 'Nhắn Zalo 0901234567 hoặc gọi trực tiếp 8h-20h' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  publicContactNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  avatarKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  coverKey?: string;
}

export class UpdateStallDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  openingHours?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  communityId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  categoryIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  publicPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  publicContactNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  avatarKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  coverKey?: string;
}

function slugifyVietnamese(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'sap'}-${randomBytes(3).toString('hex')}`;
}

@Injectable()
export class StallsService {
  private readonly config = loadAppConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  private async getMaxProductsLimit(): Promise<number> {
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: 'max_products_per_stall' } });
    const val = (setting?.valueJson as { value?: unknown } | null)?.value;
    return typeof val === 'number' && val > 0 ? val : this.config.maxProductsPerStall;
  }

  async createVendorStall(user: AuthenticatedUser, dto: CreateStallDto) {
    await this.validateAndVerifyStallImages(user.id, dto.avatarKey, dto.coverKey);

    const community = await this.prisma.community.findFirst({
      where: { id: dto.communityId, isActive: true },
    });
    if (!community) {
      throw new BadRequestException({
        errorCode: 'INVALID_COMMUNITY',
        message: 'Khu dân cư không hợp lệ.',
      });
    }

    const categoryIds = Array.from(new Set(dto.categoryIds ?? []));
    if (categoryIds.length > 0) {
      const count = await this.prisma.category.count({
        where: { id: { in: categoryIds }, isActive: true },
      });
      if (count !== categoryIds.length) {
        throw new BadRequestException({
          errorCode: 'INVALID_CATEGORIES',
          message: 'Danh mục sản phẩm không hợp lệ.',
        });
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      // Enforce 1 stall per vendor
      const existing = await tx.stall.findUnique({ where: { ownerId: user.id } });
      if (existing) {
        throw new ConflictException({
          errorCode: 'STALL_ALREADY_EXISTS',
          message: 'Mỗi người bán chỉ được sở hữu tối đa 1 sạp hàng.',
        });
      }

      // Enforce configurable initial 100-stall capacity via serialized advisory lock
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(737601)`;
      const setting = await tx.systemSetting.findUnique({ where: { key: 'max_active_stalls' } });
      const maxStalls =
        typeof setting?.valueJson === 'object' &&
        setting.valueJson !== null &&
        typeof (setting.valueJson as { value?: unknown }).value === 'number'
          ? (setting.valueJson as { value: number }).value
          : this.config.maxActiveStalls;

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
          message: `Chợ đã đạt giới hạn tối đa ${maxStalls} sạp hàng.`,
        });
      }

      // Direct seller onboarding: promote CUSTOMER to VENDOR on stall creation
      if (user.role === UserRole.CUSTOMER) {
        await tx.user.update({
          where: { id: user.id },
          data: { role: UserRole.VENDOR },
        });
      }

      return tx.stall.create({
        data: {
          ownerId: user.id,
          communityId: dto.communityId,
          name: dto.name.trim(),
          slug: slugifyVietnamese(dto.name),
          description: dto.description.trim(),
          openingHours: dto.openingHours?.trim() || '07:00 - 21:00',
          avatarKey: dto.avatarKey || null,
          coverKey: dto.coverKey || null,
          publicPhone: dto.publicPhone?.trim() || null,
          publicContactNote: dto.publicContactNote?.trim() || null,
          status: StallStatus.PENDING_PAYMENT,
          categories: categoryIds.length
            ? { create: categoryIds.map((categoryId) => ({ categoryId })) }
            : undefined,
        },
        include: {
          community: true,
          categories: { include: { category: true } },
        },
      });
    });

    const maxProducts = await this.getMaxProductsLimit();
    return this.formatVendorStall(created, 0, maxProducts);
  }

  async getOwnStall(userId: string) {
    const stall = await this.prisma.stall.findUnique({
      where: { ownerId: userId },
      include: {
        community: true,
        categories: { include: { category: true } },
      },
    });
    if (!stall) {
      throw new NotFoundException({
        errorCode: 'STALL_NOT_FOUND',
        message: 'Bạn chưa tạo sạp hàng nào.',
      });
    }

    const [productCount, maxProducts] = await Promise.all([
      this.prisma.product.count({
        where: { stallId: stall.id, deletedAt: null },
      }),
      this.getMaxProductsLimit(),
    ]);

    return this.formatVendorStall(stall, productCount, maxProducts);
  }

  async updateOwnStall(userId: string, dto: UpdateStallDto) {
    const existing = await this.prisma.stall.findUnique({ where: { ownerId: userId } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'STALL_NOT_FOUND',
        message: 'Bạn chưa tạo sạp hàng nào.',
      });
    }

    await this.validateAndVerifyStallImages(userId, dto.avatarKey, dto.coverKey);

    if (dto.communityId) {
      const community = await this.prisma.community.findFirst({
        where: { id: dto.communityId, isActive: true },
      });
      if (!community) {
        throw new BadRequestException({ errorCode: 'INVALID_COMMUNITY', message: 'Khu dân cư không hợp lệ.' });
      }
    }

    const categoryIds = dto.categoryIds ? Array.from(new Set(dto.categoryIds)) : undefined;
    if (categoryIds && categoryIds.length > 0) {
      const count = await this.prisma.category.count({
        where: { id: { in: categoryIds }, isActive: true },
      });
      if (count !== categoryIds.length) {
        throw new BadRequestException({
          errorCode: 'INVALID_CATEGORIES',
          message: 'Danh mục sản phẩm không hợp lệ.',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (categoryIds) {
        await tx.stallCategory.deleteMany({ where: { stallId: existing.id } });
        if (categoryIds.length > 0) {
          await tx.stallCategory.createMany({
            data: categoryIds.map((categoryId) => ({ stallId: existing.id, categoryId })),
          });
        }
      }

      return tx.stall.update({
        where: { id: existing.id },
        data: {
          name: dto.name?.trim(),
          description: dto.description?.trim(),
          openingHours: dto.openingHours !== undefined ? dto.openingHours.trim() || null : undefined,
          communityId: dto.communityId,
          publicPhone: dto.publicPhone !== undefined ? dto.publicPhone.trim() || null : undefined,
          publicContactNote:
            dto.publicContactNote !== undefined ? dto.publicContactNote.trim() || null : undefined,
          avatarKey: dto.avatarKey !== undefined ? dto.avatarKey || null : undefined,
          coverKey: dto.coverKey !== undefined ? dto.coverKey || null : undefined,
        },
        include: {
          community: true,
          categories: { include: { category: true } },
        },
      });
    });

    const [productCount, maxProducts] = await Promise.all([
      this.prisma.product.count({
        where: { stallId: updated.id, deletedAt: null },
      }),
      this.getMaxProductsLimit(),
    ]);

    return this.formatVendorStall(updated, productCount, maxProducts);
  }

  private async validateAndVerifyStallImages(userId: string, avatarKey?: string, coverKey?: string) {
    if (avatarKey) {
      if (!this.mediaService.validateScopedObjectKey(avatarKey, `public/stalls/${userId}/avatar`)) {
        throw new BadRequestException({
          errorCode: 'INVALID_AVATAR_KEY',
          message: 'Ảnh đại diện sạp không hợp lệ.',
        });
      }
      await this.mediaService.assertObjectExistsIfRequired(avatarKey);
    }
    if (coverKey) {
      if (!this.mediaService.validateScopedObjectKey(coverKey, `public/stalls/${userId}/cover`)) {
        throw new BadRequestException({
          errorCode: 'INVALID_COVER_KEY',
          message: 'Ảnh bìa sạp không hợp lệ.',
        });
      }
      await this.mediaService.assertObjectExistsIfRequired(coverKey);
    }
  }

  private formatVendorStall(
    stall: {
      id: string;
      ownerId: string;
      communityId: string;
      name: string;
      slug: string;
      description: string;
      openingHours: string | null;
      avatarKey: string | null;
      coverKey: string | null;
      publicPhone: string | null;
      publicContactNote: string | null;
      status: StallStatus;
      subscriptionStartsAt: Date | null;
      subscriptionExpiresAt: Date | null;
      featuredUntil: Date | null;
      suspendedReason: string | null;
      createdAt: Date;
      updatedAt: Date;
      community: { id: string; code: string; name: string };
      categories: { category: { id: string; slug: string; name: string } }[];
    },
    productCount: number,
    maxProducts: number,
  ) {
    const isFeatured = Boolean(stall.featuredUntil && stall.featuredUntil.getTime() > Date.now());
    return {
      ...stall,
      isFeatured,
      avatarUrl: this.mediaService.getPublicUrl(stall.avatarKey),
      coverUrl: this.mediaService.getPublicUrl(stall.coverKey),
      categories: stall.categories.map((c) => c.category),
      productCount,
      maxProducts,
    };
  }
}

@ApiTags('Vendor Stall')
@ApiBearerAuth()
@Controller('vendor/stall')
export class StallsController {
  constructor(private readonly stallsService: StallsService) {}

  @Roles(UserRole.CUSTOMER, UserRole.VENDOR)
  @Post()
  @ApiOperation({ summary: 'Create vendor single stall directly (1/vendor & 100-stall cap)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStallDto) {
    return this.stallsService.createVendorStall(user, dto);
  }

  @Roles(UserRole.VENDOR)
  @Get()
  @ApiOperation({ summary: 'Get authenticated vendor own stall' })
  getOwn(@CurrentUser() user: AuthenticatedUser) {
    return this.stallsService.getOwnStall(user.id);
  }

  @Roles(UserRole.VENDOR)
  @Patch()
  @ApiOperation({ summary: 'Update authenticated vendor own stall' })
  updateOwn(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateStallDto) {
    return this.stallsService.updateOwnStall(user.id, dto);
  }
}

@Module({
  controllers: [StallsController],
  providers: [StallsService],
  exports: [StallsService],
})
export class StallsModule {}
