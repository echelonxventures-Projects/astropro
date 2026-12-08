import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggingModule } from '../../common/logging/logging.module';
import { BackupVerificationService } from './backup-verification.service';
import { BackupController } from './backup.controller';

@Global()
@Module({
  imports: [ConfigModule, ScheduleModule, LoggingModule],
  controllers: [BackupController],
  providers: [BackupVerificationService],
  exports: [BackupVerificationService],
})
export class BackupModule {}