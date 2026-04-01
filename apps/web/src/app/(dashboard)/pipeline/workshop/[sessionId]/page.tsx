"use client";

// apps/web/src/app/(dashboard)/pipeline/workshop/[sessionId]/page.tsx

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useTransition,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { initAbly } from "@/lib/ably";
import { sessionService } from "@/services/pipeline-sessions";
import { Avatar, Button, PageLoader, Spinner } from "@/components/ui/index";
import { cn } from "@/lib/utils";
import { ArrowBigUpDash, ChevronsUp } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────

interface SessionUser {
  id: string;
  name: string | null;
  email: string;
  image?: string | null;
}

interface SessionReaction {
  id: string;
  emoji: string;
  userId: string;
  user: { id: string; name: string | null };
}

interface SessionStage {
  id: string;
  name: string;
  color: string;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  position: number;
  suggestedById: string;
  suggestedBy: { id: string; name: string | null; image?: string | null };
  reactions: SessionReaction[];
  _count: { comments: number };
}

interface SessionComment {
  id: string;
  body: string;
  stageId: string | null;
  authorId: string;
  createdAt: string;
  author: { id: string; name: string | null; image?: string | null };
}

interface PipelineSession {
  id: string;
  name: string;
  status: "OPEN" | "FINALIZED" | "CANCELLED";
  createdById: string;
  createdBy: SessionUser;
  stages: SessionStage[];
  comments: SessionComment[];
  participants: Array<{ userId: string; user: SessionUser }>;
}

const EMOJIS = ["👍", "🔥", "❓", "💡", "⚠️"];

// ─── Helpers ──────────────────────────────────────────────────

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Sortable Stage Card ──────────────────────────────────────

