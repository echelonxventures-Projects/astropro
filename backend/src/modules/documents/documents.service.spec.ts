import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { DocumentsService, UploadedFileData } from './documents.service';
import { PrismaService } from '../../database/prisma.service';
import { QueueService } from '../../queue/queue.service';
import { DocumentStatus } from '@prisma/client';
import { mkdtemp, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const mockPrisma: {
  document: { create: jest.Mock; findUnique: jest.Mock; findFirst: jest.Mock; update: jest.Mock; findMany: jest.Mock; count: jest.Mock };
  user: { findFirst: jest.Mock };
  auditLog: { create: jest.Mock };
  $transaction: jest.Mock;
} = {
  document: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  user: { findFirst: jest.fn() },
  auditLog: { create: jest.fn() },
  $transaction: jest.fn(),
};

const mockQueueService = {
  addDocumentProcessing: jest.fn().mockResolvedValue(undefined),
};

const file = (overrides: Partial<UploadedFileData> = {}): UploadedFileData => ({
  originalname: 'consent.pdf',
  mimetype: 'application/pdf',
  size: 11,
  buffer: Buffer.from('hello world'),
  ...overrides,
});

describe('DocumentsService', () => {
  let service: DocumentsService;
  let storageDir: string;

  const createMock = jest.mocked(mockPrisma.document.create);
  const findUniqueMock = jest.mocked(mockPrisma.document.findUnique);

  const buildModule = async (encryptionKey: string | null, env = 'development'): Promise<TestingModule> => {
    const module = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: QueueService, useValue: mockQueueService },
        {
          provide: ConfigService,
          useValue: {
            get: (path: string, def?: unknown) => {
              if (path === 'documents.encryptionKey') return encryptionKey;
              if (path === 'documents.storagePath') return storageDir;
              if (path === 'storage.allowedMimeTypes') return ['application/pdf', 'image/png'];
              if (path === 'storage.maxFileSize') return 1024 * 1024;
              if (path === 'app.nodeEnv') return env;
              return def;
            },
          },
        },
      ],
    }).compile();
    return module;
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    storageDir = await mkdtemp(join(tmpdir(), 'docs-test-'));
    const module = await buildModule('test-encryption-key-32-bytes-long');
    service = module.get(DocumentsService);
  });

  afterEach(async () => {
    await rm(storageDir, { recursive: true, force: true });
  });

  it('rejects files with a disallowed MIME type', async () => {
    await expect(
      service.uploadDocument('user-1', file({ mimetype: 'application/x-msdownload' }), {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('stores the file encrypted and registers metadata', async () => {
    createMock.mockResolvedValue({ id: 'doc-1', name: 'consent' } as never);

    const doc = await service.uploadDocument('user-1', file(), { name: 'consent' });

    expect(mockPrisma.document.create).toHaveBeenCalledTimes(1);
    const data = mockPrisma.document.create.mock.calls[0][0].data;
    expect(data.encryptionKeyId).toBe('aes-256-gcm');
    expect(data.status).toBe(DocumentStatus.ACTIVE);

    // The object on disk must NOT contain the plaintext.
    const key = data.storageKey as string;
    const onDisk = await import('fs/promises').then((fs) =>
      fs.readFile(join(storageDir, key)),
    );
    expect(onDisk.includes(Buffer.from('hello world'))).toBe(false);
    expect(existsSync(join(storageDir, key))).toBe(true);
  });

  it('round-trips a document through encrypt/decrypt', async () => {
    createMock.mockResolvedValue({ id: 'doc-2', name: 'consent.pdf' } as never);
    findUniqueMock.mockResolvedValue(null);

    const doc = await service.uploadDocument('user-1', file(), {});
    const createdKey = createMock.mock.calls[0][0].data.storageKey as string;
    findUniqueMock.mockResolvedValue({
      id: 'doc-2',
      ownerId: 'user-1',
      storageKey: createdKey,
      mimeType: 'application/pdf',
      sizeBytes: BigInt(11),
      shares: [],
      status: DocumentStatus.ACTIVE,
    } as never);

    const result = await service.downloadDocument('user-1', 'doc-2');
    expect(result.buffer.toString()).toBe('hello world');
  });

  it('denies download for users without a share', async () => {
    findUniqueMock.mockResolvedValue({
      id: 'doc-3',
      ownerId: 'other-user',
      storageKey: 'x/y.pdf',
      mimeType: 'application/pdf',
      sizeBytes: BigInt(3),
      shares: [],
      status: DocumentStatus.ACTIVE,
    } as never);

    await expect(service.downloadDocument('user-1', 'doc-3')).rejects.toThrow();
  });

  it('refuses unencrypted uploads in production', async () => {
    const module = await buildModule(null, 'production');
    const svc = module.get(DocumentsService);

    await expect(
      svc.uploadDocument('user-1', file(), { name: 'consent' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      svc.uploadDocument('user-1', file(), { name: 'consent' }),
    ).rejects.toThrow(/requires encryption in production/);
  });

  it('allows unencrypted uploads in development with a warning', async () => {
    const module = await buildModule(null, 'development');
    const svc = module.get(DocumentsService);
    createMock.mockResolvedValue({ id: 'doc-4', name: 'draft' } as never);

    const doc = await svc.uploadDocument('user-1', file(), { name: 'draft' });
    expect(mockPrisma.document.create).toHaveBeenCalledTimes(1);
    const data = mockPrisma.document.create.mock.calls[0][0].data;
    expect(data.encryptionKeyId).toBe('none');
  });
});