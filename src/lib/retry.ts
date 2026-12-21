/**
 * Bounded exponential-backoff retry for safe idempotent transient operations.
 * Never retries indefinitely and never retries 4xx validation/auth errors.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxRetries = Math.min(3, Math.max(0, options.maxRetries ?? 2));
  const baseDelayMs = options.baseDelayMs ?? 450;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isNonRetryable =
        msg.includes('permission-denied') ||
        msg.includes('Missing or insufficient permissions') ||
        msg.includes('invalid-argument') ||
        msg.includes('unauthenticated') ||
        msg.includes('auth/') ||
        msg.includes('Quota exceeded');

      if (isNonRetryable || attempt === maxRetries) {
        throw err;
      }

      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}
