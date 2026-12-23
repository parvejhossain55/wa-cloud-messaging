import { memoryStorage, Options as MulterOptions } from 'multer';
import { MediaType } from '@prisma/client';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/3gpp',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/x-m4a',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
]);

function normalizeMime(mimetype?: string): string {
  if (!mimetype) return '';
  return mimetype.split(';')[0].trim().toLowerCase();
}

export function classifyMediaType(mimetype?: string): MediaType {
  const clean = normalizeMime(mimetype);
  if (!clean) return 'none';
  if (ALLOWED_IMAGE_MIMES.has(clean)) return 'image';
  if (ALLOWED_VIDEO_MIMES.has(clean)) return 'video';
  if (ALLOWED_AUDIO_MIMES.has(clean)) return 'audio';
  if (ALLOWED_DOC_MIMES.has(clean)) return 'document';
  return 'none';
}

export function createMediaMulterOptions(): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: { fileSize: 16 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (classifyMediaType(file.mimetype) !== 'none') {
        return cb(null, true);
      }
      cb(
        new Error(
          'Unsupported file type. Allowed: images, videos (mp4/webm/mov), audio (mp3/ogg/m4a/wav/webm), and documents (pdf/doc/xls/ppt/txt/csv/zip) up to 16MB.',
        ),
      );
    },
  };
}
