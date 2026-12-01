import crypto from 'node:crypto';
import { isValidIranianMobile } from '../../src/utils/persian.ts';

interface OtpEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

export interface OtpSendResult {
  success: boolean;
  phone: string;
  expiresInSeconds: number;
  devPreviewCode?: string;
}

export interface OtpProvider {
  sendOtp(phone: string): Promise<OtpSendResult>;
  verifyOtp(phone: string, code: string): Promise<{ valid: boolean; phone: string; reason?: string }>;
}

export class DevelopmentOtpProvider implements OtpProvider {
  private entries = new Map<string, OtpEntry>();

  private hashCode(phone: string, code: string): string {
    return crypto.createHash('sha256').update(`${phone}:${code}`).digest('hex');
  }

  async sendOtp(rawPhone: string): Promise<OtpSendResult> {
    const { valid, normalized } = isValidIranianMobile(rawPhone);
    if (!valid) {
      throw new Error('شماره موبایل ایران نامعتبر است (مثال: 09123456789).');
    }

    const existing = this.entries.get(normalized);
    const now = Date.now();
    if (existing && now - existing.lastSentAt < 30_000) {
      throw new Error('لطفاً ۳۰ ثانیه پیش از درخواست مجدد کد صبر کنید.');
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    this.entries.set(normalized, {
      codeHash: this.hashCode(normalized, code),
      expiresAt: now + 180_000,
      attempts: 0,
      lastSentAt: now,
    });

    const isDev = process.env.NODE_ENV !== 'production' && (process.env.OTP_PROVIDER || 'development') === 'development';
    if (isDev) {
      console.info(`[DEV OTP] Phone: ${normalized} -> Code: ${code}`);
    }

    return {
      success: true,
      phone: normalized,
      expiresInSeconds: 180,
      devPreviewCode: isDev ? code : undefined,
    };
  }

  async verifyOtp(rawPhone: string, code: string): Promise<{ valid: boolean; phone: string; reason?: string }> {
    const { valid, normalized } = isValidIranianMobile(rawPhone);
    if (!valid) {
      return { valid: false, phone: rawPhone, reason: 'شماره موبایل نامعتبر است.' };
    }
    const entry = this.entries.get(normalized);
    if (!entry) {
      return { valid: false, phone: normalized, reason: 'کد تاییدی برای این شماره ثبت نشده است.' };
    }
    if (Date.now() > entry.expiresAt) {
      this.entries.delete(normalized);
      return { valid: false, phone: normalized, reason: 'اعتبار کد تایید منقضی شده است.' };
    }
    if (entry.attempts >= 5) {
      this.entries.delete(normalized);
      return { valid: false, phone: normalized, reason: 'تعداد تلاش‌های ناموفق بیش از حد مجاز بود.' };
    }
    entry.attempts += 1;
    if (this.hashCode(normalized, code.trim()) !== entry.codeHash) {
      return { valid: false, phone: normalized, reason: 'کد تایید واردشده نادرست است.' };
    }
    this.entries.delete(normalized);
    return { valid: true, phone: normalized };
  }
}
