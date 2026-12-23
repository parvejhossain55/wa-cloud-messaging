import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { Readable } from 'node:stream';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService) {
    const endpoint = this.config.get<string>('S3_ENDPOINT', 'http://127.0.0.1:9000');
    const region = this.config.get<string>('S3_REGION', 'us-east-1');
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY', 'minioadmin');
    const secretAccessKey = this.config.get<string>('S3_SECRET_KEY', 'minioadmin123');
    const forcePathStyle =
      this.config.get<string>('S3_FORCE_PATH_STYLE', 'true').toLowerCase() !== 'false';

    this.bucket = this.config.get<string>('S3_BUCKET', 'wa-cloud-media');

    this.client = new S3Client({
      region,
      endpoint: endpoint || undefined,
      forcePathStyle,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  async onModuleInit() {
    for (let attempt = 1; attempt <= 6; attempt++) {
      try {
        await this.ensureBucket();
        return;
      } catch (err) {
        if (attempt === 6) {
          this.logger.warn(`S3/MinIO bucket check skipped on startup: ${(err as Error).message}`);
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Created S3 bucket "${this.bucket}"`);
    }
  }

  async ping(): Promise<boolean> {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    return true;
  }

  async uploadBuffer(
    userId: string,
    buffer: Buffer,
    originalName: string,
    contentType = 'application/octet-stream',
    prefix = 'inbound',
  ): Promise<{ key: string; originalName: string }> {
    const ext = path
      .extname(originalName || '')
      .replace(/[^a-zA-Z0-9.]/g, '')
      .slice(0, 10);
    const id = crypto.randomBytes(8).toString('hex');
    const key = `tenants/${userId}/${prefix}/${Date.now()}-${id}${ext}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType || 'application/octet-stream',
      }),
    );

    return {
      key,
      originalName: originalName || path.basename(key),
    };
  }

  async uploadFile(
    userId: string,
    file: Express.Multer.File,
  ): Promise<{ key: string; originalName: string }> {
    const ext = path
      .extname(file.originalname || '')
      .replace(/[^a-zA-Z0-9.]/g, '')
      .slice(0, 10);
    const id = crypto.randomBytes(8).toString('hex');
    const key = `tenants/${userId}/${Date.now()}-${id}${ext}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype || 'application/octet-stream',
      }),
    );

    return {
      key,
      originalName: file.originalname || path.basename(key),
    };
  }

  async getObject(key: string): Promise<{ buffer: Buffer; contentType: string }> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );

    if (!res.Body) {
      throw new Error(`Empty object body for storage key: ${key}`);
    }

    let buffer: Buffer;
    if (typeof (res.Body as any).transformToByteArray === 'function') {
      const bytes = await (res.Body as any).transformToByteArray();
      buffer = Buffer.from(bytes);
    } else {
      const chunks: Buffer[] = [];
      for await (const chunk of res.Body as Readable) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      buffer = Buffer.concat(chunks);
    }

    return {
      buffer,
      contentType: res.ContentType || 'application/octet-stream',
    };
  }

  async getBuffer(key: string): Promise<Buffer> {
    const { buffer } = await this.getObject(key);
    return buffer;
  }

  async deleteObject(key: string): Promise<void> {
    if (!key) return;
    await this.client
      .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
      .catch((err) => {
        this.logger.warn(`Failed deleting S3 object ${key}: ${(err as Error).message}`);
      });
  }
}
