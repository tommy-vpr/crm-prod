// src/lib/notify-team.ts
import { prisma } from "@cultivated-crm/db";

function publishAbly(
  channel: string,
  type: string,
  data: Record<string, unknown>,
) {
  const key = process.env.ABLY_API_KEY;
  if (!key) return;
  const [keyName, keySecret] = key.split(":");
  if (!keyName || !keySecret) return;
  const auth = Buffer.from(`${keyName}:${keySecret}`).toString("base64");
  fetch(
    `https://rest.ably.io/channels/${encodeURIComponent(channel)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: type, data: { ...data, type } }),
      cache: "no-store",
    },
  ).catch(() => {});
}

export async function notifyTeamMembers({
  actorId,
  teamId,
  excludeUserIds = [],
  title,
  body,
  type,
  entityType,
  entityId,
}: {
  actorId: string;
  teamId: string | null | undefined;
  excludeUserIds?: string[];
  title: string;
  body: string;
  type: string;
  entityType?: string;
  entityId?: string;
}) {
  if (!teamId) return;

  // Get all team members except the actor
  const members = await prisma.teamMember.findMany({
    where: {
      teamId,
      userId: { not: actorId, notIn: excludeUserIds },
    },
    select: { userId: true },
  });

  if (members.length === 0) return;

  // Create DB notifications for each member
  await prisma.notification.createMany({
    data: members.map((m) => ({
      userId: m.userId,
      title,
      body,
      type,
      entityType: entityType ?? null,
      entityId: entityId ?? null,
    })),
  });

  // Push Ably event to each member's personal channel
  for (const m of members) {
    publishAbly(`notifications:${m.userId}`, type, {
      title,
      body,
      entityType,
      entityId,
    });
  }
}
