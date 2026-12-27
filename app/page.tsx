import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { VENTURES, scoreTotal } from "@/lib/ventures";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const sorted = [...VENTURES].sort((a, b) => scoreTotal(b.scores) - scoreTotal(a.scores));

  return (
    <main>
      <div className="shell">
        <nav className="public-nav" aria-label="Main">
          <Link href="/" className="brand">
            Fathom <span>Works</span>
          </Link>
          <div className="public-links">
            <a href="#ventures">Ventures</a>
            <a href="#evidence">Market evidence</a>
            <Link href="/decision">Decision memo</Link>
            <Link href={user ? "/stateproof" : "/login"} className="btn btn-primary btn-small">
              {user ? "Open workspace" : "Sign in"}
            </Link>
          </div>
        </nav>

        <section className="hero">
          <div>
            <p className="eyebrow">Built in public · December 2026</p>
            <h1>
              Four bets on the
              <br />
              hard part of <em>AI.</em>
            </h1>
            <p className="lede">
              Models can write. They still fail when they must act inside a real workflow. Fathom Works builds the state, evidence
              and human judgment that make agents dependable — and sells each piece as a working product, not a slide.
            </p>
            <div className="button-row">
              <Link href={user ? "/stateproof" : "/login"} className="btn btn-accent">
                {user ? "Open the workspace" : "Open the workspace"} <span aria-hidden="true">→</span>
              </Link>
              <Link href="/decision" className="btn btn-secondary">
                Read the decision memo
              </Link>
            </div>
          </div>
          <aside className="hero-side">
            <p>
              The broad categories are crowded. The wedge is always narrower: one workflow, one buyer, one verifiable proof of value.
            </p>
            <ul className="fact-list">
              <li>
                <span>Products built</span>
                <span>4 working consoles</span>
              </li>
              <li>
                <span>Engine tests</span>
                <span>34 passing</span>
              </li>
              <li>
                <span>Lead bet</span>
                <span>StateProof · {scoreTotal(VENTURES[0]!.scores)}/25</span>
              </li>
              <li>
                <span>Customers claimed</span>
                <span>None</span>
              </li>
            </ul>
            <p className="tiny">Scores are our judgment. Market facts come from cited primary sources. All product people and clients are sample records.</p>
          </aside>
        </section>

        <section className="section" id="ventures">
          <div className="section-head">
            <div>
              <p className="eyebrow">The portfolio</p>
              <h2>One model per bet. One sharp wedge per model.</h2>
            </div>
            <p>Each venture has a working core workflow, server-side controls, tests and an honest risk statement. Open one to use it.</p>
          </div>
          <div className="venture-grid">
            {sorted.map((v) => (
              <Link key={v.slug} href={v.href} className="venture-card">
                <div className="venture-card-top">
                  <span className="venture-index">{v.index}</span>
                  <span className={`pill ${scoreTotal(v.scores) >= 20 ? "pill-accent" : ""}`}>{scoreTotal(v.scores)} / 25</span>
                </div>
                <div className="venture-category">{v.category}</div>
                <h3>{v.name}</h3>
                <p className="headline">{v.headline}</p>
                <p className="one-line">{v.oneLine}</p>
                <div className="venture-meta">
                  <span>
                    Buyer: <strong>{v.buyer.split(",")[0]}</strong>
                  </span>
                  <span>
                    Model: <strong>{v.revenue.split(".")[0]}</strong>
                  </span>
                </div>
                <span className="venture-link">Open {v.name}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="section" id="evidence">
          <div className="section-head">
            <div>
              <p className="eyebrow">Why these wedges</p>
              <h2>The demand is real. The supply is uneven.</h2>
            </div>
            <p>These are the strongest primary-source signals from the research. They show where budget exists, not that our product wins.</p>
          </div>
          <div className="evidence-strip">
            <article className="evidence-item">
              <div className="source">Epoch AI · January 2026</div>
              <blockquote>“Contract sizes often six to seven figures per quarter.”</blockquote>
              <p>
                Interviews with 18 people across environment startups and labs. Buyers pay for interactive agent training, but quality
                and reward-hacking resistance are the bottleneck.
              </p>
            </article>
            <article className="evidence-item">
              <div className="source">BCG · November 2026</div>
              <blockquote>Only 8% of banks have a comprehensive monitoring framework for agents.</blockquote>
              <p>
                54% restrict agent autonomy, and 15 of 26 institutions cite inadequate tooling for monitoring, testing and risk
                reporting. Attest turns that gap into a retained evidence pack.
              </p>
            </article>
            <article className="evidence-item">
              <div className="source">Regulatory record · 2026</div>
              <blockquote>Evidence must be retained for each agentic deployment.</blockquote>
              <p>
                HKMA, OCC, FSB and the EU AI Act all push toward documented, repeatable testing. DutyDesk applies the same logic to
                customs refund lines, where a licensed broker must still sign.
              </p>
            </article>
          </div>
        </section>

        <section className="section" id="call">
          <div className="verdict-band">
            <div>
              <p className="eyebrow">The call</p>
              <h2>
                Start with <em>StateProof.</em>
                <br />
                Treat the rest as options.
              </h2>
              <p>
                StateProof remains the strongest venture-scale bet: reset-faithful state plus sound verifiers is reusable IP. But the
                red-team panel cut its score from 21/25 to 15/25 because AP is crowded and revenue is slow. Fund it only after a
                paid pilot and an external verifier audit. DutyDesk is not a cash hedge unless a licensed broker signs and counsel
                approves the fee structure.
              </p>
              <div className="button-row mt-20">
                <Link href="/decision" className="btn btn-accent">
                  See the full decision memo
                </Link>
              </div>
            </div>
            <ul className="verdict-list">
              {sorted.map((v) => (
                <li key={v.slug}>
                  <span>
                    {v.index} · {v.name}
                  </span>
                  <span>
                    {scoreTotal(v.scores)}/25 · {v.verdict}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <div>
              <p className="eyebrow">Operating rules</p>
              <h2>What this build refuses to do.</h2>
            </div>
          </div>
          <div className="principle-row">
            <div className="principle">
              <h4>No invented traction</h4>
              <p>We claim no customers, no revenue, no letter of intent and no benchmark result. Sample records are marked as samples.</p>
            </div>
            <div className="principle">
              <h4>No fake autonomy</h4>
              <p>Critical decisions keep a human gate: bank-change verification, broker review, evidence attestation and calibration scores.</p>
            </div>
            <div className="principle">
              <h4>No silent failure</h4>
              <p>Writes are validated on the server. Unsafe actions are scored as critical failures. Missing inputs fail closed.</p>
            </div>
            <div className="principle">
              <h4>No vanity metrics</h4>
              <p>Success is a correct payment, a signed evidence digest, a calibrated specialist or an approved refund packet — nothing else.</p>
            </div>
          </div>
        </section>

        <footer className="public-footer">
          <span>Fathom Works · venture build · December 2026</span>
          <span>Working software. Honest limits. No customer claims.</span>
        </footer>
      </div>
    </main>
  );
}
