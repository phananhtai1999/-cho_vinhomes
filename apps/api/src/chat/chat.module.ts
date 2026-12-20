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
  Post,
  Query,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ChatMessageType, Prisma, ProductAvailability, StallStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Server, Socket } from 'socket.io';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { loadAppConfig } from '../config/env.config';
import { MediaService } from '../media/media.module';
import { NotificationsModule, NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';

export class OpenConversationDto {
  @ApiProperty()
  @IsUUID()
  stallId!: string;
}

export class SendChatMessageDto {
  @ApiProperty({ enum: ChatMessageType, default: ChatMessageType.TEXT })
  @IsEnum(ChatMessageType)
  type: ChatMessageType = ChatMessageType.TEXT;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ default: 1, maximum: 999 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999)
  quantity?: number;
}

const gatewayConfig = loadAppConfig();

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: gatewayConfig.corsAllowedOrigins,
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);
  private readonly config = loadAppConfig();

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const authHeader = client.handshake.headers.authorization;
      const rawToken =
        (client.handshake.auth?.token as string | undefined) ||
        (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined);

      if (!rawToken) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{ sub: string }>(rawToken, {
        secret: this.config.jwtAccessSecret,
      });
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, isActive: true },
      });
      if (!user || !user.isActive) {
        client.disconnect(true);
        return;
      }

      client.data.userId = user.id;
      await client.join(`user:${user.id}`);
    } catch {
      this.logger.warn('Rejected unauthenticated Socket.IO connection');
      client.disconnect(true);
    }
  }

  @SubscribeMessage('conversation:join')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const userId = client.data.userId as string | undefined;
    const conversationId = payload?.conversationId;
    if (!userId || !conversationId || !/^[0-9a-f-]{36}$/i.test(conversationId)) {
      return;
    }
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { buyerId: true, stall: { select: { ownerId: true } } },
    });
    if (!conv || (conv.buyerId !== userId && conv.stall.ownerId !== userId)) {
      return;
    }
    await client.join(`conv:${conversationId}`);
  }

  emitToUsers(userIds: string[], event: string, data: unknown) {
    if (!this.server) return;
    for (const uid of new Set(userIds)) {
      this.server.to(`user:${uid}`).emit(event, data);
    }
  }
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    private readonly gateway: ChatGateway,
    private readonly notifications: NotificationsService,
  ) {}

  async openConversation(userId: string, stallId: string) {
    const now = new Date();
    const stall = await this.prisma.stall.findFirst({
      where: {
        id: stallId,
        status: { in: [StallStatus.ACTIVE, StallStatus.EXPIRING] },
        subscriptionExpiresAt: { gt: now },
      },
      include: { owner: { select: { id: true, fullName: true, phone: true } } },
    });
    if (!stall) {
      throw new NotFoundException({
        errorCode: 'STALL_NOT_FOUND',
        message: 'Sạp hàng không tồn tại hoặc hiện chưa hoạt động.',
      });
    }
    if (stall.ownerId === userId) {
      throw new ConflictException({
        errorCode: 'CANNOT_CHAT_OWN_STALL',
        message: 'Bạn không thể tự nhắn tin với sạp của chính mình.',
      });
    }

    const existing = await this.prisma.conversation.findUnique({
      where: { stallId_buyerId: { stallId, buyerId: userId } },
      include: {
        stall: { select: { id: true, name: true, ownerId: true, publicPhone: true, avatarKey: true } },
        buyer: { select: { id: true, fullName: true, phone: true, building: true, apartmentCode: true } },
      },
    });
    if (existing) {
      return {
        ...existing,
        stall: {
          ...existing.stall,
          avatarUrl: this.mediaService.getPublicUrl(existing.stall.avatarKey),
        },
      };
    }

    const created = await this.prisma.conversation.create({
      data: { stallId, buyerId: userId },
      include: {
        stall: { select: { id: true, name: true, ownerId: true, publicPhone: true, avatarKey: true } },
        buyer: { select: { id: true, fullName: true, phone: true, building: true, apartmentCode: true } },
      },
    });
    return {
      ...created,
      stall: {
        ...created.stall,
        avatarUrl: this.mediaService.getPublicUrl(created.stall.avatarKey),
      },
    };
  }

  async listConversations(userId: string) {
    const items = await this.prisma.conversation.findMany({
      where: {
        OR: [{ buyerId: userId }, { stall: { ownerId: userId } }],
      },
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      take: 100,
      include: {
        stall: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            publicPhone: true,
            avatarKey: true,
            owner: { select: { id: true, fullName: true } },
          },
        },
        buyer: {
          select: { id: true, fullName: true, phone: true, building: true, apartmentCode: true },
        },
      },
    });

    return items.map((c) => ({
      ...c,
      stall: {
        ...c.stall,
        avatarUrl: this.mediaService.getPublicUrl(c.stall.avatarKey),
      },
      isSellerView: c.stall.ownerId === userId,
    }));
  }

  async listMessages(userId: string, conversationId: string, query: PaginationQueryDto) {
    await this.assertParticipant(userId, conversationId);
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.chatMessage.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          sender: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.chatMessage.count({ where: { conversationId } }),
    ]);

    return {
      data: items.reverse().map((m) => ({
        ...m,
        imageUrl: this.mediaService.getPublicUrl(m.imageKey),
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async sendMessage(userId: string, conversationId: string, dto: SendChatMessageDto) {
    const conv = await this.assertParticipant(userId, conversationId);
    let productJson: Prisma.InputJsonValue | undefined;
    let preview = dto.content?.trim() || '';

    if (dto.type === ChatMessageType.TEXT && !preview) {
      throw new BadRequestException({ errorCode: 'EMPTY_MESSAGE', message: 'Vui lòng nhập nội dung tin nhắn.' });
    }

    if (dto.type === ChatMessageType.IMAGE) {
      if (!dto.imageKey || !this.mediaService.validateScopedObjectKey(dto.imageKey, `public/chat/${userId}`)) {
        throw new BadRequestException({ errorCode: 'INVALID_IMAGE_KEY', message: 'Ảnh gửi không hợp lệ.' });
      }
      await this.mediaService.assertObjectExistsIfRequired(dto.imageKey);
      preview = preview || '[Hình ảnh]';
    }

    if (dto.type === ChatMessageType.PRODUCT_CARD) {
      if (!dto.productId) {
        throw new BadRequestException({ errorCode: 'PRODUCT_REQUIRED', message: 'Vui lòng chọn sản phẩm.' });
      }
      const product = await this.prisma.product.findFirst({
        where: { id: dto.productId, stallId: conv.stallId, deletedAt: null },
        include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
      });
      if (!product) {
        throw new NotFoundException({ errorCode: 'PRODUCT_NOT_FOUND', message: 'Không tìm thấy sản phẩm trong sạp.' });
      }
      if (product.availability !== ProductAvailability.AVAILABLE) {
        throw new ConflictException({
          errorCode: 'PRODUCT_NOT_AVAILABLE',
          message: 'Sản phẩm này hiện đã hết hàng hoặc đang ẩn.',
        });
      }
      const qty = dto.quantity ?? 1;
      const imageUrl = product.images[0] ? this.mediaService.getPublicUrl(product.images[0].imageKey) : null;
      productJson = {
        productId: product.id,
        name: product.name,
        priceVnd: product.priceVnd,
        quantity: qty,
        ...(imageUrl ? { imageUrl } : {}),
      };
      preview = `[Sản phẩm] ${product.name} ×${qty}`;
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: {
          conversationId,
          senderId: userId,
          type: dto.type,
          content: dto.content?.trim(),
          imageKey: dto.imageKey,
          productJson,
        },
        include: { sender: { select: { id: true, fullName: true } } },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessageAt: created.createdAt,
          lastPreview: preview.slice(0, 180),
        },
      });

      return created;
    });

    const formatted = {
      ...message,
      imageUrl: this.mediaService.getPublicUrl(message.imageKey),
    };

    const recipientId = conv.buyerId === userId ? conv.stall.ownerId : conv.buyerId;
    this.gateway.emitToUsers([conv.buyerId, conv.stall.ownerId], 'message:new', {
      conversationId,
      message: formatted,
    });

    try {
      await this.notifications.create({
        userId: recipientId,
        type: 'CHAT_NEW_MESSAGE',
        title: `Tin nhắn mới từ ${message.sender.fullName}`,
        body: preview.slice(0, 120),
        metadataJson: { conversationId, stallId: conv.stallId },
      });
    } catch (err) {
      this.logger.warn(`Failed to create chat notification: ${String(err)}`);
    }

    return formatted;
  }

  private async assertParticipant(userId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { stall: { select: { id: true, ownerId: true, name: true } } },
    });
    if (!conv) {
      throw new NotFoundException({ errorCode: 'CONVERSATION_NOT_FOUND', message: 'Không tìm thấy cuộc trò chuyện.' });
    }
    if (conv.buyerId !== userId && conv.stall.ownerId !== userId) {
      throw new ForbiddenException({ errorCode: 'FORBIDDEN', message: 'Bạn không thuộc cuộc trò chuyện này.' });
    }
    return conv;
  }
}

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('conversations')
  @ApiOperation({ summary: 'Open or get conversation with a stall' })
  openConversation(@CurrentUser() user: AuthenticatedUser, @Body() dto: OpenConversationDto) {
    return this.chatService.openConversation(user.id, dto.stallId);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List authenticated user conversations (buyer & seller)' })
  listConversations(@CurrentUser() user: AuthenticatedUser) {
    return this.chatService.listConversations(user.id);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'List messages inside a conversation' })
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.chatService.listMessages(user.id, id, query);
  }

  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('conversations/:id/messages')
  @ApiOperation({ summary: 'Send text, image, or product card in chat' })
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendChatMessageDto,
  ) {
    return this.chatService.sendMessage(user.id, id, dto);
  }
}

@Module({
  imports: [JwtModule.register({}), NotificationsModule],
  controllers: [ChatController],
  providers: [ChatGateway, ChatService],
  exports: [ChatGateway, ChatService],
})
export class ChatModule {}
