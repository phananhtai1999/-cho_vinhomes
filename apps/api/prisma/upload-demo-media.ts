import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PrismaClient } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ASSETS_DIR = path.resolve(__dirname, 'seed-assets');

interface AssetSpec {
  file: string;
  keySlug: string;
}

const STALL_MEDIA_BY_SLUG: Record<string, { avatar: AssetSpec; cover: AssetSpec }> = {
  'sap-bep-nha-minh-anh-demo': {
    avatar: { file: 'stall-bep-minh-anh-avatar.jpg', keySlug: 'demo-bep-minh-anh-avatar' },
    cover: { file: 'food-com-tam.jpg', keySlug: 'demo-bep-minh-anh-cover' },
  },
  'sap-trai-cay-vuon-xanh-demo': {
    avatar: { file: 'stall-trai-cay-avatar.jpg', keySlug: 'demo-trai-cay-avatar' },
    cover: { file: 'food-xoai-cat.jpg', keySlug: 'demo-trai-cay-cover' },
  },
  'tiem-gia-dung-tien-loi-demo': {
    avatar: { file: 'stall-gia-dung-avatar.jpg', keySlug: 'demo-gia-dung-avatar' },
    cover: { file: 'prod-noi-chien.jpg', keySlug: 'demo-gia-dung-cover' },
  },
  'goc-thoi-trang-me-be-demo': {
    avatar: { file: 'stall-thoi-trang-me-be-avatar.jpg', keySlug: 'demo-thoi-trang-avatar' },
    cover: { file: 'prod-tui-tote.jpg', keySlug: 'demo-thoi-trang-cover' },
  },
  'tiem-banh-ngot-ca-phe-demo': {
    avatar: { file: 'stall-banh-ngot-avatar.jpg', keySlug: 'demo-banh-ngot-avatar' },
    cover: { file: 'food-bong-lan-trung-muoi.jpg', keySlug: 'demo-banh-ngot-cover' },
  },
  'my-pham-ngoc-mai-demo': {
    avatar: { file: 'stall-my-pham-avatar.jpg', keySlug: 'demo-my-pham-avatar' },
    cover: { file: 'prod-nuoc-rua-tay.jpg', keySlug: 'demo-my-pham-cover' },
  },
  'dac-san-mien-tay-anh-tuan-demo': {
    avatar: { file: 'stall-dac-san-mien-tay-avatar.jpg', keySlug: 'demo-dac-san-avatar' },
    cover: { file: 'food-lap-xuong.jpg', keySlug: 'demo-dac-san-cover' },
  },
  'phu-kien-dien-tu-demo': {
    avatar: { file: 'stall-dien-tu-avatar.jpg', keySlug: 'demo-dien-tu-avatar' },
    cover: { file: 'prod-cu-sac.jpg', keySlug: 'demo-dien-tu-cover' },
  },
};

const FALLBACK_STALL_MEDIA = {
  avatar: { file: 'stall-thuc-pham-sach-avatar.jpg', keySlug: 'demo-thuc-pham-sach-avatar' },
  cover: { file: 'food-rau-cu.jpg', keySlug: 'demo-thuc-pham-sach-cover' },
};

const PRODUCT_FILE_BY_NAME: Record<string, string> = {
  'Cơm tấm sườn bì chả nhà làm': 'food-com-tam.jpg',
  'Bún thịt nướng chả giò': 'food-bun-thit-nuong.jpg',
  'Nước ép ổi hồng không đường 500ml': 'food-nuoc-ep-oi.jpg',
  'Chả giò tôm thịt cuốn sẵn (hộp 12 cuốn)': 'food-cha-gio.jpg',
  'Kim chi cải thảo Hàn Quốc hũ 500g': 'food-kim-chi.jpg',
  'Mít sấy giòn Đà Lạt gói 250g': 'food-mit-say.jpg',
  'Sữa hạt óc chó hạnh nhân 330ml': 'food-sua-hat.jpg',
  'Set gia vị ướp thịt nướng (ẩn thử nghiệm)': 'food-gia-vi-uop.jpg',
  'Xoài cát Hòa Lộc loại 1 (1kg)': 'food-xoai-cat.jpg',
  'Bưởi da xanh Bến Tre (trái ~1.4kg)': 'food-buoi-da-xanh.jpg',
  'Dâu tây giống Nhật Đà Lạt (hộp 500g)': 'food-dau-tay.jpg',
  'Cam sành Vĩnh Long (túi 3kg)': 'food-cam-sanh.jpg',
  'Sầu riêng Ri6 tách múi (khay 500g)': 'food-sau-rieng.jpg',
  'Bơ 034 Đắk Lắk dẻo quánh (1kg)': 'food-bo-034.jpg',
  'Bộ 5 hộp thủy tinh chịu nhiệt có nắp khóa': 'prod-hop-thuy-tinh.jpg',
  'Nồi chiên không dầu mini 3.5L': 'prod-noi-chien.jpg',
  'Kệ gia vị inox 304 2 tầng dán tường': 'prod-ke-gia-vi.jpg',
  'Bình giữ nhiệt Lock&Lock 500ml': 'prod-binh-giu-nhiet.jpg',
  'Bộ lau nhà tự vắt thông minh': 'prod-bo-lau-nha.jpg',
  'Bộ pijama lụa Satin nữ (Size M/L)': 'prod-pijama.jpg',
  'Áo thun cotton 100% unisex cư dân': 'prod-ao-thun.jpg',
  'Set 3 body chip cotton hữu cơ cho bé 0-12m': 'prod-body-be.jpg',
  'Bình sữa PPSU cổ rộng 240ml': 'prod-binh-sua.jpg',
  'Túi tote canvas đi chợ cư dân': 'prod-tui-tote.jpg',
  'Bông lan trứng muối sốt phô mai (ổ 16cm)': 'food-bong-lan-trung-muoi.jpg',
  'Bánh mì hoa cúc bơ Pháp (ổ 350g)': 'food-banh-mi-hoa-cuc.jpg',
  'Cà phê sữa đá pha máy chai 330ml': 'food-ca-phe-sua-da.jpg',
  'Tiramisu hộp thiếc vị cacao': 'food-tiramisu.jpg',
  'Tinh dầu sả chanh nguyên chất 50ml': 'prod-tinh-dau.jpg',
  'Son dưỡng dầu dừa mật ong': 'prod-son-duong.jpg',
  'Nước rửa tay bồ hòn thiên nhiên 500ml': 'prod-nuoc-rua-tay.jpg',
  'Lạp xưởng tươi Cần Đước (túi 500g)': 'food-lap-xuong.jpg',
  'Khô cá lóc đồng một nắng (500g)': 'food-kho-ca-loc.jpg',
  'Củ sạc nhanh GaN 65W 3 cổng': 'prod-cu-sac.jpg',
  'Ổ cắm thông minh hẹn giờ qua App': 'prod-o-cam.jpg',
};

