import { Queue } from "bullmq";

let queue: Queue | null = null;

function getQueue() {
  if (!queue && process.env.REDIS_URL) {
    queue = new Queue("worksphere-notifications", { connection: { url: process.env.REDIS_URL } });
  }
  return queue;
}

export async function enqueueNotification(data: {
  deliveryId: string;
  organizationId: string;
  eventId: string;
  recipientEmail: string;
  subject: string;
}) {
  const target = getQueue();
  if (!target) return false;
  await target.add("delivery", data, {
    jobId: `delivery:${data.deliveryId}`,
    attempts: 5,
    backoff: { type: "exponential", delay: 1000 },
  });
  return true;
}
