"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { sessionService } from "@/services/pipeline-sessions";
import {
  Avatar,
  PageLoader,
  Dialog,
  DialogHeader,
  DialogTitle,
  Select,
} from "@/components/ui/index";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function WorkshopIndexPage() {
  const router = useRouter();
  const { data: authSession } = useSession();
  const currentUserId = (authSession?.user as any)?.id ?? "";

  const [sessions, setSessions] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sessionName, setSessionName] = useState("New Pipeline");
  const [selectedTeamId, setSelectedTeamId] = useState("");

  useEffect(() => {
    Promise.all([
      sessionService.list(),
      fetch("/api/teams").then((r) => r.json()),
    ])
      .then(([s, t]) => {
        setSessions(s);
        setTeams(t);
        // pre-select the largest team (most likely the shared one)
        const sorted = [...t].sort(
          (a: any, b: any) => b.members.length - a.members.length,
        );
        if (sorted[0]) setSelectedTeamId(sorted[0].id);
      })
      .catch(() => toast.error("Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const session = await sessionService.create({
        name: sessionName.trim() || "New Pipeline",
        teamId: selectedTeamId || undefined,
      });
      router.push(`/pipeline/workshop/${session.id}`);
    } catch {
      toast.error("Failed to create session");
      setCreating(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b bg-white px-6 py-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Pipeline Workshop
          </h1>
          <p className="text-sm text-slate-500">
            Collaboratively design pipelines with your team
          </p>
        </div>
        <Button onClick={() => setShowCreate(true)}>+ New Workshop</Button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="mb-4 rounded-full bg-slate-100 p-5">
              <svg
                className="h-10 w-10 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z"
                />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              No active workshops
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Start a workshop to collaboratively build a pipeline with your
              team.
            </p>
            <Button className="mt-6" onClick={() => setShowCreate(true)}>
              + New Workshop
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => router.push(`/pipeline/workshop/${s.id}`)}
                className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-violet-300 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="truncate font-semibold text-slate-800 group-hover:text-violet-700">
                      {s.name}
                    </h3>
                  </div>
                  <span
                    className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      s.status === "OPEN"
                        ? "bg-green-100 text-green-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {s.status === "OPEN" ? "Open" : "Finalized"}
                  </span>
                </div>

                {s.team && (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Team:{" "}
                    <span className="font-medium text-slate-600">
                      {s.team.name}
                    </span>
                  </p>
                )}

                {s.stages?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {s.stages.slice(0, 5).map((stage: any) => (
                      <span
                        key={stage.id}
                        className="flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: stage.color }}
                        />
                        {stage.name}
                      </span>
                    ))}
                    {s.stages.length > 5 && (
                      <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-400">
                        +{s.stages.length - 5}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between">
                  <div className="flex -space-x-1.5">
                    {s.participants?.slice(0, 4).map((p: any) => (
                      <Avatar
                        key={p.userId}
                        src={p.user?.image}
                        name={p.user?.name ?? p.user?.email ?? "?"}
                        size="sm"
                        className="ring-2 ring-white"
                      />
                    ))}
                    {s.participants?.length > 4 && (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 ring-2 ring-white text-[11px] font-medium text-slate-500">
                        +{s.participants.length - 4}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    {s.createdById === currentUserId && (
                      <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-violet-600 font-medium">
                        owner
                      </span>
                    )}
                    <span>{timeAgo(s.createdAt)}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Create Modal */}
      <Dialog
        open={showCreate}
        onClose={() => {
          setShowCreate(false);
          setSessionName("New Pipeline");
        }}
      >
        <DialogHeader>
          <DialogTitle>New Workshop</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">
              Session Name
            </label>
            <Input
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="e.g. Q3 Pipeline Redesign"
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              autoFocus
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Team</label>
            <p className="text-xs text-slate-500 mb-1.5">
              All members of this team will see and can join this workshop.
            </p>
            <Select
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
            >
              <option value="">No team (personal)</option>
              {teams.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.members.length} member
                  {t.members.length !== 1 ? "s" : ""})
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <Button
              variant="outline"
              onClick={() => {
                setShowCreate(false);
                setSessionName("New Pipeline");
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleCreate} loading={creating}>
              Create Workshop
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
