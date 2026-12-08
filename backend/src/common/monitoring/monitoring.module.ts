import { Module, Global } from '@nestjs/common';
import { ApmService } from './apm.service';
import { LoggingModule } from '../logging/logging.module';
import { ConfigModule } from '@nestjs/config';

@Global()
@Module({
  imports: [ConfigModule, LoggingModule],
  providers: [ApmService],
  exports: [ApmService],
})
export class MonitoringModule {}