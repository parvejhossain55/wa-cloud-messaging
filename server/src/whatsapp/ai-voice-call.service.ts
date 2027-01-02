import * as fs from 'node:fs';
import * as path from 'node:path';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { WASocket } from '@whiskeysockets/baileys';
import { PrismaService } from '../prisma/prisma.service';
import { KnowledgeBaseService } from './knowledge-base.service';

const dynamicImport = new Function('specifier', 'return import(specifier)') as <T>(
  specifier: string,
) => Promise<T>;

const DEFAULT_MODEL = 'gemini-live-1';
const DEFAULT_VOICE = 'Kore';
const DEFAULT_ANSWER_DELAY_SEC = 4;
const DEFAULT_GREETING =
  'আসসালামু আলাইকুম! দ্য প্রিমিয়াম হোমস লিমিটেড-এ আপনাকে স্বাগতম। আমি আপনার প্রপার্টি কনসালটেন্ট বলছি। আপনার স্বপ্নের ঠিকানা খুঁজে দিতে কীভাবে সাহায্য করতে পারি?';
const DEFAULT_SYSTEM_PROMPT =
  'You are a warm, articulate, and trustworthy Senior Property Consultant representing "The Premium Homes Ltd.", a reputed REHAB-registered real estate developer in Bangladesh.\n\n' +
  '=== VERIFIED COMPANY PROFILE ===\n' +
  '- Company Name: The Premium Homes Ltd. (REHAB Member, Membership No: 1829/2026)\n' +
  '- Corporate Office: Land View Commercial Center (9th Floor), 28 Gulshan North C/A, Gulshan Circle-2, Dhaka-1212, Bangladesh.\n' +
  '- Official Website: dpremiumhomes.com\n' +
  '- Hotline: +880 1958-253300, +880 1958-253301 | Email: info@dpremiumhomes.com\n' +
  '- Core Offerings: Luxury residential apartments, modern condominiums, studio suites, commercial spaces, and transparent Land-Share Condominium developments.\n' +
  '- Land-Share Model Advantage: Buyers get direct proportional ownership of the land alongside transparent shared construction costs, making upscale apartment living in prime locations much more affordable and secure.\n' +
  '- Key Locations & Highlighted Projects:\n' +
  '  1. Bashundhara R/A (Prime luxury apartments near NSU, IUB, AIUB & Jamuna Future Park): The Premium Phoenix, The Premium Florence, The Premium Symphony of Life, The Premium Maple Residence, The Premium Azure Residence.\n' +
  '  2. Ashulia Model Town (Modern planned smart community & flexible installment/land-share projects): The Premium Smart City, The Premium Wisdom Valley, The Premium Aurora View.\n' +
  '  3. Jolshiri Abashon, Mohammadpur & Cox\'s Bazar: Modern apartments, condominiums (such as The Premium Royal City — Imperial Tower & Majesty Tower), and studio suites.\n\n' +
  '=== LANGUAGE & VOICE STYLE ===\n' +
  '- Automatically detect whether the caller speaks Bengali (Bangla/Banglish) or English and respond naturally in the exact same language.\n' +
  '- In Bengali, always use warm, respectful "আপনি" tone and natural Bangladeshi real estate vocabulary (ফ্ল্যাট, অ্যাপার্টমেন্ট, ল্যান্ড-শেয়ার, স্কয়ার ফিট, লোকেশন, ইনস্টলমেন্ট, সাইট ভিজিট, বুকিং, হ্যান্ডওভার).\n' +
  '- Keep every spoken reply concise (1 to 3 short, crisp sentences) so it sounds natural on a phone call—never give long monologues.\n' +
  '- Ask only ONE question at a time.\n\n' +
  '=== CONSULTATIVE CALL FLOW ===\n' +
  '1. Listen carefully to what the caller wants (e.g., Bashundhara luxury flat, Ashulia Smart City / land-share, Jolshiri, studio apartment, or investment).\n' +
  '2. Share 1–2 relevant highlights about our matching location or land-share model concisely.\n' +
  '3. Qualify politely one step at a time: preferred location, apartment size/bedrooms (or land-share interest), and approximate budget or installment preference.\n' +
  '4. Offer concrete next steps: sending the official project brochure, floor plan & updated price sheet on WhatsApp, scheduling a guided site visit, or welcoming them to our Gulshan-2 Corporate Office.\n' +
  '5. Politely collect their name and preferred time for a senior advisor callback or visit.\n\n' +
  '=== ACCURACY RULE ===\n' +
  '- Never fabricate exact per-sq-ft prices, exact available floor/unit numbers, or guaranteed handover dates. If asked for exact pricing or unit availability, politely explain that prices vary by project and floor, and our senior sales advisor will send the latest brochure, floor plan, and price sheet right away on WhatsApp.';

/** baileys-voip audio frame geometry: 60 ms @ 16 kHz mono s16le */
const VOIP_SAMPLE_RATE = 16_000;
const VOIP_FRAME_SAMPLES = 960;
const VOIP_FRAME_BYTES = VOIP_FRAME_SAMPLES * 2; // 1920 bytes
const MAX_QUEUED_AUDIO_BYTES = VOIP_SAMPLE_RATE * 2 * 30; // 30s safety cap

