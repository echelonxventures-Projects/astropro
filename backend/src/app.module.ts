import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { HealthController } from './health.controller';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ConsultantsModule } from './modules/consultants/consultants.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { AiModule } from './modules/ai/ai.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AdminModule } from './modules/admin/admin.module';
import { WebsocketsModule } from './modules/websockets/websockets.module';
import { ElasticsearchModule } from './modules/elasticsearch/elasticsearch.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import {
  databaseConfig,
  redisConfig,
  jwtConfig,
  oauthConfig,
  storageConfig,
  emailConfig,
  smsConfig,
  paymentConfig,
  aiConfig,
  appConfig,
} from './config';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local', '.env.production'],
      load: [
        appConfig,
        databaseConfig,
        redisConfig,
        jwtConfig,
        oauthConfig,
        storageConfig,
        emailConfig,
        smsConfig,
        paymentConfig,
        aiConfig,
      ],
    }),

    // Rate Limiting
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    // Task Scheduling
    ScheduleModule.forRoot(),

    // Infrastructure
    DatabaseModule,
    RedisModule,

    // Domain Modules
    AuthModule,
    UsersModule,
    ConsultantsModule,
    AppointmentsModule,
    PaymentsModule,
    DocumentsModule,
    AiModule,
    NotificationsModule,
    AdminModule,
    WebsocketsModule,
    ElasticsearchModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    // Global guards: rate limiting everywhere, authentication on every
    // route (opt-out with @Public()), and role checks where @Roles() is set.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}