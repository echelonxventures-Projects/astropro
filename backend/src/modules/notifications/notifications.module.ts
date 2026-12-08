import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { TemplateService } from './templates/template.service';
import { QueueModule } from '../../queue/queue.module';

@Module({
  imports: [ConfigModule, QueueModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, TemplateService],
  exports: [NotificationsService, TemplateService],
})
export class NotificationsModule {}