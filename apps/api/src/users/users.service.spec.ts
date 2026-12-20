import { UsersService } from './users.module';
import { PrismaService } from '../prisma/prisma.service';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'user-1',
            fullName: data.fullName ?? 'Nguyễn Minh Anh',
            phone: '0901000001',
            email: null,
            building: data.building ?? null,
            apartmentCode: data.apartmentCode ?? null,
            role: 'CUSTOMER',
            isResidentVerified: false,
            updatedAt: new Date(),
          }),
        ),
      },
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('normalizes empty strings and null building/apartmentCode to null without throwing', async () => {
    await service.updateMe('user-1', {
      building: '   ',
      apartmentCode: '',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          fullName: undefined,
          building: null,
          apartmentCode: null,
        },
      }),
    );

    await service.updateMe('user-1', {
      building: null as unknown as string,
      apartmentCode: null as unknown as string,
    });

    expect(prisma.user.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          fullName: undefined,
          building: null,
          apartmentCode: null,
        },
      }),
    );
  });

  it('trims valid building and apartmentCode values', async () => {
    await service.updateMe('user-1', {
      building: '  Landmark 2  ',
      apartmentCode: '  LM2-18.06 ',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          fullName: undefined,
          building: 'Landmark 2',
          apartmentCode: 'LM2-18.06',
        },
      }),
    );
  });
});
