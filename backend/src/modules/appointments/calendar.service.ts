import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { TimezoneService } from './timezone.service';
import { MeetingService } from './meeting.service';
import { CreateMeetingParams } from './meeting.provider';

@Injectable()
export class CalendarService {
  constructor(
    private prisma: PrismaService,
    private meetingService: MeetingService,
  ) {}

  async generateBookingReference(): Promise<string> {
    const date = new Date();
    const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
    const count = await this.prisma.appointment.count({
      where: {
        createdAt: {
          gte: new Date(date.getFullYear(), date.getMonth(), 1),
          lt: new Date(date.getFullYear(), date.getMonth() + 1, 1),
        },
      },
    });
    const seq = String(count + 1).padStart(4, '0');
    return `APT-${dateStr}-${seq}`;
  }

  async generateMeetingUrl(params: CreateMeetingParams): Promise<string> {
    const result = await this.meetingService.createMeeting(params);
    return result.meetingUrl;
  }

  async generateHostMeetingUrl(params: CreateMeetingParams): Promise<string> {
    const result = await this.meetingService.createMeeting(params);
    return result.hostUrl || result.meetingUrl;
  }
}
