import { Body, Controller, Get, Injectable, Module, NotFoundException, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Nguyễn Minh Anh' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ example: 'Landmark 2' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  building?: string;

  @ApiPropertyOptional({ example: 'LM2-18.06' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  apartmentCode?: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        building: true,
        apartmentCode: true,
        role: true,
        isResidentVerified: true,
        isActive: true,
        createdAt: true,
        stall: {
          select: {
            id: true,
            name: true,
            status: true,
            subscriptionExpiresAt: true,
            featuredUntil: true,
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException({ errorCode: 'USER_NOT_FOUND', message: 'Không tìm thấy tài khoản.' });
    }
    return user;
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const trimmedFullName = dto.fullName?.trim();
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: trimmedFullName || undefined,
        building: dto.building === undefined ? undefined : dto.building?.trim() || null,
        apartmentCode: dto.apartmentCode === undefined ? undefined : dto.apartmentCode?.trim() || null,
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        building: true,
        apartmentCode: true,
        role: true,
        isResidentVerified: true,
        updatedAt: true,
      },
    });
  }
}

@ApiTags('Profile')
@ApiBearerAuth()
@Controller('me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Get authenticated user profile and stall summary' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMe(user.id);
  }

  @Patch()
  @ApiOperation({ summary: 'Update authenticated user profile & optional apartment info' })
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateMe(user.id, dto);
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
