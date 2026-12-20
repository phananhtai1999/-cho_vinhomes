import { HttpException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService security & concurrency', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  it('persists full token family revocation when a revoked refresh token is replayed', async () => {
    const txMock = {
      $queryRaw: jest.fn().mockResolvedValue([
        {
          id: 'tok-1',
          user_id: userId,
          expires_at: new Date(Date.now() + 86400000),
          revoked_at: new Date(Date.now() - 1000),
          device_info: 'Mobile',
        },
      ]),
    };
    const updateManyMock = jest.fn().mockResolvedValue({ count: 2 });
    const prismaMock = {
      $transaction: jest.fn().mockImplementation((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      refreshToken: { updateMany: updateManyMock },
    };
    const jwtMock = { signAsync: jest.fn() };

    const service = new AuthService(prismaMock as unknown as PrismaService, jwtMock as unknown as JwtService);

    await expect(service.refresh({ refreshToken: 'replayed-token-123456' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(updateManyMock).toHaveBeenCalledWith({
      where: { userId, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('locks out identifier after 5 consecutive failed logins', async () => {
    const passwordHash = await bcrypt.hash('Correct@123', 4);
    const prismaMock = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: userId,
          email: 'user@example.com',
          phone: null,
          passwordHash,
          role: UserRole.CUSTOMER,
          isActive: true,
        }),
      },
    };
    const jwtMock = { signAsync: jest.fn() };
    const service = new AuthService(prismaMock as unknown as PrismaService, jwtMock as unknown as JwtService);

    for (let i = 0; i < 5; i++) {
      await expect(
        service.login({ identifier: 'user@example.com', password: 'WrongPassword' }),
      ).rejects.toThrow(UnauthorizedException);
    }

    await expect(
      service.login({ identifier: 'user@example.com', password: 'Correct@123' }),
    ).rejects.toThrow(HttpException);
  });

  it('only revokes all devices when allDevices=true or revokes single token when provided', async () => {
    const updateManyMock = jest.fn().mockResolvedValue({ count: 1 });
    const prismaMock = { refreshToken: { updateMany: updateManyMock } };
    const jwtMock = { signAsync: jest.fn() };
    const service = new AuthService(prismaMock as unknown as PrismaService, jwtMock as unknown as JwtService);

    await service.logout(userId, undefined, false);
    expect(updateManyMock).not.toHaveBeenCalled();

    await service.logout(userId, 'single-refresh-token', false);
    expect(updateManyMock).toHaveBeenCalledTimes(1);

    await service.logout(userId, undefined, true);
    expect(updateManyMock).toHaveBeenCalledWith({
      where: { userId, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
