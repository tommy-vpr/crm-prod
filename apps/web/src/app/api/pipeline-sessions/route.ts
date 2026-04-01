// apps/web/src/app/api/pipeline-sessions/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cultivated-crm/db";
import { apiHandler, requirePermission } from "@/lib/api-utils";
import { scopeWhere } from "@/lib/authorization";
import { z } from "zod";
import { notifyTeamMembers } from "@/lib/notify-team";

export const runtime = "nodejs";

const CreateSessionSchema = z.object({
  name: z.string().min(1).max(100).default("New Pipeline"),
  teamId: z.string().cuid().optional(),
});

const participantInclude = {
  user: { select: { id: true, name: true, email: true, image: true } },
};

const sessionInclude = {
  createdBy: { select: { id: true, name: true, email: true, image: true } },
  team: { select: { id: true, name: true } }, // ← add this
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
  _count: { select: { comments: true, stages: true } },
};

// GET /api/pipeline-sessions — list open sessions for current user's scope
export const GET = apiHandler(async () => {
  const user = await requirePermission("read", "deal");

  // Get user's team IDs directly
  const memberships = await prisma.teamMember.findMany({
    where: { userId: user.id },
    select: { teamId: true },
  });
  const teamIds = memberships.map((m: any) => m.teamId);

  const sessions = await prisma.pipelineSession.findMany({
    where: {
      status: "OPEN",
      OR: [
        { createdById: user.id },
        { teamId: { in: teamIds } },
        { participants: { some: { userId: user.id } } },
      ],
    },
    include: sessionInclude,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(sessions);
});

// POST /api/pipeline-sessions — create a new workshop session
export const POST = apiHandler(async (req: NextRequest) => {
  const user = await requirePermission("create", "deal");
  const body = await req.json();
  const data = CreateSessionSchema.parse(body);

  // Auto-assign team if not provided
  let teamId = data.teamId;
  if (!teamId) {
    const membership = await prisma.teamMember.findFirst({
      where: { userId: user.id },
      select: { teamId: true },
    });
    teamId = membership?.teamId ?? undefined;
  }

  const session = await prisma.pipelineSession.create({
    data: {
      name: data.name,
      teamId,
      createdById: user.id,
      // Creator auto-joins as participant
      participants: {
        create: { userId: user.id },
      },
      // Seed with default stages as a starting point
      stages: {
        create: [
          {
            name: "Lead",
            color: "#6B7280",
            probability: 10,
            position: 0,
            suggestedById: user.id,
          },
          {
            name: "Qualified",
            color: "#3B82F6",
            probability: 25,
            position: 1,
            suggestedById: user.id,
          },
          {
            name: "Proposal",
            color: "#8B5CF6",
            probability: 50,
            position: 2,
            suggestedById: user.id,
          },
          {
            name: "Won",
            color: "#10B981",
            probability: 100,
            isWon: true,
            position: 3,
            suggestedById: user.id,
          },
          {
            name: "Lost",
            color: "#EF4444",
            probability: 0,
            isLost: true,
            position: 4,
            suggestedById: user.id,
          },
        ],
      },
    },
    include: sessionInclude,
  });

  // ── Notify teammates ──────────────────────────────────────
  await notifyTeamMembers({
    actorId: user.id,
    teamId: session.teamId,
    excludeUserIds: [user.id],
    title: "New pipeline workshop started",
    body: `${user.name ?? "A teammate"} started a workshop: "${session.name}"`,
    type: "workshop_created",
    entityType: "pipeline_session",
    entityId: session.id,
  });

  return NextResponse.json(session, { status: 201 });
});
