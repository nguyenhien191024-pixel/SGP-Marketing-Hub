import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { can } from "@/lib/rbac";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const db = await getDb();
  const [[{ unread }], [{ pending }]] = await Promise.all([
    db
      .select({ unread: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(and(eq(schema.notifications.userId, user.id), eq(schema.notifications.read, false))),
    db
      .select({ pending: sql<number>`count(*)::int` })
      .from(schema.approvalRequests)
      .where(eq(schema.approvalRequests.status, "pending")),
  ]);
  const pendingApprovals = can(user.role, "approval.decide") ? pending : 0;

  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 lg:block">
        <Sidebar pendingApprovals={pendingApprovals} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <Topbar user={user} unread={unread} pendingApprovals={pendingApprovals} />
        <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