const FOOD_CYCLE_FILES = [
  'food-rau-cu.jpg',
  'food-com-tam.jpg',
  'food-bun-thit-nuong.jpg',
  'food-nuoc-ep-oi.jpg',
  'food-cha-gio.jpg',
  'food-kim-chi.jpg',
  'food-sua-hat.jpg',
  'food-xoai-cat.jpg',
  'food-buoi-da-xanh.jpg',
  'food-dau-tay.jpg',
  'food-cam-sanh.jpg',
  'food-bo-034.jpg',
  'food-bong-lan-trung-muoi.jpg',
  'food-ca-phe-sua-da.jpg',
];

function detectImageFormat(buf: Buffer): { ext: 'jpg' | 'png' | 'webp'; contentType: string } {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

function loadEnvIfNeeded() {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

export async function syncDemoMediaToStorageAndDb(prisma: PrismaClient) {
  loadEnvIfNeeded();

  const endpoint = process.env.S3_ENDPOINT || 'http://localhost:9000';
  const region = process.env.S3_REGION || 'auto';
  const accessKeyId = process.env.S3_ACCESS_KEY || 'minioadmin';
  const secretAccessKey = process.env.S3_SECRET_KEY || 'minioadmin123';
  const bucket = process.env.S3_BUCKET || 'cho-vinhomes-media';
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE !== 'false';

  const s3 = new S3Client({
    endpoint,
    region,
    forcePathStyle,
    credentials: { accessKeyId, secretAccessKey },
  });

  const uploadedKeys = new Map<string, string>();

  async function uploadAsset(localFileName: string, keyPrefix: string, keyBaseName: string): Promise<string> {
    const localPath = path.join(ASSETS_DIR, localFileName);
    const buf = fs.readFileSync(localPath);
    const { ext, contentType } = detectImageFormat(buf);
    const safeName = keyBaseName.replace(/[^0-9a-zA-Z_-]/g, '-');
    const objectKey = `${keyPrefix}/${safeName}.${ext}`;

    if (!uploadedKeys.has(objectKey)) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Body: buf,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000',
        }),
      );
      uploadedKeys.set(objectKey, contentType);
    }
    return objectKey;
  }

  const stalls = await prisma.stall.findMany({
    select: { id: true, ownerId: true, name: true, slug: true, avatarKey: true, coverKey: true },
  });

  let updatedStalls = 0;
  for (const stall of stalls) {
    const spec = STALL_MEDIA_BY_SLUG[stall.slug] ?? FALLBACK_STALL_MEDIA;
    const avatarKey = await uploadAsset(
      spec.avatar.file,
      `public/stalls/${stall.ownerId}/avatar`,
      spec.avatar.keySlug,
    );
    const coverKey = await uploadAsset(
      spec.cover.file,
      `public/stalls/${stall.ownerId}/cover`,
      spec.cover.keySlug,
    );

    if (stall.avatarKey !== avatarKey || stall.coverKey !== coverKey) {
      await prisma.stall.update({
        where: { id: stall.id },
        data: { avatarKey, coverKey },
      });
      updatedStalls++;
    }
  }

  const products = await prisma.product.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });

  let updatedProducts = 0;
  let cycleIdx = 0;
  for (const prod of products) {
    const mappedFile = PRODUCT_FILE_BY_NAME[prod.name];
    const file = mappedFile ?? FOOD_CYCLE_FILES[cycleIdx++ % FOOD_CYCLE_FILES.length];
    const keyBase = path.basename(file, path.extname(file));
    const imageKey = await uploadAsset(file, `public/products/${prod.vendorId}`, keyBase);

    if (prod.images.length === 0) {
      await prisma.productImage.create({
        data: {
          productId: prod.id,
          imageKey,
          sortOrder: 0,
        },
      });
      updatedProducts++;
    } else if (prod.images[0].imageKey !== imageKey && prod.images[0].imageKey.includes('demo')) {
      await prisma.productImage.update({
        where: { id: prod.images[0].id },
        data: { imageKey },
      });
      updatedProducts++;
    }
  }

  console.log(
    `Media sync done: uploadedObjects=${uploadedKeys.size}, updatedStalls=${updatedStalls}/${stalls.length}, updatedProducts=${updatedProducts}/${products.length}`,
  );
}

if (require.main === module) {
  loadEnvIfNeeded();
  const prisma = new PrismaClient();
  syncDemoMediaToStorageAndDb(prisma)
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
