import { Module } from '@nestjs/common';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { TimezoneService } from './timezone.service';
import { CalendarService } from './calendar.service';

@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService, TimezoneService, CalendarService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
