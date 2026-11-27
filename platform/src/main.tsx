import React, { useState, useEffect, useRef, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  X,
  Menu,
  Sun,
  Moon,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Package,
  Truck,
  Users,
  GitBranch,
  AlertTriangle,
  Mail,
  ExternalLink,
  Settings,
  Command,
} from "lucide-react";
import {
  nav,
  money,
  pretty,
  fields,
  columns,
  type Field,
  type Row,
} from "./config.ts";
import "./styles.css";
let csrf = "";
async function api(url: string, method = "GET", body?: unknown) {
  const r = await fetch("/api" + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf,
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(
      data.error +
        (data.issues
          ? " " +
            data.issues.map((x: Row) => x.path + ": " + x.message).join("; ")
          : ""),
    );
  return data;
}
const go = (page: string) => {
  location.hash = "/" + page;
};
const status = (value: string) => (
  <span className={"badge " + String(value).replaceAll(" ", "_")}>
    {pretty(String(value))}
  </span>
);
function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark">
        <i />
        <i />
        <i />
      </span>
      Datrixon<span className="version">3</span>
    </span>
  );
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const el = ref.current;
    el?.querySelector<HTMLElement>("input,select,button,textarea")?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && el) {
        const f = Array.from(
          el.querySelectorAll<HTMLElement>(
            "button,input,select,textarea,a[href]",
          ),
        ).filter((x) => !x.hasAttribute("disabled"));
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === f.at(-1)) {
          e.preventDefault();
          f[0]?.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-shade" onClick={onClose}>
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2 id="modal-title">{title}</h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
function Relation({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: any;
  onChange: (value: string) => void;
}) {
  const [q, setQ] = useState(""),
    [result, setResult] = useState<Row>({ data: [], total: 0 }),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const t = setTimeout(
      () =>
        api(
          "/resources/" +
            field.resource +
            "?q=" +
            encodeURIComponent(q) +
            "&limit=50",
        )
          .then((r) => {
            if (active) setResult(r);
          })
          .catch((e) => {
            if (active) setError(e.message);
          }),
      150,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [field.resource, q]);
  return (
    <div className="relation">
      <input
        aria-label={"Search " + field.label}
        placeholder={"Find " + field.label.toLowerCase()}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <select
        aria-label={field.label}
        required={field.required !== false}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Select {field.label.toLowerCase()}</option>
        {result.data.map((r: Row) => (
          <option value={r.id} key={r.id}>
            {r.name || r.reference || r.title || r.id}
          </option>
        ))}
      </select>
      {result.total > 50 && (
        <small>Showing 50 matches. Refine your search.</small>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
function FieldInput({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: any;
  onChange: (v: any) => void;
}) {
  return (
    <label className={field.type === "textarea" ? "full" : ""}>
      <span>
        {field.label}
        {field.required === false && <small> Optional</small>}
      </span>
      {field.resource ? (
        <Relation field={field} value={value} onChange={onChange} />
      ) : field.options ? (
        <select
          value={value ?? field.options[0]}
          onChange={(e) => onChange(e.target.value)}
        >
          {field.options.map((x) => (
            <option key={x} value={x}>
              {pretty(x)}
            </option>
          ))}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          required={field.required !== false}
          rows={5}
          maxLength={16000}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          required={field.required !== false}
          type={field.type === "money" ? "number" : field.type || "text"}
          min={["number", "money"].includes(field.type || "") ? 0 : undefined}
          step={
            field.type === "money"
              ? "0.01"
              : field.type === "number"
                ? "1"
                : undefined
          }
          minLength={field.type === "password" ? 12 : undefined}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
function Form({
  spec,
  initial = {},
  onSubmit,
  submit = "Save",
}: {
  spec: Field[];
  initial?: Row;
  onSubmit: (v: Row) => Promise<void>;
  submit?: string;
}) {
  const [value, setValue] = useState<Row>(() =>
      Object.fromEntries(
        spec.map((f) => [
          f.key,
          initial[f.key] ?? f.default ?? f.options?.[0] ?? "",
        ]),
      ),
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = Object.fromEntries(
        spec.map((f) => [
          f.key,
          f.resource && !value[f.key]
            ? null
            : f.type === "money"
              ? Math.round(Number(value[f.key]) * 100)
              : f.type === "number"
                ? Number(value[f.key])
                : value[f.key],
        ]),
      );
      await onSubmit(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send}>
      <div className="form-grid">
        {spec.map((f) => (
          <FieldInput
            key={f.key}
            field={f}
            value={value[f.key]}
            onChange={(v) => setValue({ ...value, [f.key]: v })}
          />
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <footer className="form-footer">
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : submit}
        </button>
      </footer>
    </form>
  );
}
function TransactionForm({
  kind,
  initial = {},
  onSubmit,
}: {
  kind: "order" | "purchase";
  initial?: Row;
  onSubmit: (r: Row) => Promise<void>;
}) {
  const [value, setValue] = useState<Row>({
      ...initial,
      promised_date: new Date(Date.now() + 7 * 86400000)
        .toISOString()
        .slice(0, 10),
      expected_date: new Date(Date.now() + 7 * 86400000)
        .toISOString()
        .slice(0, 10),
    }),
    [lines, setLines] = useState([{ product_id: "", quantity: 1 }]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const spec: Field[] =
    kind === "order"
      ? [
          { key: "customer_id", label: "Customer", resource: "customers" },
          {
            key: "warehouse_id",
            label: "Fulfillment warehouse",
            resource: "warehouses",
          },
          {
            key: "campaign_id",
            label: "Source campaign",
            resource: "campaigns",
            required: false,
          },
          {
            key: "promised_date",
            label: "Customer promise date",
            type: "date",
          },
        ]
      : [
          { key: "supplier_id", label: "Supplier", resource: "suppliers" },
          {
            key: "warehouse_id",
            label: "Receiving warehouse",
            resource: "warehouses",
          },
          { key: "expected_date", label: "Expected arrival", type: "date" },
        ];
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const data: Row = { lines };
          for (const f of spec) data[f.key] = value[f.key] || null;
          if (initial.opportunity_id)
            data.opportunity_id = initial.opportunity_id;
          await onSubmit(data);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="form-grid">
        {spec.map((f) => (
          <FieldInput
            key={f.key}
            field={f}
            value={value[f.key]}
            onChange={(v) => setValue({ ...value, [f.key]: v })}
          />
        ))}
      </div>
      <h3>Order lines</h3>
      {lines.map((l, i) => (
        <div className="order-line" key={i}>
          <FieldInput
            field={{
              key: "product_id",
              label: "Product",
              resource: "products",
            }}
            value={l.product_id}
            onChange={(v) =>
              setLines(
                lines.map((x, j) => (j === i ? { ...x, product_id: v } : x)),
              )
            }
          />
          <FieldInput
            field={{ key: "quantity", label: "Quantity", type: "number" }}
            value={l.quantity}
            onChange={(v) =>
              setLines(
                lines.map((x, j) =>
                  j === i ? { ...x, quantity: Number(v) } : x,
                ),
              )
            }
          />
          <button
            type="button"
            className="icon-button"
            aria-label={"Remove line " + (i + 1)}
            disabled={lines.length === 1}
            onClick={() => setLines(lines.filter((_, j) => j !== i))}
          >
            <X size={18} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setLines([...lines, { product_id: "", quantity: 1 }])}
        disabled={lines.length >= 20}
      >
        <Plus size={16} /> Add line
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <footer className="form-footer">
        <small>
          Prices and totals are calculated from the product catalog.
        </small>
        <button className="primary" disabled={busy}>
          {busy ? "Creating…" : "Create " + kind + " order"}
        </button>
      </footer>
    </form>
  );
}
function App() {
  const [me, setMe] = useState<Row | null>(null),
    [config, setConfig] = useState<Row>({}),
    [page, setPage] = useState(
      location.hash.startsWith("#/") ? location.hash.slice(2) : "overview",
    ),
    [view, setView] = useState<Row | null>(null),
    [rows, setRows] = useState<Row[]>([]),
    [total, setTotal] = useState(0),
    [pagination, setPagination] = useState(1),
    [query, setQuery] = useState(""),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState<Row | null>(null),
    [authMode, setAuthMode] = useState<string | null>(null),
    [dark, setDark] = useState(localStorage.getItem("dx-theme") === "dark"),
    [mobile, setMobile] = useState(false),
    [question, setQuestion] = useState(""),
    [answer, setAnswer] = useState<Row | null>(null),
    [asking, setAsking] = useState(false),
    [sort, setSort] = useState<{ key: string; direction: number }>({
      key: "",
      direction: 1,
    }),
    [lookup, setLookup] = useState<Record<string, string>>({}),
    [globalQuery, setGlobalQuery] = useState(""),
    [searchResults, setSearchResults] = useState<Row[]>([]),
    [providers, setProviders] = useState<Row[]>([]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("dx-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const change = () => {
      setPage(
        location.hash.startsWith("#/") ? location.hash.slice(2) : "overview",
      );
      setQuery("");
      setPagination(1);
      setMobile(false);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  async function loadMe() {
    try {
      const m = await api("/me");
      csrf = m.actor.csrf_token;
      setMe(m);
      return m;
    } catch {
      setMe(null);
      return null;
    }
  }
  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const m = me || (await loadMe());
      if (!m) return;
      const v = await api("/overview");
      setView(v);
      if (page === "integrations") {
        const p = await api("/integrations");
        setProviders(p.providers);
      } else if (page === "settings") {
        const r = await api("/members");
        setRows(r.data);
      } else if (page === "admin") {
        const r = await api("/admin/organizations");
        setRows(r.data);
      } else if (columns[page]) {
        const r = await api(
          "/resources/" +
            page +
            "?q=" +
            encodeURIComponent(query) +
            "&page=" +
            pagination,
        );
        setRows(r.data);
        setTotal(r.total);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    api("/config")
      .then(setConfig)
      .catch((e) => setError(e.message));
    loadMe().then(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (me) {
      const t = setTimeout(refresh, query ? 250 : 0);
      return () => clearTimeout(t);
    }
  }, [me, page, query, pagination]);
  useEffect(() => {
    if (!me) return;
    let active = true;
    const resources = [
      "customers",
      "products",
      "suppliers",
      "warehouses",
      "orders",
      "employees",
      "campaigns",
    ].filter((r) => me!.modules.includes(r));
    Promise.all(
      resources.map(async (r) => {
        const x = await api("/resources/" + r + "?limit=100");
        return x.data;
      }),
    )
      .then((all) => {
        if (active)
          setLookup(
            Object.fromEntries(
              all
                .flat()
                .map((r: Row) => [r.id, r.name || r.reference || r.title]),
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [me, view?.counts?.customers, view?.counts?.products]);
  useEffect(() => {
    if (!me || globalQuery.length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      const sources = [
        "customers",
        "orders",
        "products",
        "tasks",
        "documents",
      ].filter((r) => me!.modules.includes(r));
      Promise.all(
        sources.map(async (r) => {
          const x = await api(
            "/resources/" +
              r +
              "?q=" +
              encodeURIComponent(globalQuery) +
              "&limit=4",
          );
          return x.data.map((v: Row) => ({ ...v, resource: r }));
        }),
      )
        .then((all) => {
          if (active) setSearchResults(all.flat());
        })
        .catch(() => {});
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [globalQuery, me]);
  const can = (...roles: string[]) => !!me && roles.includes(me!.actor.role);
  async function changed(url: string, body: Row = {}, method = "POST") {
    await api(url, method, body);
    setModal(null);
    setNotice("Saved. The change is recorded in audit history.");
    await refresh();
  }
  async function openRecord(resource: string, record: Row) {
    if (resource === "customers") {
      try {
        setModal({
          kind: "customer",
          record,
          data: await api("/customers/" + record.id + "/360"),
        });
      } catch (e) {
        setError((e as Error).message);
      }
    } else setModal({ kind: "record", resource, record });
  }
  async function ask(value = question) {
    setAsking(true);
    try {
      setAnswer(await api("/intelligence/ask", "POST", { question: value }));
    } catch (e) {
      setAnswer({ status: "withheld", text: (e as Error).message });
    } finally {
      setAsking(false);
    }
  }
  const hrefParams = new URLSearchParams(location.search);
  const tokenPurpose = ["verify", "reset", "invite"].find((x) =>
    hrefParams.has(x),
  );
  if (!me)
    return (
      <>
        <div className="site">
          <nav className="site-nav">
            <Logo />
            <div>
              <a href="#platform">Platform</a>
              <a href="#workflow">How it works</a>
              <a href="#pricing">Pricing</a>
              <button onClick={() => setAuthMode("login")}>Sign in</button>
              <button
                className="primary"
                onClick={() => setAuthMode("register")}
              >
                Create organization
              </button>
            </div>
          </nav>
          <main>
            <section className="hero">
              <div>
                <span className="eyebrow">
                  THE CONNECTED DISTRIBUTION WORKSPACE
                </span>
                <h1>
                  Keep every
                  <br />
                  customer promise.
                </h1>
                <p>
                  Bring sales, stock, purchasing, and delivery into one
                  operating picture. Find the commitment at risk, see the
                  evidence, and coordinate the next move.
                </p>
                <div className="hero-actions">
                  {config.demo_enabled && (
                    <button
                      className="primary"
                      disabled={loading}
                      onClick={async () => {
                        setLoading(true);
                        try {
                          await api("/auth/demo", "POST", { role: "owner" });
                          await loadMe();
                          go("overview");
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setLoading(false);
                        }
                      }}
                    >
                      {loading
                        ? "Preparing workspace…"
                        : "Explore the working demo"}
                    </button>
                  )}
                  <button onClick={() => setAuthMode("register")}>
                    Start a clean workspace
                  </button>
                </div>
                <p className="fine">
                  Synthetic demo data · No payment required · Every action has
                  evidence
                </p>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
              </div>
              <div
                className="hero-board"
                aria-label="Example commitment workflow"
              >
                <div className="board-heading">
                  <span className="mark">N</span>
                  <div>
                    <b>Northline Distribution</b>
                    <small>Synthetic operating scenario</small>
                  </div>
                  <span className="badge open">Action needed</span>
                </div>
                <div className="promise">
                  <span>Customer commitment</span>
                  <h2>Juniper Supply Co.</h2>
                  <p>Precision valve kit replenishment</p>
                </div>
                <div className="promise-step">
                  <CheckCircle2 />
                  <div>
                    <b>Customer order confirmed</b>
                    <span>Sales promise recorded</span>
                  </div>
                </div>
                <div className="promise-step warning">
                  <Package />
                  <div>
                    <b>Inventory shortfall detected</b>
                    <span>Evidence links order, stock, and supplier</span>
                  </div>
                </div>
                <div className="promise-step">
                  <ShieldCheck />
                  <div>
                    <b>Replenishment requires review</b>
                    <span>An independent colleague approves</span>
                  </div>
                </div>
                <div className="board-footer">
                  <Activity size={16} />
                  One traceable path from promise to outcome
                </div>
              </div>
            </section>
            <section id="platform" className="site-section">
              <span className="eyebrow">
                ONE BUSINESS. ONE OPERATING PICTURE.
              </span>
              <h2>
                The handoffs are where
                <br />
                business gets complicated.
              </h2>
              <div className="feature-grid">
                {[
                  [
                    Users,
                    "Know the customer",
                    "Connect opportunity, order, activity, and account health.",
                  ],
                  [
                    Package,
                    "Know the constraint",
                    "See stock availability, purchase dependencies, and fulfillment readiness.",
                  ],
                  [
                    Truck,
                    "Protect the delivery",
                    "Review delivery exceptions and their customer commitments.",
                  ],
                  [
                    ShieldCheck,
                    "Act with accountability",
                    "Ground decisions in reconciled records, permissions, and independent review.",
                  ],
                ].map(([Icon, title, text]: any) => (
                  <article key={title}>
                    <Icon size={25} />
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </article>
                ))}
              </div>
            </section>
            <section id="workflow" className="site-section split">
              <h2>
                A decision you can
                <br />
                follow all the way through.
              </h2>
              <div>
                <p>
                  Datrixon connects a customer promise to the records that
                  support it. Stock and delivery rules identify exceptions. Each
                  recommendation includes the affected orders, the basis for its
                  impact, and a reviewable next action.
                </p>
                <p>
                  The first release supports wholesale distribution workflows.
                  Shipping is explicitly simulated until a real carrier provider
                  is configured. No customer results or savings are implied.
                </p>
                <a
                  href="https://github.com/Jithendra-data/datrixon"
                  target="_blank"
                  rel="noreferrer"
                >
                  Inspect the project <ExternalLink size={15} />
                </a>
              </div>
            </section>
            <section id="pricing" className="site-section">
              <span className="eyebrow">DESIGNED FOR GROWING OPERATIONS</span>
              <h2>A practical place to start.</h2>
              <p>
                Packaging hypotheses for customer discovery. These are not
                active commercial offers.
              </p>
              <div className="pricing-grid">
                {[
                  [
                    "Team",
                    "$199",
                    "25 users · shared operations · evidence and approvals",
                  ],
                  [
                    "Business",
                    "$499",
                    "100 users · expanded workflows · provider integrations",
                  ],
                  [
                    "Enterprise",
                    "Talk with us",
                    "Deployment, security, and integration requirements assessed individually",
                  ],
                ].map(([name, price, desc]) => (
                  <article key={name}>
                    <h3>{name}</h3>
                    <strong>
                      {price}
                      <small>
                        {price.startsWith("$") ? " / organization / month" : ""}
                      </small>
                    </strong>
                    <p>{desc}</p>
                    <button onClick={() => setAuthMode("register")}>
                      Evaluate {name.toLowerCase()}
                    </button>
                  </article>
                ))}
              </div>
            </section>
            <footer className="site-footer">
              <Logo />
              <span>Built for clear decisions and accountable action.</span>
              <button onClick={() => setAuthMode("register")}>
                Start an evaluation
              </button>
            </footer>
          </main>
        </div>
        {(authMode || tokenPurpose) && (
          <Modal
            title={
              tokenPurpose
                ? pretty(tokenPurpose) + " account"
                : authMode === "register"
                  ? "Create your organization"
                  : authMode === "reset"
                    ? "Reset your password"
                    : "Welcome back"
            }
            onClose={() => {
              setAuthMode(null);
              if (tokenPurpose) {
                history.replaceState({}, "", location.pathname);
              }
            }}
          >
            <Form
              spec={
                tokenPurpose
                  ? tokenPurpose === "verify"
                    ? []
                    : [
                        ...(tokenPurpose === "invite"
                          ? [{ key: "name", label: "Your full name" }]
                          : []),
                        {
                          key: "password",
                          label: "New password (at least 12 characters)",
                          type: "password",
                        },
                      ]
                  : authMode === "register"
                    ? [
                        { key: "name", label: "Your full name" },
                        { key: "organization", label: "Organization name" },
                        { key: "email", label: "Work email", type: "email" },
                        {
                          key: "password",
                          label: "Password (at least 12 characters)",
                          type: "password",
                        },
                      ]
                    : [
                        { key: "email", label: "Work email", type: "email" },
                        ...(authMode === "reset"
                          ? []
                          : [
                              {
                                key: "password",
                                label: "Password",
                                type: "password",
                              },
                            ]),
                      ]
              }
              submit={
                tokenPurpose === "verify"
                  ? "Verify email"
                  : tokenPurpose
                    ? "Continue"
                    : authMode === "register"
                      ? "Create organization"
                      : authMode === "reset"
                        ? "Send reset link"
                        : "Sign in"
              }
              onSubmit={async (v) => {
                if (tokenPurpose) {
                  await api("/auth/token", "POST", {
                    ...v,
                    purpose: tokenPurpose,
                    token: hrefParams.get(tokenPurpose),
                  });
                  history.replaceState({}, "", location.pathname);
                  await loadMe();
                  setAuthMode(null);
                } else if (authMode === "register" || authMode === "reset") {
                  await api("/auth/" + authMode, "POST", v);
                  setNotice("Check your email for a one-time link.");
                  setAuthMode(null);
                } else {
                  await api("/auth/login", "POST", v);
                  await loadMe();
                  setAuthMode(null);
                }
              }}
            />
            {!tokenPurpose && (
              <div className="auth-switch">
                <button
                  className="text-button"
                  onClick={() =>
                    setAuthMode(authMode === "register" ? "login" : "register")
                  }
                >
                  {authMode === "register"
                    ? "Already have an account? Sign in"
                    : "Create a new organization"}
                </button>
                <button
                  className="text-button"
                  onClick={() => setAuthMode("reset")}
                >
                  Forgot password?
                </button>
              </div>
            )}
          </Modal>
        )}
        {notice && (
          <div className="toast" role="status">
            {notice}
            <button aria-label="Dismiss notice" onClick={() => setNotice("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {config.development_mailbox && <DevMailbox />}
      </>
    );
  const currentNav = nav.find((n) => n.id === page);
  const title = currentNav?.label || "Workspace";
  const visibleNav = nav.filter((n) =>
    n.permission === "platform_admin"
      ? me!.actor.platform_admin
      : ["overview", "intelligence", "trust"].includes(n.id) ||
        me!.modules.includes(n.permission || n.id),
  );
  const sorted = [...rows].sort((a, b) =>
    sort.key
      ? String(a[sort.key] ?? "").localeCompare(
          String(b[sort.key] ?? ""),
          undefined,
          { numeric: true },
        ) * sort.direction
      : 0,
  );
  function cell(key: string, value: any) {
    if (key.endsWith("_cents")) return money(Number(value));
    if (key === "status" || key === "stage" || key === "classification")
      return status(value);
    if (key.endsWith("_id"))
      return lookup[value] || String(value || "—").slice(0, 12);
    if (key.endsWith("_date") || key.endsWith("_at"))
      return value ? String(value).slice(0, 10) : "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value ?? "—");
  }
  function actions(resource: string, r: Row) {
    return (
      <div className="row-actions">
        {resource === "orders" &&
          r.status === "confirmed" &&
          can("owner", "admin", "warehouse") && (
            <button
              onClick={() =>
                changed("/orders/" + r.id + "/allocate", {
                  version: r.version,
                }).catch((e) => setError(e.message))
              }
            >
              Allocate
            </button>
          )}
        {resource === "orders" &&
          r.status === "allocated" &&
          can("owner", "admin", "warehouse", "logistics") && (
            <button onClick={() => setModal({ kind: "ship", record: r })}>
              Ship in sandbox
            </button>
          )}
        {resource === "orders" &&
          r.status === "delivered" &&
          can("owner", "admin", "finance", "warehouse") && (
            <button onClick={() => setModal({ kind: "return", record: r })}>
              Receive return
            </button>
          )}
        {resource === "purchase_orders" &&
          r.status === "ordered" &&
          can("owner", "admin", "warehouse", "purchasing") && (
            <button
              onClick={() =>
                changed("/purchases/" + r.id + "/receive", {
                  version: r.version,
                }).catch((e) => setError(e.message))
              }
            >
              Receive
            </button>
          )}
        {resource === "shipments" &&
          r.status !== "delivered" &&
          can("owner", "admin", "logistics") && (
            <>
              <button
                onClick={() =>
                  setModal({ kind: "shipment", record: r, status: "delayed" })
                }
              >
                Report delay
              </button>
              <button
                onClick={() =>
                  setModal({ kind: "shipment", record: r, status: "delivered" })
                }
              >
                Confirm delivery
              </button>
            </>
          )}
        {resource === "invoices" &&
          r.status !== "paid" &&
          can("owner", "admin", "finance") && (
            <button onClick={() => setModal({ kind: "payment", record: r })}>
              Record payment
            </button>
          )}
        {resource === "tasks" &&
          r.status !== "complete" &&
          me!.write_modules.includes("tasks") && (
            <button
              onClick={() =>
                changed(
                  "/resources/tasks/" + r.id,
                  { version: r.version, status: "complete" },
                  "PATCH",
                ).catch((e) => setError(e.message))
              }
            >
              Complete
            </button>
          )}
        {resource === "notifications" && !r.read_at && (
          <button
            onClick={() =>
              changed("/notifications/" + r.id + "/read").catch((e) =>
                setError(e.message),
              )
            }
          >
            Mark read
          </button>
        )}
        <button className="text-button" onClick={() => openRecord(resource, r)}>
          View
        </button>
      </div>
    );
  }
  function recommendations() {
    const recs = (view?.recommendations || []).filter(
      (r: Row) => r.condition_active !== false,
    );
    return (
      <div className="exception-list">
        {recs.length ? (
          recs.map((r: Row) => (
            <article key={r.id} className="exception">
              <div className="exception-icon">
                {r.rule.includes("inventory") ? (
                  <Package size={21} />
                ) : (
                  <Truck size={21} />
                )}
              </div>
              <div className="exception-body">
                <div className="exception-heading">
                  <h3>{r.title}</h3>
                  {status(r.status)}
                </div>
                <p>{r.explanation}</p>
                <div className="exception-bottom">
                  <span>{money(r.impact_cents)} order value exposed</span>
                  <button
                    className="text-button"
                    onClick={() =>
                      setModal({ kind: "recommendation", record: r })
                    }
                  >
                    Review evidence <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="empty">
            <ShieldCheck />
            <h3>No active commitment exceptions</h3>
            <p>
              Evaluate your operational records to check stock dependencies and
              delivery exceptions.
            </p>
          </div>
        )}
      </div>
    );
  }
  return (
    <div
      className={"app-shell " + (mobile ? "mobile-open" : "")}
      style={{ "--brand": me!.organization.brand_color } as React.CSSProperties}
    >
      <a
        href="#main-content"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Skip to workspace
      </a>
      <aside className="sidebar">
        <div className="sidebar-logo">
          <Logo />
          <button
            className="mobile-only icon-button"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="org-switch">
          <span className="org-avatar">{me!.organization.name[0]}</span>
          <div>
            <b>{me!.organization.name}</b>
            <small>{pretty(me!.actor.role)} workspace</small>
          </div>
          <ChevronDown size={15} />
          {me!.organizations.length > 1 && (
            <select
              aria-label="Switch organization"
              value={me!.actor.tenant_id}
              onChange={async (e) => {
                await api("/organizations/switch", "POST", {
                  tenant_id: e.target.value,
                });
                await loadMe();
              }}
            >
              {me!.organizations.map((o: Row) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <nav aria-label="Workspace navigation">
          {visibleNav.map((n) => (
            <React.Fragment key={n.id}>
              {n.section && <div className="nav-section">{n.section}</div>}
              <a
                href={"#/" + n.id}
                className={page === n.id ? "active" : ""}
                aria-current={page === n.id ? "page" : undefined}
              >
                <n.icon size={18} />
                <span>{n.label}</span>
                {n.id === "notifications" &&
                  view?.recommendations?.length > 0 && (
                    <small>{view!.recommendations.length}</small>
                  )}
              </a>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="user-avatar">{me!.actor.name[0]}</span>
          <div>
            <b>{me!.actor.name}</b>
            <small>{me!.actor.email}</small>
          </div>
          <button
            aria-label="Sign out"
            className="icon-button"
            onClick={async () => {
              await api("/logout", "POST", {});
              csrf = "";
              setMe(null);
              setView(null);
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-only"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={22} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <b>{title}</b>
          </div>
          <div className="topbar-tools">
            <div className="global-search">
              <Search size={17} />
              <input
                aria-label="Search all permitted records"
                placeholder="Search your workspace"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
              />
              {globalQuery.length >= 2 && (
                <div className="search-results">
                  {searchResults.length ? (
                    searchResults.map((r) => (
                      <button
                        key={r.resource + r.id}
                        onClick={() => {
                          go(r.resource);
                          setGlobalQuery("");
                          openRecord(r.resource, r);
                        }}
                      >
                        <span>{r.name || r.reference || r.title}</span>
                        <small>{pretty(r.resource)}</small>
                      </button>
                    ))
                  ) : (
                    <p>No permitted records found.</p>
                  )}
                </div>
              )}
            </div>
            <button
              className="icon-button"
              aria-label={dark ? "Use light theme" : "Use dark theme"}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="icon-button"
              aria-label="Open notifications"
              onClick={() => go("notifications")}
            >
              <Mail size={19} />
            </button>
          </div>
        </header>
        {me!.actor.demo && (
          <div className="demo-banner">
            <span>
              <span className="tiny-mark">DEMO</span> Connected synthetic
              business data. Carrier results and delivery proofs are simulated.
            </span>
            <select
              className="demo-persona"
              aria-label="Demo persona (simulated identities)"
              value={me.actor.role}
              onChange={async (e) => {
                try {
                  await api("/demo/persona", "POST", { role: e.target.value });
                  await loadMe();
                  go("overview");
                  setNotice(
                    "Demo identity switched. This is a synthetic persona simulation.",
                  );
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {config.roles?.map((role: string) => (
                <option value={role} key={role}>
                  {pretty(role)} persona
                </option>
              ))}
            </select>
            <button
              className="text-button"
              onClick={() => setModal({ kind: "guide" })}
            >
              Demo guide
            </button>
          </div>
        )}
        <main id="main-content" className="main-content" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {["overview", "intelligence", "trust"].includes(page)
                  ? "INTELLIGENCE THAT CONNECTS THE WORK"
                  : "CONNECTED BUSINESS OPERATIONS"}
              </div>
              <h1>{title}</h1>
              <p>
                {page === "overview"
                  ? "See what needs attention. Understand the impact. Close the loop."
                  : page === "intelligence"
                    ? "Ask supported business questions, with the records and definitions behind every answer."
                    : page === "trust"
                      ? "Reconciliation, definitions, and accountable decisions in one place."
                      : page === "pipeline"
                        ? "Keep customer conversations connected to operational commitments."
                        : "Manage " +
                          title.toLowerCase() +
                          " in your organization workspace."}
              </p>
            </div>
            <div className="page-actions">
              <button aria-label="Refresh workspace" onClick={refresh}>
                <RefreshCw size={16} />
                Refresh
              </button>
              {fields[page] && me!.write_modules.includes(page) && (
                <button
                  className="primary"
                  onClick={() => setModal({ kind: "create", resource: page })}
                >
                  <Plus size={16} />
                  Add{" "}
                  {page === "customers"
                    ? "customer"
                    : page === "employees"
                      ? "employee"
                      : pretty(page).replace(/s$/, "").toLowerCase()}
                </button>
              )}
              {page === "pipeline" &&
                me!.write_modules.includes("opportunities") && (
                  <button
                    className="primary"
                    onClick={() =>
                      setModal({ kind: "create", resource: "opportunities" })
                    }
                  >
                    <Plus size={16} />
                    New opportunity
                  </button>
                )}
              {page === "orders" && can("owner", "admin", "sales") && (
                <button
                  className="primary"
                  onClick={() => setModal({ kind: "order" })}
                >
                  <Plus size={16} />
                  New order
                </button>
              )}
              {page === "purchase_orders" &&
                can("owner", "admin", "purchasing") && (
                  <button
                    className="primary"
                    onClick={() => setModal({ kind: "purchase" })}
                  >
                    <Plus size={16} />
                    New purchase order
                  </button>
                )}
            </div>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
              <button className="text-button" onClick={refresh}>
                Retry
              </button>
            </div>
          )}
          {loading && !view ? (
            <div className="loading" role="status">
              Loading your operating picture…
            </div>
          ) : (
            <>
              {page === "overview" && view && (
                <>
                  <div className="metrics-strip">
                    {[
                      [
                        "Open commitments",
                        money(view!.metrics.open_commitments_cents),
                        view!.metrics.open_orders + " orders to fulfill",
                      ],
                      [
                        "Commitments exposed",
                        view.pending_events > 0
                          ? "Recheck needed"
                          : money(view!.metrics.risk_exposure_cents),
                        "Unique affected orders; not predicted loss",
                      ],
                      [
                        me.modules.includes("opportunities")
                          ? "Weighted pipeline"
                          : "Open sales orders",
                        me.modules.includes("opportunities")
                          ? money(view!.metrics.weighted_pipeline_cents)
                          : String(view!.metrics.open_orders),
                        me.modules.includes("opportunities")
                          ? "Stage-weighted opportunity value"
                          : "Customer commitments awaiting fulfillment",
                      ],
                      [
                        "Available stock",
                        Number(view!.metrics.available_units).toLocaleString(),
                        "Units on hand less reservations",
                      ],
                    ].map(([label, value, detail]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                        <small>{detail}</small>
                      </div>
                    ))}
                  </div>
                  <div className="operating-line">
                    <span className={"trust-label " + view!.trust.status}>
                      <ShieldCheck size={17} />
                      {pretty(view!.trust.status)} operational evidence
                    </span>
                    <span>
                      {view!.trust.passed}/{view!.trust.total} reconciliation
                      checks
                    </span>
                    <span>Business cutoff {view!.business_cutoff}</span>
                    <button className="text-button" onClick={() => go("trust")}>
                      Inspect evidence
                    </button>
                  </div>
                  <div className="overview-grid">
                    <section className="panel main-panel">
                      <div className="panel-heading">
                        <div>
                          <h2>Commitment exceptions</h2>
                          <p>
                            Ranked by affected order value. Overlapping risks
                            are not added together.
                          </p>
                        </div>
                        {can(
                          "owner",
                          "admin",
                          "executive",
                          "purchasing",
                          "warehouse",
                          "logistics",
                        ) && (
                          <button
                            onClick={() =>
                              changed("/intelligence/evaluate").catch((e) =>
                                setError(e.message),
                              )
                            }
                          >
                            <Activity size={16} />
                            Evaluate
                          </button>
                        )}
                      </div>
                      {recommendations()}
                    </section>
                    <aside className="insight-rail">
                      <section className="panel">
                        <div className="panel-heading">
                          <h2>Ask your business</h2>
                          <Sparkles size={18} />
                        </div>
                        <p>Grounded in your current permitted records.</p>
                        {[
                          "What is at risk?",
                          "What is weighted pipeline?",
                          "What stock is available?",
                        ].map((q) => (
                          <button
                            className="question-shortcut"
                            key={q}
                            onClick={() => {
                              setQuestion(q);
                              go("intelligence");
                              ask(q);
                            }}
                          >
                            {q}
                            <ChevronRight size={16} />
                          </button>
                        ))}
                      </section>
                      <section className="panel">
                        <div className="panel-heading">
                          <h2>Recent activity</h2>
                        </div>
                        <div className="timeline">
                          {view!.timeline.slice(0, 6).map((e: Row) => (
                            <div key={e.id}>
                              <Activity size={14} />
                              <span>
                                {pretty(e.kind.replaceAll(".", " "))}
                                <small>
                                  {new Date(e.created_at).toLocaleTimeString(
                                    [],
                                    { hour: "2-digit", minute: "2-digit" },
                                  )}
                                </small>
                              </span>
                            </div>
                          ))}
                        </div>
                      </section>
                      <div className="rail-note">
                        <ShieldCheck size={19} />
                        <p>
                          No hidden execution. Consequential recommendations
                          require an independent approval.
                        </p>
                      </div>
                    </aside>
                  </div>
                  <section className="panel commitment-flow">
                    <h2>The commitment loop</h2>
                    <div>
                      {[
                        ["Customer", "customers", Users],
                        ["Opportunity", "pipeline", GitBranch],
                        ["Order", "orders", Package],
                        ["Supply", "purchase_orders", Activity],
                        ["Delivery", "shipments", Truck],
                        ["Outcome", "trust", ShieldCheck],
                      ].map(([label, target, Icon]: any) => (
                        <button key={label} onClick={() => go(target)}>
                          <Icon size={21} />
                          {label}
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              )}
              {page === "pipeline" && view && (
                <>
                  <div className="pipeline-summary">
                    <span>{view!.opportunities.length} opportunities</span>
                    <b>
                      {money(view!.metrics.open_pipeline_cents)} open pipeline
                    </b>
                    <span>Weights: 20% / 35% / 60% / 80%</span>
                  </div>
                  <div className="kanban">
                    {[
                      "qualified",
                      "discovery",
                      "proposal",
                      "negotiation",
                      "won",
                      "lost",
                    ].map((stage) => {
                      const deals = view!.opportunities.filter(
                        (o: Row) => o.stage === stage,
                      );
                      return (
                        <section key={stage}>
                          <header>
                            <h2>{pretty(stage)}</h2>
                            <span>{deals.length}</span>
                          </header>
                          <p>
                            {money(
                              deals.reduce(
                                (n: number, o: Row) => n + o.amount_cents,
                                0,
                              ),
                            )}
                          </p>
                          {deals.map((o: Row) => (
                            <button
                              className="deal"
                              key={o.id}
                              onClick={() =>
                                setModal({ kind: "opportunity", record: o })
                              }
                            >
                              <span>{lookup[o.customer_id] || "Customer"}</span>
                              <b>{o.name}</b>
                              <strong>{money(o.amount_cents)}</strong>
                              <small>
                                Close {String(o.close_date).slice(0, 10)}
                              </small>
                              <span className="deal-risk">
                                {o.risk.score} / 100 rule risk
                              </span>
                            </button>
                          ))}
                        </section>
                      );
                    })}
                  </div>
                </>
              )}
              {page === "intelligence" && view && (
                <div className="intelligence-layout">
                  <section className="panel assistant">
                    <div className="assistant-intro">
                      <span className="assistant-mark">
                        <Sparkles size={28} />
                      </span>
                      <h2>
                        A clear answer starts
                        <br />
                        with trustworthy evidence.
                      </h2>
                      <p>
                        Choose an approved question or ask about pipeline,
                        stock, order exposure, cash, receivables, or gross order
                        margin.
                      </p>
                    </div>
                    <div className="question-examples">
                      {[
                        "What is at risk?",
                        "What is weighted pipeline?",
                        "What cash was collected?",
                        "What stock is available?",
                      ].map((q) => (
                        <button
                          key={q}
                          onClick={() => {
                            setQuestion(q);
                            ask(q);
                          }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                    <form
                      className="ask-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        ask();
                      }}
                    >
                      <label className="sr-only" htmlFor="business-question">
                        Your business question
                      </label>
                      <input
                        id="business-question"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Ask about your business…"
                        required
                        maxLength={500}
                      />
                      <button className="primary" disabled={asking}>
                        {asking ? "Checking evidence…" : "Ask with evidence"}
                      </button>
                    </form>
                    {answer && (
                      <article className="answer" aria-live="polite">
                        {status(answer.status)}
                        {answer.value !== undefined && (
                          <strong>
                            {answer.currency
                              ? money(answer.value)
                              : answer.value.toLocaleString()}
                          </strong>
                        )}
                        <p>{answer.text}</p>
                        {answer.status === "interpretation_required" && (
                          <button
                            onClick={() => {
                              setQuestion(answer.interpreted_question);
                              ask(answer.interpreted_question);
                            }}
                          >
                            Ask: {answer.interpreted_question}
                          </button>
                        )}
                        {answer.uncertainty && (
                          <p className="fine">{answer.uncertainty}</p>
                        )}
                        {answer.evidence?.length > 0 && (
                          <details>
                            <summary>Answer provenance and sources</summary>
                            <p>
                              Method: {answer.provider}. Business cutoff:{" "}
                              {answer.business_cutoff}.
                            </p>
                            {answer.evidence.map((e: Row) => (
                              <div className="provenance" key={e.type}>
                                <button
                                  className="text-button"
                                  onClick={() => go(e.type)}
                                >
                                  {pretty(e.type)}
                                </button>
                                <small>{e.scope}</small>
                                <code>{e.evidence_hash}</code>
                              </div>
                            ))}
                          </details>
                        )}
                      </article>
                    )}
                  </section>
                  <aside className="panel">
                    <h2>Decision queue</h2>
                    <p>Keep the evidence connected to the next action.</p>
                    {recommendations()}
                  </aside>
                </div>
              )}
              {page === "trust" && view && (
                <>
                  <div className="trust-summary panel">
                    <ShieldCheck size={34} />
                    <div>
                      <h2>{pretty(view!.trust.status)} operating records</h2>
                      <p>
                        {view!.trust.passed} of {view!.trust.total}{" "}
                        reconciliation checks pass. {view!.trust.scope}
                      </p>
                      <p>
                        Evidence fingerprint{" "}
                        <code>{view!.evidence_hash.slice(0, 24)}…</code>
                      </p>
                    </div>
                    {status(view!.stale ? "stale" : "current")}
                  </div>
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>Reconciliation controls</h2>
                      <button onClick={() => setModal({ kind: "audit" })}>
                        View audit history
                      </button>
                    </div>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Control</th>
                            <th>Source</th>
                            <th>Published</th>
                            <th>Result</th>
                          </tr>
                        </thead>
                        <tbody>
                          {view!.trust.checks.map((c: Row) => (
                            <tr key={c.id}>
                              <td>{c.label}</td>
                              <td>{c.source}</td>
                              <td>{c.published}</td>
                              <td>{status(c.pass ? "pass" : "blocked")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <section className="panel">
                    <h2>Governed metric definitions</h2>
                    <dl className="definition-list">
                      <dt>Commitment exposure</dt>
                      <dd>
                        Total value of unique orders linked to active
                        exceptions; not a probability of loss.
                      </dd>
                      <dt>Weighted pipeline</dt>
                      <dd>
                        Open deal values multiplied by fixed stage weights,
                        rounded once at the aggregate.
                      </dd>
                      <dt>Cash collected</dt>
                      <dd>
                        Payments recorded against invoices. Credits are
                        separate; no financial transfers occur.
                      </dd>
                      <dt>Gross order margin</dt>
                      <dd>
                        Order-line selling price less snapshotted cost,
                        excluding overhead, freight, taxes and returns.
                      </dd>
                      <dt>Available stock</dt>
                      <dd>
                        On-hand units less reservations. Products remain
                        separate for allocation decisions.
                      </dd>
                    </dl>
                  </section>
                </>
              )}
              {columns[page] && (
                <>
                  {page === "employees" && view?.workload.length > 0 && (
                    <section className="panel workload">
                      <h2>Assigned open work</h2>
                      {view!.workload.map((e: Row) => (
                        <div key={e.id}>
                          <span>
                            {e.name}
                            <small>{e.department}</small>
                          </span>
                          <div className="meter">
                            <i
                              style={{
                                width:
                                  Math.min(
                                    100,
                                    (e.assigned_hours / e.capacity_hours) * 100,
                                  ) + "%",
                              }}
                            />
                          </div>
                          <b>
                            {e.assigned_hours} / {e.capacity_hours} h
                          </b>
                        </div>
                      ))}
                      <small>
                        Open assigned task estimates compared with weekly
                        capacity. Due dates do not make this a timesheet or
                        payroll system.
                      </small>
                    </section>
                  )}
                  {page === "campaigns" && view && (
                    <section className="panel">
                      <h2>Campaign-to-revenue attribution</h2>
                      <p>
                        Explicit campaign links, not inferred attribution. Order
                        value is separate from collected cash.
                      </p>
                      <div className="attribution-bars">
                        {view!.campaigns.map((c: Row) => (
                          <div key={c.id}>
                            <span>{c.name}</span>
                            <div className="meter">
                              <i
                                style={{
                                  width:
                                    Math.min(
                                      100,
                                      (c.ordered_cents /
                                        Math.max(
                                          1,
                                          ...view!.campaigns.map(
                                            (x: Row) => x.ordered_cents,
                                          ),
                                        )) *
                                        100,
                                    ) + "%",
                                }}
                              />
                            </div>
                            <b>{money(c.ordered_cents)}</b>
                            <small>{c.opportunities} opportunities</small>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                  <section className="panel resource-panel">
                    <div className="table-toolbar">
                      <div className="filter-input">
                        <Search size={17} />
                        <input
                          aria-label={"Filter " + title}
                          placeholder={"Filter " + title.toLowerCase()}
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setPagination(1);
                          }}
                        />
                      </div>
                      <span>{total} records</span>
                      <a
                        className="button"
                        href={"/api/export/" + page}
                        download
                      >
                        <Download size={16} />
                        Export
                      </a>
                      {page === "customers" && can("owner", "admin") && (
                        <button onClick={() => setModal({ kind: "import" })}>
                          Import CSV
                        </button>
                      )}
                    </div>
                    {loading && (
                      <div className="table-loading" role="status">
                        Refreshing records…
                      </div>
                    )}
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            {columns[page]
                              .filter(
                                (k) =>
                                  !(
                                    k === "unit_cost_cents" &&
                                    !can(
                                      "owner",
                                      "admin",
                                      "executive",
                                      "finance",
                                      "purchasing",
                                      "analyst",
                                    )
                                  ),
                              )
                              .map((k) => (
                                <th key={k}>
                                  <button
                                    onClick={() =>
                                      setSort({
                                        key: k,
                                        direction:
                                          sort.key === k ? -sort.direction : 1,
                                      })
                                    }
                                  >
                                    {pretty(
                                      k
                                        .replace("_cents", "")
                                        .replace("_id", ""),
                                    )}
                                    <ChevronDown size={12} />
                                  </button>
                                </th>
                              ))}
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sorted.map((r: Row, i) => (
                            <tr
                              key={r.id || r.product_id + r.warehouse_id || i}
                            >
                              {columns[page]
                                .filter(
                                  (k) =>
                                    !(
                                      k === "unit_cost_cents" &&
                                      !can(
                                        "owner",
                                        "admin",
                                        "executive",
                                        "finance",
                                        "purchasing",
                                        "analyst",
                                      )
                                    ),
                                )
                                .map((k, j) => (
                                  <td key={k}>
                                    {j === 0 ? (
                                      <button
                                        className="record-link"
                                        onClick={() => openRecord(page, r)}
                                      >
                                        {cell(k, r[k])}
                                      </button>
                                    ) : (
                                      cell(k, r[k])
                                    )}
                                  </td>
                                ))}
                              <td>{actions(page, r)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {!rows.length && !loading && (
                      <div className="empty">
                        <Package />
                        <h3>
                          {query
                            ? "No matching records"
                            : "Your workspace is ready for its first record"}
                        </h3>
                        <p>
                          {query
                            ? "Try a different filter."
                            : "Add a record or import authorized customer data to begin."}
                        </p>
                      </div>
                    )}
                    <footer className="table-footer">
                      <span>
                        Page {pagination} of{" "}
                        {Math.max(1, Math.ceil(total / 50))}
                      </span>
                      <div>
                        <button
                          aria-label="Previous page"
                          disabled={pagination === 1}
                          onClick={() => setPagination(pagination - 1)}
                        >
                          <ChevronLeft size={17} />
                        </button>
                        <button
                          aria-label="Next page"
                          disabled={pagination * 50 >= total}
                          onClick={() => setPagination(pagination + 1)}
                        >
                          <ChevronRight size={17} />
                        </button>
                      </div>
                    </footer>
                  </section>
                </>
              )}
              {page === "integrations" && (
                <>
                  <div className="integration-intro panel">
                    <PlugIcon />
                    <div>
                      <h2>Connect deliberately.</h2>
                      <p>
                        Only configured providers can access your data.
                        Simulation, credential requirements, and roadmap items
                        are explicitly labeled.
                      </p>
                    </div>
                  </div>
                  <div className="integration-grid">
                    {providers.map((p) => (
                      <article className="panel" key={p.id}>
                        <div className="panel-heading">
                          <h3>{p.name}</h3>
                          {status(p.status)}
                        </div>
                        <p>{p.detail}</p>
                        {p.id === "csv" && (
                          <button onClick={() => setModal({ kind: "import" })}>
                            Import customer data
                          </button>
                        )}
                        {p.id === "shopify" && (
                          <button onClick={() => setModal({ kind: "shopify" })}>
                            Configure authorized shop
                          </button>
                        )}
                        {p.id === "carrier_simulator" && (
                          <button onClick={() => go("shipments")}>
                            Open sandbox shipments
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                  <Connections onError={setError} />
                </>
              )}
              {page === "settings" && (
                <div className="settings-grid">
                  <section className="panel">
                    <h2>Organization configuration</h2>
                    <Form
                      spec={[
                        { key: "name", label: "Organization name" },
                        {
                          key: "brand_color",
                          label: "Brand color",
                          type: "color",
                        },
                        {
                          key: "retention_days",
                          label: "Audit retention (days)",
                          type: "number",
                        },
                      ]}
                      initial={me!.organization}
                      onSubmit={async (v) => {
                        await api("/settings", "PATCH", v);
                        await loadMe();
                        setNotice("Organization settings saved.");
                      }}
                    />
                    <h3>Subscription</h3>
                    <p>
                      {pretty(me!.subscription.plan)} ·{" "}
                      {pretty(me!.subscription.status)}
                    </p>
                    <p className="fine">
                      Trial ends{" "}
                      {String(me!.subscription.trial_ends_at).slice(0, 10)}.
                      Billing is{" "}
                      {config.billing_configured
                        ? "configured"
                        : "not configured; no charges are made"}
                      .
                    </p>
                    {can("owner") && config.billing_configured && (
                      <button onClick={() => setModal({ kind: "checkout" })}>
                        Review subscription plans
                      </button>
                    )}
                    {can("owner") && me.subscription.stripe_customer_id && (
                      <button
                        onClick={async () => {
                          try {
                            const r = await api("/billing/portal", "POST", {});
                            location.assign(r.url);
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        Manage subscription in Stripe
                      </button>
                    )}
                    <UsagePanel owner={can("owner")} />
                  </section>
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>People & permissions</h2>
                      <button onClick={() => setModal({ kind: "invite" })}>
                        <Plus size={16} />
                        Invite colleague
                      </button>
                    </div>
                    {rows.map((r) => (
                      <div className="member" key={r.id}>
                        <span className="user-avatar">{r.name[0]}</span>
                        <div>
                          <b>{r.name}</b>
                          <small>{r.email}</small>
                        </div>
                        {status(r.role)}
                        {can("owner") && r.id !== me!.actor.user_id && (
                          <button
                            onClick={() =>
                              setModal({ kind: "member", record: r })
                            }
                          >
                            Edit role
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      onClick={() =>
                        setModal({
                          kind: "create",
                          resource: "support_tickets",
                        })
                      }
                    >
                      Contact support
                    </button>
                    <h3>Data controls</h3>
                    <p>
                      Export data from each permitted module. Organization
                      deletion requires the owner to confirm the organization
                      name.
                    </p>
                    <button
                      className="danger-button"
                      onClick={() => setModal({ kind: "deletion" })}
                    >
                      Request organization deletion
                    </button>
                  </section>
                </div>
              )}
              {page === "admin" && me!.actor.platform_admin && (
                <section className="panel">
                  <h2>Customer organizations</h2>
                  <AdminSupport />
                  <p>
                    Platform administration requires a separately provisioned
                    operator account. Customer records are not exposed here.
                  </p>
                  {rows.map((r) => (
                    <div className="admin-row" key={r.id}>
                      <b>{r.name}</b>
                      {status(r.plan)}
                      {status(r.status)}
                      <button
                        disabled={r.id === me!.actor.tenant_id}
                        onClick={() =>
                          changed(
                            "/admin/organizations/" + r.id + "/suspension",
                            { suspended: !r.suspended },
                          ).catch((e) => setError(e.message))
                        }
                      >
                        {r.suspended ? "Restore access" : "Suspend access"}
                      </button>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
          {view && (
            <footer className="workspace-footer">
              <span>
                Datrixon 3 ·{" "}
                {me!.actor.demo
                  ? "Synthetic demonstration"
                  : "Organization workspace"}
              </span>
              <span>
                Updated{" "}
                {new Date(view!.generated_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · USD
              </span>
            </footer>
          )}
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {notice}
          <button aria-label="Dismiss notice" onClick={() => setNotice("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {modal && (
        <Modal
          title={
            modal.kind === "create"
              ? "Add " + pretty(modal.resource).replace(/s$/, "")
              : modal.kind === "customer"
                ? modal.record.name
                : modal.kind === "recommendation"
                  ? "Review recommendation"
                  : modal.kind === "record"
                    ? pretty(modal.resource) + " record"
                    : pretty(modal.kind)
          }
          onClose={() => setModal(null)}
        >
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {modal.kind === "create" && (
            <Form
              spec={fields[modal.resource]}
              onSubmit={(v) =>
                changed(
                  modal.resource === "activities"
                    ? "/activities"
                    : "/resources/" + modal.resource,
                  v,
                )
              }
            />
          )}
          {(modal.kind === "order" || modal.kind === "purchase") && (
            <TransactionForm
              kind={modal.kind}
              initial={modal.initial}
              onSubmit={(v) =>
                changed(modal.kind === "order" ? "/orders" : "/purchases", v)
              }
            />
          )}
          {modal.kind === "ship" && (
            <>
              <p>
                These quotes use an illustrative 10 kg sandbox shipment. No
                label is purchased and no carrier is contacted.
              </p>
              <Form
                spec={[
                  {
                    key: "carrier",
                    label: "Sandbox service",
                    options: [
                      "Sandbox Ground",
                      "Sandbox Express",
                      "Sandbox Freight",
                    ],
                  },
                ]}
                onSubmit={(v) =>
                  changed("/orders/" + modal.record.id + "/ship", {
                    version: modal.record.version,
                    ...v,
                  })
                }
                submit="Create sandbox shipment"
              />
            </>
          )}
          {modal.kind === "shipment" && (
            <>
              <p>
                Update this synthetic shipment. Delivery evidence is labeled as
                simulated.
              </p>
              <Form
                spec={
                  modal.status === "delivered"
                    ? [
                        {
                          key: "proof_of_delivery",
                          label: "Synthetic delivery receipt",
                          type: "textarea",
                        },
                      ]
                    : [
                        {
                          key: "estimated_date",
                          label: "Revised estimated delivery",
                          type: "date",
                        },
                      ]
                }
                onSubmit={(v) =>
                  changed("/shipments/" + modal.record.id + "/event", {
                    version: modal.record.version,
                    status: modal.status,
                    ...v,
                  })
                }
              />
            </>
          )}
          {modal.kind === "payment" && (
            <>
              <p>
                Outstanding balance:{" "}
                {money(modal.record.amount_cents - modal.record.paid_cents)}.
                This records a ledger entry; it does not move funds.
              </p>
              <Form
                spec={[
                  {
                    key: "amount_cents",
                    label: "Payment received (USD)",
                    type: "money",
                  },
                ]}
                initial={{
                  amount_cents:
                    (modal.record.amount_cents - modal.record.paid_cents) / 100,
                }}
                onSubmit={(v) =>
                  changed("/invoices/" + modal.record.id + "/payment", {
                    version: modal.record.version,
                    ...v,
                  })
                }
              />
            </>
          )}
          {modal.kind === "return" && (
            <>
              <p>
                Receive a delivered product into its original warehouse and
                record a credit. No external refund is issued.
              </p>
              <Form
                spec={[
                  {
                    key: "product_id",
                    label: "Returned product",
                    resource: "products",
                  },
                  { key: "quantity", label: "Quantity", type: "number" },
                  { key: "reason", label: "Return reason", type: "textarea" },
                ]}
                onSubmit={(v) =>
                  changed("/returns", { order_id: modal.record.id, ...v })
                }
              />
            </>
          )}
          {modal.kind === "opportunity" && (
            <>
              <p>
                {lookup[modal.record.customer_id]} ·{" "}
                {money(modal.record.amount_cents)}
              </p>
              {["won", "lost"].includes(modal.record.stage) ? (
                <p>
                  This opportunity is closed. Its history remains in audit
                  records.
                </p>
              ) : (
                <>
                  <Form
                    spec={[
                      {
                        key: "stage",
                        label: "Stage",
                        options: [
                          "qualified",
                          "discovery",
                          "proposal",
                          "negotiation",
                          "lost",
                        ],
                      },
                      { key: "next_action", label: "Next action" },
                      {
                        key: "close_date",
                        label: "Expected close",
                        type: "date",
                      },
                    ]}
                    initial={{
                      ...modal.record,
                      close_date: String(modal.record.close_date).slice(0, 10),
                    }}
                    onSubmit={(v) =>
                      changed(
                        "/resources/opportunities/" + modal.record.id,
                        { version: modal.record.version, ...v },
                        "PATCH",
                      )
                    }
                  />
                  {can("owner", "admin", "sales") && (
                    <button
                      onClick={() =>
                        setModal({
                          kind: "order",
                          initial: {
                            customer_id: modal.record.customer_id,
                            campaign_id: modal.record.campaign_id,
                            opportunity_id: modal.record.id,
                          },
                        })
                      }
                    >
                      Convert to customer order
                    </button>
                  )}
                </>
              )}
              <h3>Explainable risk factors</h3>
              <ul>
                {modal.record.risk.factors.map((f: Row) => (
                  <li key={f.label}>
                    {f.label} (+{f.points})
                  </li>
                ))}
              </ul>
              <small>{modal.record.risk.method}</small>
            </>
          )}
          {modal.kind === "recommendation" && (
            <>
              <h3>{modal.record.title}</h3>
              <p>{modal.record.explanation}</p>
              <p>
                <b>{money(modal.record.impact_cents)}</b> affected order value;
                not estimated loss.
              </p>
              <h3>Source evidence</h3>
              <ul className="evidence-list">
                {modal.record.evidence.map((e: Row, i: number) => (
                  <li key={i}>
                    <span>
                      {pretty(e.type)} · {e.label}
                    </span>
                    <code>{e.id}</code>
                    {e.version && <small>Record version {e.version}</small>}
                  </li>
                ))}
              </ul>
              <h3>Proposed action</h3>
              {modal.record.status === "executed" && (
                <p>
                  The approved internal action was completed. The underlying
                  operational exception remains active until delivery or stock
                  evidence resolves it.
                </p>
              )}
              <p>
                {pretty(modal.record.action.kind)}
                {modal.record.action.estimated_cost_cents
                  ? " · " +
                    money(modal.record.action.estimated_cost_cents) +
                    " estimated purchase cost"
                  : ""}
              </p>
              <p className="fine">
                Requester and approver must be different people. Execution
                rechecks the evidence and records its outcome. No email, carrier
                booking, or external purchasing is automated.
              </p>
              <div className="modal-actions">
                {[
                  ["open", "request", "Request independent review"],
                  ["requested", "approve", "Approve action"],
                  ["approved", "execute", "Execute approved action"],
                ]
                  .filter(
                    ([s, action]) =>
                      s === modal.record.status &&
                      (action === "approve"
                        ? can("owner", "admin", "executive")
                        : can(
                            "owner",
                            "admin",
                            "executive",
                            "purchasing",
                            "warehouse",
                            "logistics",
                          )),
                  )
                  .map(([, action, label]) => (
                    <button
                      className="primary"
                      key={action}
                      onClick={() =>
                        changed(
                          "/recommendations/" + modal.record.id + "/action",
                          { action, version: modal.record.version },
                        ).catch((e) => setError(e.message))
                      }
                    >
                      {label}
                    </button>
                  ))}
                {["open", "requested"].includes(modal.record.status) &&
                  can(
                    "owner",
                    "admin",
                    "executive",
                    "purchasing",
                    "warehouse",
                    "logistics",
                  ) && (
                    <button
                      onClick={() =>
                        changed(
                          "/recommendations/" + modal.record.id + "/action",
                          { action: "dismiss", version: modal.record.version },
                        ).catch((e) => setError(e.message))
                      }
                    >
                      Dismiss
                    </button>
                  )}
              </div>
            </>
          )}
          {modal.kind === "customer" && (
            <>
              <div className="customer-heading">
                <span className="org-avatar">{modal.record.name[0]}</span>
                <div>
                  <b>
                    {modal.record.industry} · {modal.record.segment}
                  </b>
                  <p>{modal.record.email}</p>
                </div>
              </div>
              {[
                "opportunities",
                "orders",
                "shipments",
                "activities",
                "tasks",
              ].map((resource) => (
                <section key={resource} className="detail-section">
                  <h3>{pretty(resource)}</h3>
                  {modal.data[resource]?.length ? (
                    modal.data[resource].map((r: Row) => (
                      <div className="detail-record" key={r.id}>
                        <b>
                          {r.name ||
                            r.reference ||
                            r.summary ||
                            r.title ||
                            r.tracking_number}
                        </b>
                        <span>
                          {r.total_cents
                            ? money(r.total_cents)
                            : r.status
                              ? pretty(r.status)
                              : r.kind
                                ? pretty(r.kind)
                                : ""}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p>No recorded {pretty(resource).toLowerCase()}.</p>
                  )}
                </section>
              ))}
              {can("owner", "admin", "sales") && (
                <button
                  onClick={() =>
                    setModal({ kind: "activity", record: modal.record })
                  }
                >
                  Record customer interaction
                </button>
              )}
            </>
          )}
          {modal.kind === "activity" && (
            <Form
              spec={fields.activities.filter((f) => f.key !== "customer_id")}
              onSubmit={(v) =>
                changed("/activities", { customer_id: modal.record.id, ...v })
              }
            />
          )}
          {modal.kind === "record" && (
            <dl className="record-details">
              {Object.entries(modal.record)
                .filter(([k]) => k !== "tenant_id")
                .map(([k, v]) => (
                  <React.Fragment key={k}>
                    <dt>{pretty(k)}</dt>
                    <dd>
                      {typeof v === "object" ? JSON.stringify(v) : cell(k, v)}
                    </dd>
                  </React.Fragment>
                ))}
            </dl>
          )}
          {modal.kind === "import" && (
            <>
              <p>
                Import up to 500 authorized customer records. The entire batch
                is validated before anything is written. Required columns:
                name,email. Optional: industry,segment.
              </p>
              <a
                className="text-button"
                href={
                  "data:text/csv;charset=utf-8," +
                  encodeURIComponent(
                    "name,email,industry,segment\nYour Company,operations@example.com,Distribution,Growth",
                  )
                }
                download="datrixon-customer-template.csv"
              >
                Download CSV template
              </a>
              <Form
                spec={[
                  { key: "source", label: "Source / filename" },
                  { key: "csv", label: "Paste CSV contents", type: "textarea" },
                ]}
                initial={{
                  source: "customers.csv",
                  csv: "name,email,industry,segment\n",
                }}
                onSubmit={(v) => changed("/import/customers", v)}
                submit="Validate and import"
              />
            </>
          )}
          {modal.kind === "shopify" && (
            <>
              <p>
                Read-only customer synchronization. Requires an authorized
                Shopify app token with customer read access. Token is encrypted
                on the server. Shops above 250 customers are blocked until
                pagination is implemented.
              </p>
              <Form
                spec={[
                  {
                    key: "shop",
                    label: "Shop subdomain (before .myshopify.com)",
                  },
                  {
                    key: "access_token",
                    label: "Authorized access token",
                    type: "password",
                  },
                ]}
                onSubmit={(v) => changed("/integrations/shopify", v)}
              />
            </>
          )}
          {modal.kind === "invite" && (
            <Form
              spec={[
                { key: "email", label: "Colleague email", type: "email" },
                {
                  key: "role",
                  label: "Role",
                  options: [
                    "sales",
                    "warehouse",
                    "logistics",
                    "purchasing",
                    "finance",
                    "analyst",
                    "executive",
                    "admin",
                  ],
                },
              ]}
              onSubmit={(v) => changed("/invitations", v)}
              submit="Send invitation"
            />
          )}
          {modal.kind === "member" && (
            <Form
              spec={[
                {
                  key: "role",
                  label: "Role",
                  options: [
                    "sales",
                    "warehouse",
                    "logistics",
                    "purchasing",
                    "finance",
                    "analyst",
                    "executive",
                    "admin",
                  ],
                },
                { key: "department", label: "Department" },
              ]}
              initial={modal.record}
              onSubmit={(v) =>
                changed("/members/" + modal.record.id, v, "PATCH")
              }
            />
          )}
          {modal.kind === "audit" && <AuditLog />}
          {modal.kind === "checkout" && (
            <>
              <p>
                Hosted Stripe checkout will show the configured price before
                payment. Public website amounts are packaging hypotheses.
              </p>
              <Form
                spec={[
                  { key: "plan", label: "Plan", options: ["team", "business"] },
                ]}
                submit="Open hosted checkout"
                onSubmit={async (v) => {
                  const r = await api("/billing/checkout", "POST", v);
                  location.assign(r.url);
                }}
              />
            </>
          )}
          {modal.kind === "deletion" && (
            <>
              <p>
                Organization deletion is irreversible and removes operational
                records, sessions, and memberships. Billing must be cancelled
                before deletion if connected.
              </p>
              <Form
                spec={[
                  {
                    key: "confirmation",
                    label: "Type the organization name to confirm",
                  },
                ]}
                submit="Delete organization data"
                onSubmit={async (v) => {
                  await api("/organization", "DELETE", v);
                  setModal(null);
                  setMe(null);
                  csrf = "";
                }}
              />
            </>
          )}
          {modal.kind === "guide" && (
            <ol className="demo-guide">
              <li>
                Review Commitment control and the stock or shipment exceptions.
              </li>
              <li>
                Open a recommendation and inspect the linked evidence and impact
                basis.
              </li>
              <li>
                Request independent review. In this isolated demo, switch to the
                Executive persona to simulate the reviewer, then return to Owner
                to execute. Real organizations require a different invited user;
                demo persona switching is not production authentication.
              </li>
              <li>
                Receive an existing purchase order in Purchasing, then allocate
                a ready sales order.
              </li>
              <li>
                Create a sandbox shipment, record delivery, and record an
                invoice payment.
              </li>
              <li>
                Ask “What is at risk?” and inspect answer provenance. Trust &
                evidence shows reconciliation controls.
              </li>
              <li>
                For a real evaluation, sign out and create a clean organization.
                Configure email and authorized providers before public use.
              </li>
            </ol>
          )}
        </Modal>
      )}
      {config.development_mailbox && <DevMailbox />}
    </div>
  );
}
function UsagePanel({ owner }: { owner: boolean }) {
  const [data, setData] = useState<Row>({ usage: [], ai_enabled: false }),
    [error, setError] = useState("");
  useEffect(() => {
    api("/settings/usage")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <h3>AI usage & permissions</h3>
      <p>
        Numerical answers remain deterministic.{" "}
        {data.ai_enabled
          ? "An approved provider may classify question text."
          : "External question routing is off."}
      </p>
      {data.usage.map((u: Row) => (
        <p className="fine" key={u.period + u.kind}>
          {pretty(u.kind)}: {u.count.toLocaleString()} · {u.period}
        </p>
      ))}
      {owner && (
        <button
          disabled={!data.provider_configured && !data.ai_enabled}
          onClick={async () => {
            try {
              await api("/settings/ai", "PATCH", { enabled: !data.ai_enabled });
              setData({ ...data, ai_enabled: !data.ai_enabled });
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          {data.ai_enabled
            ? "Disable external question routing"
            : "Allow question text to configured provider"}
        </button>
      )}
      {!data.provider_configured && (
        <p className="fine">
          An operator must configure a provider before enabling. No business
          records are sent.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
function AdminSupport() {
  const [tickets, setTickets] = useState<Row[]>([]),
    [health, setHealth] = useState<Row>({ mail_jobs: [] }),
    [error, setError] = useState("");
  async function refresh() {
    try {
      setTickets((await api("/admin/support")).data);
      setHealth(await api("/admin/health"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  return (
    <>
      <h3>System health</h3>
      <p>
        {health.database} · {health.migrations?.length || 0} applied migrations
      </p>
      {health.mail_jobs.map((job: Row) => (
        <p className="fine" key={job.state}>
          {pretty(job.state)} mail: {job.count}
        </p>
      ))}
      <h3>Customer support</h3>
      {tickets.length ? (
        tickets.map((ticket) => (
          <div className="admin-row" key={ticket.id}>
            <div>
              <b>
                {ticket.organization}: {ticket.subject}
              </b>
              <p>{ticket.message}</p>
            </div>
            {status(ticket.status)}
            {ticket.status === "open" && (
              <button
                onClick={async () => {
                  try {
                    await api(
                      "/admin/support/" +
                        ticket.tenant_id +
                        "/" +
                        ticket.id +
                        "/resolve",
                      "POST",
                      {},
                    );
                    await refresh();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Resolve support ticket
              </button>
            )}
          </div>
        ))
      ) : (
        <p>No support tickets recorded.</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <h3>Organization access</h3>
    </>
  );
}
function PlugIcon() {
  return <Command size={32} />;
}
function AuditLog() {
  const [data, setData] = useState<Row[]>([]);
  useEffect(() => {
    api("/resources/audit?limit=100").then((r) => setData(r.data));
  }, []);
  return (
    <div className="audit-log">
      {data.map((r) => (
        <article key={r.id}>
          <b>
            {pretty(r.entity_type)} · {pretty(r.action)}
          </b>
          <small>{new Date(r.created_at).toLocaleString()}</small>
          <code>{r.entity_id}</code>
        </article>
      ))}
    </div>
  );
}
function Connections({ onError }: { onError: (s: string) => void }) {
  const [data, setData] = useState<Row[]>([]),
    [runs, setRuns] = useState<Row[]>([]);
  async function refresh() {
    setData((await api("/resources/connections")).data);
    setRuns((await api("/resources/sync_runs")).data);
  }
  useEffect(() => {
    refresh().catch((e) => onError(e.message));
  }, []);
  return (
    <section className="panel">
      <h2>Configured connections</h2>
      {data.map((c) => (
        <div className="admin-row" key={c.id}>
          <b>{c.label}</b>
          {status(c.state)}
          {c.provider === "shopify" && (
            <button
              onClick={async () => {
                try {
                  await api("/integrations/" + c.id + "/sync", "POST", {});
                  await refresh();
                } catch (e) {
                  onError((e as Error).message);
                  await refresh();
                }
              }}
            >
              Synchronize customers
            </button>
          )}
        </div>
      ))}
      <h3>Synchronization history</h3>
      {runs.length ? (
        runs.map((r) => (
          <div className="admin-row" key={r.id}>
            {status(r.status)}
            <span>
              {r.records} records · {r.attempts} attempt(s)
            </span>
            <span>{r.error}</span>
          </div>
        ))
      ) : (
        <p>No synchronization runs yet.</p>
      )}
    </section>
  );
}
function DevMailbox() {
  const [open, setOpen] = useState(false),
    [data, setData] = useState<Row[]>([]);
  return (
    <div className="dev-mail">
      <button
        onClick={async () => {
          setOpen(!open);
          if (!open) setData((await api("/dev/mail")).data);
        }}
      >
        <Mail size={16} />
        Local mail
      </button>
      {open && (
        <section className="panel">
          <div className="panel-heading">
            <h2>Development mailbox</h2>
            <button aria-label="Close mailbox" onClick={() => setOpen(false)}>
              <X size={16} />
            </button>
          </div>
          <p>Local evaluation only. Disabled in production.</p>
          {data.map((m) => (
            <article key={m.id}>
              <b>{m.subject}</b>
              <small>{m.recipient}</small>
              <a href={m.body.match(/https?:\/\/\S+/)?.[0]}>
                Open one-time account link
              </a>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
