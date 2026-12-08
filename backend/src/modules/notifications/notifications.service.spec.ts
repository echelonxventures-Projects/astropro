import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../../database/prisma.service';
import { TemplateService } from './templates/template.service';
import { QueueService } from '../../queue/queue.service';
import { NotificationChannel, NotificationStatus, UserStatus } from '@prisma/client';

const mockPrisma: {
  user: { findUnique: jest.Mock };
  notification: {
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    findFirst: jest.Mock;
  };
  $transaction: jest.Mock;
} = {
  user: { findUnique: jest.fn() },
  notification: {
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockQueueService = {
  addNotification: jest.fn().mockResolvedValue(undefined),
};

const makeConfig = (keys: Record<string, string>) => ({
  get: (path: string, def?: unknown) => keys[path] ?? def,
});

describe('NotificationsService', () => {
  let service: NotificationsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TemplateService, useValue: { render: jest.fn().mockReturnValue('<p>test</p>') } },
        { provide: QueueService, useValue: mockQueueService },
        // No SENDGRID / TWILIO keys: providers must fall back to log-only.
        { provide: ConfigService, useValue: makeConfig({}) },
      ],
    }).compile();
    service = module.get(NotificationsService);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      phone: '+1234567890',
    });
    mockPrisma.notification.create.mockResolvedValue({ id: 'notif-1', status: NotificationStatus.PENDING } as never);
    mockPrisma.notification.update.mockImplementation(({ data }: { data: { status?: string } }) =>
      Promise.resolve({ id: 'notif-1', status: data.status } as never),
    );
  });

  it('queues in-app notifications without any external key', async () => {
    await service.send({
      userId: 'user-1',
      type: 'appointment.reminder',
      title: 'Reminder',
      message: 'Your session starts soon',
      channel: NotificationChannel.IN_APP,
    });

    expect(mockQueueService.addNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'appointment.reminder',
        title: 'Reminder',
        body: 'Your session starts soon',
        channels: ['in_app'],
        priority: 'normal',
      }),
    );
  });

  it('queues email notifications', async () => {
    await service.send({
      userId: 'user-1',
      type: 'payment.receipt',
      title: 'Receipt',
      message: 'Thanks for your payment',
      channel: NotificationChannel.EMAIL,
    });

    expect(mockQueueService.addNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'payment.receipt',
        title: 'Receipt',
        body: 'Thanks for your payment',
        channels: ['email'],
        priority: 'normal',
      }),
    );
  });

  it('reports which channels are configured', () => {
    const channels = service.availableChannels;
    expect(channels).toContain(NotificationChannel.IN_APP);
    expect(channels).not.toContain(NotificationChannel.EMAIL);
    expect(channels).not.toContain(NotificationChannel.SMS);
  });

  it('marks all unread notifications as read', async () => {
    mockPrisma.notification.updateMany.mockResolvedValue({ count: 3 });
    const result = await service.markAllRead('user-1');
    expect(result.markedRead).toBe(3);
  });

  it('queues SMS notifications even when user has no phone (queue will handle it)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-2', email: 'a@b.c', phone: null });

    await service.send({
      userId: 'user-2',
      type: 'otp.login',
      title: 'OTP',
      message: '123456',
      channel: NotificationChannel.SMS,
    });

    expect(mockQueueService.addNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-2',
        type: 'otp.login',
        title: 'OTP',
        body: '123456',
        channels: ['sms'],
        priority: 'normal',
      }),
    );
  });
});