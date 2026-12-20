import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PaymentOrderType, PaymentStatus, ProductAvailability, StallStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.module';

describe('CHỢ VINHOMES Critical Business Rules (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let subscriptionsService: SubscriptionsService;

  let adminToken: string;
  let vendorToken: string;
  let vendorId: string;
  let buyerToken: string;
  let vendor2Token: string;
  let communityId: string;
  let categoryId: string;
  let monthlyPackageId: string;
  let boost3dPackageId: string;
  let stallId: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    subscriptionsService = app.get(SubscriptionsService);

    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({});
    await prisma.chatMessage.deleteMany({});
    await prisma.conversation.deleteMany({});
    await prisma.auditLog.deleteMany({});
    await prisma.notification.deleteMany({});
    await prisma.stallBoost.deleteMany({});
    await prisma.stallSubscription.deleteMany({});
    await prisma.paymentOrder.deleteMany({});
    await prisma.productImage.deleteMany({});
    await prisma.product.deleteMany({});
    await prisma.stallCategory.deleteMany({});
    await prisma.stall.deleteMany({});
    await prisma.residentVerification.deleteMany({});
    await prisma.refreshToken.deleteMany({});
    await prisma.user.deleteMany({ where: { role: { not: UserRole.SUPER_ADMIN } } });

    const [community, category, pkg, mPkg] = await Promise.all([
      prisma.community.findFirstOrThrow({ where: { code: 'VCP' } }),
      prisma.category.findFirstOrThrow({ where: { slug: 'thuc-pham' } }),
      prisma.rentalPackage.findFirstOrThrow({ where: { code: 'MONTHLY' } }),
      prisma.marketingPackage.findFirstOrThrow({ where: { code: 'BOOST_3D' } }),
    ]);
    communityId = community.id;
    categoryId = category.id;
    monthlyPackageId = pkg.id;
    boost3dPackageId = mPkg.id;

    const adminEmail = 'e2e-admin@chovinhomes.local';
    const adminPass = 'AdminE2E@123';
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { passwordHash: await bcrypt.hash(adminPass, 10), role: UserRole.SUPER_ADMIN, isActive: true },
      create: {
        email: adminEmail,
        passwordHash: await bcrypt.hash(adminPass, 10),
        fullName: 'E2E Super Admin',
        role: UserRole.SUPER_ADMIN,
        isResidentVerified: true,
      },
    });

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: adminEmail, password: adminPass })
      .expect(200);
    adminToken = adminLogin.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces RBAC, token rotation, and direct seller stall creation', async () => {
    const reg1 = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Chủ Sạp E2E',
        phone: '0909111222',
        building: 'Landmark 2',
        apartmentCode: 'LM2-12.01',
        password: 'Password@123',
      })
      .expect(201);

    vendorId = reg1.body.user.id;
    vendorToken = reg1.body.accessToken;
    const refresh1 = reg1.body.refreshToken;
    expect(reg1.body.user.role).toBe(UserRole.CUSTOMER);

    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refresh1 })
      .expect(200);
    vendorToken = rotated.body.accessToken;

    // CUSTOMER cannot access admin endpoints
    await request(app.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(403);

    // Direct stall creation promotes user to VENDOR in PENDING_PAYMENT
    const createStall = await request(app.getHttpServer())
      .post('/api/v1/vendor/stall')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        name: 'Sạp Thực Phẩm Sạch',
        description: 'Trái cây tươi và đồ ăn nhà làm mỗi ngày.',
        openingHours: '07:00 - 21:00',
        communityId,
        categoryIds: [categoryId],
        publicPhone: '0909111222',
      })
      .expect(201);
    stallId = createStall.body.id;
    expect(createStall.body.status).toBe(StallStatus.PENDING_PAYMENT);

    // 2nd stall attempt must fail (409)
    await request(app.getHttpServer())
      .post('/api/v1/vendor/stall')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        name: 'Sạp Thứ Hai',
        description: 'Không được phép tạo 2 sạp cho 1 người bán.',
        communityId,
      })
      .expect(409);
  });

  it('enforces manual payment security for STALL_RENTAL & MARKETING_BOOST', async () => {
    const payOrder = await request(app.getHttpServer())
      .post('/api/v1/vendor/payments')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ orderType: PaymentOrderType.STALL_RENTAL, packageId: monthlyPackageId })
      .expect(201);
    expect(payOrder.body.expectedAmountVnd).toBe(250000);
    expect(payOrder.body.transferCode).toMatch(/^THUESAP[A-Z0-9]{6}$/);

    await request(app.getHttpServer())
      .post(`/api/v1/vendor/payments/${payOrder.body.id}/submit`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        receiptImageKey: `private/receipts/${vendorId}/receipt.jpg`,
        transferNote: 'Đã chuyển 250k',
      })
      .expect(201);

    const stallAfterReceipt = await request(app.getHttpServer())
      .get('/api/v1/vendor/stall')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    expect(stallAfterReceipt.body.status).toBe(StallStatus.PENDING_APPROVAL);

    const confirm1 = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${payOrder.body.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(confirm1.body.paymentOrder.status).toBe(PaymentStatus.CONFIRMED);
    expect(confirm1.body.stall.status).toBe(StallStatus.ACTIVE);

    // Duplicate confirm must fail
    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${payOrder.body.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    // Purchase & confirm MARKETING_BOOST
    const boostOrder = await request(app.getHttpServer())
      .post('/api/v1/vendor/payments')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ orderType: PaymentOrderType.MARKETING_BOOST, marketingPackageId: boost3dPackageId })
      .expect(201);
    expect(boostOrder.body.transferCode).toMatch(/^DAYTOP[A-Z0-9]{6}$/);

    const confirmBoost = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${boostOrder.body.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(confirmBoost.body.stall.featuredUntil).toBeTruthy();

    // Revenue report splits 2 sources
    const rev = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/revenue')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(rev.body.rentalRevenueVnd).toBe(250000);
    expect(rev.body.marketingRevenueVnd).toBe(50000);
    expect(rev.body.totalRevenueVnd).toBe(300000);
  });

  it('enforces 100-product limit, IDOR protection, chat product cards, orders & Mini-CRM', async () => {
    await prisma.product.createMany({
      data: Array.from({ length: 99 }).map((_, i) => ({
        stallId,
        vendorId,
        categoryId,
        name: `Sản phẩm ${i + 1}`,
        description: 'Mô tả sản phẩm đạt chuẩn.',
        priceVnd: 50000 + i * 1000,
        availability: i % 2 === 0 ? ProductAvailability.AVAILABLE : ProductAvailability.SOLD_OUT,
      })),
    });

    const p100 = await request(app.getHttpServer())
      .post('/api/v1/vendor/products')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        name: 'Sản phẩm thứ 100',
        description: 'Sản phẩm cuối cùng trong hạn mức.',
        priceVnd: 150000,
        categoryId,
        availability: ProductAvailability.AVAILABLE,
      })
      .expect(201);

    const p101 = await request(app.getHttpServer())
      .post('/api/v1/vendor/products')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        name: 'Sản phẩm thứ 101',
        description: 'Vượt quá giới hạn 100 sản phẩm.',
        priceVnd: 150000,
        categoryId,
      })
      .expect(409);
    expect(p101.body.errorCode).toBe('MAX_PRODUCTS_REACHED');

    // Buyer registers, opens chat, sends product card, and seller creates an order
    const buyerReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Khách Mua E2E',
        phone: '0909555666',
        building: 'Park 1',
        apartmentCode: 'P1-05.05',
        password: 'Password@123',
      })
      .expect(201);
    buyerToken = buyerReg.body.accessToken;

    const convRes = await request(app.getHttpServer())
      .post('/api/v1/chat/conversations')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ stallId })
      .expect(201);
    const convId = convRes.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/chat/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ type: 'PRODUCT_CARD', productId: p100.body.id, quantity: 2 })
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ conversationId: convId, items: [{ productId: p100.body.id, quantity: 2 }] })
      .expect(201);
    expect(orderRes.body.totalAmountVnd).toBe(300000);

    const crmRes = await request(app.getHttpServer())
      .get('/api/v1/vendor/customers')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    expect(crmRes.body).toHaveLength(1);
    expect(crmRes.body[0].totalOrders).toBe(1);
    expect(crmRes.body[0].totalSpentVnd).toBe(300000);

    // Order state machine: NEW -> COMPLETED works, then COMPLETED -> CANCELLED fails (409)
    await request(app.getHttpServer())
      .patch(`/api/v1/vendor/orders/${orderRes.body.id}/status`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'COMPLETED' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/vendor/orders/${orderRes.body.id}/status`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'CANCELLED' })
      .expect(409);

    // Input length validation rejects oversized phone (400) instead of DB 500
    await request(app.getHttpServer())
      .patch('/api/v1/vendor/stall')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ publicPhone: '090912345678901234567890123456' })
      .expect(400);

    // IDOR check
    const reg2 = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ fullName: 'Vendor 2', phone: '0909333444', password: 'Password@123' })
      .expect(201);
    await prisma.user.update({
      where: { id: reg2.body.user.id },
      data: { role: UserRole.VENDOR, isResidentVerified: true },
    });
    vendor2Token = reg2.body.accessToken;

    await request(app.getHttpServer())
      .patch(`/api/v1/vendor/products/${p100.body.id}`)
      .set('Authorization', `Bearer ${vendor2Token}`)
      .send({ priceVnd: 1000 })
      .expect(404);
  });

  it('expires overdue stalls idempotently, hides them from public, preserves data, and supports renewal', async () => {
    const pastExpiry = new Date(Date.now() - 60 * 60 * 1000);
    await prisma.stall.update({
      where: { id: stallId },
      data: { subscriptionExpiresAt: pastExpiry },
    });

    const tick1 = await subscriptionsService.runLifecycleTick(new Date());
    expect(tick1.expiredCount).toBe(1);

    const tick2 = await subscriptionsService.runLifecycleTick(new Date());
    expect(tick2.expiredCount).toBe(0);

    const publicStalls = await request(app.getHttpServer())
      .get('/api/v1/marketplace/stalls')
      .expect(200);
    expect(publicStalls.body.data).toHaveLength(0);

    const preservedProducts = await prisma.product.count({
      where: { stallId, deletedAt: null },
    });
    expect(preservedProducts).toBe(100);

    const renewOrder = await request(app.getHttpServer())
      .post('/api/v1/vendor/payments')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ orderType: PaymentOrderType.STALL_RENTAL, packageId: monthlyPackageId })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${renewOrder.body.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    const reactivatedStalls = await request(app.getHttpServer())
      .get('/api/v1/marketplace/stalls')
      .expect(200);
    expect(reactivatedStalls.body.data).toHaveLength(1);
    expect(reactivatedStalls.body.data[0].id).toBe(stallId);
  });
});
