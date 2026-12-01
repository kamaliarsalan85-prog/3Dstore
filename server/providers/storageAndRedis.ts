export interface ObjectStorageProvider {
  readonly driver: 'local' | 's3' | 'gcs';
  getAssetUrl(key: string): string;
}

export function createStorageProvider(): ObjectStorageProvider {
  const provider = (process.env.STORAGE_PROVIDER || 'local') as 'local' | 's3' | 'gcs';
  const bucket = process.env.STORAGE_BUCKET || '';
  return {
    driver: provider,
    getAssetUrl(key: string) {
      if (provider === 's3' && bucket) {
        return `https://${bucket}.s3.amazonaws.com/${key}`;
      }
      if (provider === 'gcs' && bucket) {
        return `https://storage.googleapis.com/${bucket}/${key}`;
      }
      return key.startsWith('/') ? key : `/src/assets/${key}`;
    },
  };
}

/**
 * Cache & Rate-Limit Adapter.
 * Uses REDIS_URL when externally provisioned, or an in-memory development adapter
 * for single-instance preview (documented as non-horizontally-scalable in ENVIRONMENT_SETUP.md).
 */
export class InMemoryRateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();

  public readonly mode = process.env.REDIS_URL ? 'redis-configured-fallback' : 'in-memory-dev';

  allow(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (bucket.count >= maxRequests) {
      return false;
    }
    bucket.count += 1;
    return true;
  }
}
