import {
  BadRequestException,
  Body,
  Controller,
  Global,
  Injectable,
  Logger,
  Module,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { IsEnum, IsInt, IsString, Max, Min } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { loadAppConfig } from '../config/env.config';

export enum MediaPurpose {
  STALL_AVATAR = 'STALL_AVATAR',
  STALL_COVER = 'STALL_COVER',
  PRODUCT_IMAGE = 'PRODUCT_IMAGE',
  VERIFICATION_DOC = 'VERIFICATION_DOC',
  PAYMENT_RECEIPT = 'PAYMENT_RECEIPT',
  CHAT_IMAGE = 'CHAT_IMAGE',
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const VALID_OBJECT_SEGMENT_RE = /^[0-9a-zA-Z_-]+\.(jpg|png|webp)$/;

export class PresignUploadDto {
  @ApiProperty({ enum: MediaPurpose })
  @IsEnum(MediaPurpose)
  purpose!: MediaPurpose;

  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  contentType!: string;

  @ApiProperty({ example: 512000, maximum: MAX_UPLOAD_BYTES })
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  sizeBytes!: number;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly config = loadAppConfig();
  private readonly s3: S3Client;

  constructor() {
    this.s3 = new S3Client({
      endpoint: this.config.s3Endpoint,
      region: this.config.s3Region,
      forcePathStyle: this.config.s3ForcePathStyle,
      credentials: {
        accessKeyId: this.config.s3AccessKey,
        secretAccessKey: this.config.s3SecretKey,
      },
    });
  }

  validateScopedObjectKey(key: string, expectedPrefix: string): boolean {
    if (!key || key.includes('..') || key.includes('\\') || /[\x00-\x1f\x7f]/.test(key)) {
      return false;
    }
    const normalizedPrefix = expectedPrefix.endsWith('/') ? expectedPrefix : `${expectedPrefix}/`;
    if (!key.startsWith(normalizedPrefix)) {
      return false;
    }
    const filePart = key.slice(normalizedPrefix.length);
    return VALID_OBJECT_SEGMENT_RE.test(filePart);
  }

  async assertObjectExistsIfRequired(key: string): Promise<void> {
    if (!this.config.verifyS3ObjectExists) {
      return;
    }
    try {
      await this.s3.send(
        new HeadObjectCommand({
          Bucket: this.config.s3Bucket,
          Key: key,
        }),
      );
    } catch (err) {
      this.logger.warn(`S3 object verification failed for key=${key}: ${String(err)}`);
      throw new BadRequestException({
        errorCode: 'MEDIA_OBJECT_NOT_UPLOADED',
        message: 'Tệp ảnh chưa được tải lên hệ thống lưu trữ. Vui lòng thử tải ảnh lại.',
      });
    }
  }

  async checkStorageHealth(): Promise<boolean> {
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.config.s3Bucket }));
      return true;
    } catch {
      return false;
    }
  }

  async createPresignedUpload(user: AuthenticatedUser, dto: PresignUploadDto) {
    const ext = ALLOWED_MIME_EXT[dto.contentType];
    if (!ext) {
      throw new BadRequestException({
        errorCode: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WEBP.',
      });
    }

    const prefixMap: Record<MediaPurpose, string> = {
      [MediaPurpose.STALL_AVATAR]: `public/stalls/${user.id}/avatar`,
      [MediaPurpose.STALL_COVER]: `public/stalls/${user.id}/cover`,
      [MediaPurpose.PRODUCT_IMAGE]: `public/products/${user.id}`,
      [MediaPurpose.CHAT_IMAGE]: `public/chat/${user.id}`,
      [MediaPurpose.VERIFICATION_DOC]: `private/verifications/${user.id}`,
      [MediaPurpose.PAYMENT_RECEIPT]: `private/receipts/${user.id}`,
    };

    const objectKey = `${prefixMap[dto.purpose]}/${randomUUID()}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: this.config.s3Bucket,
      Key: objectKey,
      ContentType: dto.contentType,
      ContentLength: dto.sizeBytes,
    });

    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: 300 });
    const isPublic = objectKey.startsWith('public/');

    return {
      uploadUrl,
      objectKey,
      publicUrl: isPublic ? `${this.config.s3PublicBaseUrl}/${objectKey}` : null,
      expiresInSeconds: 300,
    };
  }

  getPublicUrl(key: string | null | undefined): string | null {
    if (!key) return null;
    if (key.includes('..') || !key.startsWith('public/')) return null;
    return `${this.config.s3PublicBaseUrl}/${key}`;
  }

  async getPrivateReadUrl(key: string | null | undefined): Promise<string | null> {
    if (!key || key.includes('..') || !key.startsWith('private/')) return null;
    const command = new GetObjectCommand({
      Bucket: this.config.s3Bucket,
      Key: key,
    });
    return getSignedUrl(this.s3, command, { expiresIn: 300 });
  }
}

@ApiTags('Media')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('presign-upload')
  @ApiOperation({ summary: 'Generate S3 presigned upload URL with strict MIME & size checks' })
  presignUpload(@CurrentUser() user: AuthenticatedUser, @Body() dto: PresignUploadDto) {
    return this.mediaService.createPresignedUpload(user, dto);
  }
}

@Global()
@Module({
  controllers: [MediaController],
  providers: [MediaService],
  exports: [MediaService],
})
export class MediaModule {}
