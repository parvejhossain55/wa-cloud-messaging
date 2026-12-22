import { Injectable } from '@nestjs/common';
import type {
  AuthenticationCreds,
  AuthenticationState,
  SignalDataTypeMap,
} from '@whiskeysockets/baileys';
import { PrismaService } from '../prisma/prisma.service';

type BaileysModule = typeof import('@whiskeysockets/baileys');

@Injectable()
export class PostgresAuthStateService {
  // Per-device read cache for Signal keys to keep DB round-trips minimal
  private readonly keyCaches = new Map<string, Map<string, string | null>>();

  constructor(private readonly prisma: PrismaService) {}

  private getCache(deviceId: string): Map<string, string | null> {
    let cache = this.keyCaches.get(deviceId);
    if (!cache) {
      cache = new Map();
      this.keyCaches.set(deviceId, cache);
    }
    return cache;
  }

  async createAuthState(
    deviceId: string,
    baileys: BaileysModule,
  ): Promise<{ state: AuthenticationState; saveCreds: () => Promise<void> }> {
    const { initAuthCreds, BufferJSON, proto } = baileys;
    const cache = this.getCache(deviceId);

    const existingCredsRow = await this.prisma.whatsAppAuthState.findUnique({
      where: { deviceId_keyId: { deviceId, keyId: 'creds' } },
    });

    const creds: AuthenticationCreds = existingCredsRow
      ? JSON.parse(existingCredsRow.data, BufferJSON.reviver)
      : initAuthCreds();

    const saveCreds = async () => {
      const serialized = JSON.stringify(creds, BufferJSON.replacer);
      await this.prisma.whatsAppAuthState.upsert({
        where: { deviceId_keyId: { deviceId, keyId: 'creds' } },
        update: { data: serialized },
        create: { deviceId, keyId: 'creds', data: serialized },
      });
    };

    const state: AuthenticationState = {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(
          type: T,
          ids: string[],
        ): Promise<{ [id: string]: SignalDataTypeMap[T] }> => {
          const result: { [id: string]: SignalDataTypeMap[T] } = {};
          const missingKeyIds: string[] = [];
          const keyIdToRawId = new Map<string, string>();

          for (const id of ids) {
            const keyId = `${type}-${id}`;
            if (cache.has(keyId)) {
              const cached = cache.get(keyId);
              if (cached) {
                let parsed = JSON.parse(cached, BufferJSON.reviver);
                if (type === 'app-state-sync-key' && parsed) {
                  parsed = proto.Message.AppStateSyncKeyData.fromObject(parsed);
                }
                result[id] = parsed;
              }
            } else {
              missingKeyIds.push(keyId);
              keyIdToRawId.set(keyId, id);
            }
          }

          if (missingKeyIds.length > 0) {
            const rows = await this.prisma.whatsAppAuthState.findMany({
              where: {
                deviceId,
                keyId: { in: missingKeyIds },
              },
            });

            const foundMap = new Map(rows.map((r) => [r.keyId, r.data]));

            for (const keyId of missingKeyIds) {
              const rawId = keyIdToRawId.get(keyId)!;
              const dataStr = foundMap.get(keyId) ?? null;
              cache.set(keyId, dataStr);
              if (dataStr) {
                let parsed = JSON.parse(dataStr, BufferJSON.reviver);
                if (type === 'app-state-sync-key' && parsed) {
                  parsed = proto.Message.AppStateSyncKeyData.fromObject(parsed);
                }
                result[rawId] = parsed;
              }
            }
          }

          return result;
        },

        set: async (data) => {
          const ops: Array<ReturnType<typeof this.prisma.whatsAppAuthState.upsert>> = [];
          const deleteKeys: string[] = [];

          for (const category of Object.keys(data)) {
            const entries = data[category as keyof SignalDataTypeMap];
            if (!entries) continue;

            for (const id of Object.keys(entries)) {
              const value = entries[id];
              const keyId = `${category}-${id}`;
              if (value) {
                const serialized = JSON.stringify(value, BufferJSON.replacer);
                cache.set(keyId, serialized);
                ops.push(
                  this.prisma.whatsAppAuthState.upsert({
                    where: { deviceId_keyId: { deviceId, keyId } },
                    update: { data: serialized },
                    create: { deviceId, keyId, data: serialized },
                  }),
                );
              } else {
                cache.set(keyId, null);
                deleteKeys.push(keyId);
              }
            }
          }

          if (ops.length > 0 || deleteKeys.length > 0) {
            await this.prisma.$transaction([
              ...ops,
              ...(deleteKeys.length > 0
                ? [
                    this.prisma.whatsAppAuthState.deleteMany({
                      where: { deviceId, keyId: { in: deleteKeys } },
                    }),
                  ]
                : []),
            ]);
          }
        },
      },
    };

    return { state, saveCreds };
  }

  async clearState(deviceId: string): Promise<void> {
    this.keyCaches.delete(deviceId);
    await this.prisma.whatsAppAuthState
      .deleteMany({ where: { deviceId } })
      .catch(() => {});
  }

  async getDeviceIdsWithSavedCreds(): Promise<Set<string>> {
    const rows = await this.prisma.whatsAppAuthState.findMany({
      where: { keyId: 'creds' },
      select: { deviceId: true },
    });
    return new Set(rows.map((r) => r.deviceId));
  }
}
