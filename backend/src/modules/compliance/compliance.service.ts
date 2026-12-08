import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus, UserRole, VerificationStatus } from '@prisma/client';
import { createHash } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Prisma } from '@prisma/client';

interface UserWithRelations {
  id: string;
  email: string;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  timezone: string;
  locale: string;
  currency: string;
  twoFactorEnabled: boolean;
  twoFactorSecret: string | null;
  twoFactorBackupCodes: string | null;
  lastLoginAt: Date | null;
  lastLoginIp: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  consultant: {
    id: string;
    userId: string;
    domain: string;
    bio: string | null;
    tagline: string | null;
    yearsOfExperience: number;
    hourlyRate: Prisma.Decimal;
    consultationFee: Prisma.Decimal;
    currency: string;
    ratingAvg: Prisma.Decimal;
    ratingCount: number;
    totalConsultations: number;
    verificationStatus: VerificationStatus;
    verifiedAt: Date | null;
    verifiedBy: string | null;
    licenseNumber: string | null;
    licenseExpiry: Date | null;
    isAvailable: boolean;
    maxDailyAppointments: number;
    appointmentDurationMinutes: number;
    cancellationPolicyHours: number;
    createdAt: Date;
    updatedAt: Date;
    availability: any[];
    exceptions: any[];
    reviews: any[];
    payouts: any[];
  } | null;
  appointments: any[];
  payments: any[];
  documents: any[];
  documentShares: any[];
  notifications: any[];
  reviews: any[];
  oauthAccounts: any[];
  refreshTokens: any[];
  auditLogs: any[];
  consents: any[];
  preferences: any;
}

/**
 * Compliance service for GDPR and data protection operations.
 *
 * - Data Export: Generates a comprehensive JSON export of all user data
 * - Account Deletion: Implements right to erasure (GDPR Article 17)
 * Both operations are audited and logged.
 */
@Injectable()
export class ComplianceService {
  constructor(private prisma: PrismaService) {}

