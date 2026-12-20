import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // 1. Seed initial rental packages (integer VND + % discount highlight)
  const packages = [
    { code: 'MONTHLY', name: 'Gói 1 tháng', durationMonths: 1, priceVnd: 250_000, discountPercent: 0, sortOrder: 1 },
    { code: 'QUARTERLY', name: 'Gói 3 tháng', durationMonths: 3, priceVnd: 700_000, discountPercent: 7, sortOrder: 2 },
    { code: 'HALF_YEAR', name: 'Gói 6 tháng', durationMonths: 6, priceVnd: 1_300_000, discountPercent: 13, sortOrder: 3 },
    { code: 'YEARLY', name: 'Gói 12 tháng', durationMonths: 12, priceVnd: 2_000_000, discountPercent: 33, sortOrder: 4 },
  ];

  for (const pkg of packages) {
    await prisma.rentalPackage.upsert({
      where: { code: pkg.code },
      update: {
        name: pkg.name,
        durationMonths: pkg.durationMonths,
        priceVnd: pkg.priceVnd,
        discountPercent: pkg.discountPercent,
        sortOrder: pkg.sortOrder,
      },
      create: pkg,
    });
  }

  // 2. Seed initial Marketing Push-to-Top packages
  const marketingPackages = [
    { code: 'BOOST_3D', name: 'Đẩy Top 3 ngày', durationDays: 3, priceVnd: 50_000, sortOrder: 1 },
    { code: 'BOOST_7D', name: 'Đẩy Top 7 ngày', durationDays: 7, priceVnd: 100_000, sortOrder: 2 },
    { code: 'BOOST_30D', name: 'Đẩy Top 30 ngày', durationDays: 30, priceVnd: 300_000, sortOrder: 3 },
  ];

  for (const mp of marketingPackages) {
    await prisma.marketingPackage.upsert({
      where: { code: mp.code },
      update: {
        name: mp.name,
        durationDays: mp.durationDays,
        priceVnd: mp.priceVnd,
        sortOrder: mp.sortOrder,
      },
      create: mp,
    });
  }

  // 3. Seed initial configurable HCMC Vinhomes communities
  const communities = [
    { code: 'VCP', name: 'Vinhomes Central Park (Bình Thạnh)', city: 'Ho Chi Minh City' },
    { code: 'VGP', name: 'Vinhomes Grand Park (TP. Thủ Đức)', city: 'Ho Chi Minh City' },
    { code: 'VGR', name: 'Vinhomes Golden River (Quận 1)', city: 'Ho Chi Minh City' },
  ];

  for (const c of communities) {
    await prisma.community.upsert({
      where: { code: c.code },
      update: { name: c.name, city: c.city },
      create: c,
    });
  }

  // 4. Seed initial marketplace categories
  const categories = [
    { slug: 'thuc-pham', name: 'Thực phẩm tươi sống', sortOrder: 1 },
    { slug: 'do-an-chin', name: 'Đồ ăn chín', sortOrder: 2 },
    { slug: 'do-gia-dung', name: 'Đồ gia dụng', sortOrder: 3 },
    { slug: 'thoi-trang', name: 'Thời trang', sortOrder: 4 },
    { slug: 'my-pham', name: 'Mỹ phẩm', sortOrder: 5 },
    { slug: 'me-va-be', name: 'Đồ mẹ và bé', sortOrder: 6 },
    { slug: 'dien-tu', name: 'Điện tử', sortOrder: 7 },
    { slug: 'dich-vu-cu-dan', name: 'Dịch vụ cư dân', sortOrder: 8 },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: cat.sortOrder },
      create: cat,
    });
  }

  // 5. Seed configurable system settings (Capacity, Bank VietQR, Support Center)
  await prisma.systemSetting.upsert({
    where: { key: 'max_active_stalls' },
    update: {},
    create: { key: 'max_active_stalls', valueJson: { value: 100 } },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'max_products_per_stall' },
    update: {},
    create: { key: 'max_products_per_stall', valueJson: { value: 100 } },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'bank_config' },
    update: {},
    create: {
      key: 'bank_config',
      valueJson: {
        bankBin: process.env.BANK_BIN || '970436',
        bankName: process.env.BANK_NAME || 'Vietcombank',
        accountNumber: process.env.BANK_ACCOUNT_NUMBER || '0000000000',
        accountName: process.env.BANK_ACCOUNT_NAME || 'CHO VINHOMES',
      },
    },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'support_config' },
    update: {},
    create: {
      key: 'support_config',
      valueJson: {
        zaloUrl: 'https://zalo.me/0900000001',
        facebookUrl: 'https://facebook.com/chovinhomes.community',
        hotline: '0900000001',
      },
    },
  });

  // 6. Seed initial SUPER_ADMIN
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@chovinhomes.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123456';
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      phone: '0900000001',
      passwordHash,
      fullName: 'Quản trị viên Hệ thống',
      role: UserRole.SUPER_ADMIN,
      isResidentVerified: true,
      isActive: true,
    },
  });

  console.log('Seed completed: rental & marketing packages, communities, categories, settings, super_admin.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
