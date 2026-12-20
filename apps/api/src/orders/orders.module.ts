import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ChatMessageType,
  OrderStatus,
  Prisma,
  ProductAvailability,
  StallStatus,
  UserRole,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { randomBytes } from 'node:crypto';
import { ChatGateway, ChatModule } from '../chat/chat.module';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { NotificationsModule, NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';

export class OrderItemInputDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ minimum: 1, maximum: 999 })
  @IsInt()
  @Min(1)
  @Max(999)
  quantity!: number;
}

export class CreateOrderInChatDto {
  @ApiPropertyOptional({ description: 'Existing chat conversation ID (optional if stallId is provided)' })
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @ApiPropertyOptional({ description: 'Target stall ID when ordering directly from stall cart' })
  @IsOptional()
  @IsUUID()
  stallId?: string;

  @ApiProperty({ type: [OrderItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items!: OrderItemInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  building?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  apartmentCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  deliveryAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.NEW]: [OrderStatus.DELIVERING, OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.DELIVERING]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

const MAX_ORDER_TOTAL_VND = 2_000_000_000;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    private readonly notifications: NotificationsService,
  ) {}

  async createOrderInChat(actorId: string, dto: CreateOrderInChatDto) {
    const now = new Date();
    const conv = await this.resolveConversationForOrder(actorId, dto);

    const isStallActive =
      (conv.stall.status === StallStatus.ACTIVE || conv.stall.status === StallStatus.EXPIRING) &&
      Boolean(conv.stall.subscriptionExpiresAt && conv.stall.subscriptionExpiresAt > now);
    if (!isStallActive) {
      throw new ConflictException({
        errorCode: 'STALL_NOT_ACTIVE',
        message: 'Sạp hàng hiện không ở trạng thái hoạt động để nhận đơn.',
      });
    }

    // Merge duplicate productIds in payload
    const mergedQuantities = new Map<string, number>();
    let totalItemQty = 0;
    for (const item of dto.items) {
      const nextQty = (mergedQuantities.get(item.productId) ?? 0) + item.quantity;
      if (nextQty > 999) {
        throw new BadRequestException({
          errorCode: 'QUANTITY_TOO_LARGE',
          message: 'Số lượng mỗi sản phẩm tối đa 999.',
        });
      }
      mergedQuantities.set(item.productId, nextQty);
      totalItemQty += item.quantity;
    }

    const productIds = Array.from(mergedQuantities.keys());
    const resolvedAddress = this.resolveDeliveryAddress(dto, conv.buyer);

    const result = await this.createOrderWithUniqueCode(async (orderCode) => {
      return this.prisma.$transaction(async (tx) => {
        // Lock product rows in deterministic order to prevent overselling stock
        const sortedIds = [...productIds].sort();
        const lockedProducts = await tx.$queryRaw<
          {
            id: string;
            name: string;
            price_vnd: number;
            stock_quantity: number | null;
            availability: ProductAvailability;
          }[]
        >`
          SELECT id, name, price_vnd, stock_quantity, availability
          FROM products
          WHERE id = ANY(${sortedIds}::uuid[])
            AND stall_id = ${conv.stallId}::uuid
            AND deleted_at IS NULL
          ORDER BY id ASC
          FOR UPDATE
        `;

        const productMap = new Map(lockedProducts.map((p) => [p.id, p]));
        let totalAmountVnd = 0;
        const orderItemsData: {
          productId: string;
          productName: string;
          unitPriceVnd: number;
          quantity: number;
          lineTotalVnd: number;
        }[] = [];

        for (const [productId, quantity] of mergedQuantities.entries()) {
          const product = productMap.get(productId);
          if (!product) {
            throw new BadRequestException({
              errorCode: 'PRODUCT_NOT_IN_STALL',
              message: 'Sản phẩm không thuộc sạp hàng này hoặc đã bị xóa.',
            });
          }
          if (product.availability !== ProductAvailability.AVAILABLE) {
            throw new ConflictException({
              errorCode: 'PRODUCT_NOT_AVAILABLE',
              message: `Sản phẩm "${product.name}" hiện đã hết hàng hoặc đang ẩn.`,
            });
          }
          if (product.stock_quantity !== null) {
            if (product.stock_quantity < quantity) {
              throw new ConflictException({
                errorCode: 'INSUFFICIENT_STOCK',
                message: `Sản phẩm "${product.name}" chỉ còn ${product.stock_quantity} sản phẩm.`,
              });
            }
            const remaining = product.stock_quantity - quantity;
            await tx.product.update({
              where: { id: product.id },
              data: {
                stockQuantity: remaining,
                availability: remaining === 0 ? ProductAvailability.SOLD_OUT : undefined,
              },
            });
          }

          const lineTotalVnd = product.price_vnd * quantity;
          totalAmountVnd += lineTotalVnd;
          if (!Number.isSafeInteger(totalAmountVnd) || totalAmountVnd > MAX_ORDER_TOTAL_VND) {
            throw new BadRequestException({
              errorCode: 'ORDER_TOTAL_EXCEEDED',
              message: 'Tổng giá trị đơn hàng vượt quá giới hạn cho phép.',
            });
          }

          orderItemsData.push({
            productId: product.id,
            productName: product.name,
            unitPriceVnd: product.price_vnd,
            quantity,
            lineTotalVnd,
          });
        }

        const order = await tx.order.create({
          data: {
            orderCode,
            stallId: conv.stallId,
            buyerId: conv.buyerId,
            conversationId: conv.id,
            status: OrderStatus.NEW,
            totalAmountVnd,
            deliveryAddress: resolvedAddress,
            note: dto.note?.trim().slice(0, 255),
            items: { create: orderItemsData },
          },
          include: { items: true },
        });

        const chatMsg = await tx.chatMessage.create({
          data: {
            conversationId: conv.id,
            senderId: actorId,
            type: ChatMessageType.ORDER_CREATED,
            content: `Đơn hàng ${orderCode} · ${totalItemQty} món · Tổng ${totalAmountVnd.toLocaleString('vi-VN')} ₫${resolvedAddress ? ` · Giao: ${resolvedAddress}` : ''}`,
            orderId: order.id,
            productJson: {
              orderId: order.id,
              orderCode,
              totalAmountVnd,
              status: order.status,
              itemCount: orderItemsData.length,
              totalQuantity: totalItemQty,
              ...(resolvedAddress ? { deliveryAddress: resolvedAddress } : {}),
            },
          },
          include: { sender: { select: { id: true, fullName: true } } },
        });

        await tx.conversation.update({
          where: { id: conv.id },
          data: {
            lastMessageAt: chatMsg.createdAt,
            lastPreview: `[Đơn hàng ${orderCode}] ${totalAmountVnd.toLocaleString('vi-VN')} ₫`,
          },
        });

        return { order, chatMsg };
      });
    });

    this.chatGateway.emitToUsers([conv.buyerId, conv.stall.ownerId], 'message:new', {
      conversationId: conv.id,
      message: result.chatMsg,
    });
    this.chatGateway.emitToUsers([conv.buyerId, conv.stall.ownerId], 'order:updated', result.order);

    const recipientId = actorId === conv.buyerId ? conv.stall.ownerId : conv.buyerId;
    const notifTitle = `Đơn hàng mới ${result.order.orderCode}`;
    const notifBody =
      actorId === conv.buyerId
        ? `${conv.buyer.fullName} đặt ${totalItemQty} món · ${result.order.totalAmountVnd.toLocaleString('vi-VN')} ₫${resolvedAddress ? ` · Giao: ${resolvedAddress}` : ''}`
        : `${conv.stall.name}: ${result.order.totalAmountVnd.toLocaleString('vi-VN')} ₫`;

    try {
      await this.notifications.create({
        userId: recipientId,
        type: 'ORDER_CREATED',
        title: notifTitle,
        body: notifBody,
        metadataJson: {
          orderId: result.order.id,
          orderCode: result.order.orderCode,
          stallId: conv.stallId,
          conversationId: conv.id,
          totalAmountVnd: result.order.totalAmountVnd,
        },
      });
      this.chatGateway.emitToUsers([recipientId], 'notification:new', {
        type: 'ORDER_CREATED',
        title: notifTitle,
        body: notifBody,
        orderId: result.order.id,
        orderCode: result.order.orderCode,
        conversationId: conv.id,
      });
    } catch (err) {
      this.logger.warn(`Failed to send order notification: ${String(err)}`);
    }

    return result.order;
  }

  private resolveDeliveryAddress(
    dto: CreateOrderInChatDto,
    buyer: { building: string | null; apartmentCode: string | null },
  ): string | undefined {
    const direct = dto.deliveryAddress?.trim();
    if (direct) return direct.slice(0, 200);

    const building = dto.building?.trim();
    const apartment = dto.apartmentCode?.trim();
    if (building || apartment) {
      const parts = [
        apartment ? `Căn hộ ${apartment}` : '',
        building ? `Tòa ${building}` : '',
      ].filter(Boolean);
      return parts.join(' · ').slice(0, 200);
    }

    if (buyer.building || buyer.apartmentCode) {
      const parts = [
        buyer.apartmentCode ? `Căn hộ ${buyer.apartmentCode}` : '',
        buyer.building ? `Tòa ${buyer.building}` : '',
      ].filter(Boolean);
      return parts.join(' · ').slice(0, 200);
    }
    return undefined;
  }

  private async resolveConversationForOrder(actorId: string, dto: CreateOrderInChatDto) {
    if (dto.conversationId) {
      const conv = await this.prisma.conversation.findUnique({
        where: { id: dto.conversationId },
        include: {
          stall: true,
          buyer: { select: { id: true, fullName: true, building: true, apartmentCode: true } },
        },
      });
      if (!conv) {
        throw new NotFoundException({ errorCode: 'CONVERSATION_NOT_FOUND', message: 'Không tìm thấy hội thoại.' });
      }
      if (conv.stall.ownerId !== actorId && conv.buyerId !== actorId) {
        throw new ForbiddenException({ errorCode: 'FORBIDDEN', message: 'Bạn không thuộc hội thoại này.' });
      }
      if (conv.buyerId === conv.stall.ownerId) {
        throw new ConflictException({
          errorCode: 'CANNOT_ORDER_OWN_STALL',
          message: 'Bạn không thể tự đặt đơn hàng tại sạp của chính mình.',
        });
      }
      return conv;
    }

    if (!dto.stallId) {
      throw new BadRequestException({
        errorCode: 'CONVERSATION_OR_STALL_REQUIRED',
        message: 'Vui lòng chọn sạp hàng hoặc hội thoại để đặt đơn.',
      });
    }

    const stall = await this.prisma.stall.findUnique({ where: { id: dto.stallId } });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Không tìm thấy sạp hàng.' });
    }
    if (stall.ownerId === actorId) {
      throw new ConflictException({
        errorCode: 'CANNOT_ORDER_OWN_STALL',
        message: 'Bạn không thể tự đặt đơn hàng tại sạp của chính mình.',
      });
    }

    const include = {
      stall: true,
      buyer: { select: { id: true, fullName: true, building: true, apartmentCode: true } },
    } as const;

    const existing = await this.prisma.conversation.findUnique({
      where: { stallId_buyerId: { stallId: stall.id, buyerId: actorId } },
      include,
    });
    if (existing) return existing;

    try {
      return await this.prisma.conversation.create({
        data: { stallId: stall.id, buyerId: actorId },
        include,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return this.prisma.conversation.findUniqueOrThrow({
          where: { stallId_buyerId: { stallId: stall.id, buyerId: actorId } },
          include,
        });
      }
      throw err;
    }
  }

  private async createOrderWithUniqueCode<T>(fn: (orderCode: string) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const orderCode = `DH${randomBytes(3).toString('hex').toUpperCase()}`;
      try {
        return await fn(orderCode);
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
    throw new ConflictException({ errorCode: 'ORDER_CODE_COLLISION', message: 'Vui lòng thử lại.' });
  }

  async listBuyerOrders(buyerId: string, query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { buyerId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          stall: { select: { id: true, name: true, publicPhone: true } },
          items: true,
        },
      }),
      this.prisma.order.count({ where: { buyerId } }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async cancelBuyerOrder(buyerId: string, orderId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string; status: OrderStatus; stall_id: string }[]>`
        SELECT id, status, stall_id FROM orders WHERE id = ${orderId}::uuid AND buyer_id = ${buyerId}::uuid FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({ errorCode: 'ORDER_NOT_FOUND', message: 'Không tìm thấy đơn hàng.' });
      }
      if (locked[0].status !== OrderStatus.NEW) {
        throw new ConflictException({
          errorCode: 'ORDER_CANNOT_CANCEL',
          message: 'Chỉ có thể hủy đơn hàng khi đang ở trạng thái Mới tạo (NEW).',
        });
      }

      const orderItems = await tx.orderItem.findMany({ where: { orderId } });
      await this.restoreStockForCancelledOrder(tx, orderItems);

      return tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.CANCELLED },
        include: { items: true, stall: { select: { id: true, ownerId: true, name: true } } },
      });
    });

    this.chatGateway.emitToUsers([buyerId, updated.stall.ownerId], 'order:updated', updated);
    try {
      await this.notifications.create({
        userId: updated.stall.ownerId,
        type: 'ORDER_CANCELLED_BY_BUYER',
        title: `Khách hủy đơn ${updated.orderCode}`,
        body: `Người mua đã hủy đơn ${updated.orderCode} tại sạp "${updated.stall.name}".`,
        metadataJson: { orderId: updated.id },
      });
    } catch (err) {
      this.logger.warn(`Failed to notify vendor on cancel: ${String(err)}`);
    }

    return updated;
  }

  async listVendorOrders(vendorId: string, query: PaginationQueryDto) {
    const stall = await this.prisma.stall.findUnique({ where: { ownerId: vendorId } });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Bạn chưa tạo sạp hàng.' });
    }
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { stallId: stall.id },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          buyer: { select: { id: true, fullName: true, phone: true, building: true, apartmentCode: true } },
          items: true,
        },
      }),
      this.prisma.order.count({ where: { stallId: stall.id } }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async updateVendorOrderStatus(vendorId: string, orderId: string, dto: UpdateOrderStatusDto) {
    const stall = await this.prisma.stall.findUnique({ where: { ownerId: vendorId } });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Bạn chưa tạo sạp hàng.' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string; status: OrderStatus; buyer_id: string }[]>`
        SELECT id, status, buyer_id FROM orders WHERE id = ${orderId}::uuid AND stall_id = ${stall.id}::uuid FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({ errorCode: 'ORDER_NOT_FOUND', message: 'Không tìm thấy đơn hàng.' });
      }

      const currentStatus = locked[0].status;
      if (currentStatus === dto.status) {
        return tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: { items: true, buyer: { select: { id: true, fullName: true } } },
        });
      }

      const allowedTargets = VALID_ORDER_TRANSITIONS[currentStatus] ?? [];
      if (!allowedTargets.includes(dto.status)) {
        throw new ConflictException({
          errorCode: 'INVALID_ORDER_TRANSITION',
          message: `Không thể chuyển trạng thái đơn từ ${currentStatus} sang ${dto.status}.`,
        });
      }

      if (dto.status === OrderStatus.CANCELLED) {
        const orderItems = await tx.orderItem.findMany({ where: { orderId } });
        await this.restoreStockForCancelledOrder(tx, orderItems);
      }

      return tx.order.update({
        where: { id: orderId },
        data: { status: dto.status },
        include: { items: true, buyer: { select: { id: true, fullName: true } } },
      });
    });

    this.chatGateway.emitToUsers([updated.buyerId, vendorId], 'order:updated', updated);
    try {
      await this.notifications.create({
        userId: updated.buyerId,
        type: 'ORDER_STATUS_UPDATED',
        title: `Đơn ${updated.orderCode}: ${dto.status}`,
        body: `Sạp "${stall.name}" đã cập nhật trạng thái đơn hàng thành ${dto.status}.`,
        metadataJson: { orderId: updated.id, status: dto.status },
      });
    } catch (err) {
      this.logger.warn(`Failed to notify buyer on status update: ${String(err)}`);
    }

    return updated;
  }

  private async restoreStockForCancelledOrder(
    tx: Prisma.TransactionClient,
    orderItems: { productId: string | null; quantity: number }[],
  ) {
    for (const item of orderItems) {
      if (!item.productId) continue;
      const prod = await tx.product.findUnique({
        where: { id: item.productId },
        select: { id: true, stockQuantity: true, availability: true, deletedAt: true },
      });
      if (!prod || prod.deletedAt || prod.stockQuantity === null) continue;
      const restoredQty = prod.stockQuantity + item.quantity;
      await tx.product.update({
        where: { id: prod.id },
        data: {
          stockQuantity: restoredQty,
          availability:
            prod.availability === ProductAvailability.SOLD_OUT && restoredQty > 0
              ? ProductAvailability.AVAILABLE
              : undefined,
        },
      });
    }
  }

  /**
   * Seller Mini-CRM Customer Report:
   * SQL-aggregated customer metrics (order count & total spent VND) without loading all order items into RAM.
   */
  async getVendorCustomerReport(vendorId: string) {
    const stall = await this.prisma.stall.findUnique({ where: { ownerId: vendorId } });
    if (!stall) {
      throw new NotFoundException({ errorCode: 'STALL_NOT_FOUND', message: 'Bạn chưa tạo sạp hàng.' });
    }

    const rows = await this.prisma.$queryRaw<
      {
        buyer_id: string;
        full_name: string;
        phone: string | null;
        building: string | null;
        apartment_code: string | null;
        last_message_at: Date | null;
        total_orders: bigint;
        total_spent_vnd: bigint;
      }[]
    >`
      WITH buyer_ids AS (
        SELECT buyer_id, MAX(last_message_at) AS last_message_at
        FROM conversations
        WHERE stall_id = ${stall.id}::uuid
        GROUP BY buyer_id
        UNION
        SELECT DISTINCT buyer_id, NULL::timestamptz AS last_message_at
        FROM orders
        WHERE stall_id = ${stall.id}::uuid
      ),
      merged_buyers AS (
        SELECT buyer_id, MAX(last_message_at) AS last_message_at
        FROM buyer_ids
        GROUP BY buyer_id
      ),
      order_stats AS (
        SELECT
          buyer_id,
          COUNT(*) FILTER (WHERE status <> 'CANCELLED') AS total_orders,
          COALESCE(SUM(total_amount_vnd) FILTER (WHERE status <> 'CANCELLED'), 0) AS total_spent_vnd
        FROM orders
        WHERE stall_id = ${stall.id}::uuid
        GROUP BY buyer_id
      )
      SELECT
        mb.buyer_id,
        u.full_name,
        u.phone,
        u.building,
        u.apartment_code,
        mb.last_message_at,
        COALESCE(os.total_orders, 0) AS total_orders,
        COALESCE(os.total_spent_vnd, 0) AS total_spent_vnd
      FROM merged_buyers mb
      JOIN users u ON u.id = mb.buyer_id
      LEFT JOIN order_stats os ON os.buyer_id = mb.buyer_id
      ORDER BY total_spent_vnd DESC, mb.last_message_at DESC NULLS LAST
      LIMIT 200
    `;

    return rows.map((r) => ({
      buyerId: r.buyer_id,
      fullName: r.full_name,
      phone: r.phone,
      building: r.building,
      apartmentCode: r.apartment_code,
      lastMessageAt: r.last_message_at,
      totalOrders: Number(r.total_orders),
      totalSpentVnd: Number(r.total_spent_vnd),
    }));
  }
}

