import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';

@Injectable()
export class AvailabilityService {
  constructor(private prisma: PrismaService) {}

  async getAvailableSlots(
    consultantId: string,
    startDate: Date,
    endDate: Date,
    userTimezone: string,
  ) {
    const consultant = await this.prisma.consultant.findUnique({
      where: { id: consultantId },
      include: {
        availability: true,
        exceptions: true,
      },
    });

    if (!consultant) return [];

    const duration = consultant.appointmentDurationMinutes;
    const slots: any[] = [];

    const current = new Date(startDate);
    while (current <= endDate) {
      const dayOfWeek = current.getDay();
      const dateStr = current.toISOString().split('T')[0];

      // Check exceptions
      const exception = consultant.exceptions.find(
        e => e.date.toISOString().split('T')[0] === dateStr,
      );

      if (exception) {
        if (!exception.isAvailable) {
          current.setDate(current.getDate() + 1);
          current.setHours(0, 0, 0, 0);
          continue;
        }
      }

      // Get day availability
      const dayAvail = consultant.availability.filter(a => a.dayOfWeek === dayOfWeek && a.isAvailable);

      for (const avail of dayAvail) {
        const slotStart = new Date(current);
        const startHour = avail.startTime.getUTCHours();
        const startMin = avail.startTime.getUTCMinutes();
        slotStart.setUTCHours(startHour, startMin, 0, 0);

        const endHour = avail.endTime.getUTCHours();
        const endMin = avail.endTime.getUTCMinutes();
        const slotEnd = new Date(current);
        slotEnd.setUTCHours(endHour, endMin, 0, 0);

        // Generate slots
        let slotTime = new Date(slotStart);
        while (slotTime < slotEnd) {
          const slotEndTime = new Date(slotTime.getTime() + duration * 60000);
          if (slotEndTime > slotEnd) break;

          slots.push({
            start: slotTime.toISOString(),
            end: slotEndTime.toISOString(),
            startUTC: slotTime.toISOString(),
            available: true,
          });

          slotTime = slotEndTime;
        }
      }

      current.setDate(current.getDate() + 1);
      current.setHours(0, 0, 0, 0);
    }

    // Mark booked slots
    const existingAppointments = await this.prisma.appointment.findMany({
      where: {
        consultantId,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        scheduledAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: { scheduledAt: true, endsAt: true },
    });

    for (const slot of slots) {
      const isBooked = existingAppointments.some(
        apt =>
          new Date(slot.start) >= apt.scheduledAt &&
          new Date(slot.start) < apt.endsAt,
      );
      if (isBooked) {
        slot.available = false;
        slot.reason = 'booked';
      }
    }

    return slots;
  }
}
