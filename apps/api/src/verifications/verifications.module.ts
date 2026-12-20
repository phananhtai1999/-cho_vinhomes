import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Post,
  Body,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole, VerificationStatus } from '@prisma/client';
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MediaService } from '../media/media.module';
import { PrismaService } from '../prisma/prisma.service';

export class SubmitVerificationDto {
  @ApiProperty()
  @IsUUID()
  communityId!: string;

  @ApiProperty({ example: 'Landmark 2' })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  building!: string;

  @ApiProperty({ example: 'LM2-18.06' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  apartmentCode!: string;

  @ApiProperty({ example: 'Nguyễn Minh Anh' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: '0901234567' })
  @IsString()
  @MinLength(9)
  @MaxLength(20)
  phone!: string;

  @ApiProperty({ example: 'private/verifications/user-id/doc.jpg' })
  @IsString()
  @MinLength(10)
  @MaxLength(512)
  documentKey!: string;
}

@Injectable()
export class VerificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  async submit(userId: string, dto: SubmitVerificationDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ errorCode: 'USER_NOT_FOUND', message: 'Không tìm thấy tài khoản.' });
    }
    if (user.isResidentVerified) {
      throw new ConflictException({
        errorCode: 'ALREADY_VERIFIED',
        message: 'Tài khoản đã được xác minh cư dân.',
      });
    }

    if (!this.mediaService.validateScopedObjectKey(dto.documentKey, `private/verifications/${userId}`)) {
      throw new BadRequestException({
        errorCode: 'INVALID_DOCUMENT_KEY',
        message: 'Tài liệu xác minh không hợp lệ.',
      });
    }

    await this.mediaService.assertObjectExistsIfRequired(dto.documentKey);

    const community = await this.prisma.community.findFirst({
      where: { id: dto.communityId, isActive: true },
    });
    if (!community) {
      throw new BadRequestException({
        errorCode: 'INVALID_COMMUNITY',
        message: 'Khu dân cư không hợp lệ hoặc không hoạt động.',
      });
    }

    const pending = await this.prisma.residentVerification.findFirst({
      where: { userId, status: VerificationStatus.PENDING },
    });
    if (pending) {
      throw new ConflictException({
        errorCode: 'VERIFICATION_PENDING',
        message: 'Bạn đã có yêu cầu xác minh đang chờ duyệt.',
      });
    }

    return this.prisma.residentVerification.create({
      data: {
        userId,
        communityId: dto.communityId,
        building: dto.building.trim(),
        apartmentCode: dto.apartmentCode.trim(),
        fullName: dto.fullName.trim(),
        phone: dto.phone.trim(),
        documentKey: dto.documentKey,
        status: VerificationStatus.PENDING,
      },
      include: { community: { select: { id: true, code: true, name: true } } },
    });
  }

  async listMine(userId: string) {
    return this.prisma.residentVerification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { community: { select: { id: true, code: true, name: true } } },
    });
  }
}

@ApiTags('Resident Verifications')
@ApiBearerAuth()
@Controller('verifications')
export class VerificationsController {
  constructor(private readonly verificationsService: VerificationsService) {}

  @Roles(UserRole.CUSTOMER, UserRole.VENDOR)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post()
  @ApiOperation({ summary: 'Submit resident verification badge request (CUSTOMER or VENDOR)' })
  submit(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubmitVerificationDto) {
    return this.verificationsService.submit(user.id, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'View own resident verification submissions' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.verificationsService.listMine(user.id);
  }
}

@Module({
  controllers: [VerificationsController],
  providers: [VerificationsService],
  exports: [VerificationsService],
})
export class VerificationsModule {}
