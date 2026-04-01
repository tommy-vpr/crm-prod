// apps/web/src/app/api/pipeline-sessions/[id]/stages/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cultivated-crm/db";
import { apiHandler, requireUser } from "@/lib/api-utils";
import { z } from "zod";
import { publishWorkshopEvent } from "../_workshop-events";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const StageSchema = z.object({
  name: z.string().min(1).max(100),
  color: z.string().default("#6B7280"),
  probability: z.number().min(0).max(100).default(0),
  isWon: z.boolean().default(false),
  isLost: z.boolean().default(false),
});

const UpdateStageSchema = StageSchema.partial().extend({
  stageId: z.string().cuid(),
});

const ReorderSchema = z.object({
  stageIds: z.array(z.string().cuid()),
});

const stageInclude = {
  suggestedBy: { select: { id: true, name: true, image: true } },
  reactions: { include: { user: { select: { id: true, name: true } } } },
  _count: { select: { comments: true } },
};

// POST /api/pipeline-sessions/:id/stages
// Body: { name, color, ... }     → create stage
// Body: { stageId, ...fields }   → update stage
// Body: { stageIds: [...] }      → reorder
export const POST = apiHandler(async (req: NextRequest, { params }: Params) => {
  const user = await requireUser();
  const { id: sessionId } = await params;
  const body = await req.json();

  // Reorder
  if (body.stageIds) {
    const { stageIds } = ReorderSchema.parse(body);

    await prisma.$transaction(
      stageIds.map((stageId, index) =>
        prisma.pipelineSessionStage.update({
          where: { id: stageId },
          data: { position: index },
        })
      )
    );

    publishWorkshopEvent(sessionId, "stage.reordered", {
      stageIds,
      userId: user.id,
    });

    return NextResponse.json({ success: true });
  }

  // Update existing stage
  if (body.stageId) {
    const { stageId, ...updates } = UpdateStageSchema.parse(body);

    const stage = await prisma.pipelineSessionStage.update({
      where: { id: stageId },
      data: updates,
      include: stageInclude,
    });

    publishWorkshopEvent(sessionId, "stage.updated", {
      stage,
      stageId,
      changes: updates,
      userId: user.id,
    });

    return NextResponse.json(stage);
  }

  // Create new stage
  const data = StageSchema.parse(body);

  const last = await prisma.pipelineSessionStage.findFirst({
    where: { sessionId },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  const stage = await prisma.pipelineSessionStage.create({
    data: {
      ...data,
      sessionId,
      suggestedById: user.id,
      position: (last?.position ?? -1) + 1,
    },
    include: stageInclude,
  });

  publishWorkshopEvent(sessionId, "stage.added", { stage, userId: user.id });

  return NextResponse.json(stage, { status: 201 });
});

// DELETE /api/pipeline-sessions/:id/stages?stageId=xxx
export const DELETE = apiHandler(async (req: NextRequest, { params }: Params) => {
  const user = await requireUser();
  const { id: sessionId } = await params;
  const stageId = new URL(req.url).searchParams.get("stageId");

  if (!stageId) {
    return NextResponse.json({ error: "stageId required" }, { status: 400 });
  }

  await prisma.pipelineSessionStage.delete({ where: { id: stageId } });

  // Re-compact positions
  const remaining = await prisma.pipelineSessionStage.findMany({
    where: { sessionId },
    orderBy: { position: "asc" },
  });
  await prisma.$transaction(
    remaining.map((s: any, i: number) =>
      prisma.pipelineSessionStage.update({ where: { id: s.id }, data: { position: i } })
    )
  );

  publishWorkshopEvent(sessionId, "stage.deleted", { stageId, userId: user.id });

  return NextResponse.json({ success: true });
});
