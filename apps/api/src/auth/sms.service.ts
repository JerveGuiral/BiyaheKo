import { Inject, Injectable, Logger } from '@nestjs/common';
import { maskPhone } from '../common/crypto.js';
import { AppError } from '../common/problem.filter.js';
import { CONFIG, type AppConfig } from '../config.js';

const SEMAPHORE_OTP_URL = 'https://api.semaphore.co/api/v4/otp';
const TIMEOUT_MS = 12_000;
const DAY_MS = 24 * 3600_000;

/**
 * Sends login codes by text message. SMS_PROVIDER chooses how:
 * - `semaphore`: the Philippine SMS service (semaphore.co), for real users.
 * - `phone`: an Android phone running "SMS Gateway for Android" in Local Server mode on the same
 *   Wi-Fi. It texts from that phone's own SIM. For testing only.
 * - unset: nothing is sent. In development the app shows the code; in production login is refused.
 *
 * Codes, full phone numbers and provider answers are never logged.
 */
@Injectable()
export class SmsService {
  private readonly log = new Logger('SMS');
  private day = 0;
  private sentToday = 0;

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  async sendOtp(phone: string, code: string): Promise<void> {
    const sms = this.config.sms;
    if (!sms) {
      if (!this.config.otpDevEcho) throw this.failed('SMS_PROVIDER is not set');
      this.log.log(`OTP requested for ${maskPhone(phone)} (dev: no SMS sent)`);
      return;
    }
    // Every text costs money, so a runaway script cannot spend more than one day's limit.
    const today = Math.floor(Date.now() / DAY_MS);
    if (today !== this.day) {
      this.day = today;
      this.sentToday = 0;
    }
    if (this.sentToday >= sms.dailyLimit) throw this.failed(`SMS_DAILY_LIMIT (${sms.dailyLimit}) reached`);
    this.sentToday += 1;

    if (sms.provider === 'semaphore') await this.viaSemaphore(sms, phone, code);
    else await this.viaPhone(sms, phone, code);
    this.log.log(`OTP text accepted by ${sms.provider} for ${maskPhone(phone)}`);
  }

  private async viaSemaphore(sms: { apiKey: string; senderName?: string }, phone: string, code: string) {
    const body = new URLSearchParams({
      apikey: sms.apiKey,
      number: phone.replace(/^\+/, ''),
      message: text('{otp}'),
      code,
      ...(sms.senderName ? { sendername: sms.senderName } : {}),
    });
    const res = await this.post(SEMAPHORE_OTP_URL, { body });
    // Success is a list with one message. Anything else (bad key, no sender name) is a refusal.
    const answer: unknown = await res.json().catch(() => undefined);
    const first = (Array.isArray(answer) ? answer[0] : undefined) as { message_id?: unknown; status?: unknown } | undefined;
    if (!res.ok || !first?.message_id || first.status === 'Failed' || first.status === 'Refunded') {
      const fields = answer && typeof answer === 'object' && !Array.isArray(answer) ? Object.keys(answer).join(', ') : '';
      throw this.failed(`Semaphore refused the message (HTTP ${res.status}${fields ? `, check: ${fields}` : ''})`);
    }
  }

  private async viaPhone(sms: { url: string; user: string; password: string }, phone: string, code: string) {
    const res = await this.post(`${sms.url}/message`, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${sms.user}:${sms.password}`).toString('base64')}`,
      },
      body: JSON.stringify({ textMessage: { text: text(code) }, phoneNumbers: [phone] }),
    });
    if (!res.ok) throw this.failed(`the gateway phone refused the message (HTTP ${res.status})`);
  }

  private async post(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, { ...init, method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw this.failed('the SMS provider could not be reached');
    }
  }

  /** The reason goes to the server log; the app only learns that the text was not sent. */
  private failed(reason: string): AppError {
    this.log.error(`OTP text not sent: ${reason}`);
    return new AppError(503, 'sms_failed');
  }
}

function text(code: string): string {
  return `BiyaheKo: ${code} ang login code mo. Valid ng 5 minuto. Huwag ibigay kahit kanino.`;
}
