import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentStatus, PaymentStatus, UserStatus, VerificationStatus } from '@prisma/client';

/**
 * Admin analytics.
 *
 * Read-only dashboard statistics computed from the database. All values are
 * derived — no figures are hard-coded — and every query is parameterised
 * through Prisma.
 */
@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  /** High-level platform counters. */
  async getOverview() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      totalUsers,
      activeUsers,
      totalConsultants,
      verifiedConsultants,
      totalAppointments,
      appointmentsToday,
      appointmentsThisMonth,
      completedAppointments,
      cancelledAppointments,
      succeededPayments,
      revenueAgg,
      monthRevenueAgg,
      failedPayments,
      pendingPayments,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.consultant.count(),
      this.prisma.consultant.count({ where: { verificationStatus: VerificationStatus.VERIFIED } }),
      this.prisma.appointment.count(),
      this.prisma.appointment.count({ where: { scheduledAt: { gte: startOfDay } } }),
      this.prisma.appointment.count({ where: { createdAt: { gte: startOfMonth } } }),
      this.prisma.appointment.count({ where: { status: AppointmentStatus.COMPLETED } }),
      this.prisma.appointment.count({ where: { status: AppointmentStatus.CANCELLED } }),
      this.prisma.payment.count({ where: { status: PaymentStatus.SUCCEEDED } }),
      this.prisma.payment.aggregate({
        where: { status: PaymentStatus.SUCCEEDED },
        _sum: { amount: true, platformFee: true, consultantEarning: true },
      }),
      this.prisma.payment.aggregate({
        where: { status: PaymentStatus.SUCCEEDED, paidAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      this.prisma.payment.count({ where: { status: PaymentStatus.FAILED } }),
      this.prisma.payment.count({ where: { status: PaymentStatus.PENDING } }),
    ]);

    return {
      users: { total: totalUsers, active: activeUsers },
      consultants: { total: totalConsultants, verified: verifiedConsultants },
      appointments: {
        total: totalAppointments,
        today: appointmentsToday,
        thisMonth: appointmentsThisMonth,
        completed: completedAppointments,
        cancelled: cancelledAppointments,
      },
      payments: {
        succeeded: succeededPayments,
        failed: failedPayments,
        pending: pendingPayments,
      },
      revenue: {
        total: revenueAgg._sum.amount?.toString() ?? '0',
        platformFees: revenueAgg._sum.platformFee?.toString() ?? '0',
        consultantEarnings: revenueAgg._sum.consultantEarning?.toString() ?? '0',
        thisMonth: monthRevenueAgg._sum.amount?.toString() ?? '0',
      },
    };
  }

  /** Appointments grouped by day for the last N days. */
  async getAppointmentTrend(days: number) {
    const safeDays = Math.min(Math.max(days, 1), 365);
    const start = new Date();
    start.setDate(start.getDate() - safeDays);
    start.setHours(0, 0, 0, 0);

    const rows = await this.prisma.appointment.groupBy({
      by: ['status'],
      where: { createdAt: { gte: start } },
      _count: true,
    });

    const byStatus: Record<string, number> = {};
    for (const row of rows) byStatus[row.status] = row._count;

    return { days: safeDays, since: start.toISOString(), byStatus };
  }

  /** Payments per domain and status. */
  async getRevenueBreakdown() {
    const rows = await this.prisma.appointment.groupBy({
      by: ['domain', 'paymentStatus'],
      _count: true,
      _sum: { amountCharged: true },
    });

    return rows.map((r) => ({
      domain: r.domain,
      paymentStatus: r.paymentStatus,
      count: r._count,
      amountCharged: r._sum.amountCharged?.toString() ?? '0',
    }));
  }

  /** Recent audit trail for the admin log view. */
  async getRecentAuditLogs(limit: number) {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    return this.prisma.auditLog.findMany({
      take: safeLimit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, userId: true, action: true, entityType: true, entityId: true,
        ipAddress: true, createdAt: true,
      },
    });
  }

  /** Consultant verification queue. */
  async getPendingVerifications(limit: number) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.prisma.consultant.findMany({
      where: { verificationStatus: VerificationStatus.PENDING },
      take: safeLimit,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, userId: true, domain: true, verificationStatus: true, createdAt: true,
        user: { select: { email: true, firstName: true, lastName: true } },
      },
    });
  }
}