@ApiTags('Orders & Mini-CRM')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('orders')
  @ApiOperation({ summary: 'Create an order from stall cart or inside a chat conversation' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrderInChatDto) {
    return this.ordersService.createOrderInChat(user.id, dto);
  }

  @Get('orders/me')
  @ApiOperation({ summary: 'List authenticated buyer orders' })
  listMine(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.ordersService.listBuyerOrders(user.id, query);
  }

  @Patch('orders/:id/cancel')
  @ApiOperation({ summary: 'Buyer cancels own NEW order' })
  cancelOwn(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.cancelBuyerOrder(user.id, id);
  }

  @Roles(UserRole.VENDOR)
  @Get('vendor/orders')
  @ApiOperation({ summary: 'List orders received by vendor stall' })
  listVendorOrders(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.ordersService.listVendorOrders(user.id, query);
  }

  @Roles(UserRole.VENDOR)
  @Patch('vendor/orders/:id/status')
  @ApiOperation({ summary: 'Update vendor order status (enforces state machine)' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateVendorOrderStatus(user.id, id, dto);
  }

  @Roles(UserRole.VENDOR)
  @Get('vendor/customers')
  @ApiOperation({ summary: 'Seller Mini-CRM customer spending & messaging report' })
  customerReport(@CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.getVendorCustomerReport(user.id);
  }
}

@Module({
  imports: [ChatModule, NotificationsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
