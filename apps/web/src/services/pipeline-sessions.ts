// apps/web/src/services/pipeline-sessions.ts
const BASE = "/api/pipeline-sessions";

export const sessionService = {
  async list() {
    const res = await fetch(BASE);
    if (!res.ok) throw new Error("Failed to fetch sessions");
    return res.json();
  },

  async getById(id: string) {
    const res = await fetch(`${BASE}/${id}`);
    if (!res.ok) throw new Error("Failed to fetch session");
    return res.json();
  },

  async create(data: { name?: string; teamId?: string }) {
    const res = await fetch(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Failed to create session");
    return res.json();
  },

  async rename(id: string, name: string) {
    const res = await fetch(`${BASE}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error("Failed to rename session");
    return res.json();
  },

  async finalize(id: string) {
    const res = await fetch(`${BASE}/${id}`, { method: "POST" });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Failed to finalize session");
    }
    return res.json();
  },

  async delete(id: string) {
    const res = await fetch(`${BASE}/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete session");
    return res.json();
  },

  // Stages
  async addStage(
    sessionId: string,
    data: {
      name: string;
      color: string;
      probability: number;
      isWon?: boolean;
      isLost?: boolean;
    },
  ) {
    const res = await fetch(`${BASE}/${sessionId}/stages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Failed to add stage");
    return res.json();
  },

  async updateStage(
    sessionId: string,
    stageId: string,
    data: Record<string, unknown>,
  ) {
    const res = await fetch(`${BASE}/${sessionId}/stages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stageId, ...data }),
    });
    if (!res.ok) throw new Error("Failed to update stage");
    return res.json();
  },

  async reorderStages(sessionId: string, stageIds: string[]) {
    const res = await fetch(`${BASE}/${sessionId}/stages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stageIds }),
    });
    if (!res.ok) throw new Error("Failed to reorder stages");
    return res.json();
  },

  async deleteStage(sessionId: string, stageId: string) {
    const res = await fetch(`${BASE}/${sessionId}/stages?stageId=${stageId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed to delete stage");
    return res.json();
  },

  // Comments
  async addComment(sessionId: string, body: string, stageId?: string | null) {
    const res = await fetch(`${BASE}/${sessionId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, stageId: stageId ?? null }),
    });
    if (!res.ok) throw new Error("Failed to add comment");
    return res.json();
  },

  async deleteComment(sessionId: string, commentId: string) {
    const res = await fetch(
      `${BASE}/${sessionId}/comments?commentId=${commentId}`,
      {
        method: "DELETE",
      },
    );
    if (!res.ok) throw new Error("Failed to delete comment");
    return res.json();
  },

  // Reactions
  async toggleReaction(sessionId: string, stageId: string, emoji: string) {
    const res = await fetch(`${BASE}/${sessionId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stageId, emoji }),
    });
    if (!res.ok) throw new Error("Failed to toggle reaction");
    return res.json();
  },
};
