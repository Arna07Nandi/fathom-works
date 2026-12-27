import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SideNav } from "@/components/SideNav";
import { LogoutButton } from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand">
          Fathom <span>Works</span>
        </Link>
        <div className="side-workspace">
          <strong>{user.workspaceName}</strong>
          Private workspace · sample data
        </div>
        <SideNav />
        <div className="sidebar-bottom">
          <div className="side-user">
            <strong>{user.name}</strong>
            {user.email}
          </div>
          <LogoutButton />
        </div>
      </aside>
      <div className="app-main">
        <div className="topbar">
          <span>
            Fathom Works <span style={{ color: "var(--line-strong)" }}>/</span> <strong>Venture build</strong>
          </span>
          <span>Sample records · no external customers</span>
        </div>
        {children}
      </div>
    </div>
  );
}