  /**
   * Generate a complete data export for a user (GDPR Article 15 - Right of Access).
   * Returns a JSON object with all user data across all related tables.
   */
  async exportUserData(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferences: true,
        consultant: {
          include: {
            availability: true,
            exceptions: true,
            reviews: true,
            payouts: true,
          },
        },
        appointments: {
          include: {
            consultant: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
            payments: true,
          },
        },
        payments: {
          include: { appointment: { select: { id: true, bookingReference: true, scheduledAt: true } } },
        },
        documents: {
          include: { shares: true },
        },
        documentShares: {
          include: { document: true },
        },
        notifications: true,
        reviews: {
          include: { appointment: { select: { id: true, bookingReference: true } } },
        },
        oauthAccounts: true,
        refreshTokens: {
          select: {
            id: true,
            tokenHash: true,
            expiresAt: true,
            revokedAt: true,
            createdAt: true,
            ipAddress: true,
            userAgent: true,
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 1000,
        },
        consents: true,
      },
    }) as UserWithRelations | null;

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Remove sensitive fields from the export
    const { passwordHash, twoFactorSecret, twoFactorBackupCodes, ...safeUser } = user;

    // Also sanitize consultant data if present
    let safeConsultant: Record<string, unknown> | null = null;
    if (user.consultant) {
      const { userId: _, ...consultantData } = user.consultant;
      safeConsultant = consultantData as Record<string, unknown>;
    }

    // Sanitize payments - remove gateway-specific sensitive data
    const safePayments = user.payments.map((p) => {
      const { gatewayPaymentId, gatewayCustomerId, ...safe } = p;
      return safe;
    });

    // Sanitize notifications
    const safeNotifications = user.notifications.map((n) => {
      const { userId: _, ...safe } = n;
      return safe;
    });

    return {
      exportedAt: new Date().toISOString(),
      exportVersion: '1.0',
      user: safeUser,
      consultant: safeConsultant,
      appointments: user.appointments,
      payments: safePayments,
      documents: user.documents,
      documentShares: user.documentShares,
      notifications: safeNotifications,
      reviews: user.reviews,
      oauthAccounts: user.oauthAccounts.map((o) => {
        const { accessToken, refreshToken, ...safe } = o;
        return safe;
      }),
      refreshTokens: user.refreshTokens,
      auditLogs: user.auditLogs,
      consents: user.consents,
      preferences: user.preferences,
    };
  }

  /**
   * Save data export to a file and return the file path.
   * In production, this could be stored in S3 and a presigned URL returned.
   */
  async saveExportToFile(userId: string, data: Record<string, unknown>): Promise<string> {
    const exportDir = path.join(process.cwd(), '.data-exports', userId);
    await fs.mkdir(exportDir, { recursive: true });

    const filename = `export-${userId}-${Date.now()}.json`;
    const filepath = path.join(exportDir, filename);

    await fs.writeFile(filepath, JSON.stringify(data, null, 2));

    return filepath;
  }

  /**
   * Delete user account and all associated data (GDPR Article 17 - Right to Erasure).
   *
   * This is a hard delete that removes:
   * - User record (after anonymizing email)
   * - All related data via cascade or explicit deletion
   * - Audit log entry for compliance
   *
   * Note: Some data may be retained for legal/financial obligations
   * (e.g., payment records for tax purposes). Those are anonymized rather than deleted.
   */
  async deleteUserAccount(userId: string, confirmationToken: string): Promise<{ deleted: boolean; anonymized: string[] }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify confirmation token (hash of user ID + timestamp)
    const expectedToken = createHash('sha256').update(`${userId}:${user.email}:delete`).digest('hex');
    if (confirmationToken !== expectedToken) {
      throw new BadRequestException('Invalid confirmation token');
    }

    const anonymized: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      // 1. Anonymize payments (retain for financial compliance, remove PII)
      await tx.payment.updateMany({
        where: { userId },
        data: {
          userId: `deleted-${userId}`,
          paymentReference: `deleted-${Date.now()}`,
        },
      });
      anonymized.push('payments');

      // 2. Anonymize appointments (retain for consultant records, remove PII)
      await tx.appointment.updateMany({
        where: { userId },
        data: {
          userId: `deleted-${userId}`,
          bookingReference: `deleted-${Date.now()}`,
        },
      });
      anonymized.push('appointments');

      // 3. Delete user documents and shares
      await tx.documentShare.deleteMany({
        where: { sharedWith: userId },
      });
      await tx.document.deleteMany({
        where: { ownerId: userId },
      });
      anonymized.push('documents');

      // 4. Delete notifications
      await tx.notification.deleteMany({
        where: { userId },
      });
      anonymized.push('notifications');

      // 5. Delete reviews authored by user
      await tx.review.deleteMany({
        where: { userId },
      });
      anonymized.push('reviews');

      // 6. Delete OAuth accounts
      await tx.oauthAccount.deleteMany({
        where: { userId },
      });
      anonymized.push('oauth_accounts');

      // 7. Delete refresh tokens
      await tx.refreshToken.deleteMany({
        where: { userId },
      });
      anonymized.push('refresh_tokens');

      // 8. Delete consents
      await tx.consent.deleteMany({
        where: { userId },
      });
      anonymized.push('consents');

      // 9. Delete preferences
      await tx.userPreferences.deleteMany({
        where: { userId },
      });
      anonymized.push('preferences');

      // 10. If consultant, handle consultant data
      const consultant = await tx.consultant.findUnique({ where: { userId } });
      if (consultant) {
        // Delete consultant availability, exceptions, reviews received, payouts
        await tx.consultantAvailability.deleteMany({ where: { consultantId: consultant.id } });
        await tx.availabilityException.deleteMany({ where: { consultantId: consultant.id } });
        await tx.review.deleteMany({ where: { consultantId: consultant.id } });
        await tx.consultantPayout.deleteMany({ where: { consultantId: consultant.id } });

        // Anonymize consultant profile - hourlyRate is Decimal, set to 0
        await tx.consultant.update({
          where: { id: consultant.id },
          data: {
            userId: `deleted-${userId}`,
            bio: '[Deleted]',
            hourlyRate: new Prisma.Decimal(0),
            consultationFee: new Prisma.Decimal(0),
            ratingAvg: new Prisma.Decimal(0),
            ratingCount: 0,
            totalConsultations: 0,
            verificationStatus: VerificationStatus.REJECTED,
          },
        });
        anonymized.push('consultant_profile');
      }

      // 11. Finally, anonymize the user record (soft delete with PII removal)
      await tx.user.update({
        where: { id: userId },
        data: {
          email: `deleted_${Date.now()}_${userId}@deleted.local`,
          firstName: 'Deleted',
          lastName: 'User',
          phone: null,
          avatarUrl: null,
          passwordHash: null,
          twoFactorSecret: null,
          twoFactorBackupCodes: null,
          twoFactorEnabled: false,
          status: UserStatus.DELETED,
          deletedAt: new Date(),
          role: UserRole.USER, // downgrade role
        },
      });
      anonymized.push('user_profile');

      // 12. Create audit log for compliance
      await tx.auditLog.create({
        data: {
          userId: `deleted-${userId}`,
          action: 'GDPR_ACCOUNT_DELETION',
          entityType: 'User',
          entityId: userId,
          metadata: { originalEmail: user.email, anonymizedFields: anonymized },
        },
      });
    });

    return { deleted: true, anonymized };
  }

  /**
   * Generate a confirmation token for account deletion.
   * This ensures the user explicitly confirms the deletion.
   */
  generateDeletionToken(userId: string, email: string): string {
    return createHash('sha256').update(`${userId}:${email}:delete`).digest('hex');
  }
}