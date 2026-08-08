/**
 * Job locks. Server only.
 *
 * Anything that moves money runs at most once at a time. The lock lives in the
 * database, so it holds across every worker instance and every duplicate cron
 * fire: a second caller is refused rather than queued, which is the safe
 * behaviour for a claim-and-buy cycle.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/**
 * Runs `fn` while holding `key`. If the lock is taken, returns
 * { ran: false } immediately instead of doing the work twice.
 *
 * The lock carries an expiry so a crashed run cannot wedge the job forever.
 */
export async function withJobLock<T>(
  key: string,
  seconds: number,
  fn: () => Promise<T>,
): Promise<{ ran: true; result: T } | { ran: false; result: null }> {
  const db = await admin();
  const acquired = await db.rpc("acquire_job_lock", { _key: key, _seconds: seconds });

  if (acquired.error) throw new Error(acquired.error.message);
  if (acquired.data !== true) return { ran: false, result: null };

  try {
    const result = await fn();
    return { ran: true, result };
  } finally {
    await db.rpc("release_job_lock", { _key: key });
  }
}
