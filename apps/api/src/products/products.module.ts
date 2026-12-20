import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ProductAvailability, StallStatus, UserRole } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { loadAppConfig } from '../config/env.config';
import { MediaService } from '../media/media.module';
import { PrismaService } from '../prisma/prisma.service';

export class CreateProductDto {
  @ApiProperty({ example: 'Xoài cát Hòa Lộc 1kg' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 'Xoài chín cây ngọt thanh, giao trong khu vực.' })
  @IsString()
  @MinLength(5)
  @MaxLength(3000)
  description!: string;

  @ApiProperty({ example: 85000, description: 'Integer VND price' })
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  priceVnd!: number;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stockQuantity?: number;

  @ApiPropertyOptional({ enum: ProductAvailability, default: ProductAvailability.AVAILABLE })
  @IsOptional()
  @IsEnum(ProductAvailability)
  availability?: ProductAvailability;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(512, { each: true })
  imageKeys?: string[];
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(3000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  priceVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stockQuantity?: number;

  @ApiPropertyOptional({ enum: ProductAvailability })
  @IsOptional()
  @IsEnum(ProductAvailability)
  availability?: ProductAvailability;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(512, { each: true })
  imageKeys?: string[];
}

export class UpdateAvailabilityDto {
  @ApiProperty({ enum: ProductAvailability })
  @IsEnum(ProductAvailability)
  availability!: ProductAvailability;
}

@Injectable()
export class ProductsService {
  private readonly config = loadAppConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  async listVendorProducts(userId: string, query: PaginationQueryDto) {
    const stall = await this.prisma.stall.findUnique({ where: { ownerId: userId } });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Bạn chưa tạo sạp hàng.' });
    }

    const skip = (query.page - 1) * query.limit;
    const where = { stallId: stall.id, deletedAt: null };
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
      data: items.map((p) => this.formatProduct(p)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async createProduct(userId: string, dto: CreateProductDto) {
    const uniqueImageKeys = dto.imageKeys ? Array.from(new Set(dto.imageKeys)) : undefined;
    await this.validateAndVerifyImageKeys(userId, uniqueImageKeys);

    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, isActive: true },
    });
    if (!category) {
      throw new BadRequestException({ errorCode: 'INVALID_CATEGORY', message: 'Danh mục không hợp lệ.' });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      // Lock the stall row inside transaction so concurrent requests cannot exceed 100 products
      const lockedStalls = await tx.$queryRaw<{ id: string; status: StallStatus }[]>`
        SELECT id, status FROM stalls WHERE owner_id = ${userId}::uuid FOR UPDATE
      `;
      if (lockedStalls.length === 0) {
        throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Bạn chưa tạo sạp hàng.' });
      }
      if (lockedStalls[0].status === StallStatus.SUSPENDED) {
        throw new ConflictException({
          errorCode: 'STALL_SUSPENDED',
          message: 'Sạp đang bị tạm khóa. Không thể thêm sản phẩm mới.',
        });
      }
      const stallId = lockedStalls[0].id;

      const setting = await tx.systemSetting.findUnique({ where: { key: 'max_products_per_stall' } });
      const maxProducts =
        typeof setting?.valueJson === 'object' &&
        setting.valueJson !== null &&
        typeof (setting.valueJson as { value?: unknown }).value === 'number'
          ? (setting.valueJson as { value: number }).value
          : this.config.maxProductsPerStall;

      const currentCount = await tx.product.count({
        where: { stallId, deletedAt: null },
      });

      if (currentCount >= maxProducts) {
        throw new ConflictException({
          errorCode: 'MAX_PRODUCTS_REACHED',
          message: `Sạp hàng đã đạt giới hạn tối đa ${maxProducts} sản phẩm.`,
        });
      }

      return tx.product.create({
        data: {
          stallId,
          vendorId: userId,
          categoryId: dto.categoryId,
          name: dto.name.trim(),
          description: dto.description.trim(),
          priceVnd: dto.priceVnd,
          stockQuantity: dto.stockQuantity,
          availability: dto.availability ?? ProductAvailability.AVAILABLE,
          images: uniqueImageKeys?.length
            ? {
                create: uniqueImageKeys.map((imageKey, idx) => ({ imageKey, sortOrder: idx })),
              }
            : undefined,
        },
        include: {
          category: { select: { id: true, slug: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' } },
        },
      });
    });

    return this.formatProduct(created);
  }

