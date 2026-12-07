import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { existsSync, mkdirSync } from 'fs';

export const multerConfig = (configService: ConfigService): MulterOptions => {
  const allowedTypes = configService.get<string[]>('storage.allowedMimeTypes') ?? [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'image/jpeg',
    'image/png',
    'application/zip',
  ];

  const maxSize = configService.get<number>('storage.maxFileSize') ?? 50 * 1024 * 1024; // 50MB default
  const storagePath = configService.get<string>('documents.storagePath') ?? './uploads';

  // Ensure storage directory exists. Best-effort: in production the app runs
  // as a non-root user and S3-backed deploys never write locally — the
  // documents service enforces encryption/S3 regardless. A failure here must
  // not prevent the app from booting.
  try {
    if (!existsSync(storagePath)) {
      mkdirSync(storagePath, { recursive: true });
    }
  } catch {
    // ignore — upload will surface the error at request time if needed
  }

  return {
    limits: {
      fileSize: maxSize,
      files: 1,
    },
    fileFilter: (_req, file, callback) => {
      if (allowedTypes.includes(file.mimetype)) {
        callback(null, true);
      } else {
        callback(
          new Error(`File type ${file.mimetype} is not allowed. Allowed types: ${allowedTypes.join(', ')}`),
          false,
        );
      }
    },
    storage: diskStorage({
      destination: (_req, _file, callback) => {
        callback(null, storagePath);
      },
      filename: (_req, file, callback) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const ext = extname(file.originalname).toLowerCase();
        callback(null, `${uniqueSuffix}${ext}`);
      },
    }),
  };
};