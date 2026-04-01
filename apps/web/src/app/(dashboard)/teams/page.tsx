"use client";

// apps/web/src/app/(dashboard)/teams/page.tsx

import { PageWrapper } from "@/components/layout/page-wrapper";
import { TeamManagement } from "@/components/settings/team-management";

export default function TeamsPage() {
  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Teams</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your teams and members
        </p>
      </div>
      <TeamManagement />
    </PageWrapper>
  );
}
