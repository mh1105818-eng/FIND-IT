// Scheduled cleanup: run daily (Task Scheduler / cron) or via POST /api/admin/cleanup.
const { getDb, close } = require('../db/connect');
const { flagForDisposal } = require('../lib/cleanup');

(async () => {
  const days = Number(process.argv[2]) || 60;
  const { cutoff, flagged } = await flagForDisposal(await getDb(), { days });
  console.log(`Flagged ${flagged} found items unclaimed since before ${cutoff.toISOString().slice(0, 10)} as for_disposal`);
  await close();
})().catch(async (e) => { console.error(e); await close(); process.exit(1); });
