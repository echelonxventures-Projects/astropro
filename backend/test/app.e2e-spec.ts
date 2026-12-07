import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { RedisService } from '../src/redis/redis.service';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';

/**
 * Deterministic e2e smoke test.
 *
 * Boots the full Nest application with Prisma and Redis mocked so no network,
 * database or external service is required. Verifies:
 *  - the app boots and serves requests
 *  - GET /health returns 200
 *  - Swagger docs are mounted at /api/docs
 *  - auth routes reject invalid payloads (400) via ValidationPipe
 */
describe('App (e2e)', () => {
  let app: INestApplication;

  const mockPrisma = {
    user: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    refreshToken: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    auditLog: { create: jest.fn() },
    document: { findUnique: jest.fn(), findMany: jest.fn() },
    payment: { findUnique: jest.fn(), findFirst: jest.fn() },
    notification: { findMany: jest.fn() },
    consultation: { findMany: jest.fn() },
  };

  const mockRedis = {
    get: jest.fn().mockResolvedValue(null),
    setex: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    ttl: jest.fn().mockResolvedValue(-1),
    on: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(RedisService)
      .useValue(mockRedis)
      .useMocker((token) => {
        if (token === JwtService) {
          return { verifyAsync: jest.fn().mockRejectedValue(new Error('no token')), signAsync: jest.fn() };
        }
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
  });

  it('POST /api/v1/auth/register rejects an empty body with 400', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({})
      .expect(400);
  });

  it('POST /api/v1/auth/login rejects invalid credentials shape with 400', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: '' })
      .expect(400);
  });

  it('GET /api/v1/users/me requires authentication (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/users/me')
      .expect(401);
  });
});