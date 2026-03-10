type RateLimitConfig = { windowMs: number; max: number };

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export class RateLimitError extends Error {
  override name = "RateLimitError";
}

export function rateLimitOrThrow(key: string, config: RateLimitConfig) {
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + config.windowMs });
    return;
  }

  if (current.count >= config.max) {
    const seconds = Math.ceil((current.resetAt - now) / 1000);
    throw new RateLimitError(`Rate limit exceeded. Try again in ${seconds}s.`);
  }

  current.count += 1;
}

