import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { loadAppConfig } from '../config/env.config';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RefreshTokenDto, RegisterDto } from './dto/auth.dto';

interface FailedLoginBucket {
  count: number;
  lockedUntilMs: number;
  lastAttemptMs: number;
}

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 5 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly config = loadAppConfig();
  private readonly failedAttempts = new Map<string, FailedLoginBucket>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const phone = dto.phone?.trim() || null;
    const email = dto.email?.trim().toLowerCase() || null;

    if (!phone && !email) {
      throw new BadRequestException({
        errorCode: 'IDENTIFIER_REQUIRED',
        message: 'Vui lòng nhập số điện thoại hoặc email.',
      });
    }

    if (phone) {
      const existingPhone = await this.prisma.user.findUnique({ where: { phone } });
      if (existingPhone) {
        throw new ConflictException({
          errorCode: 'PHONE_ALREADY_EXISTS',
          message: 'Số điện thoại đã được đăng ký.',
        });
      }
    }

    if (email) {
      const existingEmail = await this.prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        throw new ConflictException({
          errorCode: 'EMAIL_ALREADY_EXISTS',
          message: 'Email đã được đăng ký.',
        });
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        phone,
        email,
        building: dto.building?.trim() || null,
        apartmentCode: dto.apartmentCode?.trim() || null,
        passwordHash,
        role: UserRole.CUSTOMER,
      },
    });

    return this.issueTokens(user, dto.deviceInfo);
  }

  async login(dto: LoginDto) {
    const identifier = dto.identifier.trim();
    const isEmail = identifier.includes('@');
    const normalizedKey = isEmail ? identifier.toLowerCase() : identifier;

    this.assertNotLockedOut(normalizedKey);

    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: normalizedKey } : { phone: normalizedKey },
    });

    if (!user || !user.isActive) {
      this.recordFailedLogin(normalizedKey);
      throw new UnauthorizedException({
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Thông tin đăng nhập không chính xác.',
      });
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      this.recordFailedLogin(normalizedKey);
      throw new UnauthorizedException({
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Thông tin đăng nhập không chính xác.',
      });
    }

    this.failedAttempts.delete(normalizedKey);
    return this.issueTokens(user, dto.deviceInfo);
  }

  async refresh(dto: RefreshTokenDto) {
    const tokenHash = this.hashToken(dto.refreshToken);
    const now = new Date();
    const newRawRefresh = randomBytes(32).toString('hex');
    const newHash = this.hashToken(newRawRefresh);
    const refreshExpiresAt = new Date(Date.now() + this.config.jwtRefreshExpiresMs);

    const outcome = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        {
          id: string;
          user_id: string;
          expires_at: Date;
          revoked_at: Date | null;
          device_info: string | null;
        }[]
      >`
        SELECT id, user_id, expires_at, revoked_at, device_info
        FROM refresh_tokens
        WHERE token_hash = ${tokenHash}
        FOR UPDATE
      `;

      if (rows.length === 0) {
        return { kind: 'NOT_FOUND' as const };
      }

      const stored = rows[0];
      if (stored.revoked_at) {
        return { kind: 'REUSED' as const, userId: stored.user_id };
      }

      const user = await tx.user.findUnique({ where: { id: stored.user_id } });
      if (!user || !user.isActive || stored.expires_at <= now) {
        return { kind: 'EXPIRED' as const };
      }

      const revoked = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (revoked.count !== 1) {
        return { kind: 'REUSED' as const, userId: stored.user_id };
      }

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: newHash,
          expiresAt: refreshExpiresAt,
          deviceInfo: dto.deviceInfo ?? stored.device_info,
        },
      });

      return { kind: 'OK' as const, user };
    });

    if (outcome.kind === 'NOT_FOUND') {
      throw new UnauthorizedException({
        errorCode: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token không hợp lệ.',
      });
    }

    if (outcome.kind === 'REUSED') {
      // Persist revocation outside any aborted transaction so all active tokens are invalidated.
      await this.prisma.refreshToken.updateMany({
        where: { userId: outcome.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        errorCode: 'REFRESH_TOKEN_REUSED',
        message: 'Phiên đăng nhập đã bị thu hồi vì phát hiện sử dụng lại token.',
      });
    }

    if (outcome.kind === 'EXPIRED') {
      throw new UnauthorizedException({
        errorCode: 'REFRESH_TOKEN_EXPIRED',
        message: 'Phiên đăng nhập đã hết hạn.',
      });
    }

    const accessToken = await this.signAccessToken(outcome.user);
    return {
      accessToken,
      refreshToken: newRawRefresh,
      user: this.sanitizeUser(outcome.user),
    };
  }

  async logout(
    userId: string,
    refreshToken?: string,
    allDevices?: boolean,
  ): Promise<{ success: boolean }> {
    const trimmed = refreshToken?.trim();
    if (allDevices) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else if (trimmed) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash: this.hashToken(trimmed), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { success: true };
  }

  private assertNotLockedOut(key: string): void {
    const bucket = this.failedAttempts.get(key);
    if (!bucket) return;
    const now = Date.now();
    if (bucket.lockedUntilMs > now) {
      const waitSec = Math.ceil((bucket.lockedUntilMs - now) / 1000);
      throw new HttpException(
        {
          errorCode: 'TOO_MANY_LOGIN_ATTEMPTS',
          message: `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (now - bucket.lastAttemptMs > LOGIN_LOCKOUT_MS) {
      this.failedAttempts.delete(key);
    }
  }

  private recordFailedLogin(key: string): void {
    const now = Date.now();
    if (this.failedAttempts.size > 5000) {
      // Prevent unbounded memory growth under distributed credential stuffing
      for (const [k, v] of this.failedAttempts) {
        if (now - v.lastAttemptMs > LOGIN_LOCKOUT_MS) {
          this.failedAttempts.delete(k);
        }
      }
      if (this.failedAttempts.size > 5000) {
        this.failedAttempts.clear();
      }
    }

    const prev = this.failedAttempts.get(key);
    const nextCount = prev && now - prev.lastAttemptMs <= LOGIN_LOCKOUT_MS ? prev.count + 1 : 1;
    this.failedAttempts.set(key, {
      count: nextCount,
      lastAttemptMs: now,
      lockedUntilMs: nextCount >= MAX_FAILED_LOGIN_ATTEMPTS ? now + LOGIN_LOCKOUT_MS : 0,
    });
  }

  private async issueTokens(user: User, deviceInfo?: string) {
    const rawRefresh = randomBytes(32).toString('hex');
    const refreshExpiresAt = new Date(Date.now() + this.config.jwtRefreshExpiresMs);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(rawRefresh),
        expiresAt: refreshExpiresAt,
        deviceInfo: deviceInfo?.slice(0, 255),
      },
    });

    const accessToken = await this.signAccessToken(user);
    return {
      accessToken,
      refreshToken: rawRefresh,
      user: this.sanitizeUser(user),
    };
  }

  private async signAccessToken(user: User): Promise<string> {
    return this.jwtService.signAsync(
      { sub: user.id, role: user.role },
      { secret: this.config.jwtAccessSecret, expiresIn: this.config.jwtAccessExpiresIn },
    );
  }

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private sanitizeUser(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      building: user.building,
      apartmentCode: user.apartmentCode,
      role: user.role,
      isResidentVerified: user.isResidentVerified,
      createdAt: user.createdAt,
    };
  }
}
