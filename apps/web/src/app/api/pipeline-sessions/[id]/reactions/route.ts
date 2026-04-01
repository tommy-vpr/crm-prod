// apps/web/src/app/api/pipeline-sessions/[id]/reactions/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cultivated-crm/db";
import { apiHandler, requireUser } from "@/lib/api-utils";
import { z } from "zod";
import { publishWorkshopEvent } from "../_workshop-events";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const ALLOWED_EMOJIS = ["👍", "🔥", "❓", "💡", "⚠️"];

const ReactionSchema = z.object({
  stageId: z.string().cuid(),
  emoji: z.string().refine((e) => ALLOWED_EMOJIS.includes(e), {
    message: `Emoji must be one of: ${ALLOWED_EMOJIS.join(", ")}`,
  }),
});

// POST /api/pipeline-sessions/:id/reactions — toggle reaction on/off
export const POST = apiHandler(async (req: NextRequest, { params }: Params) => {
  const user = await requireUser();
  const { id: sessionId } = await params;
  const body = await req.json();
  const { stageId, emoji } = ReactionSchema.parse(body);

  const existing = await prisma.pipelineSessionReaction.findUnique({
    where: { stageId_userId_emoji: { stageId, userId: user.id, emoji } },
  });

  let added: boolean;

  if (existing) {
    await prisma.pipelineSessionReaction.delete({ where: { id: existing.id } });
    added = false;
  } else {
    await prisma.pipelineSessionReaction.create({
      data: { sessionId, stageId, userId: user.id, emoji },
    });
    added = true;
  }

  publishWorkshopEvent(sessionId, "reaction.toggled", {
    stageId,
    emoji,
    added,
    userId: user.id,
  });

  return NextResponse.json({ stageId, emoji, added });
});
