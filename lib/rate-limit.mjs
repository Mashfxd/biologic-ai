const MAX_IN_MEMORY_KEYS = 5000;

export function getClientIp(request) {
  const forwarded = request?.headers?.get?.('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = request?.headers?.get?.('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'unknown';
}

async function checkUpstashRateLimit(key, limit, windowMs, now) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['PTTL', key],
      ]),
      signal: AbortSignal.timeout(2500),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const count = Number(data?.[0]?.result);
    let ttl = Number(data?.[1]?.result);

    if (!Number.isFinite(count)) return null;

    if (ttl < 0) {
      await fetch(`${url.replace(/\/$/, '')}/pexpire/${encodeURIComponent(key)}/${windowMs}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(2500),
      }).catch(() => {});
      ttl = windowMs;
    }

    const resetAt = now + Math.max(ttl, 0);
    return {
      allowed: count <= limit,
      remaining: Math.max(limit - count, 0),
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
    };
  } catch {
    return null;
  }
}

export function createRateLimiter({ prefix, limit, windowMs }) {
  const store = new Map();

  function prune(now) {
    if (store.size < MAX_IN_MEMORY_KEYS) return;
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }

  return {
    async check(identifier, now = Date.now()) {
      const key = `ratelimit:${prefix}:${identifier}`;

      const distributedResult = await checkUpstashRateLimit(
        key,
        limit,
        windowMs,
        now
      );
      if (distributedResult) {
        return distributedResult;
      }

      prune(now);

      const existing = store.get(key);
      if (!existing || existing.resetAt <= now) {
        const resetAt = now + windowMs;
        store.set(key, { count: 1, resetAt });
        return {
          allowed: true,
          remaining: Math.max(limit - 1, 0),
          resetAt,
          retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      }

      existing.count += 1;
      const allowed = existing.count <= limit;
      return {
        allowed,
        remaining: Math.max(limit - existing.count, 0),
        resetAt: existing.resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    },
    reset() {
      store.clear();
    },
  };
}
