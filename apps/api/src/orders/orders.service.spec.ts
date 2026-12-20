import { ConflictException } from '@nestjs/common';
import { OrderStatus, ProductAvailability, StallStatus } from '@prisma/client';
import { ChatGateway } from '../chat/chat.module';
import { NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.module';

describe('OrdersService business rules', () => {
  const stallId = '11111111-1111-4111-8111-111111111111';
  const buyerId = '22222222-2222-4222-8222-222222222222';
  const vendorId = '33333333-3333-4333-8333-333333333333';
  const convId = '44444444-4444-4444-8444-444444444444';
  const productId = '55555555-5555-4555-8555-555555555555';
  const orderId = '66666666-6666-4666-8666-666666666666';

  function makeService(prismaMock: unknown) {
    const gatewayMock = { emitToUsers: jest.fn() } as unknown as ChatGateway;
    const notifMock = { create: jest.fn().mockResolvedValue(undefined) } as unknown as NotificationsService;
    return {
      service: new OrdersService(prismaMock as PrismaService, gatewayMock, notifMock),
      gatewayMock,
      notifMock,
    };
  }

  it('rejects order creation when stall is not ACTIVE/EXPIRING', async () => {
    const prismaMock = {
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: convId,
          stallId,
          buyerId,
          stall: {
            id: stallId,
            ownerId: vendorId,
            name: 'Sạp A',
            status: StallStatus.SUSPENDED,
            subscriptionExpiresAt: new Date(Date.now() + 86400000),
          },
          buyer: { id: buyerId, fullName: 'Buyer', building: null, apartmentCode: null },
        }),
      },
    };
    const { service } = makeService(prismaMock);

    await expect(
      service.createOrderInChat(buyerId, {
        conversationId: convId,
        items: [{ productId, quantity: 1 }],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects order creation when stock is insufficient and decrements atomically when valid', async () => {
    const productUpdateMock = jest.fn().mockResolvedValue({});
    const orderCreateMock = jest.fn().mockResolvedValue({
      id: orderId,
      orderCode: 'DHABC123',
      status: OrderStatus.NEW,
      totalAmountVnd: 100000,
      items: [],
    });
    const chatCreateMock = jest.fn().mockResolvedValue({
      id: 'msg-1',
      createdAt: new Date(),
      sender: { id: buyerId, fullName: 'Buyer' },
    });
    const convUpdateMock = jest.fn().mockResolvedValue({});

    let stock = 1;
    const txMock = {
      $queryRaw: jest.fn().mockImplementation(async () => [
        {
          id: productId,
          name: 'Xoài',
          price_vnd: 50000,
          stock_quantity: stock,
          availability: ProductAvailability.AVAILABLE,
        },
      ]),
      product: { update: productUpdateMock },
      order: { create: orderCreateMock },
      chatMessage: { create: chatCreateMock },
      conversation: { update: convUpdateMock },
    };

    const prismaMock = {
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: convId,
          stallId,
          buyerId,
          stall: {
            id: stallId,
            ownerId: vendorId,
            name: 'Sạp A',
            status: StallStatus.ACTIVE,
            subscriptionExpiresAt: new Date(Date.now() + 86400000),
          },
          buyer: { id: buyerId, fullName: 'Buyer', building: 'L1', apartmentCode: '101' },
        }),
      },
      $transaction: jest.fn().mockImplementation((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    };

    const { service } = makeService(prismaMock);

    // Asking 2 when stock is 1 -> INSUFFICIENT_STOCK
    await expect(
      service.createOrderInChat(buyerId, {
        conversationId: convId,
        items: [{ productId, quantity: 2 }],
      }),
    ).rejects.toThrow(ConflictException);

    // Asking 2 when stock is 2 -> decrements to 0 and flips availability to SOLD_OUT
    stock = 2;
    const order = await service.createOrderInChat(buyerId, {
      conversationId: convId,
      items: [
        { productId, quantity: 1 },
        { productId, quantity: 1 },
      ],
    });
    expect(order.totalAmountVnd).toBe(100000);
    expect(productUpdateMock).toHaveBeenCalledWith({
      where: { id: productId },
      data: { stockQuantity: 0, availability: ProductAvailability.SOLD_OUT },
    });
  });

  it('enforces order status state machine (blocks COMPLETED -> CANCELLED)', async () => {
    const txMock = {
      $queryRaw: jest.fn().mockResolvedValue([
        { id: orderId, status: OrderStatus.COMPLETED, buyer_id: buyerId },
      ]),
    };
    const prismaMock = {
      stall: { findUnique: jest.fn().mockResolvedValue({ id: stallId, name: 'Sạp A' }) },
      $transaction: jest.fn().mockImplementation((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    };
    const { service } = makeService(prismaMock);

    await expect(
      service.updateVendorOrderStatus(vendorId, orderId, { status: OrderStatus.CANCELLED }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates order directly from stallId with building & apartmentCode and notifies stall owner', async () => {
    const productUpdateMock = jest.fn().mockResolvedValue({});
    const orderCreateMock = jest.fn().mockImplementation(async (args: { data: { deliveryAddress?: string } }) => ({
      id: orderId,
      orderCode: 'DHNEW01',
      status: OrderStatus.NEW,
      totalAmountVnd: 150000,
      deliveryAddress: args.data.deliveryAddress,
      items: [],
    }));
    const chatCreateMock = jest.fn().mockResolvedValue({
      id: 'msg-new',
      createdAt: new Date(),
      sender: { id: buyerId, fullName: 'Khách Mua' },
    });
    const convUpdateMock = jest.fn().mockResolvedValue({});

    const txMock = {
      $queryRaw: jest.fn().mockResolvedValue([
        {
          id: productId,
          name: 'Cơm tấm sườn',
          price_vnd: 50000,
          stock_quantity: null,
          availability: ProductAvailability.AVAILABLE,
        },
      ]),
      product: { update: productUpdateMock },
      order: { create: orderCreateMock },
      chatMessage: { create: chatCreateMock },
      conversation: { update: convUpdateMock },
    };

    const convObj = {
      id: convId,
      stallId,
      buyerId,
      stall: {
        id: stallId,
        ownerId: vendorId,
        name: 'Sạp Cơm Ngon',
        status: StallStatus.ACTIVE,
        subscriptionExpiresAt: new Date(Date.now() + 86400000),
      },
      buyer: { id: buyerId, fullName: 'Khách Mua', building: null, apartmentCode: null },
    };

    const prismaMock = {
      stall: { findUnique: jest.fn().mockResolvedValue(convObj.stall) },
      conversation: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(convObj),
      },
      $transaction: jest.fn().mockImplementation((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    };

    const { service, gatewayMock, notifMock } = makeService(prismaMock);

    const order = await service.createOrderInChat(buyerId, {
      stallId,
      items: [{ productId, quantity: 3 }],
      building: 'Landmark 2',
      apartmentCode: 'LM2-18.06',
      note: 'Không hành',
    });

    expect(order.deliveryAddress).toBe('Căn hộ LM2-18.06 · Tòa Landmark 2');
    expect(order.totalAmountVnd).toBe(150000);
    expect(notifMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: vendorId,
        type: 'ORDER_CREATED',
        title: 'Đơn hàng mới DHNEW01',
        body: expect.stringContaining('Khách Mua đặt 3 món'),
      }),
    );
    expect(gatewayMock.emitToUsers).toHaveBeenCalledWith(
      [vendorId],
      'notification:new',
      expect.objectContaining({
        type: 'ORDER_CREATED',
        orderId,
        orderCode: 'DHNEW01',
      }),
    );
  });

  it('rejects direct stall order when actor owns the stall', async () => {
    const prismaMock = {
      stall: {
        findUnique: jest.fn().mockResolvedValue({
          id: stallId,
          ownerId: vendorId,
          status: StallStatus.ACTIVE,
          subscriptionExpiresAt: new Date(Date.now() + 86400000),
        }),
      },
    };
    const { service } = makeService(prismaMock);

    await expect(
      service.createOrderInChat(vendorId, {
        stallId,
        items: [{ productId, quantity: 1 }],
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'CANNOT_ORDER_OWN_STALL',
      }),
    });
  });

  it('rejects conversation order when buyerId equals stall ownerId', async () => {
    const prismaMock = {
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: convId,
          stallId,
          buyerId: vendorId,
          stall: {
            id: stallId,
            ownerId: vendorId,
            name: 'Sạp A',
            status: StallStatus.ACTIVE,
            subscriptionExpiresAt: new Date(Date.now() + 86400000),
          },
          buyer: { id: vendorId, fullName: 'Vendor', building: null, apartmentCode: null },
        }),
      },
    };
    const { service } = makeService(prismaMock);

    await expect(
      service.createOrderInChat(vendorId, {
        conversationId: convId,
        items: [{ productId, quantity: 1 }],
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'CANNOT_ORDER_OWN_STALL',
      }),
    });
  });
});
