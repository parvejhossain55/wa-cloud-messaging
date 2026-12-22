import { memoryStorage, Options as MulterOptions } from 'multer';
import { MediaType } from '@prisma/client';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'application/zip',
]);

export function classifyMediaType(mimetype?: string): MediaType {
  if (!mimetype) return 'none';
  if (ALLOWED_IMAGE_MIMES.has(mimetype)) return 'image';
  if (ALLOWED_DOC_MIMES.has(mimetype)) return 'document';
  return 'none';
}

export function createMediaMulterOptions(): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: { fileSize: 16 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (ALLOWED_IMAGE_MIMES.has(file.mimetype) || ALLOWED_DOC_MIMES.has(file.mimetype)) {
        return cb(null, true);
      }
      cb(
        new Error(
          'Unsupported file type. Allowed: images (jpg/png/webp/gif) and documents (pdf/doc/xls/txt/csv/zip).',
        ),
      );
    },
  };
}
