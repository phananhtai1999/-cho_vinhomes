import { Controller, Get, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Prisma, ProductAvailability, StallStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Public } from '../common/decorators/public.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { loadAppConfig } from '../config/env.config';
import { MediaService } from '../media/media.module';
import { PrismaService } from '../prisma/prisma.service';

export class PublicStallsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  communityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  featuredOnly?: boolean;
}

export class PublicProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  communityId?: string;

  @ApiPropertyOptional({ enum: [ProductAvailability.AVAILABLE, ProductAvailability.SOLD_OUT] })
  @IsOptional()
  @IsEnum(ProductAvailability)
  availability?: ProductAvailability;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  minPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  maxPrice?: number;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

@Injectable()
export class MarketplaceService {
  private readonly config = loadAppConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  private activeStallWhere(now: Date = new Date()): Prisma.StallWhereInput {
    return {
      status: { in: [StallStatus.ACTIVE, StallStatus.EXPIRING] },
      subscriptionExpiresAt: { gt: now },
    };
  }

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

  async getPublicConfig() {
    const now = new Date();
    const [
      communities,
      categories,
      activeStallCount,
      packages,
      marketingPackages,
      supportSetting,
      maxStallsSetting,
      maxProductsSetting,
    ] = await Promise.all([
      this.prisma.community.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      this.prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.stall.count({ where: this.activeStallWhere(now) }),
      this.prisma.rentalPackage.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.marketingPackage.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'support_config' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_active_stalls' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'max_products_per_stall' } }),
    ]);

    const support = (supportSetting?.valueJson ?? {
      zaloUrl: 'https://zalo.me/0900000001',
      facebookUrl: 'https://facebook.com/chovinhomes.community',
      hotline: '0900000001',
    }) as { zaloUrl: string; facebookUrl: string; hotline: string };

    return {
      brandName: this.config.brandName,
      tagline: this.config.tagline,
      currency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
      maxActiveStalls: this.readNumericSetting(maxStallsSetting?.valueJson, this.config.maxActiveStalls),
      maxProductsPerStall: this.readNumericSetting(
        maxProductsSetting?.valueJson,
        this.config.maxProductsPerStall,
      ),
      activeStallCount,
      communities,
      categories,
      packages,
      marketingPackages,
      supportConfig: support,
    };
  }