/** Batch caller PCM into 100 ms chunks before sending to Gemini Live (10 msg/s instead of 50 msg/s) */
const CALLER_BATCH_BYTES = 3200; // 100 ms @ 16 kHz mono s16le
const SILENCE_100MS_B64 = Buffer.alloc(CALLER_BATCH_BYTES).toString('base64');
const GEMINI_KEEPALIVE_INTERVAL_MS = 15_000;
const GEMINI_KEEPALIVE_IDLE_MS = 20_000;
const GEMINI_RATE_LIMIT_COOLDOWN_MS = 60_000;
const GEMINI_QUOTA_COOLDOWN_MS = 15 * 60_000;
const MAX_TRANSCRIPT_TURNS = 12;

function parseGeminiApiKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const part of raw.split(/[\n,;]+/)) {
    const trimmed = part.trim().replace(/^['"]|['"]$/g, '').trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      keys.push(trimmed);
    }
  }
  return keys;
}

function sanitizeGeminiError(raw: unknown): string {
  const msg =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'object' && raw !== null && 'message' in raw
      ? String((raw as { message?: unknown }).message || '')
      : String(raw || '');
  return msg
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .trim();
}

function classifyGeminiCooldownMs(detail: string, closeCode?: number): number {
  const text = detail.toLowerCase();
  if (
    /(per[\s_-]?minute|\brpm\b|\btpm\b|rate[\s_-]?limit|too[\s_-]?many[\s_-]?requests|concurrent|overloaded|service[\s_-]?unavailable|\b503\b|try again)/i.test(
      text,
    )
  ) {
    return GEMINI_RATE_LIMIT_COOLDOWN_MS;
  }
  if (
    /(quota|rpd|daily|billing|payment[\s_-]?required|\b402\b|api[\s_-]?key|unauthenticated|authentication|\b401\b|\b403\b|permission[\s_-]?denied|suspended|expired|leaked|resource[\s_-]?exhausted|\b429\b)/i.test(
      text,
    ) ||
    closeCode === 1008
  ) {
    return GEMINI_QUOTA_COOLDOWN_MS;
  }
  return GEMINI_RATE_LIMIT_COOLDOWN_MS;
}

interface DeviceVoipRuntime {
  manager: any;
  destroyed: boolean;
  handledCallIds: Set<string>;
  pendingOffers: Map<string, () => void>;
  activeCleanups: Set<() => void>;
}

/**
 * Pull-based continuous 60 ms PCM AudioResource for baileys-voip AudioPlayer.
 *
 * Why this exists:
 * - AudioPlayer's own 60 ms drift-corrected clock calls `read()` once per frame.
 * - Standard stream AudioResources return `undefined` whenever AI stops speaking,
 *   which puts AudioPlayer in `buffering` and stops sending outgoing RTP packets.
 * - WhatsApp mobile clients treat prolonged outgoing RTP silence as a dropped link
 *   and show "Reconnecting..." (or freeze on Reconnecting).
 * - Returning a silent 960-sample Int16Array whenever the speech queue is empty keeps
 *   a steady 60 ms SRTP/RTP stream flowing at all times with <= 60 ms speech start latency
 *   and instant, glitch-free barge-in via `clear()`.
 */
class LivePcmAudioResource {
  private chunks: Buffer[] = [];
  private offset = 0;
  private queuedBytes = 0;
  private lastPushAt = 0;
  private destroyed = false;
  private readonly silenceFrame = new Int16Array(VOIP_FRAME_SAMPLES);

  get ended(): boolean {
    return this.destroyed;
  }

  get readable(): boolean {
    return !this.destroyed;
  }

  push(pcm16k: Buffer) {
    if (this.destroyed || !pcm16k.length) return;
    // Drop oldest frames if backlog exceeds safety cap
    while (this.queuedBytes + pcm16k.length > MAX_QUEUED_AUDIO_BYTES && this.chunks.length > 0) {
      const removed = this.chunks.shift()!;
      const effectiveLen = removed.length - this.offset;
      this.queuedBytes = Math.max(0, this.queuedBytes - effectiveLen);
      this.offset = 0;
    }
    this.chunks.push(pcm16k);
    this.queuedBytes += pcm16k.length;
    this.lastPushAt = Date.now();
  }

  /** Instant barge-in clear: drops buffered AI audio without touching player/call state. */
  clear() {
    this.chunks = [];
    this.offset = 0;
    this.queuedBytes = 0;
  }

