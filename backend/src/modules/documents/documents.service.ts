import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, DocumentStatus, AccessLevel, UserStatus } from '@prisma/client';
import { createCipheriv, createDecipheriv, randomBytes, createHash, createSign } from 'crypto';
import { extname } from 'path';
import { mkdir, writeFile, readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { ShareDocumentDto, ListDocumentsQueryDto } from './dto/document.dto';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost, PresignedPost } from '@aws-sdk/s3-presigned-post';
import { QueueService } from '../../queue/queue.service';

/** Shape of the file object produced by FileInterceptor (multer). */
export interface UploadedFileData {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/**
 * Document storage with at-rest encryption.
 *
 * - When AWS_S3_BUCKET + credentials are configured, files go to S3 with
 *   SSE (encryptionKeyId records the scheme). When not configured, files are
 *   stored on the local disk (DOCUMENTS_STORAGE_PATH) encrypted with a key
 *   from DOCUMENTS_ENCRYPTION_KEY. Both paths are env-driven; nothing is
 *   hard-coded.
 * - MIME type and size limits come from the storage config.
 */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private queueService: QueueService,
  ) {}

  private get s3Enabled(): boolean {
    return Boolean(
      this.config.get<string>('storage.awsS3Bucket') &&
        this.config.get<string>('storage.awsAccessKeyId') &&
        this.config.get<string>('storage.awsSecretAccessKey'),
    );
  }

  private get encryptionKey(): Buffer | null {
    const raw = this.config.get<string>('documents.encryptionKey');
    if (!raw) return null;
    return createHash('sha256').update(raw).digest(); // 32 bytes from any-length key
  }

  private get storagePath(): string {
    return this.config.get<string>('documents.storagePath') || join(process.cwd(), '.documents');
  }

  private get cdnEnabled(): boolean {
    return this.config.get<boolean>('cdn.enabled') ?? false;
  }

  private get cdnProvider(): string {
    return this.config.get<string>('cdn.provider') ?? 'cloudfront';
  }

  private get cdnDomain(): string {
    return this.config.get<string>('cdn.domain') ?? '';
  }

  private get cdnSignedUrls(): boolean {
    return this.config.get<boolean>('cdn.signedUrls') ?? true;
  }

  private get cdnSignedUrlExpiration(): number {
    return this.config.get<number>('cdn.signedUrlExpiration') ?? 3600;
  }

  private get cdnKeyPairId(): string {
    return this.config.get<string>('cdn.keyPairId') ?? '';
  }

  private get cdnPrivateKey(): string {
    return this.config.get<string>('cdn.privateKey') ?? '';
  }

  /** Store an uploaded file and register it for its owner. */
  async uploadDocument(
    ownerId: string,
    file: UploadedFileData,
    meta: { name?: string; appointmentId?: string },
  ) {
    const allowedTypes = this.config.get<string[]>('storage.allowedMimeTypes') ?? [];
    const maxSize = this.config.get<number>('storage.maxFileSize') ?? 50 * 1024 * 1024;

    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(`File type ${file.mimetype} is not allowed`);
    }
    if (file.size > maxSize) {
      throw new BadRequestException(`File exceeds the maximum size of ${maxSize} bytes`);
    }

    // In production, refuse to store anything unencrypted.
    if (!this.s3Enabled && !this.encryptionKey) {
      const env = this.config.get<string>('app.nodeEnv') ?? 'development';
      if (env === 'production') {
        throw new BadRequestException(
          'Document storage requires encryption in production: set DOCUMENTS_ENCRYPTION_KEY or configure S3 SSE',
        );
      }
      this.logger.warn(
        'DOCUMENTS_ENCRYPTION_KEY is not set — storing files UNENCRYPTED (development only)',
      );
    }

    const checksum = createHash('sha256').update(file.buffer).digest('hex');
    const extension = extname(file.originalname).slice(0, 10).toLowerCase() || '.bin';
    const storageKey = `${ownerId}/${randomBytes(16).toString('hex')}${extension}`;

    const buffer = this.encrypt(file.buffer);
    const encryptionKeyId = this.s3Enabled ? 's3:sse' : this.encryptionKey ? 'aes-256-gcm' : 'none';
    await this.putObject(storageKey, buffer);

    const document = await this.prisma.document.create({
      data: {
        ownerId,
        appointmentId: meta.appointmentId,
        name: meta.name || file.originalname,
        storageKey,
        mimeType: file.mimetype,
        sizeBytes: BigInt(file.size),
        extension,
        encryptionKeyId,
        checksum,
        status: DocumentStatus.ACTIVE,
      },
    });

    // Queue document processing jobs
    await this.queueDocumentProcessing(document.id, file.mimetype, storageKey);

    return document;
  }

  /**
   * Queue document processing jobs for a newly uploaded document.
   * Adds jobs for thumbnail generation, virus scan, and OCR based on mime type.
   */
  private async queueDocumentProcessing(documentId: string, mimeType: string, storageKey: string): Promise<void> {
    // Always queue virus scan
    await this.queueService.addDocumentProcessing({
      documentId,
      action: 'virus-scan',
      filePath: storageKey,
      mimeType,
    });

    // Queue thumbnail generation for images and PDFs
    if (mimeType.startsWith('image/') || mimeType === 'application/pdf') {
      await this.queueService.addDocumentProcessing({
        documentId,
        action: 'generate-thumbnail',
        filePath: storageKey,
        mimeType,
      });
    }

    // Queue OCR for PDFs and images
    if (mimeType === 'application/pdf' || mimeType === 'image/png' || mimeType === 'image/jpeg') {
      await this.queueService.addDocumentProcessing({
        documentId,
        action: 'ocr',
        filePath: storageKey,
        mimeType,
      });
    }

    this.logger.log(`Queued document processing jobs for ${documentId} (${mimeType})`);
  }

  /**
   * Generate a presigned POST URL for direct-to-S3 upload.
   * Returns the URL and fields needed for the frontend to upload directly.
   */
  async getPresignedUploadUrl(
    ownerId: string,
    options: {
      fileName: string;
      mimeType: string;
      maxSize: number;
      appointmentId?: string;
    },
  ): Promise<{ url: string; fields: Record<string, string>; storageKey: string; documentId: string }> {
    if (!this.s3Enabled) {
      throw new BadRequestException('S3 is not configured. Use the regular upload endpoint.');
    }

    const allowedTypes = this.config.get<string[]>('storage.allowedMimeTypes') ?? [];
    const maxSize = this.config.get<number>('storage.maxFileSize') ?? 50 * 1024 * 1024;

    if (!allowedTypes.includes(options.mimeType)) {
      throw new BadRequestException(`File type ${options.mimeType} is not allowed`);
    }
    if (options.maxSize > maxSize) {
      throw new BadRequestException(`File exceeds the maximum size of ${maxSize} bytes`);
    }

    const extension = extname(options.fileName).slice(0, 10).toLowerCase() || '.bin';
    const storageKey = `${ownerId}/${randomBytes(16).toString('hex')}${extension}`;

    // Create document record first (pending upload)
    const document = await this.prisma.document.create({
      data: {
        ownerId,
        appointmentId: options.appointmentId,
        name: options.fileName,
        storageKey,
        mimeType: options.mimeType,
        sizeBytes: BigInt(options.maxSize), // Will be updated after upload
        extension,
        encryptionKeyId: 's3:sse',
        checksum: 'pending', // Will be updated after upload
        status: DocumentStatus.ACTIVE,
      },
    });

    const s3Client = new S3Client({
      region: this.config.get<string>('storage.awsRegion') ?? 'us-east-1',
      credentials: {
        accessKeyId: this.config.get<string>('storage.awsAccessKeyId') ?? '',
        secretAccessKey: this.config.get<string>('storage.awsSecretAccessKey') ?? '',
      },
    });

    const bucket = this.config.get<string>('storage.awsS3Bucket') ?? '';
    const expiresIn = 3600; // 1 hour

    const presignedPost: PresignedPost = await createPresignedPost(s3Client, {
      Bucket: bucket,
      Key: storageKey,
      Conditions: [
        ['content-length-range', 0, options.maxSize],
        ['starts-with', '$Content-Type', options.mimeType],
      ],
      Fields: {
        'Content-Type': options.mimeType,
        'x-amz-server-side-encryption': this.config.get<boolean>('storage.awsS3Encryption')
          ? 'aws:kms'
          : 'AES256',
      },
      Expires: expiresIn,
    });

    return {
      url: presignedPost.url,
      fields: presignedPost.fields,
      storageKey,
      documentId: document.id,
    };
  }

  /**
   * Confirm document upload completion (called by frontend after direct S3 upload).
   * Updates the document record with actual size and checksum.
   */
  async confirmUpload(
    ownerId: string,
    documentId: string,
    options: { size: number; checksum: string },
  ) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, ownerId },
    });
    if (!doc) throw new NotFoundException('Document not found');

    const updated = await this.prisma.document.update({
      where: { id: documentId },
      data: {
        sizeBytes: BigInt(options.size),
        checksum: options.checksum,
      },
    });

    // Queue document processing jobs after confirmation
    await this.queueDocumentProcessing(documentId, doc.mimeType, doc.storageKey);

    return updated;
  }

  /**
   * Get a CDN signed URL for document download (alternative to direct streaming).
   * Used when CDN is configured for better performance and caching.
   */
  async getCdnDownloadUrl(userId: string, documentId: string): Promise<{ url: string; expiresAt: Date } | null> {
    const doc = await this.getAccessibleDocument(userId, documentId, AccessLevel.DOWNLOAD);

    if (!this.cdnEnabled || !this.cdnDomain) {
      return null; // CDN not configured, fallback to direct download
    }

    // For CloudFront signed URLs
    if (this.cdnProvider === 'cloudfront' && this.cdnKeyPairId && this.cdnPrivateKey) {
      const expiration = new Date(Date.now() + this.cdnSignedUrlExpiration * 1000);
      const policy = {
        Statement: [
          {
            Resource: `https://${this.cdnDomain}/${doc.storageKey}`,
            Condition: {
              DateLessThan: {
                'AWS:EpochTime': Math.floor(expiration.getTime() / 1000),
              },
            },
          },
        ],
      };
      const policyBase64 = Buffer.from(JSON.stringify(policy)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

      const signer = createSign('RSA-SHA1');
      signer.update(policyBase64);
      const signature = signer.sign(this.cdnPrivateKey, 'base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

      const signedUrl = `https://${this.cdnDomain}/${doc.storageKey}?Policy=${policyBase64}&Signature=${signature}&Key-Pair-Id=${this.cdnKeyPairId}`;

      return { url: signedUrl, expiresAt: expiration };
    }

    // For Cloudflare R2 or generic S3-compatible with presigned URLs
    if (this.s3Enabled) {
      try {
        const { S3Client: S3ClientPresigned, GetObjectCommand: GetObjectCommandPresigned } = require('@aws-sdk/client-s3');
        const { getSignedUrl: getSignedUrlPresigned } = require('@aws-sdk/s3-request-presigner');

        const s3Client = new S3ClientPresigned({
          region: this.config.get<string>('storage.awsRegion') ?? 'us-east-1',
          credentials: {
            accessKeyId: this.config.get<string>('storage.awsAccessKeyId') ?? '',
            secretAccessKey: this.config.get<string>('storage.awsSecretAccessKey') ?? '',
          },
        });

        const command = new GetObjectCommandPresigned({
          Bucket: this.config.get<string>('storage.awsS3Bucket') ?? '',
          Key: doc.storageKey,
        });

        const signedUrl = await getSignedUrlPresigned(s3Client, command, { expiresIn: this.cdnSignedUrlExpiration });
        return { url: signedUrl, expiresAt: new Date(Date.now() + this.cdnSignedUrlExpiration * 1000) };
      } catch (err) {
        this.logger.warn(`Failed to generate presigned S3 URL: ${(err as Error).message}`);
      }
    }

    return null;
  }

  /** Download a document the user owns or has been granted access to. */
  async downloadDocument(userId: string, documentId: string, ip?: string, ua?: string) {
    const doc = await this.getAccessibleDocument(userId, documentId, AccessLevel.DOWNLOAD);

    const encrypted = await this.getObject(doc.storageKey);
    const buffer = this.decrypt(encrypted);

    return {
      document: {
        id: doc.id,
        name: doc.name,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
      },
      buffer,
    };
  }

  /** Share a document with another user at a given access level. */
  async shareDocument(ownerId: string, documentId: string, dto: ShareDocumentDto) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, ownerId, status: DocumentStatus.ACTIVE },
    });
    if (!doc) throw new NotFoundException('Document not found');

    const recipient = await this.prisma.user.findFirst({
      where: {
        OR: [{ id: dto.sharedWith }, { email: dto.sharedWith }],
        status: UserStatus.ACTIVE,
      },
    });
    if (!recipient) throw new BadRequestException('Recipient not found or inactive');
    if (recipient.id === ownerId) throw new BadRequestException('Cannot share a document with yourself');

    const share = await this.prisma.documentShare.upsert({
      where: { documentId_sharedWith: { documentId, sharedWith: recipient.id } },
      create: {
        documentId,
        sharedBy: ownerId,
        sharedWith: recipient.id,
        accessLevel: dto.accessLevel ?? AccessLevel.VIEW,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
      update: {
        accessLevel: dto.accessLevel ?? AccessLevel.VIEW,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });

    await this.audit(ownerId, 'document.share', 'document', documentId, { sharedWith: recipient.id });
    return share;
  }

  async listUserDocuments(userId: string, query: ListDocumentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const ownedWhere: Prisma.DocumentWhereInput = {
      status: { not: DocumentStatus.DELETED },
      ownerId: userId,
    };
    const sharedWhere: Prisma.DocumentWhereInput = {
      status: { not: DocumentStatus.DELETED },
      shares: {
        some: {
          sharedWith: userId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      },
    };
    const where: Prisma.DocumentWhereInput = { OR: [ownedWhere, sharedWhere] };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.document.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, name: true, mimeType: true, sizeBytes: true, extension: true,
          status: true, version: true, createdAt: true, ownerId: true, appointmentId: true,
        },
      }),
      this.prisma.document.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  /** Soft-delete (mark DELETED) — the object stays until a retention job removes it. */
  async deleteDocument(userId: string, documentId: string) {
    const doc = await this.prisma.document.findFirst({ where: { id: documentId, ownerId: userId } });
    if (!doc) throw new NotFoundException('Document not found');

    await this.prisma.document.update({
      where: { id: documentId },
      data: { status: DocumentStatus.DELETED, isLatest: false },
    });
    await this.audit(userId, 'document.delete', 'document', documentId, {});
    return { deleted: true };
  }

  private async getAccessibleDocument(userId: string, documentId: string, level: AccessLevel) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { shares: true },
    });
    if (!doc || doc.status === DocumentStatus.DELETED) throw new NotFoundException('Document not found');

    if (doc.ownerId === userId) return doc;

    const share = doc.shares.find(
      (s) =>
        s.sharedWith === userId &&
        (!s.expiresAt || s.expiresAt > new Date()) &&
        (s.accessLevel === AccessLevel.DOWNLOAD || level === AccessLevel.VIEW),
    );
    if (!share) throw new NotFoundException('Document not found');
    return doc;
  }

  private encrypt(buffer: Buffer): Buffer {
    const key = this.encryptionKey;
    if (!key) return buffer; // no key configured: store as-is (local dev)
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(buffer), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), enc]);
  }

  private decrypt(buffer: Buffer): Buffer {
    const key = this.encryptionKey;
    if (!key) return buffer;
    const iv = buffer.subarray(0, 12);
    const tag = buffer.subarray(12, 28);
    const enc = buffer.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]);
  }

  private async putObject(storageKey: string, buffer: Buffer): Promise<void> {
    if (this.s3Enabled) {
      try {
        const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
        const client = new S3Client({
          region: this.config.get<string>('storage.awsRegion'),
          credentials: {
            accessKeyId: this.config.get<string>('storage.awsAccessKeyId'),
            secretAccessKey: this.config.get<string>('storage.awsSecretAccessKey'),
          },
        });
        await client.send(
          new PutObjectCommand({
            Bucket: this.config.get<string>('storage.awsS3Bucket'),
            Key: storageKey,
            Body: buffer,
            ServerSideEncryption: this.config.get<boolean>('storage.awsS3Encryption')
              ? 'aws:kms'
              : 'AES256',
          }),
        );
        return;
      } catch (err) {
        this.logger.error(`S3 upload failed: ${(err as Error).message}`);
        throw new BadRequestException('Storage upload failed');
      }
    }
    const dir = join(this.storagePath, storageKey.split('/')[0]);
    if (!existsSync(dir)) await mkdir(dir, { recursive: true });
    await writeFile(join(this.storagePath, storageKey), buffer);
  }

  private async getObject(storageKey: string): Promise<Buffer> {
    if (this.s3Enabled) {
      try {
        const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
        const client = new S3Client({
          region: this.config.get<string>('storage.awsRegion'),
          credentials: {
            accessKeyId: this.config.get<string>('storage.awsAccessKeyId'),
            secretAccessKey: this.config.get<string>('storage.awsSecretAccessKey'),
          },
        });
        const res = await client.send(
          new GetObjectCommand({ Bucket: this.config.get<string>('storage.awsS3Bucket'), Key: storageKey }),
        );
        return Buffer.from(await res.Body.transformToByteArray());
      } catch (err) {
        this.logger.error(`S3 download failed: ${(err as Error).message}`);
        throw new NotFoundException('Document content unavailable');
      }
    }
    const full = join(this.storagePath, storageKey);
    if (!existsSync(full)) throw new NotFoundException('Document content unavailable');
    return readFile(full);
  }

  private async audit(userId: string, action: string, entityType: string, entityId: string, values: object) {
    await this.prisma.auditLog.create({
      data: {
        userId,
        action,
        entityType,
        entityId,
        newValues: values as Prisma.InputJsonValue,
      },
    });
  }

  /**
   * Update document processing status.
   * Adds processing metadata to the document record.
   */
  async updateProcessingStatus(
    documentId: string,
    action: string,
    status: 'completed' | 'failed',
    error?: string,
  ) {
    return this.prisma.document.update({
      where: { id: documentId },
      data: {
        metadata: {
          processing: {
            action,
            status,
            error,
            processedAt: new Date().toISOString(),
          },
        } as Prisma.InputJsonValue,
      },
    });
  }

  /**
   * Update document with arbitrary fields.
   * Used by queue processors for status updates.
   */
  async update(documentId: string, data: Record<string, any>) {
    return this.prisma.document.update({
      where: { id: documentId },
      data: data as Prisma.DocumentUpdateInput,
    });
  }
}