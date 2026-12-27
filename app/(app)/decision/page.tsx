import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SCORE_LABELS, VENTURES, scoreTotal } from "@/lib/ventures";

export const dynamic = "force-dynamic";

export default async function DecisionPage() {
  await requireUser();

  return (
    <main className="page">
      <header className="memo-hero">
        <p className="eyebrow">Decision memo · 27 December 2026</p>
        <h1>Start with StateProof. It has not earned a cheque yet.</h1>
        <p>
          Four working products are not four companies. After a six-agent red-team panel, the lead bet is still StateProof, but the
          panel cut its score from 21/25 to 15/25. The other three are options, not a portfolio. This memo sets out the evidence,
          the build status and the conditions that would change the call.
        </p>
      </header>

      <section className="callout">
        <strong>Decision in one paragraph.</strong> Build StateProof first. Sell a paid pilot of 10–20 tasks to a neolab or data
        vendor, run in their harness, not a generic enterprise sale. Publish a reward-hacking report before you build more
        scenarios. Keep BenchLedger as the second option only with an exclusive RTL gold set. Treat Attest as a 2027 business, or
        sell evidence packs to AI vendors. Treat DutyDesk as a broker service only if counsel approves the fee structure.
      </section>

      <section className="memo-section">
        <h2>Portfolio scorecard</h2>
        <p>
          Scores run from 1 to 5. They are the panel's judgment after reading primary sources and building each product, not
          measured market facts. Market pull carries the strongest evidence; capital efficiency and speed are estimates.
        </p>
        <div className="panel mt-20">
          <div className="table-wrap">
            <table className="table score-table">
              <thead>
                <tr>
                  <th>Criterion</th>
                  {VENTURES.map((v) => (
                    <th key={v.slug}>
                      {v.name}
                      <div className="tiny muted" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500 }}>
                        {v.category}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SCORE_LABELS.map((item) => (
                  <tr key={item.key}>
                    <td>{item.label}</td>
                    {VENTURES.map((v) => {
                      const score = v.scores[item.key];
                      return (
                        <td key={v.slug}>
                          <div className="flex" style={{ gap: 8 }}>
                            <span className="score-cells" aria-label={`${score} out of 5`}>
                              {Array.from({ length: 5 }, (_, i) => (
                                <span key={i} className={`score-dot ${i < score ? "on" : ""}`}>
                                  {i + 1}
                                </span>
                              ))}
                            </span>
                            <span className="strong">{score}</span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td>Total</td>
                  {VENTURES.map((v) => (
                    <td key={v.slug}>
                      <span className={`pill ${scoreTotal(v.scores) >= 20 ? "pill-accent" : ""}`}>{scoreTotal(v.scores)} / 25</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Call</td>
                  {VENTURES.map((v) => (
                    <td key={v.slug}>
                      <span className="strong">{v.verdict}</span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="tiny muted mt-12">
          StateProof {scoreTotal(VENTURES[0]!.scores)}/25 · Attest {scoreTotal(VENTURES[1]!.scores)}/25 · BenchLedger{" "}
          {scoreTotal(VENTURES[2]!.scores)}/25 · DutyDesk {scoreTotal(VENTURES[3]!.scores)}/25. The panel marked all four down
          against the build team's first view.
        </p>
      </section>

      <section className="memo-section">
        <h2>Six-agent red-team panel</h2>
        <p>
          Six web-research subagents reviewed the four cases and the portfolio decision. They found stronger competition, slower
          revenue and weaker moats than the build team assumed. The panel's verdicts are the scores above.
        </p>
        <div className="panel mt-20">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Venture</th>
                  <th>Panel score</th>
                  <th>Panel verdict</th>
                  <th>Key finding</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>StateProof</td>
                  <td>15/25</td>
                  <td>Lead bet, conditional</td>
                  <td>AP is contested by Mercor APEX-Accounting, Frist and Ramp; AP is not a greenfield niche. Sell 10–20 tasks in the buyer's harness at $200–$1,500 per task, not per trajectory.</td>
                </tr>
                <tr>
                  <td>BenchLedger</td>
                  <td>14/25</td>
                  <td>Watch</td>
                  <td>RTL is the better niche. Indian tax is crowded by Taxmann and IIT Kharagpur benchmarks. Incumbents can disintermediate a bench quickly.</td>
                </tr>
                <tr>
                  <td>Attest</td>
                  <td>13/25</td>
                  <td>Watch</td>
                  <td>Only 8% of banks have a comprehensive monitoring framework, but EU AI Act Art. 19 deadlines slipped to Dec 2027 and bank onboarding takes 7–18 months.</td>
                </tr>
                <tr>
                  <td>DutyDesk</td>
                  <td>12/25</td>
                  <td>Pass as product</td>
                  <td>CBP reported $130.9B of refunds by 24 Nov 2026 and CAPE is free. The remaining tail needs a licensed broker, and 19 CFR 111.36(b) restricts fees inuring to unlicensed persons.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="tiny muted mt-12">
          One panel member argued DutyDesk could be the fastest cash source. The deciding investor rejected that view because the
          refund wave has mostly been processed and the legal fee structure is unsettled.
        </p>
      </section>

      <section className="memo-section">
        <h2>What we built, and what each product must prove</h2>
        <div className="memo-grid mt-20">
          {VENTURES.map((v) => (
            <article className="memo-card" key={v.slug}>
              <div className="role">
                {v.index} · {v.category} · {scoreTotal(v.scores)}/25
              </div>
              <h3>{v.name}</h3>
              <p>{v.headline}</p>
              <ul>
                <li>
                  <strong>Problem:</strong> {v.problem}
                </li>
                <li>
                  <strong>Wedge:</strong> {v.wedge}
                </li>
                <li>
                  <strong>Built here:</strong> {v.built}
                </li>
                <li>
                  <strong>Evidence:</strong> {v.evidence}
                </li>
                <li>
                  <strong>Main risk:</strong> {v.risk}
                </li>
              </ul>
              <div className="button-row mt-16">
                <Link href={v.href} className="btn btn-secondary btn-small">
                  Open {v.name}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="memo-section">
        <h2>Why StateProof wins the venture-scale question, and why it might not</h2>
        <div className="memo-grid mt-20">
          <div className="memo-card">
            <div className="role">The case for</div>
            <h3>Reusable IP with a high technical barrier</h3>
            <ul>
              <li>
                <strong>Budget is proven.</strong> Epoch AI interviews put lab contracts at six to seven figures per quarter, with
                hard environments worth $200–$2,000 per task. Halluminate reports four of five leading US labs as environment
                customers.
              </li>
              <li>
                <strong>The supply gap is quality, not count.</strong> Public tasks are full of brittle UI clones. A reset-faithful
                back-office state with sound verifiers is harder to copy than another app replica.
              </li>
              <li>
                <strong>The same asset compounds.</strong> One stateful environment can serve supervised fine-tuning, reinforcement
                learning and evaluation. Each new scenario adds reusable verifier patterns.
              </li>
              <li>
                <strong>Deep tech can be explained in one line.</strong> The verifier checks the ledger after a sequence of tools, so
                a model cannot win by writing a confident summary.
              </li>
            </ul>
          </div>
          <div className="memo-card">
            <div className="role">The case against, and the answer</div>
            <h3>Crowded niche, powerful buyers</h3>
            <ul>
              <li>
                <strong>AP is crowded.</strong> Mercor APEX-Accounting, Frist and Ramp Accounting Bench already ship multi-world
                accounting tasks. Answer: sell on verifier soundness and reward-hacking resistance, not on another world.
              </li>
              <li>
                <strong>Labs are in-housing.</strong> Buyers deliberately qualify many vendors and build internal teams. Answer: sell
                a narrow workflow they do not want to model themselves, and licence non-exclusively to several buyers.
              </li>
              <li>
                <strong>Services gravity.</strong> Custom environment work drifts toward consulting margins. Answer: version the
                environment and verifier as a product; publish per-task pricing and keep the code reusable.
              </li>
              <li>
                <strong>Enterprise demand is unproven.</strong> Most verified demand is from labs. Answer: do not build for
                enterprises first; use enterprise AP experts as domain advisors and data partners.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="memo-section">
        <h2>30 / 60 / 90 day plan for StateProof</h2>
        <div className="plan-grid mt-20">
          <div className="plan-col">
            <div className="window">Days 0–30 · Prove the wedge</div>
            <h3>Get one lab to test a real workflow</h3>
            <ol>
              <li>List 40 target buyers: post-training leads at neolabs, applied RL teams and agent-eval teams at labs. Use public roles, papers and recent environment purchases as the reason to talk.</li>
              <li>Ship two more AP scenarios: quantity shortage and tax-code error, each with a state-diff verifier and a published reward-hacking review.</li>
              <li>Write a four-page soundness note: state invariants, critical gates, known ways to game the verifier, and how they are blocked.</li>
              <li>Offer a paid pilot: 10–20 tasks in the buyer's harness at $200–$1,500 per task. Do not give exclusive rights.</li>
              <li>Target: 12 conversations, 3 technical reviews, 1 paid pilot. If no paid pilot, stop and diagnose before building more scenarios.</li>
            </ol>
          </div>
          <div className="plan-col">
            <div className="window">Days 31–60 · Prove repeatability</div>
            <h3>Turn one pilot into a product licence</h3>
            <ol>
              <li>Instrument every episode: pass rate by model, failure cluster, steps-to-solve, unsafe-action rate. Give the buyer a useful report, not raw logs.</li>
              <li>Add environment versioning and a stable HTTP/MCP tool contract. Breaking changes get a new version, never a silent edit.</li>
              <li>Commission an external adversarial review of the verifier. Publish the findings and fix every critical reward hack.</li>
              <li>Price three tiers: single environment licence, library licence, and per-verified-trajectory generation.</li>
              <li>Target: 2 paying buyers, at least one outside the original pilot, and a renewal or expansion conversation.</li>
            </ol>
          </div>
          <div className="plan-col">
            <div className="window">Days 61–90 · Prove leverage</div>
            <h3>Choose venture scale or a profitable niche</h3>
            <ol>
              <li>Add data-rights terms for enterprise workflow records: consent, deletion, no raw customer secrets in training data, and rev-share only where rights are clear.</li>
              <li>Build the second vertical only after three buyers ask for the same adjacent workflow. Candidates: procurement approvals or treasury reconciliation.</li>
              <li>Decide on financing: seed round for a multi-vertical environment library, or revenue-financed growth if pilot revenue covers two engineers.</li>
              <li>Keep Attest as a module only if the same buyer asks for audit-ready evidence. Otherwise it stays a separate company.</li>
              <li>Target: 3 non-exclusive buyers and a signed annual contract. That is the first real signal of a durable business.</li>
            </ol>
          </div>
        </div>
      </section>

      <section className="memo-section">
        <h2>DutyDesk: why it is not the cash hedge</h2>
        <p>
          A pricing-focused panel member argued DutyDesk could be the fastest cash source. The deciding investor rejected that
          view. CBP reported $130.9B of refunds across 44.64M entries by 24 Nov 2026, and CAPE is free. The remaining tail is
          real, but a broker's counsel may reject per-entry fees because 19 CFR 111.36(b) restricts fees inuring to unlicensed
          persons. Treat DutyDesk as a flat-fee broker service, not as software and not as the lead plan.
        </p>
        <div className="callout mt-20">
          <strong>Gate:</strong> spend time on DutyDesk in the first 30 days only if a licensed customs broker signs a paid pilot for
          100 entries at a fixed per-entry fee, with the broker named as the accountable reviewer, and counsel approves the fee
          structure. Without that signature, put all effort into StateProof.
        </div>
      </section>

      <section className="memo-section">
        <h2>What would change our mind</h2>
        <div className="memo-grid mt-20">
          <div className="memo-card">
            <div className="role">Against StateProof</div>
            <h3>Switch or stop if…</h3>
            <ul>
              <li>Ten target labs take technical reviews but none will pay for a pilot within 45 days.</li>
              <li>Labs say they will only buy exclusive rights or full work-for-hire, which turns the business into consulting.</li>
              <li>An external review finds critical reward hacks that need a full redesign of the state model.</li>
              <li>Incumbent environment libraries already cover AP exceptions at high fidelity and a fraction of the price.</li>
            </ul>
          </div>
          <div className="memo-card">
            <div className="role">For another venture</div>
            <h3>Promote if…</h3>
            <ul>
              <li>
                <strong>DutyDesk:</strong> a licensed broker signs the paid 100-entry pilot within 30 days, counsel approves the fee
                structure and at least 40% of candidates are approved without rework.
              </li>
              <li>
                <strong>Attest:</strong> two AI vendors selling into banks agree to pay for a readiness audit within 60 days, and one
                accepts the signed pack as evidence.
              </li>
              <li>
                <strong>BenchLedger:</strong> a buyer commits to 50+ calibrated tasks in RTL and a verifiable supply source exists
                that competitors cannot access.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="memo-section">
        <h2>Evidence base and confidence</h2>
        <p>
          Verified facts and our judgment are kept separate. Vendor revenue, funding and customer counts are often self-reported and
          unaudited. Market figures below are evidence of a wedge, not proof that this portfolio will win.
        </p>
        <div className="panel mt-20">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Claim used</th>
                  <th>Source</th>
                  <th>Confidence</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Labs pay six-to-seven-figure quarterly contracts for RL environments; per-task pricing often $200–$2,000.</td>
                  <td>Epoch AI, “The state of RL environments”, 12 Jan 2026 (interviews with 18 people)</td>
                  <td>
                    <span className="pill pill-green">Primary interviews</span>
                  </td>
                </tr>
                <tr>
                  <td>Halluminate reports RL environments with four of five leading closed-source US labs and a mid-eight-figure run rate.</td>
                  <td>Halluminate company blog and Fortune coverage, Oct 2026</td>
                  <td>
                    <span className="pill pill-amber">Vendor-reported</span>
                  </td>
                </tr>
                <tr>
                  <td>Only 8% of banks have a comprehensive monitoring framework for agents; 15 of 26 cite inadequate tooling.</td>
                  <td>BCG, AI Safety &amp; Governance in Banking 2026, Nov 2026</td>
                  <td>
                    <span className="pill pill-green">Primary survey</span>
                  </td>
                </tr>
                <tr>
                  <td>Only 38% of financial firms have a formal AI test program; 51% are confident they can produce oversight records on short notice.</td>
                  <td>ACA Group / NSCP AI Benchmarking Survey, Nov 2026</td>
                  <td>
                    <span className="pill pill-green">Primary survey</span>
                  </td>
                </tr>
                <tr>
                  <td>Agentic testing results must be retained as part of each deployment record.</td>
                  <td>HKMA Discussion Paper on Agentic AI Governance, 2 Nov 2026; FSB final report, Oct 2026</td>
                  <td>
                    <span className="pill pill-green">Primary regulator</span>
                  </td>
                </tr>
                <tr>
                  <td>Indian domestic tax specialists list at $55–$80/hr; RTL verification experts at $100/hr. Demand waves are short.</td>
                  <td>Mercor job listings (mirrored); iemlab working paper on expert-hiring waves, Oct 2026</td>
                  <td>
                    <span className="pill pill-amber">Listings + working paper</span>
                  </td>
                </tr>
                <tr>
                  <td>Customs refunds are a large urgent workload; CAPE is free; remaining tail is real but legal fee structure is unsettled.</td>
                  <td>CBP IEEPA refunds page; 19 CFR §111.1 and §111.36(b)</td>
                  <td>
                    <span className="pill pill-green">Primary government</span>
                  </td>
                </tr>
                <tr>
                  <td>EU AI Act Art. 19 deadlines slipped to Dec 2027; HKMA guidance creates no new obligations today.</td>
                  <td>EU AI Act implementation timeline; HKMA discussion paper</td>
                  <td>
                    <span className="pill pill-amber">Secondary analysis</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="tiny muted mt-12">
          Research was gathered in December 2026. Some 2026 vendor and market figures come from company claims and secondary
          reporting; re-check any figure before putting it in an investor deck or sales contract.
        </p>
      </section>

      <section className="memo-section">
        <h2>Known limits of this build</h2>
        <ul className="line-list">
          <li>
            <strong>Single-workspace, single-user account.</strong> Session auth, tenant filters and server-side validation exist, but
            team roles, SSO and billing are not implemented.
          </li>
          <li>
            <strong>No external model or filing integrations.</strong> Attest accepts pasted or API-submitted outputs; StateProof runs
            deterministic scenarios; DutyDesk never submits to CBP. These boundaries are deliberate.
          </li>
          <li>
            <strong>Sample data only.</strong> No real expert, broker, bank or lab has been contacted, vetted or signed. There is no
            revenue, no LOI and no customer proof.
          </li>
          <li>
            <strong>Evidence packs are not legal certification.</strong> They record deterministic checks and mappings. A qualified
            reviewer must confirm scope and fitness for any supervisory obligation.
          </li>
          <li>
            <strong>Independent code review is a self-review.</strong> Only web-research subagents are available in this environment.
            A separate code-review agent did not inspect the diff. Run an external review before production use.
          </li>
        </ul>
      </section>
    </main>
  );
}