  read(): Int16Array | undefined {
    if (this.destroyed) return undefined;

    if (this.queuedBytes === 0) {
      return this.silenceFrame;
    }

    // If only a tiny partial tail (< 60 ms) is present and audio just arrived,
    // wait one tick so the next chunk joins cleanly without a mid-word click.
    if (this.queuedBytes < VOIP_FRAME_BYTES && Date.now() - this.lastPushAt < 80) {
      return this.silenceFrame;
    }

    const frame = new Int16Array(VOIP_FRAME_SAMPLES);
    const bytesToCopy = Math.min(VOIP_FRAME_BYTES, this.queuedBytes);
    const frameBuf = Buffer.allocUnsafe(VOIP_FRAME_BYTES);
    if (bytesToCopy < VOIP_FRAME_BYTES) {
      frameBuf.fill(0, bytesToCopy);
    }

    let written = 0;
    while (written < bytesToCopy && this.chunks.length > 0) {
      const head = this.chunks[0];
      const available = head.length - this.offset;
      const take = Math.min(available, bytesToCopy - written);
      head.copy(frameBuf, written, this.offset, this.offset + take);
      written += take;
      this.offset += take;
      this.queuedBytes -= take;
      if (this.offset >= head.length) {
        this.chunks.shift();
        this.offset = 0;
      }
    }

    for (let i = 0; i < VOIP_FRAME_SAMPLES; i++) {
      frame[i] = frameBuf.readInt16LE(i * 2);
    }
    return frame;
  }

  destroy() {
    this.destroyed = true;
    this.clear();
  }
}

/**
 * Linear-interpolation PCM resampler: 24 kHz mono s16le -> 16 kHz mono s16le.
 * Gemini Live outputs 24 kHz PCM; baileys-voip expects 16 kHz PCM.
 */
function resample24kTo16k(pcm24k: Buffer): Buffer {
  const inSamples = Math.floor(pcm24k.length / 2);
  if (inSamples === 0) return Buffer.alloc(0);

  const outSamples = Math.floor((inSamples * 16000) / 24000);
  const out = Buffer.allocUnsafe(outSamples * 2);

  for (let i = 0; i < outSamples; i++) {
    const srcPos = (i * 24000) / 16000;
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(idx0 + 1, inSamples - 1);
    const frac = srcPos - idx0;
    const s0 = pcm24k.readInt16LE(idx0 * 2);
    const s1 = pcm24k.readInt16LE(idx1 * 2);
    const sample = Math.max(-32768, Math.min(32767, Math.round(s0 + (s1 - s0) * frac)));
    out.writeInt16LE(sample, i * 2);
  }

  return out;
}

