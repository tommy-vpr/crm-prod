// apps/web/src/app/api/pipeline-sessions/[id]/comments/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cultivated-crm/db";
import { apiHandler, requireUser } from "@/lib/api-utils";
import { z } from "zod";
import { publishWorkshopEvent } from "../_workshop-events";
import { notifyTeamMembers } from "@/lib/notify-team";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const CreateCommentSchema = z.object({
  body: z.string().min(1).max(2000),
  stageId: z.string().cuid().optional().nullable(),
});

// POST /api/pipeline-sessions/:id/comments
export const POST = apiHandler(async (req: NextRequest, { params }: Params) => {
  const user = await requireUser();
  const { id: sessionId } = await params;
  const body = await req.json();
  const data = CreateCommentSchema.parse(body);

  const [comment, session] = await Promise.all([
    prisma.pipelineSessionComment.create({
      data: {
        sessionId,
        stageId: data.stageId ?? null,
        authorId: user.id,
        body: data.body,
      },
      include: {
        author: { select: { id: true, name: true, image: true } },
      },
    }),
    prisma.pipelineSession.findUnique({
      where: { id: sessionId },
      select: {
        teamId: true,
        name: true,
        participants: {
          where: { lastSeenAt: { gte: new Date(Date.now() - 2 * 60 * 1000) } },
          select: { userId: true },
        },
      },
    }),
  ]);

  // Get who's currently live in the session via Ably presence
  const key = process.env.ABLY_API_KEY!;
  const [keyName, keySecret] = key.split(":");
  const auth = Buffer.from(`${keyName}:${keySecret}`).toString("base64");

  const presenceRes = await fetch(
    `https://rest.ably.io/channels/${encodeURIComponent(`workshop:${sessionId}`)}/presence`,
    { headers: { Authorization: `Basic ${auth}` } },
  );
  const presence = presenceRes.ok ? await presenceRes.json() : [];
  const activeUserIds = presence.map((p: any) => p.clientId);

  notifyTeamMembers({
    actorId: user.id,
    teamId: session?.teamId,
    excludeUserIds: session?.participants.map((p) => p.userId) ?? [],
    title: "New workshop comment",
    body: `${user.name ?? user.email} commented in "${session?.name}": ${data.body.slice(0, 80)}`,
    type: "workshop.comment",
    entityType: "pipeline_session",
    entityId: sessionId,
  });

  publishWorkshopEvent(sessionId, "comment.added", {
    comment,
    userId: user.id,
  });

  return NextResponse.json(comment, { status: 201 });
});

// DELETE /api/pipeline-sessions/:id/comments?commentId=xxx
export const DELETE = apiHandler(
  async (req: NextRequest, { params }: Params) => {
    const user = await requireUser();
    const { id: sessionId } = await params;
    const commentId = new URL(req.url).searchParams.get("commentId");

    if (!commentId) {
      return NextResponse.json(
        { error: "commentId required" },
        { status: 400 },
      );
    }

    const comment = await prisma.pipelineSessionComment.findUnique({
      where: { id: commentId },
      select: { authorId: true, stageId: true },
    });

    if (!comment) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (comment.authorId !== user.id) {
      return NextResponse.json(
        { error: "Can only delete own comments" },
        { status: 403 },
      );
    }

    await prisma.pipelineSessionComment.delete({ where: { id: commentId } });

    publishWorkshopEvent(sessionId, "comment.deleted", {
      commentId,
      stageId: comment.stageId,
      userId: user.id,
    });

    return NextResponse.json({ success: true });
  },
);