  async updateProduct(userId: string, productId: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, vendorId: userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm trong sạp của bạn.',
      });
    }

    const uniqueImageKeys = dto.imageKeys ? Array.from(new Set(dto.imageKeys)) : undefined;
    await this.validateAndVerifyImageKeys(userId, uniqueImageKeys);

    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, isActive: true },
      });
      if (!category) {
        throw new BadRequestException({ errorCode: 'INVALID_CATEGORY', message: 'Danh mục không hợp lệ.' });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (uniqueImageKeys) {
        await tx.productImage.deleteMany({ where: { productId } });
        if (uniqueImageKeys.length > 0) {
          await tx.productImage.createMany({
            data: uniqueImageKeys.map((imageKey, idx) => ({ productId, imageKey, sortOrder: idx })),
          });
        }
      }

      return tx.product.update({
        where: { id: productId },
        data: {
          name: dto.name?.trim(),
          description: dto.description?.trim(),
          priceVnd: dto.priceVnd,
          categoryId: dto.categoryId,
          stockQuantity: dto.stockQuantity,
          availability: dto.availability,
        },
        include: {
          category: { select: { id: true, slug: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' } },
        },
      });
    });

    return this.formatProduct(updated);
  }

  async updateAvailability(userId: string, productId: string, dto: UpdateAvailabilityDto) {
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, vendorId: userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm trong sạp của bạn.',
      });
    }

    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: { availability: dto.availability },
      include: {
        category: { select: { id: true, slug: true, name: true } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
    });
    return this.formatProduct(updated);
  }

  async deleteProduct(userId: string, productId: string): Promise<{ success: boolean }> {
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, vendorId: userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm trong sạp của bạn.',
      });
    }

    await this.prisma.product.update({
      where: { id: productId },
      data: { deletedAt: new Date() },
    });
    return { success: true };
  }

  private async validateAndVerifyImageKeys(userId: string, imageKeys?: string[]) {
    if (!imageKeys) return;
    for (const key of imageKeys) {
      if (!this.mediaService.validateScopedObjectKey(key, `public/products/${userId}`)) {
        throw new BadRequestException({
          errorCode: 'INVALID_PRODUCT_IMAGE_KEY',
          message: 'Đường dẫn ảnh sản phẩm không hợp lệ.',
        });
      }
      await this.mediaService.assertObjectExistsIfRequired(key);
    }
  }

  private formatProduct(p: {
    id: string;
    stallId: string;
    vendorId: string;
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
      ...p,
      images: p.images.map((img) => ({
        id: img.id,
        imageKey: img.imageKey,
        url: this.mediaService.getPublicUrl(img.imageKey),
        sortOrder: img.sortOrder,
      })),
    };
  }
}

@ApiTags('Vendor Products')
@ApiBearerAuth()
@Roles(UserRole.VENDOR)
@Controller('vendor/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'List own stall products (including HIDDEN)' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.productsService.listVendorProducts(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create product (enforces atomic 100-product limit per stall)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateProductDto) {
    return this.productsService.createProduct(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update own product' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.updateProduct(user.id, id, dto);
  }

  @Patch(':id/availability')
  @ApiOperation({ summary: 'Update product availability (AVAILABLE, SOLD_OUT, HIDDEN)' })
  updateAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAvailabilityDto,
  ) {
    return this.productsService.updateAvailability(user.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete own product (soft delete frees 100-product quota slot)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.deleteProduct(user.id, id);
  }
}

@Module({
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