function SortableStageCard({
  stage,
  isActive,
  currentUserId,
  sessionId,
  onSelect,
  onUpdate,
  onDelete,
  onReact,
}: {
  stage: SessionStage;
  isActive: boolean;
  currentUserId: string;
  sessionId: string;
  onSelect: () => void;
  onUpdate: (stageId: string, data: Partial<SessionStage>) => void;
  onDelete: (stageId: string) => void;
  onReact: (stageId: string, emoji: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(stage.name);
  const [editColor, setEditColor] = useState(stage.color);
  const [editProb, setEditProb] = useState(String(stage.probability));
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stage.id });

  const style = { transform: CSS.Transform.toString(transform), transition };

  const reactionCounts = useMemo(() => {
    const map: Record<string, { count: number; mine: boolean }> = {};
    for (const r of stage.reactions) {
      if (!map[r.emoji]) map[r.emoji] = { count: 0, mine: false };
      map[r.emoji].count++;
      if (r.userId === currentUserId) map[r.emoji].mine = true;
    }
    return map;
  }, [stage.reactions, currentUserId]);

  const saveEdit = async () => {
    if (!editName.trim()) return;
    onUpdate(stage.id, {
      name: editName.trim(),
      color: editColor,
      probability: Math.min(100, Math.max(0, parseInt(editProb) || 0)),
    });
    setEditing(false);
  };

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative rounded-lg border bg-white transition-shadow",
        isActive
          ? "border-blue-400 shadow-md ring-1 ring-blue-300"
          : "border-slate-200 shadow-sm hover:shadow-md",
        isDragging && "opacity-50",
      )}
    >
      {/* Drag handle */}
      <div
        {...attributes}
        {...listeners}
        className="absolute left-2 top-0 bottom-0 flex items-center cursor-grab opacity-0 group-hover:opacity-40 transition-opacity"
      >
        <svg
          className="h-4 w-4 text-slate-400"
          fill="currentColor"
          viewBox="0 0 16 16"
        >
          <circle cx="5" cy="4" r="1.5" />
          <circle cx="11" cy="4" r="1.5" />
          <circle cx="5" cy="8" r="1.5" />
          <circle cx="11" cy="8" r="1.5" />
          <circle cx="5" cy="12" r="1.5" />
          <circle cx="11" cy="12" r="1.5" />
        </svg>
      </div>

      <div className="pl-7 pr-3 py-3" onClick={onSelect}>
        {editing ? (
          <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
            <input
              ref={inputRef}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveEdit();
                if (e.key === "Escape") setEditing(false);
              }}
              className="w-full rounded border border-slate-300 px-2 py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={editColor}
                onChange={(e) => setEditColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border border-slate-200"
              />
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={editProb}
                  onChange={(e) => setEditProb(e.target.value)}
                  min={0}
                  max={100}
                  className="w-14 rounded border border-slate-300 px-1.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                />
                <span className="text-xs text-slate-400">%</span>
              </div>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={stage.isWon}
                  onChange={(e) =>
                    onUpdate(stage.id, {
                      isWon: e.target.checked,
                      isLost: false,
                    })
                  }
                />
                Won
              </label>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={stage.isLost}
                  onChange={(e) =>
                    onUpdate(stage.id, {
                      isLost: e.target.checked,
                      isWon: false,
                    })
                  }
                />
                Lost
              </label>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={saveEdit}
                className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
              >
                Save
              </button>
              <button
                onClick={() => setEditing(false)}
                className="rounded border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Stage header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: stage.color }}
                />
                <span className="truncate text-sm font-semibold text-slate-800">
                  {stage.name}
                </span>
                {stage.isWon && (
                  <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                    Won
                  </span>
                )}
                {stage.isLost && (
                  <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                    Lost
                  </span>
                )}
                <span className="text-[11px] text-slate-400">
                  {stage.probability}%
                </span>
              </div>
              {/* Actions */}
              <div
                className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => setEditing(true)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  title="Edit"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                  </svg>
                </button>
                <button
                  onClick={() => onDelete(stage.id)}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500"
                  title="Remove"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>

            {/* Suggested by */}
            <p className="mt-0.5 text-[11px] text-slate-400">
              by {stage.suggestedBy.name ?? "Unknown"}
            </p>

            {/* Reactions + comment count */}
            <div
              className="mt-2 flex items-center gap-1.5 flex-wrap"
              onClick={(e) => e.stopPropagation()}
            >
              {Object.entries(reactionCounts).map(
                ([emoji, { count, mine }]) => (
                  <button
                    key={emoji}
                    onClick={() => onReact(stage.id, emoji)}
                    className={cn(
                      "flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs transition-colors",
                      mine
                        ? "border-blue-300 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-200 hover:bg-blue-50",
                    )}
                  >
                    {emoji} {count}
                  </button>
                ),
              )}
              {/* Quick react picker */}
              {EMOJIS.map(
                (e) =>
                  !reactionCounts[e] && (
                    <button
                      key={e}
                      onClick={() => onReact(stage.id, e)}
                      className="rounded-full border border-dashed border-slate-200 px-1.5 py-0.5 text-xs text-slate-300 opacity-0 group-hover:opacity-100 hover:border-slate-300 hover:text-slate-500 transition-all"
                    >
                      {e}
                    </button>
                  ),
              )}
              {/* Comment count */}
              {stage._count.comments > 0 && (
                <span className="ml-auto flex items-center gap-1 text-[11px] text-slate-400">
                  <svg
                    className="h-3 w-3"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
                    />
                  </svg>
                  {stage._count.comments}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Add Stage Form ───────────────────────────────────────────

function AddStageForm({
  onAdd,
}: {
  onAdd: (data: {
    name: string;
    color: string;
    probability: number;
    isWon: boolean;
    isLost: boolean;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6B7280");
  const [prob, setProb] = useState("0");
  const [isWon, setIsWon] = useState(false);
  const [isLost, setIsLost] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const submit = () => {
    if (!name.trim()) return;
    onAdd({
      name: name.trim(),
      color,
      probability: Math.min(100, Math.max(0, parseInt(prob) || 0)),
      isWon,
      isLost,
    });
    setName("");
    setColor("#6B7280");
    setProb("0");
    setIsWon(false);
    setIsLost(false);
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-sm text-slate-500 hover:border-blue-400 hover:text-blue-600 transition-colors"
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 4v16m8-8H4"
          />
        </svg>
        Suggest a stage
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-blue-300 bg-blue-50/40 p-3 space-y-2">
      <input
        ref={inputRef}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Stage name..."
        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
      />
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-7 w-10 cursor-pointer rounded border border-slate-200"
        />
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={prob}
            onChange={(e) => setProb(e.target.value)}
            min={0}
            max={100}
            className="w-14 rounded border border-slate-300 px-1.5 py-1 text-xs focus:outline-none"
            placeholder="0"
          />
          <span className="text-xs text-slate-400">%</span>
        </div>
        <label className="flex items-center gap-1 text-xs text-slate-500 cursor-pointer">
          <input
            type="checkbox"
            checked={isWon}
            onChange={(e) => {
              setIsWon(e.target.checked);
              if (e.target.checked) setIsLost(false);
            }}
          />
          Won
        </label>
        <label className="flex items-center gap-1 text-xs text-slate-500 cursor-pointer">
          <input
            type="checkbox"
            checked={isLost}
            onChange={(e) => {
              setIsLost(e.target.checked);
              if (e.target.checked) setIsWon(false);
            }}
          />
          Lost
        </label>
      </div>
      <div className="flex gap-1.5">
        <button
          onClick={submit}
          className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
        >
          Add Stage
        </button>
        <button
          onClick={() => setOpen(false)}
          className="rounded border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── Comment Thread ───────────────────────────────────────────

function CommentThread({
  comments,
  stageId,
  currentUserId,
  onAdd,
  onDelete,
}: {
  comments: SessionComment[];
  stageId: string | null;
  currentUserId: string;
  onAdd: (body: string, stageId: string | null) => void;
  onDelete: (commentId: string) => void;
}) {
  const [body, setBody] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const filtered = comments.filter((c) => c.stageId === stageId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [filtered.length]);

  const submit = () => {
    const trimmed = body.trim();
    if (!trimmed) return;
    onAdd(trimmed, stageId);
    setBody("");
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto space-y-3 px-4 py-3">
        {filtered.length === 0 && (
          <p className="text-center text-sm text-slate-400 pt-8">
            No comments yet. Start the discussion!
          </p>
        )}
        {filtered.map((c) => (
          <div key={c.id} className="flex gap-2.5 group">
            <Avatar
              src={c.author.image}
              name={c.author.name ?? "?"}
              size="sm"
              className="flex-shrink-0 mt-0.5"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {c.author.name ?? "Unknown"}
                </span>
                <span className="text-[11px] text-slate-400">
                  {timeAgo(c.createdAt)}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-700 whitespace-pre-wrap break-words">
                {c.body}
              </p>
            </div>
            {c.authorId === currentUserId && (
              <button
                onClick={() => onDelete(c.id)}
                className="mt-0.5 opacity-0 group-hover:opacity-100 rounded p-0.5 text-slate-300 hover:text-red-400 transition-all flex-shrink-0"
              >
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t bg-white px-3 py-2.5 flex gap-2 items-start">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Write a comment... (Enter to send)"
          rows={2}
          className="flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white"
        />
        <button
          onClick={submit}
          disabled={!body.trim()}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white 
          hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronsUp className="text-white" />
        </button>
      </div>
    </div>
  );
}

// ─── Main Workshop Page ───────────────────────────────────────

export default function WorkshopPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { data: sessionData } = useSession();
  const currentUserId = (sessionData?.user as any)?.id ?? "";

  const [session, setSession] = useState<PipelineSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeStageId, setActiveStageId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [finalizing, startFinalizing] = useTransition();

  const nameRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  // ── Load session ────────────────────────────────────────────
  useEffect(() => {
    sessionService
      .getById(sessionId)
      .then((data) => {
        setSession(data);
        setNameInput(data.name);
        setLoading(false);
      })
      .catch(() => {
        toast.error("Failed to load workshop session");
        setLoading(false);
      });
  }, [sessionId]);

  // ── Ably real-time ──────────────────────────────────────────
  useEffect(() => {
    if (!sessionId) return;
    let channel: any;
    let cancelled = false;

    initAbly().then((ably) => {
      if (!ably || cancelled) return;
      channel = ably.channels.get(`workshop:${sessionId}`);

      channel.presence.enter({ userId: currentUserId });

      channel.subscribe((msg: any) => {
        const { type, ...payload } = msg.data;

        // Skip own events (optimistic already applied)
        if (payload.userId === currentUserId) return;

        setSession((prev) => {
          if (!prev) return prev;

          switch (type as string) {
            case "stage.added":
              return {
                ...prev,
                stages: [...prev.stages, payload.stage].sort(
                  (a, b) => a.position - b.position,
                ),
              };

            case "stage.updated":
              return {
                ...prev,
                stages: prev.stages.map((s) =>
                  s.id === payload.stageId ? { ...s, ...payload.changes } : s,
                ),
              };

            case "stage.deleted":
              return {
                ...prev,
                stages: prev.stages.filter((s) => s.id !== payload.stageId),
              };

            case "stage.reordered": {
              const order: string[] = payload.stageIds;
              return {
                ...prev,
                stages: [...prev.stages]
                  .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
                  .map((s, i) => ({ ...s, position: i })),
              };
            }

            case "comment.added":
              return { ...prev, comments: [...prev.comments, payload.comment] };

            case "comment.deleted":
              return {
                ...prev,
                comments: prev.comments.filter(
                  (c) => c.id !== payload.commentId,
                ),
              };

            case "reaction.toggled": {
              const { stageId, emoji, added, userId } = payload;
              return {
                ...prev,
                stages: prev.stages.map((s) => {
                  if (s.id !== stageId) return s;
                  const reactions = added
                    ? [
                        ...s.reactions,
                        {
                          id: `tmp-${Date.now()}`,
                          emoji,
                          userId,
                          user: { id: userId, name: null },
                        },
                      ]
                    : s.reactions.filter(
                        (r) => !(r.emoji === emoji && r.userId === userId),
                      );
                  return { ...s, reactions };
                }),
              };
            }

            case "participant.joined": {
              const alreadyIn = prev.participants.some(
                (p) => p.userId === payload.user.id,
              );
              if (alreadyIn) return prev;
              return {
                ...prev,
                participants: [
                  ...prev.participants,
                  { userId: payload.user.id, user: payload.user },
                ],
              };
            }

            case "session.renamed":
              setNameInput(payload.name);
              return { ...prev, name: payload.name };

            case "session.finalized":
              toast.success("Pipeline has been created! Redirecting…");
              setTimeout(() => router.push("/pipeline"), 1500);
              return { ...prev, status: "FINALIZED" };

            default:
              return prev;
          }
        });
      });
    });

    return () => {
      cancelled = true;
      channel?.presence.leave();
      channel?.unsubscribe();
    };
  }, [sessionId, currentUserId, router]);

  useEffect(() => {
    if (editingName) nameRef.current?.focus();
  }, [editingName]);

  // ── Handlers ────────────────────────────────────────────────

  const handleRename = useCallback(async () => {
    if (!session || nameInput.trim() === session.name) {
      setEditingName(false);
      return;
    }
    const trimmed = nameInput.trim();
    setSession((s) => (s ? { ...s, name: trimmed } : s));
    setEditingName(false);
    await sessionService
      .rename(sessionId, trimmed)
      .catch(() => toast.error("Failed to rename"));
  }, [session, nameInput, sessionId]);

  const handleAddStage = useCallback(
    async (data: {
      name: string;
      color: string;
      probability: number;
      isWon: boolean;
      isLost: boolean;
    }) => {
      const optimistic: SessionStage = {
        id: `tmp-${Date.now()}`,
        ...data,
        position: session?.stages.length ?? 0,
        suggestedById: currentUserId,
        suggestedBy: {
          id: currentUserId,
          name: sessionData?.user?.name ?? null,
          image: sessionData?.user?.image,
        },
        reactions: [],
        _count: { comments: 0 },
      };
      setSession((s) => (s ? { ...s, stages: [...s.stages, optimistic] } : s));

      try {
        const stage = await sessionService.addStage(sessionId, data);
        setSession((s) =>
          s
            ? {
                ...s,
                stages: s.stages.map((st) =>
                  st.id === optimistic.id ? stage : st,
                ),
              }
            : s,
        );
      } catch {
        setSession((s) =>
          s
            ? { ...s, stages: s.stages.filter((st) => st.id !== optimistic.id) }
            : s,
        );
        toast.error("Failed to add stage");
      }
    },
    [session, sessionId, currentUserId, sessionData],
  );

  const handleUpdateStage = useCallback(
    async (stageId: string, changes: Partial<SessionStage>) => {
      setSession((s) =>
        s
          ? {
              ...s,
              stages: s.stages.map((st) =>
                st.id === stageId ? { ...st, ...changes } : st,
              ),
            }
          : s,
      );
      await sessionService
        .updateStage(sessionId, stageId, changes)
        .catch(() => toast.error("Failed to update stage"));
    },
    [sessionId],
  );

  const handleDeleteStage = useCallback(
    async (stageId: string) => {
      setSession((s) =>
        s ? { ...s, stages: s.stages.filter((st) => st.id !== stageId) } : s,
      );
      if (activeStageId === stageId) setActiveStageId(null);
      await sessionService
        .deleteStage(sessionId, stageId)
        .catch(() => toast.error("Failed to delete stage"));
    },
    [sessionId, activeStageId],
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id || !session) return;

      const stageIds = session.stages.map((s) => s.id);
      const oldIndex = stageIds.indexOf(active.id as string);
      const newIndex = stageIds.indexOf(over.id as string);
      const reordered = arrayMove(stageIds, oldIndex, newIndex);

      setSession((s) =>
        s
          ? {
              ...s,
              stages: arrayMove(s.stages, oldIndex, newIndex).map((st, i) => ({
                ...st,
                position: i,
              })),
            }
          : s,
      );
      await sessionService
        .reorderStages(sessionId, reordered)
        .catch(() => toast.error("Failed to reorder"));
    },
    [session, sessionId],
  );

  const handleReact = useCallback(
    async (stageId: string, emoji: string) => {
      // Optimistic toggle
      setSession((s) => {
        if (!s) return s;
        return {
          ...s,
          stages: s.stages.map((st) => {
            if (st.id !== stageId) return st;
            const existing = st.reactions.find(
              (r) => r.emoji === emoji && r.userId === currentUserId,
            );
            const reactions = existing
              ? st.reactions.filter(
                  (r) => !(r.emoji === emoji && r.userId === currentUserId),
                )
              : [
                  ...st.reactions,
                  {
                    id: `tmp-${Date.now()}`,
                    emoji,
                    userId: currentUserId,
                    user: {
                      id: currentUserId,
                      name: sessionData?.user?.name ?? null,
                    },
                  },
                ];
            return { ...st, reactions };
          }),
        };
      });
      await sessionService
        .toggleReaction(sessionId, stageId, emoji)
        .catch(() => toast.error("Failed to react"));
    },
    [sessionId, currentUserId, sessionData],
  );

  const handleAddComment = useCallback(
    async (body: string, stageId: string | null) => {
      const optimistic: SessionComment = {
        id: `tmp-${Date.now()}`,
        body,
        stageId,
        authorId: currentUserId,
        createdAt: new Date().toISOString(),
        author: {
          id: currentUserId,
          name: sessionData?.user?.name ?? null,
          image: sessionData?.user?.image,
        },
      };
      setSession((s) =>
        s ? { ...s, comments: [...s.comments, optimistic] } : s,
      );

      try {
        const comment = await sessionService.addComment(
          sessionId,
          body,
          stageId,
        );
        // Update comment count on stage
        if (stageId) {
          setSession((s) =>
            s
              ? {
                  ...s,
                  comments: s.comments.map((c) =>
                    c.id === optimistic.id ? comment : c,
                  ),
                  stages: s.stages.map((st) =>
                    st.id === stageId
                      ? { ...st, _count: { comments: st._count.comments + 1 } }
                      : st,
                  ),
                }
              : s,
          );
        } else {
          setSession((s) =>
            s
              ? {
                  ...s,
                  comments: s.comments.map((c) =>
                    c.id === optimistic.id ? comment : c,
                  ),
                }
              : s,
          );
        }
      } catch {
        setSession((s) =>
          s
            ? {
                ...s,
                comments: s.comments.filter((c) => c.id !== optimistic.id),
              }
            : s,
        );
        toast.error("Failed to post comment");
      }
    },
    [sessionId, currentUserId, sessionData],
  );

  const handleDeleteComment = useCallback(
    async (commentId: string) => {
      const comment = session?.comments.find((c) => c.id === commentId);
      setSession((s) =>
        s
          ? { ...s, comments: s.comments.filter((c) => c.id !== commentId) }
          : s,
      );
      if (comment?.stageId) {
        setSession((s) =>
          s
            ? {
                ...s,
                stages: s.stages.map((st) =>
                  st.id === comment.stageId
                    ? {
                        ...st,
                        _count: {
                          comments: Math.max(0, st._count.comments - 1),
                        },
                      }
                    : st,
                ),
              }
            : s,
        );
      }
      await sessionService
        .deleteComment(sessionId, commentId)
        .catch(() => toast.error("Failed to delete comment"));
    },
    [sessionId, session],
  );

  const handleFinalize = () => {
    startFinalizing(async () => {
      try {
        const { pipeline } = await sessionService.finalize(sessionId);
        toast.success(`Pipeline "${pipeline.name}" created!`);
        router.push("/pipeline");
      } catch (err: any) {
        toast.error(err.message || "Failed to create pipeline");
      }
    });
  };

  // ── Render ──────────────────────────────────────────────────

  if (loading) return <PageLoader />;

  if (!session) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-slate-500">Session not found.</p>
      </div>
    );
  }

  const isFinalized = session.status !== "OPEN";
  const isCreator = session.createdById === currentUserId;
  const activeStage =
    session.stages.find((s) => s.id === activeStageId) ?? null;

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* ── Header ── */}
      <div className="flex items-center justify-between border-b bg-white px-6 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => router.push("/pipeline/workshop")}
            className="text-slate-400 hover:text-slate-600 transition-colors flex-shrink-0"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            {editingName && !isFinalized ? (
              <input
                ref={nameRef}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onBlur={handleRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleRename();
                  if (e.key === "Escape") {
                    setNameInput(session.name);
                    setEditingName(false);
                  }
                }}
                className="rounded border border-blue-400 px-2 py-0.5 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            ) : (
              <h1
                className={cn(
                  "text-lg font-bold text-slate-900 truncate",
                  !isFinalized && "cursor-pointer hover:text-blue-600",
                )}
                onClick={() => !isFinalized && setEditingName(true)}
                title={!isFinalized ? "Click to rename" : undefined}
              >
                {session.name}
              </h1>
            )}
            {isFinalized && (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                Finalized
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Participants */}
          <div className="flex items-center">
            <div className="flex -space-x-2">
              {session.participants.slice(0, 5).map((p) => (
                <Avatar
                  key={p.userId}
                  src={p.user.image}
                  name={p.user.name ?? p.user.email}
                  size="sm"
                  className="ring-2 ring-white"
                  title={p.user.name ?? p.user.email}
                />
              ))}
            </div>
            {session.participants.length > 5 && (
              <span className="ml-1.5 text-xs text-slate-500">
                +{session.participants.length - 5}
              </span>
            )}
            <span className="ml-2 text-xs text-slate-400">
              {session.participants.length} collaborator
              {session.participants.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* Share link */}
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              toast.success("Link copied!");
            }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 transition-colors"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
              />
            </svg>
            Share
          </button>

          {/* Finalize */}
          {isCreator && !isFinalized && (
            <Button
              onClick={handleFinalize}
              disabled={finalizing || session.stages.length === 0}
            >
              {finalizing ? (
                <Spinner size="sm" className="mx-auto" />
              ) : (
                "Create Pipeline"
              )}
            </Button>
          )}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Stage builder */}
        <div className="flex w-80 flex-shrink-0 flex-col border-r bg-white">
          <div className="border-b px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Proposed Stages ({session.stages.length})
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
              <SortableContext
                items={session.stages.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                {session.stages.map((stage) => (
                  <SortableStageCard
                    key={stage.id}
                    stage={stage}
                    isActive={activeStageId === stage.id}
                    currentUserId={currentUserId}
                    sessionId={sessionId}
                    onSelect={() =>
                      setActiveStageId((prev) =>
                        prev === stage.id ? null : stage.id,
                      )
                    }
                    onUpdate={handleUpdateStage}
                    onDelete={handleDeleteStage}
                    onReact={handleReact}
                  />
                ))}
              </SortableContext>
            </DndContext>

            {!isFinalized && <AddStageForm onAdd={handleAddStage} />}

            {session.stages.length === 0 && (
              <p className="text-center text-sm text-slate-400 py-8">
                No stages yet. Add one to get started!
              </p>
            )}
          </div>
        </div>

        {/* Right: Discussion panel */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Thread tabs */}
          <div className="flex items-center gap-0.5 border-b bg-white px-3 pt-2">
            <button
              onClick={() => setActiveStageId(null)}
              className={cn(
                "rounded-t-md px-3 py-1.5 text-sm font-medium transition-colors border-b-2",
                activeStageId === null
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-700",
              )}
            >
              General
            </button>
            {activeStage && (
              <button className="flex items-center gap-1.5 rounded-t-md px-3 py-1.5 text-sm font-medium transition-colors border-b-2 border-blue-500 text-blue-600">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: activeStage.color }}
                />
                {activeStage.name}
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveStageId(null);
                  }}
                  className="ml-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  ×
                </span>
              </button>
            )}
          </div>

          {/* Comment thread */}
          <div className="flex-1 overflow-hidden">
            <CommentThread
              comments={session.comments}
              stageId={activeStageId}
              currentUserId={currentUserId}
              onAdd={handleAddComment}
              onDelete={handleDeleteComment}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
