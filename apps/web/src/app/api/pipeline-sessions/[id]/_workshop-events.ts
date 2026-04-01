// apps/web/src/app/api/pipeline-sessions/[id]/_workshop-events.ts
// Lightweight Ably publisher for workshop events — no audit log overhead.

export type WorkshopEventType =
  | "stage.added"
  | "stage.updated"
  | "stage.deleted"
  | "stage.reordered"
  | "comment.added"
  | "comment.deleted"
  | "reaction.toggled"
  | "participant.joined"
  | "session.renamed"
  | "session.finalized";

export function publishWorkshopEvent(
  sessionId: string,
  type: WorkshopEventType,
  data: Record<string, unknown>,
) {
  const key = process.env.ABLY_API_KEY;
  if (!key) return;

  const [keyName, keySecret] = key.split(":");
  if (!keyName || !keySecret) return;

  const channel = `workshop:${sessionId}`;
  const auth = Buffer.from(`${keyName}:${keySecret}`).toString("base64");
  const url = `https://rest.ably.io/channels/${encodeURIComponent(channel)}/messages`;

  fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: type, data: { ...data, type, sessionId } }),
    cache: "no-store",
  }).catch(() => {});
}