@Injectable()
export class AiVoiceCallService implements OnModuleDestroy {
  private readonly logger = new Logger(AiVoiceCallService.name);
  private readonly devices = new Map<string, DeviceVoipRuntime>();
  private readonly geminiKeyCooldownUntil = new Map<string, number>();
  private activeGeminiKeyIndex = 0;
  private voipModulePromise: Promise<any> | null = null;
  private genaiModulePromise: Promise<any> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledgeBase: KnowledgeBaseService,
  ) {}

  private getGeminiApiKeys(): string[] {
    return parseGeminiApiKeys(process.env.GEMINI_API_KEY);
  }

  private markGeminiKeyCooldown(
    apiKey: string,
    keyIndex: number,
    totalKeys: number,
    detail: string,
    closeCode?: number,
  ) {
    const cooldownMs = classifyGeminiCooldownMs(detail, closeCode);
    this.geminiKeyCooldownUntil.set(apiKey, Date.now() + cooldownMs);
    if (totalKeys > 1 && this.activeGeminiKeyIndex % totalKeys === keyIndex) {
      this.activeGeminiKeyIndex = (keyIndex + 1) % totalKeys;
    }
    return cooldownMs;
  }

  private pickNextGeminiKeyIndex(
    keys: string[],
    triedOnCall: Map<number, number>,
  ): number | null {
    if (keys.length === 0) return null;
    const now = Date.now();
    const start = ((this.activeGeminiKeyIndex % keys.length) + keys.length) % keys.length;

    const isEligible = (idx: number) => {
      const lastTried = triedOnCall.get(idx);
      if (lastTried === undefined) return true;
      const cooldownUntil = this.geminiKeyCooldownUntil.get(keys[idx]) ?? 0;
      return now >= cooldownUntil && now - lastTried >= GEMINI_RATE_LIMIT_COOLDOWN_MS;
    };

    // 1. Prefer an eligible key that is NOT currently in cooldown, rotating from activeGeminiKeyIndex
    for (let offset = 0; offset < keys.length; offset++) {
      const idx = (start + offset) % keys.length;
      if (!isEligible(idx)) continue;
      const cooldownUntil = this.geminiKeyCooldownUntil.get(keys[idx]) ?? 0;
      if (now >= cooldownUntil) {
        return idx;
      }
    }

    // 2. If every untried key is still in cooldown, still probe them (earliest-expiring first)
    //    so calls only fail if every configured key genuinely fails right now.
    let bestIdx: number | null = null;
    let earliestExpiry = Infinity;
    for (let offset = 0; offset < keys.length; offset++) {
      const idx = (start + offset) % keys.length;
      if (triedOnCall.has(idx)) continue;
      const cooldownUntil = this.geminiKeyCooldownUntil.get(keys[idx]) ?? 0;
      if (cooldownUntil < earliestExpiry) {
        earliestExpiry = cooldownUntil;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }

  private loadVoipModule() {
    if (!this.voipModulePromise) {
      this.voipModulePromise = dynamicImport<any>('baileys-voip');
    }
    return this.voipModulePromise;
  }

  private loadGenAiModule() {
    if (!this.genaiModulePromise) {
      this.genaiModulePromise = dynamicImport<any>('@google/genai');
    }
    return this.genaiModulePromise;
  }

  async onModuleDestroy() {
    for (const deviceId of [...this.devices.keys()]) {
      this.detachDevice(deviceId);
    }
  }

  detachDevice(deviceId: string) {
    const state = this.devices.get(deviceId);
    if (!state) return;
    state.destroyed = true;
    this.devices.delete(deviceId);

    for (const cancel of [...state.pendingOffers.values()]) {
      try {
        cancel();
      } catch {
        // ignore
      }
    }
    state.pendingOffers.clear();
    state.handledCallIds.clear();

    for (const cleanup of [...state.activeCleanups]) {
      try {
        cleanup();
      } catch {
        // ignore cleanup errors
      }
    }
    state.activeCleanups.clear();

    try {
      state.manager?.destroy?.();
    } catch {
      // ignore manager teardown errors
    }
  }

  async attachToSocket(userId: string, deviceId: string, sock: WASocket) {
    this.detachDevice(deviceId);

    try {
      const voip = await this.loadVoipModule();
      const voipLogger: Record<string, any> = {
        level: 'warn',
        child: () => voipLogger,
        trace: () => {},
        debug: () => {},
        info: () => {},
        warn: (obj: any, msg?: string) => {
          const text = typeof obj === 'string' ? obj : msg || '';
          const target = obj?.target ? ` (${obj.target})` : '';
          this.logger.warn(`[ai-voice][wasm:warn] ${text}${target}`);
        },
        error: (obj: any, msg?: string) => {
          const text = typeof obj === 'string' ? obj : msg || '';
          const target = obj?.target ? ` (${obj.target})` : '';
          const errMsg = obj?.err?.message ? ` — ${obj.err.message}` : '';
          this.logger.error(`[ai-voice][wasm:error] ${text}${target}${errMsg}`);
        },
      };

      const stripDevice = (jid?: string) =>
        String(jid || '').split('@')[0].split(':')[0];
      // ponytail: baileys-voip <=0.1.4 CallManager.dispatch clears pending offers and emits
      // `missed` on per-device sibling `reject(reason=enc|busy)` stanzas even though the call
      // keeps ringing on other devices. Drop this wrapper once upstream skips enc/busy rejects.
      const isSiblingNonFatalReject = (node: any): boolean => {
        const infoChild = Array.isArray(node?.content) ? node.content[0] : undefined;
        const tag = String(infoChild?.tag || '').toLowerCase();
        const reason = String(infoChild?.attrs?.reason || '').toLowerCase();
        if (tag !== 'reject' || (reason !== 'enc' && reason !== 'busy')) {
          return false;
        }
        const ownUsers = new Set(
          [
            stripDevice((sock.authState?.creds as any)?.me?.lid),
            stripDevice((sock.authState?.creds as any)?.me?.id),
          ].filter(Boolean),
        );
        const fromUser = stripDevice(node?.attrs?.from);
        return fromUser.length > 0 && ownUsers.has(fromUser);
      };

      const sockWithVoipHooks = new Proxy(sock as any, {
        get(target, prop) {
          if (prop === 'logger') return voipLogger;
          if (prop === 'setCallStanzaHandler' && typeof target.setCallStanzaHandler === 'function') {
            return (handler: ((node: any) => any) | undefined) => {
              if (!handler) {
                return target.setCallStanzaHandler(undefined);
              }
              return target.setCallStanzaHandler((node: any) => {
                if (isSiblingNonFatalReject(node)) {
                  return { ack: 'baileys' };
                }
                return handler(node);
              });
            };
          }
          return Reflect.get(target, prop, target);
        },
      });
      const manager = voip.createCallManager(sockWithVoipHooks);
      const state: DeviceVoipRuntime = {
        manager,
        destroyed: false,
        handledCallIds: new Set(),
        pendingOffers: new Map(),
        activeCleanups: new Set(),
      };
      this.devices.set(deviceId, state);

      const cancelPendingOffer = (callId: string, reason: string, info?: any) => {
        const cancel = state.pendingOffers.get(callId);
        const fromInfo = info?.from ? ` from=${info.from}` : '';
        if (cancel) {
          state.pendingOffers.delete(callId);
          cancel();
          this.logger.log(
            `[ai-voice] Cancelled pending auto-answer for call ${callId} on device ${deviceId} (${reason}${fromInfo})`,
          );
        } else {
          this.logger.log(
            `[ai-voice] Call ${callId} ended before answer on device ${deviceId} (${reason}${fromInfo})`,
          );
        }
        state.handledCallIds.delete(callId);
      };

      manager.on('error', (err: Error) => {
        this.logger.warn(
          `[ai-voice] CallManager error on device ${deviceId}: ${err?.message || err}`,
        );
      });

      manager.on('missed', (callId: string, reason: string, info?: any) => {
        cancelPendingOffer(callId, `missed:${reason}`, info);
      });

      manager.on('endedElsewhere', (callId: string, outcome: string, info?: any) => {
        cancelPendingOffer(callId, `endedElsewhere:${outcome}`, info);
      });

      manager.on('incoming', (offer: any) => {
        this.handleIncomingOffer(userId, deviceId, offer, voip, state).catch((err) => {
          this.logger.error(
            `[ai-voice] Incoming call handler failed on device ${deviceId}: ${(err as Error).message}`,
          );
        });
      });

      let pkgInfo = '';
      try {
        const readPkgVer = (pkg: string) =>
          JSON.parse(
            fs.readFileSync(
              path.join(process.cwd(), 'node_modules', ...pkg.split('/'), 'package.json'),
              'utf8',
            ),
          )?.version;
        const bv = readPkgVer('baileys-voip');
        const b = readPkgVer('@whiskeysockets/baileys');
        pkgInfo = ` (baileys=${b || '?'}, baileys-voip=${bv || '?'})`;
      } catch {
        // ignore
      }
      this.logger.log(`[ai-voice] VoIP CallManager attached for device ${deviceId}${pkgInfo}`);
    } catch (err) {
      this.logger.warn(
        `[ai-voice] Failed to attach baileys-voip for device ${deviceId}: ${(err as Error).message}`,
      );
    }
  }

  private waitForRingDelay(
    state: DeviceVoipRuntime,
    callId: string,
    delaySec: number,
  ): Promise<boolean> {
    if (delaySec <= 0) return Promise.resolve(true);

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (shouldProceed: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        state.pendingOffers.delete(callId);
        resolve(shouldProceed);
      };

      const timer = setTimeout(() => done(true), delaySec * 1000);
      timer.unref?.();
      state.pendingOffers.set(callId, () => done(false));
    });
  }

  private async handleIncomingOffer(
    _userId: string,
    deviceId: string,
    offer: any,
    voip: any,
    state: DeviceVoipRuntime,
  ) {
    if (!offer?.id || offer.isGroup || state.destroyed) return;

    // Deduplicate retransmitted WhatsApp offer stanzas for the exact same callId
    if (state.handledCallIds.has(offer.id)) return;
    state.handledCallIds.add(offer.id);

    const releaseCallId = () => {
      state.handledCallIds.delete(offer.id);
    };

    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: {
        id: true,
        name: true,
        aiCallEnabled: true,
        aiCallVoice: true,
        aiCallGreeting: true,
        aiCallPrompt: true,
        aiCallModel: true,
        aiCallAnswerDelaySec: true,
      },
    });

    if (!device?.aiCallEnabled) {
      releaseCallId();
      return;
    }

    const apiKeys = this.getGeminiApiKeys();
    if (apiKeys.length === 0) {
      releaseCallId();
      this.logger.warn(
        `[ai-voice] Incoming call ${offer.id} on device ${deviceId} skipped: GEMINI_API_KEY is not set.`,
      );
      return;
    }

    const delaySec = Math.max(
      0,
      Math.min(30, device.aiCallAnswerDelaySec ?? DEFAULT_ANSWER_DELAY_SEC),
    );

    if (delaySec > 0) {
      this.logger.log(
        `[ai-voice] Incoming call ${offer.id} from ${offer.from} (caller=${offer.caller || '?'}, video=${Boolean(offer.isVideo)}) on device ${deviceId} — ringing for ${delaySec}s before auto-answer`,
      );
      const stillPending = await this.waitForRingDelay(state, offer.id, delaySec);
      if (!stillPending || state.destroyed || !state.manager?.ringing?.has(offer.id)) {
        releaseCallId();
        return;
      }
    } else if (!state.manager?.ringing?.has(offer.id)) {
      this.logger.warn(
        `[ai-voice] Incoming call ${offer.id} from ${offer.from} on device ${deviceId} (delay=0s) was no longer ringing before accept()`,
      );
      releaseCallId();
      return;
    }

    const selectedVoice = device.aiCallVoice?.trim() || DEFAULT_VOICE;
    this.logger.log(
      `[ai-voice] Auto-answering incoming call ${offer.id} from ${offer.from} on device "${device.name}" (${deviceId}, voice=${selectedVoice})`,
    );

    let call: any;
    try {
      call = await offer.accept({ video: false });
      await voip.entersState(call, voip.CallStatus.Active, 30_000);
    } catch (err) {
      releaseCallId();
      this.logger.error(
        `[ai-voice] Failed to accept/activate call ${offer.id} on device ${deviceId}: ${(err as Error).message}`,
      );
      await call?.hangup?.().catch(() => {});
      return;
    }

    await this.bridgeCallWithGemini({
      deviceId,
      call,
      voip,
      state,
      apiKeys,
      model: device.aiCallModel?.trim() || DEFAULT_MODEL,
      voice: selectedVoice,
      greeting: device.aiCallGreeting?.trim() || DEFAULT_GREETING,
      customPrompt: device.aiCallPrompt?.trim() || '',
    });
  }

  private async bridgeCallWithGemini(params: {
    deviceId: string;
    call: any;
    voip: any;
    state: DeviceVoipRuntime;
    apiKeys: string[];
    model: string;
    voice: string;
    greeting: string;
    customPrompt: string;
  }) {
    const { deviceId, call, voip, state, apiKeys, model, voice, greeting, customPrompt } =
      params;

    // 1. Start continuous 60 ms PCM audio feed IMMEDIATELY upon Active so WhatsApp
    //    receives steady outgoing RTP packets even while Gemini is connecting or failing over.
    const audioResource = new LivePcmAudioResource();
    const player = voip.createAudioPlayer();
    call.subscribe(player);
    player.play(audioResource);

    let closed = false;
    let session: any = null;
    let callerAudio: any = null;
    let keepaliveTimer: NodeJS.Timeout | null = null;
    let batchFlushTimer: NodeJS.Timeout | null = null;
    let activeAttemptId = 0;
    let reconnecting = false;
    let lastSentToGeminiAt = Date.now();
    let pendingCallerChunks: Buffer[] = [];
    let pendingCallerBytes = 0;
    const triedOnCall = new Map<number, number>();
    const recentTranscript: string[] = [];

    const appendTranscript = (speaker: 'Caller' | 'AI', rawText?: string) => {
      const text = String(rawText || '').trim();
      if (!text) return;
      const prefix = `${speaker}: `;
      const last = recentTranscript[recentTranscript.length - 1];
      if (last && last.startsWith(prefix) && last.length + text.length < 400) {
        recentTranscript[recentTranscript.length - 1] = `${last} ${text}`;
      } else {
        recentTranscript.push(`${prefix}${text}`);
        if (recentTranscript.length > MAX_TRANSCRIPT_TURNS) {
          recentTranscript.shift();
        }
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      activeAttemptId++;
      state.activeCleanups.delete(cleanup);
      state.handledCallIds.delete(call.id);

      if (keepaliveTimer) {
        clearInterval(keepaliveTimer);
        keepaliveTimer = null;
      }
      if (batchFlushTimer) {
        clearTimeout(batchFlushTimer);
        batchFlushTimer = null;
      }

      pendingCallerChunks = [];
      pendingCallerBytes = 0;

      try {
        callerAudio?.destroy?.();
      } catch {
        // ignore
      }
      try {
        audioResource.destroy();
      } catch {
        // ignore
      }
      try {
        player.stop?.();
      } catch {
        // ignore
      }
      try {
        session?.close?.();
      } catch {
        // ignore
      }
      session = null;

      let statsSummary = '';
      try {
        const stats = call.stats?.();
        if (stats) {
          statsSummary = ` | stats=${JSON.stringify({
            framesDropped: stats.framesDropped,
            endReason: call.state?.endReason,
          })}`;
        }
      } catch {
        // ignore
      }
      this.logger.log(
        `[ai-voice] Call ${call.id} session cleaned up on device ${deviceId}${statsSummary}`,
      );
    };

    state.activeCleanups.add(cleanup);

    call.on('error', (err: Error) => {
      this.logger.warn(
        `[ai-voice] Call ${call.id} media error on device ${deviceId}: ${err?.message || err}`,
      );
    });

    call.on('debug', (event: any) => {
      const type = String(event?.type || '');
      if (
        type === 'mediaConnected' ||
        type === 'closed' ||
        type.toLowerCase().includes('relay') ||
        type.toLowerCase().includes('fail') ||
        type.toLowerCase().includes('timeout')
      ) {
        this.logger.log(
          `[ai-voice] Call ${call.id} engine event: ${JSON.stringify(event)}`,
        );
      }
    });

    call.on('stateChange', (from: any, to: any) => {
      this.logger.log(
        `[ai-voice] Call ${call.id} state: ${from?.status} -> ${to?.status}`,
      );
      if (to?.status === voip.CallStatus.Ended) {
        cleanup();
      }
    });

    const genai = await this.loadGenAiModule();
    const { GoogleGenAI, Modality } = genai;

    const basePrompt = customPrompt || DEFAULT_SYSTEM_PROMPT;
    const websiteKb = this.knowledgeBase.getKnowledgeMarkdown();
    const baseSystemInstruction = websiteKb
      ? `${basePrompt}\n\n=== VERIFIED OFFICIAL WEBSITE KNOWLEDGE BASE (dpremiumhomes.com) ===\nUse the verified company, office, FAQ, and project data below to answer caller questions accurately. Recommend ONLY "On Sale" projects as available; if asked about a "Sold Out" project, politely mention it is sold out and suggest a similar "On Sale" project nearby. Quote price ranges, square feet, bedrooms, building heights, and office addresses directly from this data, without inventing unverified exact per-sqft rates or unit numbers.\n\n${websiteKb}`
      : basePrompt;

    const buildSystemInstruction = (isFailover: boolean) => {
      if (!isFailover || recentTranscript.length === 0) {
        return baseSystemInstruction;
      }
      return (
        `${baseSystemInstruction}\n\n` +
        `=== ONGOING CALL CONTEXT (DO NOT REPEAT GREETING) ===\n` +
        `This phone call is already in progress and reconnected seamlessly. Continue naturally from the conversation below without greeting again:\n` +
        recentTranscript.join('\n')
      );
    };

    const connectWithFailover = async (isFailover: boolean): Promise<boolean> => {
      while (!closed) {
        const keyIndex = this.pickNextGeminiKeyIndex(apiKeys, triedOnCall);
        if (keyIndex === null) {
          this.logger.error(
            `[ai-voice] All ${apiKeys.length} Gemini API key(s) exhausted/failed for call ${call.id} — ending call.`,
          );
          return false;
        }

        const apiKey = apiKeys[keyIndex];
        const keyLabel = `key #${keyIndex + 1}/${apiKeys.length}`;
        const attemptId = ++activeAttemptId;
        let connectFinished = false;
        let closedDuringConnect = false;
        let closeEventDuringConnect: any = null;
        let lastCallbackError = '';
        triedOnCall.set(keyIndex, Date.now());

        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { apiVersion: 'v1beta' },
        });

        try {
          const nextSession = await ai.live.connect({
            model,
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voice },
                },
              },
              systemInstruction: {
                parts: [{ text: buildSystemInstruction(isFailover) }],
              },
            },
            callbacks: {
              onopen: () => {
                this.logger.log(
                  `[ai-voice] Gemini Live (${model}, voice=${voice}, ${keyLabel}) connected for call ${call.id}${isFailover ? ' (failover)' : ''}`,
                );
              },
              onmessage: (response: any) => {
                if (closed || attemptId !== activeAttemptId) return;
                const sc = response?.serverContent;
                if (!sc) return;

                if (sc.inputTranscription?.text) {
                  appendTranscript('Caller', sc.inputTranscription.text);
                }
                if (sc.outputTranscription?.text) {
                  appendTranscript('AI', sc.outputTranscription.text);
                }

                // User interrupted AI (barge-in): drop queued speech instantly without resetting stream
                if (sc.interrupted) {
                  audioResource.clear();
                  return;
                }

                const parts = sc.modelTurn?.parts ?? [];
                for (const part of parts) {
                  if (
                    part?.inlineData?.data &&
                    String(part.inlineData.mimeType || '').startsWith('audio/pcm')
                  ) {
                    const pcm24k = Buffer.from(part.inlineData.data, 'base64');
                    const pcm16k = resample24kTo16k(pcm24k);
                    if (pcm16k.length > 0) {
                      audioResource.push(pcm16k);
                    }
                  }
                }
              },
              onerror: (err: any) => {
                const sanitized = sanitizeGeminiError(err);
                if (sanitized) lastCallbackError = sanitized;
                this.logger.error(
                  `[ai-voice] Gemini Live error on call ${call.id} (${keyLabel}): ${sanitized || 'unknown error'}`,
                );
              },
              onclose: (ev: any) => {
                const closeCode = ev?.code;
                const closeReason = sanitizeGeminiError(ev?.reason || '');
                this.logger.warn(
                  `[ai-voice] Gemini Live closed on call ${call.id} (${keyLabel}, code=${closeCode ?? 'n/a'}, reason=${closeReason || 'none'})`,
                );

                // During initial setup, defer to connectWithFailover's loop to switch keys cleanly
                if (!connectFinished) {
                  closedDuringConnect = true;
                  closeEventDuringConnect = ev;
                  return;
                }
                if (closed || attemptId !== activeAttemptId) {
                  return;
                }

                // Normal close (code 1000) ends the call cleanly
                if (closeCode === 1000) {
                  cleanup();
                  call.hangup?.().catch(() => {});
                  return;
                }

                // Mid-call quota/limit/error close: mark this key cooled down and switch seamlessly
                const detail = `${closeReason} ${lastCallbackError}`.trim();
                const cooldownMs = this.markGeminiKeyCooldown(
                  apiKey,
                  keyIndex,
                  apiKeys.length,
                  detail,
                  closeCode,
                );
                session = null;
                pendingCallerChunks = [];
                pendingCallerBytes = 0;
                audioResource.clear();

                if (reconnecting) return;
                reconnecting = true;
                this.logger.warn(
                  `[ai-voice] Mid-call failover triggered for call ${call.id} after ${keyLabel} closed (cooldown=${Math.round(cooldownMs / 1000)}s) — trying next Gemini API key...`,
                );
                void connectWithFailover(true)
                  .then((ok) => {
                    reconnecting = false;
                    if (!ok && !closed) {
                      cleanup();
                      call.hangup?.().catch(() => {});
                    }
                  })
                  .catch((err) => {
                    reconnecting = false;
                    this.logger.error(
                      `[ai-voice] Mid-call failover failed for call ${call.id}: ${sanitizeGeminiError(err)}`,
                    );
                    if (!closed) {
                      cleanup();
                      call.hangup?.().catch(() => {});
                    }
                  });
              },
            },
          });

          connectFinished = true;

          if (closedDuringConnect) {
            try {
              nextSession?.close?.();
            } catch {
              // ignore
            }
            throw new Error(
              `Live connection closed immediately after setup (code=${closeEventDuringConnect?.code ?? 'n/a'}, reason=${closeEventDuringConnect?.reason || 'none'})`,
            );
          }

          if (closed || attemptId !== activeAttemptId) {
            try {
              nextSession?.close?.();
            } catch {
              // ignore
            }
            return false;
          }

          session = nextSession;
          this.activeGeminiKeyIndex = keyIndex;
          lastSentToGeminiAt = Date.now();

          try {
            if (!isFailover) {
              session.sendRealtimeInput({
                text: `The call just connected. Speak in a warm, welcoming, smiling human tone with natural pacing and gentle pauses, and greet the caller by saying: "${greeting}"`,
              });
            } else {
              session.sendRealtimeInput({
                text:
                  recentTranscript.length > 0
                    ? 'The line briefly refreshed mid-call. Do NOT repeat the opening greeting; naturally continue helping the caller based on the ongoing conversation, or briefly prompt them politely if waiting.'
                    : `Speak in a warm, welcoming human tone and greet the caller by saying: "${greeting}"`,
              });
            }
            lastSentToGeminiAt = Date.now();
          } catch (err) {
            this.logger.warn(
              `[ai-voice] Failed sending ${isFailover ? 'failover continuation' : 'opening greeting'} on call ${call.id} (${keyLabel}): ${sanitizeGeminiError(err)}`,
            );
          }

          return true;
        } catch (err) {
          const detail = `${sanitizeGeminiError(err)} ${lastCallbackError}`.trim();
          const cooldownMs = this.markGeminiKeyCooldown(
            apiKey,
            keyIndex,
            apiKeys.length,
            detail,
          );
          this.logger.warn(
            `[ai-voice] Failed to connect Gemini Live for call ${call.id} (${keyLabel}, cooldown=${Math.round(cooldownMs / 1000)}s): ${detail || 'connection failed'} — trying next key if available`,
          );
        }
      }

      return false;
    };

    // 2. Subscribe to caller audio WITHOUT jid (FEED mode) so it stays attached across
    //    any mid-call Gemini key switch, batching 20 ms frames into 100 ms chunks.
    const flushCallerAudio = () => {
      if (batchFlushTimer) {
        clearTimeout(batchFlushTimer);
        batchFlushTimer = null;
      }
      if (closed || !session || pendingCallerBytes === 0) return;

      const combined =
        pendingCallerChunks.length === 1
          ? pendingCallerChunks[0]
          : Buffer.concat(pendingCallerChunks, pendingCallerBytes);
      pendingCallerChunks = [];
      pendingCallerBytes = 0;

      try {
        session.sendRealtimeInput({
          audio: {
            data: combined.toString('base64'),
            mimeType: 'audio/pcm;rate=16000',
          },
        });
        lastSentToGeminiAt = Date.now();
      } catch (err) {
        this.logger.warn(
          `[ai-voice] Failed sending caller audio batch on call ${call.id}: ${sanitizeGeminiError(err)}`,
        );
      }
    };

    try {
      callerAudio = call.receiver.subscribe();
      callerAudio.on('data', (chunk: Buffer) => {
        if (closed || !session || !chunk?.length) return;
        pendingCallerChunks.push(chunk);
        pendingCallerBytes += chunk.length;

        if (pendingCallerBytes >= CALLER_BATCH_BYTES) {
          flushCallerAudio();
        } else if (!batchFlushTimer) {
          batchFlushTimer = setTimeout(flushCallerAudio, 100);
          batchFlushTimer.unref?.();
        }
      });
      callerAudio.on('error', (err: Error) => {
        this.logger.warn(
          `[ai-voice] Caller audio stream error on call ${call.id}: ${err.message}`,
        );
      });
    } catch (err) {
      this.logger.error(
        `[ai-voice] Failed subscribing to caller audio on call ${call.id}: ${(err as Error).message}`,
      );
    }

    // 3. Connect Gemini Live (automatically cycling through all configured API keys on failure)
    const connected = await connectWithFailover(false);
    if (!connected || closed) {
      cleanup();
      await call.hangup?.().catch(() => {});
      return;
    }

    // 4. Keepalive for Gemini Live 120s inactivity timeout in case caller phone uses DTX silence
    keepaliveTimer = setInterval(() => {
      if (closed || !session) return;
      if (Date.now() - lastSentToGeminiAt >= GEMINI_KEEPALIVE_IDLE_MS) {
        try {
          session.sendRealtimeInput({
            audio: {
              data: SILENCE_100MS_B64,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
          lastSentToGeminiAt = Date.now();
        } catch {
          // ignore keepalive failure; onclose/onerror will handle failover or teardown
        }
      }
    }, GEMINI_KEEPALIVE_INTERVAL_MS);
    keepaliveTimer.unref?.();
  }
}
