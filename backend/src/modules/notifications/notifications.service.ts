import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, NotificationChannel, NotificationStatus, NotificationPriority } from '@prisma/client';
import {
  ChannelProvider,
  EmailProvider,
  SmsProvider,
  PushProvider,
  InAppProvider,
} from './providers/channel.providers';
import { SendNotificationDto, ListNotificationsQueryDto } from './dto/notification.dto';
import { TemplateService, TemplateData } from './templates/template.service';

export interface CreateNotificationDto {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channels: ('email' | 'push' | 'sms')[];
  isRead: boolean;
}

export interface DeliveryResult {
  channel: string;
  ok: boolean;
  error?: string;
}

/**
 * Notification dispatch.
 *
 * Every message is persisted first (IN_APP is always available), then the
 * external channel is attempted when its provider is configured by
 * environment. Failures are recorded on the row instead of crashing the
 * request, so a missing SENDGRID/TWILIO key degrades to log-only delivery.
 */
@Injectable()
export class NotificationsService {
  private providers: Map<NotificationChannel, ChannelProvider>;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private templateService: TemplateService,
  ) {
    const providers: Array<[NotificationChannel, ChannelProvider]> = [
      [NotificationChannel.EMAIL, new EmailProvider(config)],
      [NotificationChannel.SMS, new SmsProvider(config)],
      [NotificationChannel.PUSH, new PushProvider()],
      [NotificationChannel.IN_APP, new InAppProvider()],
    ];
    this.providers = new Map(providers);
  }

  /** Queue a notification, attempt the channel, and record the outcome. */
  async send(dto: SendNotificationDto) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) throw new NotFoundException('User not found');

    const channel = dto.channel ?? NotificationChannel.IN_APP;
    const notification = await this.prisma.notification.create({
      data: {
        userId: dto.userId,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        channel,
        priority: dto.priority,
        status: NotificationStatus.PENDING,
        metadata: (dto.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });

    const destination =
      channel === NotificationChannel.EMAIL
        ? user.email
        : channel === NotificationChannel.SMS
          ? user.phone ?? ''
          : user.id;

    if (!destination) {
      return this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED, errorMessage: 'No destination for channel' },
      });
    }

    const provider = this.providers.get(channel);
    const result = await provider!.send(destination, dto.title, dto.message, dto.metadata ?? {});

    return this.prisma.notification.update({
      where: { id: notification.id },
      data: result.ok
        ? { status: NotificationStatus.SENT, sentAt: new Date() }
        : { status: NotificationStatus.FAILED, errorMessage: result.error },
    });
  }

  /**
   * Create a notification record for queue processor.
   * Used by NotificationProcessor to persist before sending.
   */
  async create(dto: CreateNotificationDto) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) throw new NotFoundException('User not found');

    // Determine primary channel for the notification record
    const primaryChannel = dto.channels[0]
      ? (dto.channels[0].toUpperCase() as NotificationChannel)
      : NotificationChannel.IN_APP;

    const notification = await this.prisma.notification.create({
      data: {
        userId: dto.userId,
        type: dto.type,
        title: dto.title,
        message: dto.body,
        channel: primaryChannel,
        priority: NotificationPriority.NORMAL,
        status: NotificationStatus.PENDING,
        metadata: (dto.data ?? {}) as Prisma.InputJsonValue,
        readAt: dto.isRead ? new Date() : null,
      },
    });

    return notification;
  }

  /**
   * Update notification with delivery status from queue processor.
   * Stores per-channel delivery results in metadata.
   */
  async updateDeliveryStatus(notificationId: string, results: DeliveryResult[]) {
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: results.some(r => r.ok) ? NotificationStatus.SENT : NotificationStatus.FAILED,
        sentAt: results.some(r => r.ok) ? new Date() : null,
        metadata: {
          deliveryResults: results,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /**
   * Send a templated email notification.
   * Uses Handlebars templates for rich HTML emails.
   */
  async sendTemplatedEmail(
    userId: string,
    templateName: string,
    templateData: TemplateData,
    options?: {
      subject?: string;
      channel?: NotificationChannel;
      priority?: NotificationPriority;
      metadata?: Record<string, unknown>;
    },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.email) {
      throw new BadRequestException('User has no email address');
    }

    // Render the template
    let html: string;
    let subject: string;

    switch (templateName) {
      case 'welcome':
        html = this.templateService.renderWelcome(templateData);
        subject = options?.subject ?? `Welcome to ${this.templateService.getDefaultData().platformName}!`;
        break;
      case 'password-reset':
        html = this.templateService.renderPasswordReset(templateData);
        subject = options?.subject ?? 'Reset your password';
        break;
      case 'appointment-reminder':
        html = this.templateService.renderAppointmentReminder(templateData);
        subject = options?.subject ?? `Appointment reminder: ${templateData.timeUntilAppointment} until your appointment`;
        break;
      case 'booking-confirmation':
        html = this.templateService.renderBookingConfirmation(templateData);
        subject = options?.subject ?? 'Appointment confirmed';
        break;
      case 'payment-receipt':
        html = this.templateService.renderPaymentReceipt(templateData);
        subject = options?.subject ?? 'Payment receipt';
        break;
      default:
        throw new BadRequestException(`Unknown template: ${templateName}`);
    }

    const channel = options?.channel ?? NotificationChannel.EMAIL;
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type: templateName.toUpperCase(),
        title: subject,
        message: html, // Store HTML in message for email
        channel,
        priority: options?.priority ?? NotificationPriority.NORMAL,
        status: NotificationStatus.PENDING,
        metadata: (options?.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });

    const emailProvider = this.providers.get(NotificationChannel.EMAIL) as EmailProvider;
    if (!emailProvider) {
      return this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED, errorMessage: 'Email provider not available' },
      });
    }

    // Use the enhanced send method with HTML
    const result = await emailProvider.sendHtml(user.email, subject, html, options?.metadata ?? {});

    return this.prisma.notification.update({
      where: { id: notification.id },
      data: result.ok
        ? { status: NotificationStatus.SENT, sentAt: new Date() }
        : { status: NotificationStatus.FAILED, errorMessage: result.error },
    });
  }

  /**
   * Send a templated SMS notification.
   * Uses Handlebars templates for SMS messages.
   */
  async sendTemplatedSms(
    userId: string,
    templateName: string,
    templateData: TemplateData,
    options?: {
      channel?: NotificationChannel;
      priority?: NotificationPriority;
      metadata?: Record<string, unknown>;
    },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.phone) {
      throw new BadRequestException('User has no phone number');
    }

    // Render the template
    let message: string;

    switch (templateName) {
      case 'appointment-reminder':
        message = this.templateService.renderAppointmentReminderSms(templateData);
        break;
      case 'booking-confirmation':
        message = this.templateService.renderBookingConfirmationSms(templateData);
        break;
      case 'payment-receipt':
        message = this.templateService.renderPaymentReceiptSms(templateData);
        break;
      default:
        throw new BadRequestException(`Unknown SMS template: ${templateName}`);
    }

    const channel = options?.channel ?? NotificationChannel.SMS;
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type: templateName.toUpperCase(),
        title: message.substring(0, 100), // Short title for SMS
        message,
        channel,
        priority: options?.priority ?? NotificationPriority.NORMAL,
        status: NotificationStatus.PENDING,
        metadata: (options?.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });

    const smsProvider = this.providers.get(NotificationChannel.SMS) as SmsProvider;
    if (!smsProvider) {
      return this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED, errorMessage: 'SMS provider not available' },
      });
    }

    const result = await smsProvider.send(user.phone, '', message, options?.metadata ?? {});

    return this.prisma.notification.update({
      where: { id: notification.id },
      data: result.ok
        ? { status: NotificationStatus.SENT, sentAt: new Date() }
        : { status: NotificationStatus.FAILED, errorMessage: result.error },
    });
  }

  /**
   * Send both email and SMS for important notifications.
   * Falls back gracefully if one channel is not configured.
   */
  async sendTemplatedMultiChannel(
    userId: string,
    templateName: string,
    templateData: TemplateData,
    options?: {
      emailSubject?: string;
      channels?: NotificationChannel[];
      priority?: NotificationPriority;
      metadata?: Record<string, unknown>;
    },
  ) {
    const channels = options?.channels ?? [NotificationChannel.EMAIL, NotificationChannel.SMS];
    const results: Record<string, { ok: boolean; error?: string }> = {};

    // Send email if requested
    if (channels.includes(NotificationChannel.EMAIL)) {
      try {
        await this.sendTemplatedEmail(userId, templateName, templateData, {
          subject: options?.emailSubject,
          priority: options?.priority,
          metadata: options?.metadata,
        });
        results.email = { ok: true };
      } catch (err) {
        results.email = { ok: false, error: (err as Error).message };
      }
    }

    // Send SMS if requested
    if (channels.includes(NotificationChannel.SMS)) {
      try {
        await this.sendTemplatedSms(userId, templateName, templateData, {
          priority: options?.priority,
          metadata: options?.metadata,
        });
        results.sms = { ok: true };
      } catch (err) {
        results.sms = { ok: false, error: (err as Error).message };
      }
    }

    return results;
  }

  /** Broadcast one notification to many users (e.g. appointment updates). */
  async sendBulk(userIds: string[], dto: Omit<SendNotificationDto, 'userId'>) {
    const results = await Promise.allSettled(
      userIds.map((userId) => this.send({ ...dto, userId })),
    );
    return {
      sent: results.filter((r) => r.status === 'fulfilled').length,
      failed: results.filter((r) => r.status === 'rejected').length,
    };
  }

  async listUserNotifications(userId: string, query: ListNotificationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.unreadOnly ? { readAt: null } : {}),
    };
    const [items, total, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items, total, unread, page, limit, pages: Math.ceil(total / limit) };
  }

  async markRead(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!notification) throw new NotFoundException('Notification not found');
    if (notification.readAt) return notification;
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { markedRead: count };
  }

  /** Which channels can actually deliver right now (config-driven). */
  get availableChannels(): NotificationChannel[] {
    return Array.from(this.providers.entries())
      .filter(([, p]) => p.isConfigured())
      .map(([channel]) => channel);
  }
}