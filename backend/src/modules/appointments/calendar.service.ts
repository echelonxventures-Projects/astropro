import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { TimezoneService } from './timezone.service';

@Injectable()
export class CalendarService {
  constructor(private prisma: PrismaService) {}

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

  async generateMeetingUrl(): Promise<string> {
    const id = Math.random().toString(36).substring(2, 10);
    return `https://meet.platform.example.com/${id}`;
  }
}
