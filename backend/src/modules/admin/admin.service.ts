import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentStatus, PaymentStatus, UserStatus, UserRole, VerificationStatus } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

/**
 * Admin analytics and management.
 *
 * Read-only dashboard statistics computed from the database. All values are
 * derived — no figures are hard-coded — and every query is parameterised
 * through Prisma. Also provides user management operations.
 */
@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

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

  // ============================================
  // User Management
  // ============================================

  /** List users with pagination and filters. */
  async listUsers(params: {
    page?: number;
    limit?: number;
    search?: string;
    role?: UserRole;
    status?: UserStatus;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Record<string, any> = {};

    if (params.search) {
      where.OR = [
        { email: { contains: params.search, mode: 'insensitive' } },
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    if (params.role) {
      where.role = params.role;
    }

    if (params.status) {
      where.status = params.status;
    }

    const sortBy = params.sortBy ?? 'createdAt';
    const sortOrder = params.sortOrder ?? 'desc';

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatarUrl: true,
          role: true,
          status: true,
          timezone: true,
          locale: true,
          currency: true,
          twoFactorEnabled: true,
          lastLoginAt: true,
          lastLoginIp: true,
          createdAt: true,
          updatedAt: true,
          deletedAt: true,
          consultant: { select: { id: true, domain: true, verificationStatus: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /** Get single user by ID with full details. */
  async getUserById(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        firstName: true,
        lastName: true,
        phone: true,
        phoneVerifiedAt: true,
        avatarUrl: true,
        role: true,
        status: true,
        timezone: true,
        locale: true,
        currency: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        lastLoginIp: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        consultant: { select: { id: true, domain: true, verificationStatus: true, bio: true, hourlyRate: true, ratingAvg: true, ratingCount: true } },
        preferences: true,
        _count: {
          select: {
            appointments: true,
            payments: true,
            documents: true,
            notifications: true,
            reviews: true,
            oauthAccounts: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /** Update user status (ban/suspend/activate). */
  async updateUserStatus(userId: string, status: UserStatus, adminId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role === UserRole.SUPER_ADMIN && status !== UserStatus.ACTIVE) {
      throw new BadRequestException('Cannot ban or suspend a SUPER_ADMIN');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: { id: true, email: true, status: true, updatedAt: true },
    });

    // Log audit trail
    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'USER_STATUS_CHANGE',
        entityType: 'User',
        entityId: userId,
        metadata: { previousStatus: user.status, newStatus: status },
      },
    });

    return updated;
  }

  /** Impersonate user - generates a short-lived JWT token for admin to act as user. */
  async impersonateUser(userId: string, adminId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, status: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new BadRequestException('Cannot impersonate inactive user');
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      throw new BadRequestException('Cannot impersonate SUPER_ADMIN');
    }

    const token = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        impersonatedBy: adminId,
        type: 'impersonation',
      },
      {
        secret: this.configService.get<string>('jwt.accessSecret'),
        expiresIn: '15m',
        issuer: this.configService.get<string>('jwt.issuer'),
        audience: this.configService.get<string>('jwt.audience'),
      },
    );

    // Log audit trail
    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'USER_IMPERSONATE',
        entityType: 'User',
        entityId: userId,
        metadata: { impersonatedUserId: userId, expiresIn: '15m' },
      },
    });

    return { accessToken: token, expiresIn: 900 };
  }

  /** Soft delete user (mark as deleted). */
  async deleteUser(userId: string, adminId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      throw new BadRequestException('Cannot delete SUPER_ADMIN');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status: UserStatus.DELETED,
        deletedAt: new Date(),
        email: `deleted_${Date.now()}_${user.email}`,
      },
      select: { id: true, email: true, status: true, deletedAt: true },
    });

    // Revoke all refresh tokens
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    // Log audit trail
    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'USER_DELETE',
        entityType: 'User',
        entityId: userId,
        metadata: { previousEmail: user.email },
      },
    });

    return updated;
  }
}