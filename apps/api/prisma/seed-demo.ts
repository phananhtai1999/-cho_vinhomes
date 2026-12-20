import {
  ChatMessageType,
  OrderStatus,
  PaymentOrderType,
  PaymentStatus,
  PrismaClient,
  ProductAvailability,
  StallStatus,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { syncDemoMediaToStorageAndDb } from './upload-demo-media';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'Test@123456';

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const now = new Date();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  // Ensure base data exists
  const [communities, categories, packages, superAdmin] = await Promise.all([
    prisma.community.findMany(),
    prisma.category.findMany(),
    prisma.rentalPackage.findMany(),
    prisma.user.findFirstOrThrow({ where: { role: UserRole.SUPER_ADMIN } }),
  ]);

  const commByCode = new Map(communities.map((c) => [c.code, c]));
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));
  const pkgByCode = new Map(packages.map((p) => [p.code, p]));

  const vcp = commByCode.get('VCP')!;
  const vgp = commByCode.get('VGP')!;
  const vgr = commByCode.get('VGR')!;

  const thucPham = catBySlug.get('thuc-pham')!;
  const giaDung = catBySlug.get('do-gia-dung')!;
  const thoiTrang = catBySlug.get('thoi-trang')!;
  const myPham = catBySlug.get('my-pham')!;
  const meBe = catBySlug.get('me-va-be')!;
  const dienTu = catBySlug.get('dien-tu')!;
  const dichVu = catBySlug.get('dich-vu-cu-dan')!;

  const pkgMonthly = pkgByCode.get('MONTHLY')!;
  const pkgQuarterly = pkgByCode.get('QUARTERLY')!;
  const pkgHalfYear = pkgByCode.get('HALF_YEAR')!;
  const pkgYearly = pkgByCode.get('YEARLY')!;
  const mktPackages = await prisma.marketingPackage.findMany();
  const boost7d = mktPackages.find((m) => m.code === 'BOOST_7D')!;

  // 1. Create Vendors + Stalls + Products + Payments across all lifecycle states
  const vendorSpecs = [
    {
      email: 'vendor01@chovinhomes.local',
      phone: '0901000001',
      fullName: 'Nguyễn Minh Anh',
      building: 'Landmark 2',
      apt: 'LM2-18.06',
      community: vcp,
      stallName: 'Sạp Bếp Nhà Minh Anh',
      slug: 'sap-bep-nha-minh-anh-demo',
      desc: 'Chuyên đồ ăn nhà làm, cơm văn phòng, nước ép trái cây tươi mỗi ngày trong khu Vinhomes Central Park.',
      status: StallStatus.ACTIVE,
      startsAt: daysFromNow(-15),
      expiresAt: daysFromNow(45),
      pkg: pkgQuarterly,
      transferCode: 'CVHDEMO001',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [thucPham, dichVu],
      products: [
        { name: 'Cơm tấm sườn bì chả nhà làm', price: 55000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 25, desc: 'Sườn nướng mật ong mềm thơm, kèm đồ chua và nước mắm pha.' },
        { name: 'Bún thịt nướng chả giò', price: 50000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 20, desc: 'Thịt nướng than hoa, rau sống sạch và đậu phộng rang.' },
        { name: 'Nước ép ổi hồng không đường 500ml', price: 32000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 30, desc: 'Ép lạnh nguyên chất 100%, không thêm đường.' },
        { name: 'Chả giò tôm thịt cuốn sẵn (hộp 12 cuốn)', price: 120000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 15, desc: 'Tôm tươi, thịt nạc vai và nấm mèo, chiên giòn rụm.' },
        { name: 'Kim chi cải thảo Hàn Quốc hũ 500g', price: 65000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 18, desc: 'Ủ lên men tự nhiên, vị chua cay vừa ăn.' },
        { name: 'Mít sấy giòn Đà Lạt gói 250g', price: 75000, cat: thucPham, avail: ProductAvailability.SOLD_OUT, stock: 0, desc: 'Mít chín cây sấy giòn không dầu.' },
        { name: 'Sữa hạt óc chó hạnh nhân 330ml', price: 38000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 14, desc: 'Nấu mới mỗi sáng, ít ngọt từ chà là.' },
        { name: 'Set gia vị ướp thịt nướng (ẩn thử nghiệm)', price: 45000, cat: thucPham, avail: ProductAvailability.HIDDEN, stock: 10, desc: 'Sản phẩm đang ẩn để vendor chỉnh sửa.' },
      ],
    },
    {
      email: 'vendor02@chovinhomes.local',
      phone: '0901000002',
      fullName: 'Trần Hoàng Nam',
      building: 'S5.02 Rainbow',
      apt: 'S502-12.04',
      community: vgp,
      stallName: 'Sạp Trái Cây Vườn Xanh',
      slug: 'sap-trai-cay-vuon-xanh-demo',
      desc: 'Trái cây đặc sản miền Tây & Đà Lạt thu hoạch tận vườn, giao nhanh trong 30 phút nội khu.',
      status: StallStatus.ACTIVE,
      startsAt: daysFromNow(-10),
      expiresAt: daysFromNow(80),
      pkg: pkgQuarterly,
      transferCode: 'CVHDEMO002',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [thucPham],
      products: [
        { name: 'Xoài cát Hòa Lộc loại 1 (1kg)', price: 85000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 40, desc: 'Trái to 450-550g, chín vàng tự nhiên, ngọt đậm.' },
        { name: 'Bưởi da xanh Bến Tre (trái ~1.4kg)', price: 79000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 30, desc: 'Tép hồng mọng nước, không hạt, bao ngon.' },
        { name: 'Dâu tây giống Nhật Đà Lạt (hộp 500g)', price: 165000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 12, desc: 'Hái sáng sớm, vị ngọt thanh thơm dịu.' },
        { name: 'Cam sành Vĩnh Long (túi 3kg)', price: 69000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 35, desc: 'Cam mọng nước phù hợp vắt nước uống hằng ngày.' },
        { name: 'Sầu riêng Ri6 tách múi (khay 500g)', price: 210000, cat: thucPham, avail: ProductAvailability.SOLD_OUT, stock: 0, desc: 'Cơm vàng hạt lép, béo ngậy.' },
        { name: 'Bơ 034 Đắk Lắk dẻo quánh (1kg)', price: 72000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 22, desc: 'Bơ sáp dẻo mịn không xơ.' },
      ],
    },
    {
      email: 'vendor03@chovinhomes.local',
      phone: '0901000003',
      fullName: 'Lê Thu Hà',
      building: 'Aqua 3',
      apt: 'AQ3-22.09',
      community: vgr,
      stallName: 'Tiệm Gia Dụng & Bếp Tiện Lợi',
      slug: 'tiem-gia-dung-tien-loi-demo',
      desc: 'Đồ gia dụng thông minh, hộp bảo quản thực phẩm và phụ kiện nhà bếp chính hãng cho căn hộ chung cư.',
      status: StallStatus.ACTIVE,
      startsAt: daysFromNow(-30),
      expiresAt: daysFromNow(150),
      pkg: pkgHalfYear,
      transferCode: 'CVHDEMO003',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [giaDung],
      products: [
        { name: 'Bộ 5 hộp thủy tinh chịu nhiệt có nắp khóa', price: 295000, cat: giaDung, avail: ProductAvailability.AVAILABLE, stock: 16, desc: 'Dùng được trong lò vi sóng và máy rửa chén.' },
        { name: 'Nồi chiên không dầu mini 3.5L', price: 890000, cat: giaDung, avail: ProductAvailability.AVAILABLE, stock: 5, desc: 'Thiết kế gọn cho căn hộ studio, bảo hành 12 tháng.' },
        { name: 'Kệ gia vị inox 304 2 tầng dán tường', price: 185000, cat: giaDung, avail: ProductAvailability.AVAILABLE, stock: 20, desc: 'Không cần khoan tường, chịu lực 15kg.' },
        { name: 'Bình giữ nhiệt Lock&Lock 500ml', price: 240000, cat: giaDung, avail: ProductAvailability.SOLD_OUT, stock: 0, desc: 'Giữ nóng lạnh lên đến 12 giờ.' },
        { name: 'Bộ lau nhà tự vắt thông minh', price: 320000, cat: giaDung, avail: ProductAvailability.AVAILABLE, stock: 9, desc: 'Thùng gập gọn tiết kiệm diện tích ban công.' },
      ],
    },
    {
      email: 'vendor04@chovinhomes.local',
      phone: '0901000004',
      fullName: 'Phạm Quốc Bảo',
      building: 'Park 5',
      apt: 'P5-09.11',
      community: vcp,
      stallName: 'Góc Thời Trang & Mẹ Bé',
      slug: 'goc-thoi-trang-me-be-demo',
      desc: 'Quần áo cotton thoáng mát cho mẹ và bé, đồ mặc nhà cao cấp giao thử tận cửa.',
      status: StallStatus.ACTIVE,
      startsAt: daysFromNow(-45),
      expiresAt: daysFromNow(320),
      pkg: pkgYearly,
      transferCode: 'CVHDEMO004',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [thoiTrang, meBe],
      products: [
        { name: 'Bộ pijama lụa Satin nữ (Size M/L)', price: 260000, cat: thoiTrang, avail: ProductAvailability.AVAILABLE, stock: 12, desc: 'Chất lụa mềm mịn, thoáng mát không nhăn.' },
        { name: 'Áo thun cotton 100% unisex cư dân', price: 145000, cat: thoiTrang, avail: ProductAvailability.AVAILABLE, stock: 30, desc: 'Vải cotton 2 chiều thấm hút mồ hôi tốt.' },
        { name: 'Set 3 body chip cotton hữu cơ cho bé 0-12m', price: 215000, cat: meBe, avail: ProductAvailability.AVAILABLE, stock: 18, desc: 'An toàn cho làn da nhạy cảm của trẻ sơ sinh.' },
        { name: 'Bình sữa PPSU cổ rộng 240ml', price: 290000, cat: meBe, avail: ProductAvailability.AVAILABLE, stock: 10, desc: 'Núm ti silicon siêu mềm chống sặc.' },
        { name: 'Túi tote canvas đi chợ cư dân', price: 89000, cat: thoiTrang, avail: ProductAvailability.AVAILABLE, stock: 40, desc: 'Túi dày dặn chịu lực 10kg, giặt máy thoải mái.' },
      ],
    },
    {
      email: 'vendor05@chovinhomes.local',
      phone: '0901000005',
      fullName: 'Võ Thị Lan Hương',
      building: 'S10.05 Origami',
      apt: 'S1005-15.08',
      community: vgp,
      stallName: 'Tiệm Bánh Ngọt & Cà Phê Sáng',
      slug: 'tiem-banh-ngot-ca-phe-demo',
      desc: 'Bánh mì hoa cúc, bông lan trứng muối và cà phê pha máy giao sáng từ 6h30.',
      status: StallStatus.EXPIRING,
      startsAt: daysFromNow(-28),
      expiresAt: daysFromNow(2), // Sắp hết hạn (còn 2 ngày) -> Test thông báo 7d/3d & gia hạn
      pkg: pkgMonthly,
      transferCode: 'CVHDEMO005',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [thucPham],
      products: [
        { name: 'Bông lan trứng muối sốt phô mai (ổ 16cm)', price: 115000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 10, desc: 'Cốt bánh mềm ẩm, chà bông và 6 trứng muối.' },
        { name: 'Bánh mì hoa cúc bơ Pháp (ổ 350g)', price: 85000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 15, desc: 'Nướng mới mỗi sáng, thơm bơ sữa.' },
        { name: 'Cà phê sữa đá pha máy chai 330ml', price: 35000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 25, desc: 'Robusta Cầu Đất đậm vị.' },
        { name: 'Tiramisu hộp thiếc vị cacao', price: 95000, cat: thucPham, avail: ProductAvailability.SOLD_OUT, stock: 0, desc: 'Kem mascarpone béo nhẹ.' },
      ],
    },
    {
      email: 'vendor06@chovinhomes.local',
      phone: '0901000006',
      fullName: 'Đặng Ngọc Mai',
      building: 'Central 1',
      apt: 'C1-07.03',
      community: vcp,
      stallName: 'Mỹ Phẩm Thiên Nhiên Ngọc Mai',
      slug: 'my-pham-ngoc-mai-demo',
      desc: 'Mỹ phẩm thuần chay, tinh dầu sả chanh và xà phòng handmade an toàn.',
      status: StallStatus.EXPIRED, // Đã hết hạn -> ẩn khỏi public, vẫn giữ nguyên sản phẩm
      startsAt: daysFromNow(-35),
      expiresAt: daysFromNow(-5),
      pkg: pkgMonthly,
      transferCode: 'CVHDEMO006',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [myPham],
      products: [
        { name: 'Tinh dầu sả chanh nguyên chất 50ml', price: 135000, cat: myPham, avail: ProductAvailability.AVAILABLE, stock: 20, desc: 'Khử mùi căn hộ, đuổi muỗi tự nhiên.' },
        { name: 'Son dưỡng dầu dừa mật ong', price: 65000, cat: myPham, avail: ProductAvailability.AVAILABLE, stock: 30, desc: 'Dưỡng ẩm môi mềm mịn không chì.' },
        { name: 'Nước rửa tay bồ hòn thiên nhiên 500ml', price: 95000, cat: myPham, avail: ProductAvailability.AVAILABLE, stock: 15, desc: 'Dịu nhẹ cho da tay.' },
      ],
    },
    {
      email: 'vendor07@chovinhomes.local',
      phone: '0901000007',
      fullName: 'Huỳnh Anh Tuấn',
      building: 'S6.03 Origami',
      apt: 'S603-20.01',
      community: vgp,
      stallName: 'Đặc Sản Miền Tây Anh Tuấn',
      slug: 'dac-san-mien-tay-anh-tuan-demo',
      desc: 'Khô cá lóc, lạp xưởng tươi Cần Đước và mắm chưng chính gốc.',
      status: StallStatus.PENDING_APPROVAL, // Đang chờ Admin xác nhận chuyển khoản
      startsAt: null,
      expiresAt: null,
      pkg: pkgQuarterly,
      transferCode: 'CVHDEMO007',
      payStatus: PaymentStatus.SUBMITTED,
      cats: [thucPham],
      products: [
        { name: 'Lạp xưởng tươi Cần Đước (túi 500g)', price: 140000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 20, desc: 'Ít mỡ, thơm tiêu sọ.' },
        { name: 'Khô cá lóc đồng một nắng (500g)', price: 185000, cat: thucPham, avail: ProductAvailability.AVAILABLE, stock: 12, desc: 'Ướp vừa ăn, hút chân không sạch sẽ.' },
      ],
    },
    {
      email: 'vendor08@chovinhomes.local',
      phone: '0901000008',
      fullName: 'Bùi Đức Thịnh',
      building: 'Luxury 6',
      apt: 'L6-11.05',
      community: vgr,
      stallName: 'Phụ Kiện Điện Tử Cư Dân',
      slug: 'phu-kien-dien-tu-demo',
      desc: 'Cáp sạc nhanh, pin dự phòng, ổ cắm thông minh Wi-Fi bảo hành 1 đổi 1.',
      status: StallStatus.SUSPENDED,
      startsAt: daysFromNow(-20),
      expiresAt: daysFromNow(70),
      pkg: pkgQuarterly,
      transferCode: 'CVHDEMO008',
      payStatus: PaymentStatus.CONFIRMED,
      cats: [dienTu],
      products: [
        { name: 'Củ sạc nhanh GaN 65W 3 cổng', price: 390000, cat: dienTu, avail: ProductAvailability.AVAILABLE, stock: 10, desc: 'Hỗ trợ PD 3.0 cho laptop và điện thoại.' },
        { name: 'Ổ cắm thông minh hẹn giờ qua App', price: 175000, cat: dienTu, avail: ProductAvailability.AVAILABLE, stock: 15, desc: 'Điều khiển từ xa qua Wi-Fi.' },
      ],
    },
  ];

  for (const spec of vendorSpecs) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: { passwordHash, fullName: spec.fullName, role: UserRole.VENDOR, isResidentVerified: true },
      create: {
        email: spec.email,
        phone: spec.phone,
        passwordHash,
        fullName: spec.fullName,
        role: UserRole.VENDOR,
        isResidentVerified: true,
      },
    });

    // Approved resident verification record
    const existingVer = await prisma.residentVerification.findFirst({ where: { userId: user.id } });
    if (!existingVer) {
      await prisma.residentVerification.create({
        data: {
          userId: user.id,
          communityId: spec.community.id,
          building: spec.building,
          apartmentCode: spec.apt,
          fullName: spec.fullName,
          phone: spec.phone,
          documentKey: `private/verifications/${user.id}/demo-resident-card.jpg`,
          status: VerificationStatus.APPROVED,
          reviewedBy: superAdmin.id,
          reviewedAt: daysFromNow(-30),
        },
      });
    }

    // Upsert Stall
    let stall = await prisma.stall.findUnique({ where: { ownerId: user.id } });
    if (!stall) {
      stall = await prisma.stall.create({
        data: {
          ownerId: user.id,
          communityId: spec.community.id,
          name: spec.stallName,
          slug: spec.slug,
          description: spec.desc,
          publicPhone: spec.phone,
          publicContactNote: `Nhắn Zalo ${spec.phone} hoặc giao tận căn hộ nội khu`,
          status: spec.status,
          subscriptionStartsAt: spec.startsAt,
          subscriptionExpiresAt: spec.expiresAt,
          suspendedReason: spec.status === StallStatus.SUSPENDED ? 'Tạm khóa demo để test chức năng Mở khóa trên Admin.' : null,
          categories: {
            create: spec.cats.map((c) => ({ categoryId: c.id })),
          },
        },
      });
    }

    // Products (only insert if stall has 0 products so re-runs are idempotent)
    const prodCount = await prisma.product.count({ where: { stallId: stall.id } });
    if (prodCount === 0) {
      await prisma.product.createMany({
        data: spec.products.map((p) => ({
          stallId: stall.id,
          vendorId: user.id,
          categoryId: p.cat.id,
          name: p.name,
          description: p.desc,
          priceVnd: p.price,
          stockQuantity: p.stock,
          availability: p.avail,
        })),
      });
    }

    // PaymentOrder & Subscription
    const existingOrder = await prisma.paymentOrder.findUnique({ where: { transferCode: spec.transferCode } });
    if (!existingOrder) {
      const isConfirmed = spec.payStatus === PaymentStatus.CONFIRMED;
      const order = await prisma.paymentOrder.create({
        data: {
          vendorId: user.id,
          stallId: stall.id,
          packageId: spec.pkg.id,
          expectedAmountVnd: spec.pkg.priceVnd,
          transferCode: spec.transferCode,
          status: spec.payStatus,
          transferNote: `CK demo ${spec.transferCode}`,
          submittedAt: daysFromNow(-1),
          confirmedBy: isConfirmed ? superAdmin.id : null,
          confirmedAt: isConfirmed ? (spec.startsAt ?? now) : null,
          expiresAt: daysFromNow(3),
        },
      });

      if (isConfirmed && spec.startsAt && spec.expiresAt) {
        await prisma.stallSubscription.create({
          data: {
            stallId: stall.id,
            paymentOrderId: order.id,
            packageId: spec.pkg.id,
            startsAt: spec.startsAt,
            expiresAt: spec.expiresAt,
            isRenewal: false,
          },
        });
      }
    }
  }

  // Add an extra SUBMITTED renewal order for vendor05 (expiring) so Admin has 2 SUBMITTED orders to test!
  const vendor05 = await prisma.user.findUniqueOrThrow({ where: { email: 'vendor05@chovinhomes.local' } });
  const stall05 = await prisma.stall.findUniqueOrThrow({ where: { ownerId: vendor05.id } });
  const renewExists = await prisma.paymentOrder.findUnique({ where: { transferCode: 'CVHDEMO009' } });
  if (!renewExists) {
    await prisma.paymentOrder.create({
      data: {
        vendorId: vendor05.id,
        stallId: stall05.id,
        packageId: pkgQuarterly.id,
        expectedAmountVnd: pkgQuarterly.priceVnd,
        transferCode: 'CVHDEMO009',
        status: PaymentStatus.SUBMITTED,
        transferNote: 'Gia hạn trước 2 ngày cho Sạp Bánh Ngọt',
        submittedAt: now,
        expiresAt: daysFromNow(3),
      },
    });
  }

  // Add Notifications for vendor05 & vendor06
  await prisma.notification.upsert({
    where: { dedupKey: `DEMO_EXPIRING_3D:${stall05.id}` },
    update: {},
    create: {
      userId: vendor05.id,
      type: 'SUBSCRIPTION_EXPIRING_3D',
      title: 'Nhắc gia hạn: Còn 2 ngày hoạt động',
      body: 'Sạp "Tiệm Bánh Ngọt & Cà Phê Sáng" sắp hết hạn thuê. Gia hạn sớm để không bị tạm ẩn.',
      dedupKey: `DEMO_EXPIRING_3D:${stall05.id}`,
    },
  });

  // 2. Create 5 Customers in various verification states
  const customerSpecs = [
    {
      email: 'customer01@chovinhomes.local',
      phone: '0902000001',
      fullName: 'Trần Thị Mỹ Linh',
      verStatus: VerificationStatus.PENDING,
      community: vcp,
      building: 'Landmark Plus',
      apt: 'LP-14.02',
      reason: null,
    },
    {
      email: 'customer02@chovinhomes.local',
      phone: '0902000002',
      fullName: 'Ngô Văn Hùng',
      verStatus: VerificationStatus.PENDING,
      community: vgp,
      building: 'S2.01 Rainbow',
      apt: 'S201-08.15',
      reason: null,
    },
    {
      email: 'customer03@chovinhomes.local',
      phone: '0902000003',
      fullName: 'Phan Thanh Thảo',
      verStatus: VerificationStatus.REJECTED,
      community: vgr,
      building: 'Aqua 1',
      apt: 'AQ1-05.07',
      reason: 'Ảnh thẻ cư dân bị mờ mã căn hộ, vui lòng chụp rõ nét hơn và gửi lại.',
    },
    {
      email: 'customer04@chovinhomes.local',
      phone: '0902000004',
      fullName: 'Đỗ Minh Khôi',
      verStatus: null,
      community: null,
      building: null,
      apt: null,
      reason: null,
    },
    {
      email: 'customer05@chovinhomes.local',
      phone: '0902000005',
      fullName: 'Lý Gia Hân',
      verStatus: null,
      community: null,
      building: null,
      apt: null,
      reason: null,
    },
  ];

  for (const c of customerSpecs) {
    const cust = await prisma.user.upsert({
      where: { email: c.email },
      update: { passwordHash, fullName: c.fullName },
      create: {
        email: c.email,
        phone: c.phone,
        passwordHash,
        fullName: c.fullName,
        role: UserRole.CUSTOMER,
        isResidentVerified: false,
      },
    });

    if (c.verStatus && c.community && c.building && c.apt) {
      const existing = await prisma.residentVerification.findFirst({ where: { userId: cust.id } });
      if (!existing) {
        await prisma.residentVerification.create({
          data: {
            userId: cust.id,
            communityId: c.community.id,
            building: c.building,
            apartmentCode: c.apt,
            fullName: c.fullName,
            phone: c.phone,
            documentKey: `private/verifications/${cust.id}/demo-doc.jpg`,
            status: c.verStatus,
            rejectionReason: c.reason,
            reviewedBy: c.verStatus === VerificationStatus.REJECTED ? superAdmin.id : null,
            reviewedAt: c.verStatus === VerificationStatus.REJECTED ? daysFromNow(-2) : null,
          },
        });
      }
    }
  }

  // 3. Ensure Sạp Nổi Bật (Marketing Push-to-Top), Chat, Orders, and Mini-CRM sample data exist
  const vendor01 = await prisma.user.findUnique({ where: { email: 'vendor01@chovinhomes.local' } });
  const vendor02 = await prisma.user.findUnique({ where: { email: 'vendor02@chovinhomes.local' } });
  const customer04 = await prisma.user.findUnique({ where: { email: 'customer04@chovinhomes.local' } });

  if (vendor01 && boost7d) {
    const stall01 = await prisma.stall.update({
      where: { ownerId: vendor01.id },
      data: { featuredUntil: daysFromNow(7), openingHours: '06:30 - 21:00' },
    });
    const boostOrderExists = await prisma.paymentOrder.findUnique({ where: { transferCode: 'DAYTOPDEMO01' } });
    if (!boostOrderExists) {
      const bOrder = await prisma.paymentOrder.create({
        data: {
          orderType: PaymentOrderType.MARKETING_BOOST,
          vendorId: vendor01.id,
          stallId: stall01.id,
          marketingPackageId: boost7d.id,
          expectedAmountVnd: boost7d.priceVnd,
          transferCode: 'DAYTOPDEMO01',
          status: PaymentStatus.CONFIRMED,
          confirmedBy: superAdmin.id,
          confirmedAt: now,
          expiresAt: daysFromNow(7),
        },
      });
      await prisma.stallBoost.create({
        data: {
          stallId: stall01.id,
          paymentOrderId: bOrder.id,
          marketingPackageId: boost7d.id,
          startsAt: now,
          expiresAt: daysFromNow(7),
        },
      });
    }

    if (customer04) {
      const existingConv = await prisma.conversation.findUnique({
        where: { stallId_buyerId: { stallId: stall01.id, buyerId: customer04.id } },
      });
      if (!existingConv) {
        const firstProduct = await prisma.product.findFirst({
          where: { stallId: stall01.id, availability: ProductAvailability.AVAILABLE },
        });
        const conv = await prisma.conversation.create({
          data: {
            stallId: stall01.id,
            buyerId: customer04.id,
            lastMessageAt: now,
            lastPreview: 'Cho em đặt 2 phần cơm tấm giao LM2-10.02 nhé chị!',
          },
        });
        if (firstProduct) {
          await prisma.chatMessage.create({
            data: {
              conversationId: conv.id,
              senderId: customer04.id,
              type: ChatMessageType.PRODUCT_CARD,
              content: 'Cho em đặt 2 phần này nha chị!',
              productJson: {
                productId: firstProduct.id,
                name: firstProduct.name,
                priceVnd: firstProduct.priceVnd,
                quantity: 2,
              },
            },
          });
          await prisma.order.create({
            data: {
              orderCode: 'DHDEMO01',
              stallId: stall01.id,
              buyerId: customer04.id,
              conversationId: conv.id,
              status: OrderStatus.COMPLETED,
              totalAmountVnd: firstProduct.priceVnd * 2,
              deliveryAddress: 'Landmark 2 - LM2-10.02',
              items: {
                create: {
                  productId: firstProduct.id,
                  productName: firstProduct.name,
                  unitPriceVnd: firstProduct.priceVnd,
                  quantity: 2,
                  lineTotalVnd: firstProduct.priceVnd * 2,
                },
              },
            },
          });
        }
      }
    }
  }

  if (vendor02 && boost7d) {
    await prisma.stall.update({
      where: { ownerId: vendor02.id },
      data: { featuredUntil: daysFromNow(5), openingHours: '07:00 - 20:30' },
    });
  }

  // 4. Ensure Audit Logs have sample entries for Admin Audit Log viewer
  const auditCount = await prisma.auditLog.count();
  if (auditCount === 0) {
    await prisma.auditLog.create({
      data: {
        actorId: superAdmin.id,
        actorRole: UserRole.SUPER_ADMIN,
        action: 'DEMO_DATA_SEEDED',
        entityType: 'System',
        entityId: superAdmin.id,
        afterJson: { message: 'Khởi tạo dữ liệu demo CHỢ VINHOMES (8 sạp, 38+ sản phẩm, 5 khách hàng)' },
      },
    });
  }

  if (process.env.SKIP_DEMO_MEDIA_UPLOAD !== 'true') {
    try {
      await syncDemoMediaToStorageAndDb(prisma);
    } catch (err) {
      console.warn(`Warning: Demo media sync skipped (${String(err)})`);
    }
  }

  const [uCount, sCount, pCount, payCount, vCount] = await Promise.all([
    prisma.user.count(),
    prisma.stall.count(),
    prisma.product.count({ where: { deletedAt: null } }),
    prisma.paymentOrder.count(),
    prisma.residentVerification.count(),
  ]);

  console.log(
    `Demo seed completed! Users=${uCount}, Stalls=${sCount}, Products=${pCount}, Payments=${payCount}, Verifications=${vCount}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
