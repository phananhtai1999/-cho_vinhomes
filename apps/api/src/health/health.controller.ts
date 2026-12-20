import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { MediaService } from '../media/media.module';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness & database readiness check' })
  async check(): Promise<{ status: string; database: string; timestamp: string }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      database: 'up',
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Deep readiness check (PostgreSQL + S3 object storage)' })
  async ready(): Promise<{
    status: string;
    database: string;
    storage: string;
    timestamp: string;
  }> {
    let dbUp = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbUp = true;
    } catch {
      dbUp = false;
    }

    const storageOk = await this.mediaService.checkStorageHealth();

    if (!dbUp) {
      throw new ServiceUnavailableException({
        status: 'degraded',
        database: 'down',
        storage: storageOk ? 'up' : 'down',
        timestamp: new Date().toISOString(),
      });
    }

    return {
      status: storageOk ? 'ok' : 'degraded',
      database: 'up',
      storage: storageOk ? 'up' : 'unreachable',
      timestamp: new Date().toISOString(),
    };
  }
}
