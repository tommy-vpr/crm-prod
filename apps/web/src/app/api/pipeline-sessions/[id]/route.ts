// apps/web/src/app/api/pipeline-sessions/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cultivated-crm/db";
import { apiHandler, requirePermission, requireUser } from "@/lib/api-utils";
import { z } from "zod";
import { publishWorkshopEvent } from "./_workshop-events";
import { notifyTeamMembers } from "@/lib/notify-team";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const participantInclude = {
  user: { select: { id: true, name: true, email: true, image: true } },
};

const sessionInclude = {
  createdBy: { select: { id: true, name: true, email: true, image: true } },
  participants: { include: participantInclude },
  stages: {
    orderBy: { position: "asc" as const },
    include: {
      suggestedBy: { select: { id: true, name: true, image: true } },
      reactions: {
        include: { user: { select: { id: true, name: true } } },
      },
      _count: { select: { comments: true } },
    },
  },
  comments: {
    orderBy: { createdAt: "asc" as const },
    include: {
      author: { select: { id: true, name: true, image: true } },
    },
  },
};

// GET /api/pipeline-sessions/:id — full session with stages, comments, participants
export const GET = apiHandler(async (_req: NextRequest, { params }: Params) => {
  const user = await requirePermission("read", "deal");
  const { id } = await params;

  const session = await prisma.pipelineSession.findUnique({
    where: { id },
    include: sessionInclude,
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  // Auto-join as participant if not already in
  const isParticipant = session.participants.some(
    (p: any) => p.userId === user.id,
  );
  if (!isParticipant) {
    await prisma.pipelineSessionParticipant.upsert({
      where: { sessionId_userId: { sessionId: id, userId: user.id } },
      update: { lastSeenAt: new Date() },
      create: { sessionId: id, userId: user.id },
    });

    publishWorkshopEvent(id, "participant.joined", {
      user: { id: user.id, name: user.name, email: user.email },
      userId: user.id,
    });
  } else {
    // Update lastSeen
    await prisma.pipelineSessionParticipant.update({
      where: { sessionId_userId: { sessionId: id, userId: user.id } },
      data: { lastSeenAt: new Date() },
    });
  }

  return NextResponse.json(session);
});

// PATCH /api/pipeline-sessions/:id — rename session
export const PATCH = apiHandler(
  async (req: NextRequest, { params }: Params) => {
    const user = await requireUser();
    const { id } = await params;

    const body = await req.json();
    const { name } = z.object({ name: z.string().min(1).max(100) }).parse(body);

    const session = await prisma.pipelineSession.update({
      where: { id },
      data: { name },
    });

    publishWorkshopEvent(id, "session.renamed", { name, userId: user.id });

    return NextResponse.json(session);
  },
);

// POST /api/pipeline-sessions/:id/finalize — create the real Pipeline from session
export const POST = apiHandler(
  async (_req: NextRequest, { params }: Params) => {
    const user = await requireUser();
    const { id } = await params;

    const session = await prisma.pipelineSession.findUnique({
      where: { id },
      include: {
        stages: { orderBy: { position: "asc" } },
      },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    if (session.createdById !== user.id) {
      return NextResponse.json(
        { error: "Only the session creator can finalize" },
        { status: 403 },
      );
    }
    if (session.status !== "OPEN") {
      return NextResponse.json(
        { error: "Session already finalized" },
        { status: 400 },
      );
    }

    // Create the real pipeline
    const pipeline = await prisma.pipeline.create({
      data: {
        name: session.name,
        teamId: session.teamId ?? undefined,
        createdById: user.id,
        stages: {
          create: session.stages.map((s: any, i: number) => ({
            name: s.name,
            color: s.color,
            probability: s.probability,
            isWon: s.isWon,
            isLost: s.isLost,
            position: i,
          })),
        },
      },
      include: {
        stages: { orderBy: { position: "asc" } },
        _count: { select: { deals: true } },
      },
    });

    // Mark session as finalized
    await prisma.pipelineSession.update({
      where: { id },
      data: { status: "FINALIZED", finalizedPipelineId: pipeline.id },
    });

    publishWorkshopEvent(id, "session.finalized", {
      pipelineId: pipeline.id,
      userId: user.id,
    });

    // ── Notify teammates ──────────────────────────────────────
    await notifyTeamMembers({
      actorId: user.id,
      teamId: session.teamId,
      excludeUserIds: [user.id],
      title: "Pipeline workshop finalized",
      body: `${user.name ?? "A teammate"} finalized the workshop "${session.name}" into a live pipeline`,
      type: "workshop_finalized",
      entityType: "pipeline_session",
      entityId: id,
    });

    return NextResponse.json({ pipeline, sessionId: id });
  },
);

// DELETE /api/pipeline-sessions/:id — cancel session (creator only)
export const DELETE = apiHandler(
  async (_req: NextRequest, { params }: Params) => {
    const user = await requireUser();
    const { id } = await params;

    const session = await prisma.pipelineSession.findUnique({
      where: { id },
      select: { createdById: true },
    });

    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (session.createdById !== user.id) {
      return NextResponse.json(
        { error: "Only creator can delete" },
        { status: 403 },
      );
    }

    await prisma.pipelineSession.delete({ where: { id } });
    return NextResponse.json({ success: true });
  },
);
