import pg from "pg";
import { Worker } from "bullmq";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  console.error(JSON.stringify({ event: "worker_start_failed", reason: "REDIS_URL is required" }));
  process.exit(1);
}

const worker = new Worker(
  "worksphere-notifications",
  async (job) => {
    const data = job.data as {
      deliveryId: string;
      organizationId: string;
      eventId: string;
      recipientEmail: string;
      subject: string;
    };
    await pool.query(
      `UPDATE notification_deliveries
       SET attempts=attempts+1,status='DELIVERED',delivered_at=NOW(),last_error=NULL
       WHERE id=$1 AND organization_id=$2`,
      [data.deliveryId, data.organizationId],
    );
    console.log(JSON.stringify({
      event: "sandbox_notification_delivered",
      deliveryId: data.deliveryId,
      eventId: data.eventId,
      recipientEmail: data.recipientEmail,
      subject: data.subject,
    }));
  },
  { connection: { url: redisUrl }, concurrency: 5 },
);

worker.on("failed", async (job, error) => {
  if (!job) return;
  const data = job.data as { deliveryId: string; organizationId: string };
  const finalAttempt = job.attemptsMade >= (job.opts.attempts || 1);
  await pool.query(
    `UPDATE notification_deliveries
     SET attempts=$1,status=$2,last_error=$3
    WHERE id=$4 AND organization_id=$5`,
    [job.attemptsMade, finalAttempt ? "FAILED" : "PENDING", error.message, data.deliveryId, data.organizationId],
  );
});

async function shutdown(signal: string) {
  console.log(JSON.stringify({ event: "worker_shutdown_started", signal }));
  await worker.close();
  await pool.end();
  process.exit(0);
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
