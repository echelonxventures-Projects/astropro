import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './database/prisma.service';
import { RedisService } from './redis/redis.service';

@Controller('health')
export class HealthController {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  @Public()
  @Get()
  async healthCheck() {
    const checks: Record<string, { status: string; latency?: number }> = {
      api: { status: 'ok' },
    };

    // Database check
    try {
      const start = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = { status: 'ok', latency: Date.now() - start };
    } catch {
      checks.database = { status: 'error' };
    }

    // Redis check
    try {
      const start = Date.now();
      await this.redis.ping();
      checks.redis = { status: 'ok', latency: Date.now() - start };
    } catch {
      checks.redis = { status: 'error' };
    }

    const isHealthy = Object.values(checks).every(c => c.status === 'ok');

    return {
      status: isHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      checks,
    };
  }

  @Public()
  @Get('ready')
  async readinessCheck() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      await this.redis.ping();
      return { status: 'ready' };
    } catch {
      return { status: 'not_ready' };
    }
  }
}