  async listPublicStalls(query: PublicStallsQueryDto) {
    const now = new Date();
    const trimmedQ = query.q?.trim();
    const baseWhere: Prisma.StallWhereInput = {
      ...this.activeStallWhere(now),
      ...(query.communityId ? { communityId: query.communityId } : {}),
      ...(query.categoryId
        ? { categories: { some: { categoryId: query.categoryId } } }
        : {}),
      ...(trimmedQ
        ? {
            OR: [
              { name: { contains: trimmedQ, mode: 'insensitive' } },
              { description: { contains: trimmedQ, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const include = {
      community: { select: { id: true, code: true, name: true } },
      owner: { select: { id: true, fullName: true } },
      categories: { include: { category: { select: { id: true, slug: true, name: true } } } },
      _count: {
        select: {
          products: {
            where: {
              deletedAt: null,
              availability: { not: ProductAvailability.HIDDEN },
            },
          },
        },
      },
    };

    const boostedWhere: Prisma.StallWhereInput = { ...baseWhere, featuredUntil: { gt: now } };
    const regularWhere: Prisma.StallWhereInput = {
      ...baseWhere,
      OR: [{ featuredUntil: null }, { featuredUntil: { lte: now } }],
    };

    const [boostedTotal, regularTotal] = await Promise.all([
      this.prisma.stall.count({ where: boostedWhere }),
      query.featuredOnly ? Promise.resolve(0) : this.prisma.stall.count({ where: regularWhere }),
    ]);

    const total = boostedTotal + regularTotal;
    const skip = (query.page - 1) * query.limit;

    let boostedSlice: Awaited<ReturnType<typeof this.prisma.stall.findMany<{ include: typeof include }>>> = [];
    if (skip < boostedTotal) {
      // Bound boosted pool fetched into memory and rotate fairly across requests
      const boostedRows = await this.prisma.stall.findMany({
        where: boostedWhere,
        take: Math.min(boostedTotal, 200),
        include,
      });
      shuffleInPlace(boostedRows);
      boostedSlice = boostedRows.slice(skip, skip + query.limit);
    }

    const remainingNeeded = query.limit - boostedSlice.length;
    let regularSlice: typeof boostedSlice = [];
    if (!query.featuredOnly && remainingNeeded > 0 && regularTotal > 0) {
      const regularSkip = Math.max(0, skip - boostedTotal);
      regularSlice = await this.prisma.stall.findMany({
        where: regularWhere,
        orderBy: { createdAt: 'desc' },
        skip: regularSkip,
        take: remainingNeeded,
        include,
      });
    }

    const paged = [...boostedSlice, ...regularSlice];

    return {
      data: paged.map((s) => this.formatPublicStall(s, now)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublicStall(id: string) {
    const now = new Date();
    const stall = await this.prisma.stall.findFirst({
      where: { id, ...this.activeStallWhere(now) },
      include: {
        community: { select: { id: true, code: true, name: true } },
        owner: { select: { id: true, fullName: true } },
        categories: { include: { category: { select: { id: true, slug: true, name: true } } } },
        _count: {
          select: {
            products: {
              where: { deletedAt: null, availability: { not: ProductAvailability.HIDDEN } },
            },
          },
        },
      },
    });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Không tìm thấy sạp hàng.' });
    }
    return this.formatPublicStall(stall, now);
  }

  async listStallProducts(stallId: string, query: PublicProductsQueryDto) {
    const stall = await this.prisma.stall.findFirst({
      where: { id: stallId, ...this.activeStallWhere() },
      select: { id: true },
    });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Không tìm thấy sạp hàng.' });
    }

    const allowedAvailability =
      query.availability === ProductAvailability.AVAILABLE ||
      query.availability === ProductAvailability.SOLD_OUT
        ? query.availability
        : { in: [ProductAvailability.AVAILABLE, ProductAvailability.SOLD_OUT] };

    const where: Prisma.ProductWhereInput = {
      stallId,
      deletedAt: null,
      availability: allowedAvailability,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q.trim(), mode: 'insensitive' } },
              { description: { contains: query.q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          category: { select: { id: true, slug: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' } },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map((p) => this.formatPublicProduct(p)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async searchPublicProducts(query: PublicProductsQueryDto) {
    const now = new Date();
    const allowedAvailability =
      query.availability === ProductAvailability.AVAILABLE ||
      query.availability === ProductAvailability.SOLD_OUT
        ? query.availability
        : { in: [ProductAvailability.AVAILABLE, ProductAvailability.SOLD_OUT] };

    const priceFilter: Prisma.IntFilter = {};
    if (query.minPrice !== undefined) priceFilter.gte = query.minPrice;
    if (query.maxPrice !== undefined) priceFilter.lte = query.maxPrice;

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      availability: allowedAvailability,
      stall: {
        ...this.activeStallWhere(now),
        ...(query.communityId ? { communityId: query.communityId } : {}),
      },
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined ? { priceVnd: priceFilter } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q.trim(), mode: 'insensitive' } },
              { description: { contains: query.q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          category: { select: { id: true, slug: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' } },
          stall: {
            select: {
              id: true,
              name: true,
              publicPhone: true,
              publicContactNote: true,
              featuredUntil: true,
              community: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map((p) => ({
        ...this.formatPublicProduct(p),
        stall: {
          ...p.stall,
          isFeatured: Boolean(p.stall.featuredUntil && p.stall.featuredUntil > now),
        },
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublicProduct(id: string) {
    const now = new Date();
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        deletedAt: null,
        availability: { not: ProductAvailability.HIDDEN },
        stall: this.activeStallWhere(now),
      },
      include: {
        category: { select: { id: true, slug: true, name: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        stall: {
          select: {
            id: true,
            name: true,
            publicPhone: true,
            publicContactNote: true,
            community: { select: { id: true, code: true, name: true } },
            owner: { select: { fullName: true } },
          },
        },
      },
    });
    if (!product) {
      throw new NotFoundException({ errorCode: 'PRODUCT_NOT_FOUND', message: 'Không tìm thấy sản phẩm.' });
    }
    return {
      ...this.formatPublicProduct(product),
      stall: product.stall,
    };
  }

  private formatPublicStall(
    s: {
      id: string;
      name: string;
      slug: string;
      description: string;
      openingHours: string | null;
      avatarKey: string | null;
      coverKey: string | null;
      publicPhone: string | null;
      publicContactNote: string | null;
      featuredUntil: Date | null;
      community: { id: string; code: string; name: string };
      owner: { id: string; fullName: string };
      categories: { category: { id: string; slug: string; name: string } }[];
      _count: { products: number };
      createdAt: Date;
    },
    now: Date,
  ) {
    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      openingHours: s.openingHours,
      isFeatured: Boolean(s.featuredUntil && s.featuredUntil > now),
      featuredUntil: s.featuredUntil,
      avatarUrl: this.mediaService.getPublicUrl(s.avatarKey),
      coverUrl: this.mediaService.getPublicUrl(s.coverKey),
      publicPhone: s.publicPhone,
      publicContactNote: s.publicContactNote,
      community: s.community,
      ownerId: s.owner.id,
      ownerName: s.owner.fullName,
      categories: s.categories.map((c) => c.category),
      productCount: s._count.products,
      createdAt: s.createdAt,
    };
  }

  private formatPublicProduct(p: {
    id: string;
    stallId: string;
    categoryId: string;
    name: string;
    description: string;
    priceVnd: number;
    stockQuantity: number | null;
    availability: ProductAvailability;
    createdAt: Date;
    updatedAt: Date;
    category: { id: string; slug: string; name: string };
    images: { id: string; imageKey: string; sortOrder: number }[];
  }) {
    return {
      id: p.id,
      stallId: p.stallId,
      name: p.name,
      description: p.description,
      priceVnd: p.priceVnd,
      stockQuantity: p.stockQuantity,
      availability: p.availability,
      category: p.category,
      images: p.images.map((img) => ({
        id: img.id,
        url: this.mediaService.getPublicUrl(img.imageKey),
        sortOrder: img.sortOrder,
      })),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }
}

@ApiTags('Public Marketplace')
@Public()
@Controller('marketplace')
export class MarketplaceController {
  constructor(private readonly marketplaceService: MarketplaceService) {}

  @Get('config')
  @ApiOperation({ summary: 'Get public marketplace config, packages, marketing boosts, and support links' })
  getConfig() {
    return this.marketplaceService.getPublicConfig();
  }

  @Get('stalls')
  @ApiOperation({ summary: 'Browse public ACTIVE stalls (boosted stalls rotate fairly at top)' })
  listStalls(@Query() query: PublicStallsQueryDto) {
    return this.marketplaceService.listPublicStalls(query);
  }

  @Get('stalls/:id')
  @ApiOperation({ summary: 'Get public ACTIVE stall detail' })
  getStall(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplaceService.getPublicStall(id);
  }

  @Get('stalls/:id/products')
  @ApiOperation({ summary: 'List public products of an ACTIVE stall' })
  listStallProducts(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PublicProductsQueryDto,
  ) {
    return this.marketplaceService.listStallProducts(id, query);
  }

  @Get('products')
  @ApiOperation({ summary: 'Search and filter products across ACTIVE stalls' })
  searchProducts(@Query() query: PublicProductsQueryDto) {
    return this.marketplaceService.searchPublicProducts(query);
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Get public product detail' })
  getProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplaceService.getPublicProduct(id);
  }
}

@Module({
  controllers: [MarketplaceController],
  providers: [MarketplaceService],
  exports: [MarketplaceService],
})
export class MarketplaceModule {}
