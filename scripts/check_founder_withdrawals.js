#!/usr/bin/env node
/**
 * Checks founder withdrawals stuck in "processing" against Paystack every 6 hours,
 * marking them completed once the transfer has gone through.
 *
 * The agency Paystack account's webhook can't be pointed at StartUpRipple, so nothing
 * tells the app when a transfer lands — this script asks instead. It calls the
 * token-protected endpoint /funding/withdrawals/staff/sync/api/, which runs the same
 * logic as `python manage.py sync_founder_withdrawals`.
 *
 * Requires Node 18+ (built-in fetch). No npm dependencies.
 *
 * Environment:
 *   SITE_URL               e.g. https://startupripple.com           (required)
 *   WITHDRAWAL_SYNC_TOKEN  must match WITHDRAWAL_SYNC_TOKEN in the Django .env (required)
 *   CHECK_INTERVAL_HOURS   optional, default 6
 *
 * Usage:
 *   node scripts/check_founder_withdrawals.js          # run now, then every 6 hours (long-running)
 *   node scripts/check_founder_withdrawals.js --once   # run once and exit (for cron)
 *
 * Cron (recommended on shared hosting, where long-running processes get killed):
 *   0 *\/6 * * * SITE_URL=https://startupripple.com WITHDRAWAL_SYNC_TOKEN=xxx /usr/local/bin/node /path/to/ripple/scripts/check_founder_withdrawals.js --once >> /path/to/logs/withdrawal_sync.log 2>&1
 */

const SITE_URL = (process.env.SITE_URL || '').replace(/\/+$/, '');
const TOKEN = process.env.WITHDRAWAL_SYNC_TOKEN || '';
const INTERVAL_HOURS = Number(process.env.CHECK_INTERVAL_HOURS || 6);
const RUN_ONCE = process.argv.includes('--once');
const ENDPOINT = `${SITE_URL}/funding/withdrawals/staff/sync/api/`;

function log(...args) {
  console.log(`[${new Date().toISOString()}]`, ...args);
}

async function checkWithdrawals() {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const summary = await res.json();

  log(
    `Checked ${summary.checked} — completed: ${summary.completed}, failed: ${summary.failed}, ` +
    `still pending: ${summary.pending}, errors: ${summary.error}`
  );
  for (const r of summary.results || []) {
    log(`  ${r.reference} [${r.outcome}] ${r.message}`);
  }
  return summary;
}

async function run() {
  try {
    const summary = await checkWithdrawals();
    return summary.error ? 1 : 0;
  } catch (err) {
    log('Check failed:', err.message);
    return 1;
  }
}

async function main() {
  if (!SITE_URL || !TOKEN) {
    console.error('SITE_URL and WITHDRAWAL_SYNC_TOKEN must be set.');
    process.exit(2);
  }

  if (RUN_ONCE) {
    process.exit(await run());
  }

  log(`Checking founder withdrawals every ${INTERVAL_HOURS} hour(s) at ${ENDPOINT}`);
  await run();
  setInterval(run, INTERVAL_HOURS * 60 * 60 * 1000);
}

main();
