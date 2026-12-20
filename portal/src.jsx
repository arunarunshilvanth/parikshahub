import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Landmark,
  ArrowRight,
  ScanLine,
  ShieldCheck,
  UserRound,
  LogOut,
  FileText,
  Download,
  Check,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  MapPin,
  ClipboardCheck,
  BookOpen,
  ChartNoAxesColumn,
  Layers,
} from "lucide-react";
import "./style.css";

const roles = {
  candidate: ["Candidate", UserRound],
  scanner: ["Scan hub", ScanLine],
  admin: ["Admin", ShieldCheck],
};
const districts = ["Hyderabad", "Medchal", "Sangareddy"];
async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-portal": "1" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Object.assign(new Error(result.error), { status: r.status });
  return result;
}
function Campus() {
  const tower = (x, y) => (
    <g transform={"translate(" + x + " " + y + ")"}>
      <path d="M0 0h48v128H0z" fill="#fcd794" />
      <path d="M4 0v-10q0-12 20-24 20 12 20 24V0" fill="#e69a5a" />
      <path d="M24-32v-15M-5 1h58M-5 41h58" stroke="#ffdca4" strokeWidth="5" />
      {[7, 21, 35].map((i) => (
        <path key={i} d={"M" + i + " 31v-15q4-10 8 0v15"} fill="#255859" />
      ))}
    </g>
  );
  return (
    <svg className="campus" viewBox="0 0 600 274" aria-hidden="true">
      <circle cx="306" cy="157" r="143" fill="#ffce73" />
      <path d="M0 180Q100 113 231 168T600 133V274H0" fill="#388480" />
      <path d="M0 200Q104 171 238 211T600 155V274H0" fill="#1e6665" />
      <path d="M65 168H535V265H65" fill="#efaf65" />
      {tower(84, 119)}
      {tower(468, 119)}
      <path d="M225 145V112Q225 89 300 46Q375 89 375 112V145" fill="#dc8250" />
      <path d="M300 46V25M208 140H392" stroke="#ffe1ac" strokeWidth="5" />
      <path d="M215 145H385V265H215" fill="#ffdfa6" />
      {Array.from({ length: 15 }, (_, i) => (
        <path
          key={i}
          transform={"translate(" + (78 + i * 30) + " 0)"}
          fill="#196062"
          d="M0 249V207Q10 178 20 207V249"
        />
      ))}
      <path
        d="M260 263V202Q260 179 300 159Q340 179 340 202V263"
        fill="#114446"
      />
      <path d="M0 264H600M182 257H418" stroke="#ffe5b7" strokeWidth="7" />
      {[14, 47, 531, 582].map((x, i) => (
        <ellipse
          key={x}
          cx={x}
          cy={237 - i * 3}
          rx={34}
          ry={63 + i * 5}
          fill="#103f43"
        />
      ))}
      <path
        d="M101 55q9-6 17 3 8-11 20-9M411 52q9-6 17 3 8-11 20-9"
        fill="none"
        stroke="#ffebb8"
        strokeWidth="3"
      />
    </svg>
  );
}
function Login({ run, busy }) {
  const [role, set] = useState("candidate"),
    [register, mode] = useState(false);
  return (
    <main className="welcome">
      <div className="art">
        <small>RECRUITMENT • 2026</small>
        <h1>
          One place for
          <br />
          your exam journey.
        </h1>
        <p>
          Apply, track your hall ticket and see exactly how your marks were
          calculated.
        </p>
        <Campus />
      </div>
      <form
        className="login"
        onSubmit={(e) => {
          e.preventDefault();
          run(register ? "register" : "login", {
            role,
            ...Object.fromEntries(new FormData(e.currentTarget)),
          });
        }}
      >
        <small>PORTAL ACCESS · PRACTICE EXAM</small>
        <h2>{register ? "Create a profile" : "Welcome back"}</h2>
        {!register ? (
          <>
            <div className="tabs">
              {Object.entries(roles).map(([id, [label, Icon]]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={role === id}
                  onClick={() => set(id)}
                >
                  <Icon size={19} />
                  {label}
                </button>
              ))}
            </div>
            <label>
              {roles[role][0]} access key
              <input
                key={role}
                name="key"
                type="password"
                placeholder="Enter your private key"
                required
                autoComplete="current-password"
              />
            </label>
            <p className="hint">
              {role==="candidate"?"Use the key saved at registration.":"Use your assigned staff key or the matching key from a reviewer session."}
            </p>
          </>
        ) : (
          <>
            <p>Use a fictional name and test email. Payments are simulated. Save your access key after registration.</p>
            <label>
              Name
              <input name="name" required placeholder="Use a fictional name" />
            </label>
            <label>
              Email
              <input
                name="email"
                required
                type="email"
                placeholder="demo@example.com"
              />
            </label>
          </>
        )}
        <button disabled={busy} className="primary">
          {register ? "Create candidate profile" : "Sign in"}
          <ArrowRight size={18} />
        </button>
        <button type="button" className="link" onClick={() => mode(!register)}>
          {register ? "Back to sign in" : "New candidate? Register here"}
        </button>
        {!register && <button className="link" type="button" disabled={busy} onClick={()=>run("practice")}>Reviewer access · Create isolated practice exam</button>}
      </form>
    </main>
  );
}
function Panel({ title, icon: Icon, children }) {
  return (
    <section>
      <h3>
        <Icon size={21} />
        {title}
      </h3>
      {children}
    </section>
  );
}
function Apply({ act, busy }) {
  const [list, set] = useState(districts),
    [accessible, toggle] = useState(false);
  function move(i, d) {
    const a = [...list];
    [a[i], a[i + d]] = [a[i + d], a[i]];
    set(a);
  }
  return (
    <Panel icon={MapPin} title="Rank your districts">
      <p>Your first choice is at the top.</p>
      {list.map((d, i) => (
        <div className="row" key={d}>
          {i + 1}. {d}
          <span>
            <button
              aria-label={"Move " + d + " up"}
              disabled={!i}
              onClick={() => move(i, -1)}
            >
              <ArrowUp size={16} />
            </button>
            <button
              aria-label={"Move " + d + " down"}
              disabled={i === 2}
              onClick={() => move(i, 1)}
            >
              <ArrowDown size={16} />
            </button>
          </span>
        </div>
      ))}
      <label className="row">
        <input
          type="checkbox"
          checked={accessible}
          onChange={(e) => toggle(e.target.checked)}
        />
        I need a ground-floor seat
      </label>
      <button
        className="primary"
        disabled={busy}
        onClick={() => act("apply", { districts: list, accessible })}
      >
        Submit application
      </button>
    </Panel>
  );
}
function Grades({ scores }) {
  if (scores.length !== 2)
    return <p>Your results will appear here after the board releases them.</p>;
  const [a, b] = scores;
  return (
    <>
      <div className="tiles">
        {scores.map((s) => (
          <div key={s.version}>
            <small>{s.version === 1 ? "PROVISIONAL" : "REVISED"}</small>
            <strong>{s.normalised}</strong>Raw {s.raw} · {s.wrong} wrong
          </div>
        ))}
      </div>
      <h4>Why your marks changed</h4>
      {b.changes.map((c) => (
        <div key={c.question} className="row">
          <div>
            Q{c.question} · Your answer was {c.answer}
            <br />
            <span>
              {c.key === "DROP"
                ? "Dropped for everyone"
                : "Key changed from " +
                  c.old +
                  " to " +
                  c.key.split("").join(" or ")}
            </span>
          </div>
          <b>
            {c.delta > 0 ? "+" : ""}
            {c.delta}
          </b>
        </div>
      ))}
      <p>
        Raw change {(b.raw - a.raw).toFixed(2)}. After recalculating the shift
        averages and spread, your normalised score changed by{" "}
        {(b.normalised - a.normalised).toFixed(2)}.
      </p>
    </>
  );
}
function Dashboard({ data, run, busy }) {
  const { person: p, role, seat: s, result: r, id, profiles } = data;
  const act = (action, extra = {}) => run("action", { action, ...extra });
  const btn = (label, action, enabled = true) => (
    <button
      className="primary"
      disabled={busy || !enabled}
      onClick={() => act(action)}
    >
      {label}
    </button>
  );
  const confirmed = p.status === "CONFIRMED",
    ready = r.counts?.READY || 0;
  const desc =
    role === "candidate"
      ? "My examination"
      : role === "admin"
        ? "Exam operations"
        : "Scanning desk";
  return (
    <main className="board">
      <div className="top">
        <div>
          <small>{roles[role][0].toUpperCase()} WORKSPACE</small>
          <h1>{desc}</h1>
        </div>
        {role !== "candidate" && (
          <label>
            Practice profile
            <select
              value={id}
              onChange={(e) => run("select", { id: e.target.value })}
            >
              {profiles.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="hero">
        <div>
          <small>
            {p.exam === "EXAM2026" ? "EXAM2026" : "PRACTICE EXAM"} · SAPTAGIRI
            STATE
          </small>
          <h2>{p.name}</h2>
          <span>
            {confirmed
              ? "Application confirmed"
              : p.application
                ? "Fee pending"
                : "Application not submitted"}
            {s.ready ? "  ·  Hall ticket ready" : ""}
          </span>
        </div>
        <Landmark size={90} strokeWidth={1} />
      </div>
      <div className="grid">
        {role === "candidate" ? (
          <>
            {!p.application ? (
              <Apply act={act} busy={busy} />
            ) : (
              <Panel icon={ClipboardCheck} title="Application & fee">
                <p>{p.districts.join(" → ")}</p>
                <div className="row">
                  Ground-floor request<b>{p.accessible ? "Yes" : "No"}</b>
                </div>
                <div className="row">
                  Exam fee<b>{p.waived ? "Waived" : "₹500"}</b>
                </div>
                <div className="row">
                  Payment
                  <b>{p.paid || (p.waived ? "Exempt" : "Not started")}</b>
                </div>
                {!confirmed &&
                  btn(
                    p.payment ? "Retry payment" : "Pay ₹500 · Simulator",
                    "pay",
                  )}
              </Panel>
            )}
            <Panel icon={FileText} title="Hall ticket">
              {s.centre ? (
                <>
                  <p>
                    {s.district} · Centre {s.centre}
                  </p>
                  <div className="tiles">
                    <div>
                      Shift<strong>{s.shift}</strong>
                    </div>
                    <div>
                      Seat<strong>{s.seat}</strong>
                    </div>
                  </div>
                  {s.ready ? (
                    <a className="primary" href="/api/ticket">
                      <Download size={18} />
                      Download PDF
                    </a>
                  ) : (
                    <p>{s.revoked ? "Withdrawn" : "Awaiting issue"}</p>
                  )}
                </>
              ) : (
                <p>Centre and seat details will appear after allocation.</p>
              )}
            </Panel>
            <Panel icon={ChartNoAxesColumn} title="Results · Simulated paper">
              <Grades scores={r.scores} />
            </Panel>
          </>
        ) : (
          <>
            {role === "admin" ? (
              <Panel icon={Layers} title="Seat & hall ticket">
                <p>
                  {s.centre
                    ? s.district +
                      " · " +
                      s.centre +
                      " · Shift " +
                      s.shift +
                      " · Seat " +
                      s.seat
                    : "Waiting for seat allocation"}
                </p>
                {btn(
                  s.centre ? "Rerun allocation" : "Allocate seat",
                  "allocate",
                  confirmed,
                )}
                {btn(
                  s.ready ? "Check existing ticket" : "Generate hall ticket",
                  "card",
                  !!s.centre,
                )}
              </Panel>
            ) : (
              <Panel icon={ScanLine} title="Scanning simulator">
                <p>
                  {r.expected} generated sheets, two parts each. One sheet uses this
                  candidate’s ID and assigned shift. The other {r.expected - 1} are
                  fictional peers.
                </p>
                {btn(
                  "Hub A · Interrupt halfway",
                  "pause",
                  s.ready && !ready && !r.released,
                )}
                {btn("Hub A · Resume upload", "resume", s.ready && !r.released)}
                {btn("Hub B · Replay batch", "replay", ready === r.expected)}
              </Panel>
            )}
            <Panel icon={BookOpen} title="Scan progress">
              <strong>{ready} / {r.expected}</strong>
              <progress value={ready} max={r.expected} />
              {["UPLOADING", "QUEUED", "READY", "REVIEW"].map((st) => (
                <div className="row" key={st}>
                  {st}
                  <b>{r.counts[st] || 0}</b>
                </div>
              ))}
            </Panel>
            {role === "admin" && (
              <Panel icon={ChartNoAxesColumn} title="Answer keys & release">
                <p>
                  V2 corrects three answers and drops one question across three
                  shifts.
                </p>
                {r.versions.map((v) => (
                  <div className="row" key={v.version}>
                    Key V{v.version}
                    <b>{v.n} scores</b>
                  </div>
                ))}
                {btn(
                  "Score provisional key",
                  "v1",
                  ready === r.expected && !r.released,
                )}
                {btn(
                  "Re-score corrected key",
                  "v2",
                  r.versions.length > 0 && !r.released,
                )}
                {btn(
                  r.released ? "Results released" : "Release demo results",
                  "release",
                  r.versions.length === 2 && !r.released,
                )}
              </Panel>
            )}
          </>
        )}
      </div>
    </main>
  );
}
function App() {
  const [data, set] = useState(),
    [busy, lock] = useState(false),
    [msg, tell] = useState(""),
    [code, save] = useState("");
  const notice = typeof msg === "string"
    ? msg
    : data?.person?.paid === "PENDING"
      ? msg.payment
      : "";

  async function refresh() {
    try {
      set(await api("state"));
    } catch (e) {
      if (e.status === 401) set(null);
      else tell(e.message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (!data || busy) return;
    const timer = setInterval(refresh, 3500);
    return () => clearInterval(timer);
  }, [!!data, busy]);
  async function run(action, params = {}) {
    lock(true);
    tell("");
    try {
      const response = await api(action, params);
      if (response.key) save(response);
      if (action === "logout") {
        save("");
        set(null);
      } else await refresh();
      if (response.message) {
        tell(params.action === "pay"
          ? { payment: response.message }
          : response.message);
      }
    } catch (e) {
      tell(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <header>
        <div className="brand">
          <i>
            <Landmark />
          </i>
          ParikshaHub
        </div>
        {data ? (
          <div className="tools">
            <button aria-label="Refresh" onClick={refresh}>
              <RefreshCw size={17} />
            </button>
            <button onClick={() => run("logout")}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        ) : (
          <span>Saptagiri State Recruitment Board</span>
        )}
      </header>
      {notice && (
        <aside role="status">
          {notice}
          <button onClick={() => tell("")}>Dismiss</button>
        </aside>
      )}
      {code && (
        <aside>
          <div style={{overflowWrap:"anywhere"}}>Save these private keys before leaving this page.
            <div>Candidate <code>{code.key}</code></div>
            {code.admin && <><div>Scan hub <code>{code.scanner}</code></div><div>Admin <code>{code.admin}</code></div>
            Sign out and use each key with its matching role. These keys work only for this practice exam.</>}
          </div>
          <button onClick={() => save("")}>Saved</button>
        </aside>
      )}
      {data ? (
        <Dashboard data={data} run={run} busy={busy} />
      ) : (
        <Login run={run} busy={busy} />
      )}
      <footer>
        ParikshaHub · Practice environment · Fictional recruitment board
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
