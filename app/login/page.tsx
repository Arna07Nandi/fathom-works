import Link from "next/link";
import { redirect } from "next/navigation";
import { demoCredentials, getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/stateproof");
  const demo = demoCredentials();

  return (
    <main className="login-wrap">
      <section className="login-story">
        <Link href="/" className="brand">
          Fathom <span>Works</span>
        </Link>
        <div>
          <p className="eyebrow" style={{ color: "#b9bbac" }}>
            Private venture workspace
          </p>
          <h1>
            Proof beats
            <br />
            <em>promises.</em>
          </h1>
          <p>
            Four working products for the part of AI that is still hard: trustworthy action inside real workflows. Each one has a
            real engine, a real workflow and an honest list of limits.
          </p>
        </div>
        <p className="login-foot">Sample records only. No customers, revenue or benchmarks are invented.</p>
      </section>
      <section className="login-panel">
        <div className="login-card">
          <p className="eyebrow">Workspace access</p>
          <h2>Sign in</h2>
          <p>One account, one workspace. Your session lasts seven days and is stored in a secure, HTTP-only cookie.</p>
          <LoginForm demoEmail={demo?.email} demoPassword={demo?.password} />
          <p className="small muted mt-20 mb-0">
            <Link href="/" style={{ textDecoration: "underline" }}>
              Back to the studio overview
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
