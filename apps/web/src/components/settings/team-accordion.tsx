"use client";

import { useState } from "react";
import { Card, Badge } from "@/components/ui/index";
import { Avatar } from "@/components/ui/index";
import Link from "next/link";

interface TeamMember {
  id: string;
  userId: string;
  role: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
    role: string;
  };
}

interface Team {
  id: string;
  name: string;
  members: TeamMember[];
  pipelines?: { id: string; name: string }[];
  _count: { deals: number; contacts: number; pipelines: number };
}

export function TeamAccordion({
  team,
  isLead,
  isPersonalTeam,
}: {
  team: Team;
  isLead: boolean;
  isPersonalTeam: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Card className="p-0 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <h3 className="font-medium text-slate-900">{team.name}</h3>
          <span className="text-xs text-slate-500">
            {team.members.length} member{team.members.length !== 1 ? "s" : ""}
          </span>
          {isPersonalTeam ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
              Personal workspace
            </span>
          ) : (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                isLead
                  ? "bg-amber-100 text-amber-700"
                  : "bg-blue-50 text-blue-700"
              }`}
            >
              {isLead ? "Team Lead" : "Member"}
            </span>
          )}
        </div>
        <svg
          className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {open && (
        <div className="border-t px-4 pb-4 pt-3 space-y-2">
          {team.members.map((member) => (
            <div
              key={member.id}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <Avatar
                name={member.user.name ?? "?"}
                src={member.user.image}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {member.user.name || member.user.email}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {member.user.email}
                </p>
              </div>
              <Badge
                variant={member.role === "LEAD" ? "warning" : "secondary"}
                className="text-[10px]"
              >
                {member.role}
              </Badge>
              {/* <Badge variant="outline" className="text-[10px]">
                {member.user.role}
              </Badge> */}
            </div>
          ))}

          {/* ← moved OUTSIDE members.map */}
          {team.pipelines && team.pipelines.length > 0 && (
            <div className="mt-2 pt-3 border-t flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-slate-500">
                Pipelines:
              </span>
              {team.pipelines.map((p, i) => (
                <span key={p.id} className="flex items-center gap-1">
                  <Link
                    href={`/pipeline?pipelineId=${p.id}`}
                    className="text-xs text-primary hover:underline"
                  >
                    {p.name}
                  </Link>
                  {i < team.pipelines!.length - 1 && (
                    <span className="text-slate-300">·</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
