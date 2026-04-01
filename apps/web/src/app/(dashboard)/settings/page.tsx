"use client";

// apps/web/src/app/(dashboard)/settings/page.tsx

import { useSession } from "next-auth/react";
import { PageWrapper } from "@/components/layout/page-wrapper";
import { Card } from "@/components/ui/index";
import Link from "next/link";
import { Users, Kanban, ChevronRight } from "lucide-react";

const sections = [
  {
    href: "/teams",
    icon: Users,
    label: "Teams",
    description: "Manage teams and member roles",
  },
  {
    href: "/pipelines",
    icon: Kanban,
    label: "Pipelines",
    description: "Configure pipeline stages and defaults",
  },
];

export default function SettingsPage() {
  const { data: session } = useSession();
  const user = session?.user as any;

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your account and workspace
        </p>
      </div>

      {/* Account */}
      <section className="mb-8">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Account
        </h2>
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-lg">
              {user?.name?.[0]?.toUpperCase() ?? "?"}
            </div>
            <div>
              <p className="font-semibold text-slate-900">{user?.name}</p>
              <p className="text-sm text-slate-500">{user?.email}</p>
              <p className="text-xs text-slate-400 mt-0.5 capitalize">
                {user?.role?.toLowerCase()}
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* Workspace */}
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Workspace
        </h2>
        <div className="space-y-2">
          {sections.map(({ href, icon: Icon, label, description }) => (
            <Link key={href} href={href} className="block">
              <Card className="p-4 flex items-center gap-4 hover:border-primary/40 hover:bg-slate-50 transition-colors cursor-pointer">
                <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                  <Icon className="h-4 w-4 text-slate-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900">{label}</p>
                  <p className="text-sm text-slate-500">{description}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 flex-shrink-0" />
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </PageWrapper>
  );
}
