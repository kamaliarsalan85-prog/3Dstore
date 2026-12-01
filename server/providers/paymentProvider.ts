export type PaymentOutcome = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';

export interface PaymentTransactionRecord {
  id: string;
  orderId: string;
  provider: string;
  amountToman: number;
  amountRial: number; // Provider boundary conversion (1 Toman = 10 Rial)
  authority: string;
  refId?: string;
  status: PaymentOutcome;
  idempotencyKey: string;
  callbackProcessed: boolean;
  createdAt: string;
  verifiedAt?: string;
}

export interface PaymentProvider {
  readonly name: string;
  createPayment(input: {
    orderId: string;
    amountToman: number;
    idempotencyKey: string;
    callbackUrl: string;
  }): Promise<PaymentTransactionRecord>;
  processCallback(input: {
    authority: string;
    outcome: 'success' | 'failed' | 'cancelled';
  }): Promise<PaymentTransactionRecord>;
  verifyPayment(authority: string): Promise<PaymentTransactionRecord>;
  refundPayment(authority: string): Promise<PaymentTransactionRecord>;
}

export class MockPaymentProvider implements PaymentProvider {
  public readonly name = 'mock';
  private transactions = new Map<string, PaymentTransactionRecord>();
  private idempotencyIndex = new Map<string, string>();

  async createPayment(input: {
    orderId: string;
    amountToman: number;
    idempotencyKey: string;
    callbackUrl: string;
  }): Promise<PaymentTransactionRecord> {
    const existingAuthority = this.idempotencyIndex.get(input.idempotencyKey);
    if (existingAuthority && this.transactions.has(existingAuthority)) {
      return this.transactions.get(existingAuthority)!;
    }

    const authority = `MOCK-AUTH-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const safeToman = Math.max(0, Math.round(input.amountToman));
    const tx: PaymentTransactionRecord = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderId: input.orderId,
      provider: this.name,
      amountToman: safeToman,
      amountRial: safeToman * 10,
      authority,
      status: 'pending',
      idempotencyKey: input.idempotencyKey,
      callbackProcessed: false,
      createdAt: new Date().toISOString(),
    };
    this.transactions.set(authority, tx);
    this.idempotencyIndex.set(input.idempotencyKey, authority);
    return tx;
  }

  async processCallback(input: {
    authority: string;
    outcome: 'success' | 'failed' | 'cancelled';
  }): Promise<PaymentTransactionRecord> {
    const tx = this.transactions.get(input.authority);
    if (!tx) {
      throw new Error('تراکنش پرداخت یافت نشد.');
    }
    if (tx.callbackProcessed) {
      // Idempotent duplicate callback guard
      return tx;
    }

    tx.callbackProcessed = true;
    if (input.outcome === 'success') {
      tx.status = 'paid';
      tx.refId = `REF-${Math.floor(10000000 + Math.random() * 89999999)}`;
      tx.verifiedAt = new Date().toISOString();
    } else if (input.outcome === 'cancelled') {
      tx.status = 'cancelled';
    } else {
      tx.status = 'failed';
    }
    return tx;
  }

  async verifyPayment(authority: string): Promise<PaymentTransactionRecord> {
    const tx = this.transactions.get(authority);
    if (!tx) {
      throw new Error('تراکنش برای استعلام یافت نشد.');
    }
    return tx;
  }

  async refundPayment(authority: string): Promise<PaymentTransactionRecord> {
    const tx = this.transactions.get(authority);
    if (!tx) {
      throw new Error('تراکنش برای بازپرداخت یافت نشد.');
    }
    if (tx.status !== 'paid') {
      throw new Error('فقط تراکنش‌های پرداخت‌شده قابل استرداد هستند.');
    }
    tx.status = 'refunded';
    return tx;
  }
}

export function createPaymentProvider(): PaymentProvider {
  const configured = process.env.PAYMENT_PROVIDER || 'mock';
  if (configured !== 'mock') {
    console.warn(`Payment provider "${configured}" requires live merchant credentials; falling back to MockPaymentProvider.`);
  }
  return new MockPaymentProvider();
}
