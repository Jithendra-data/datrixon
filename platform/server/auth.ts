import { z } from "zod";
import type { Request, Response } from "express";
import { parse, serialize } from "cookie";
import type { Database, Sql } from "./db.ts";
import { scoped } from "./db.ts";
import {
  id,
  token,
  hash,
  passwordHash,
  passwordMatches,
  insist,
  Failure,
  audit,
  roles,
  type Actor,
  allow,
} from "./core.ts";
export const passwordSchema = z.string().min(12).max(128);
export const emailSchema = z
  .email()
  .max(254)
  .transform((x) => x.toLowerCase());
export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: emailSchema,
    password: passwordSchema,
    organization: z.string().trim().min(2).max(100),
  })
  .strict();
export async function newSession(
  sql: Sql,
  userId: string,
  tenantId: string,
  res?: Response,
) {
  const raw = token(),
    csrf = token();
  await sql.query(
    "INSERT INTO sessions(token_hash,user_id,tenant_id,csrf_token,expires_at) VALUES($1,$2,$3,$4,now()+interval '12 hours')",
    [hash(raw), userId, tenantId, csrf],
  );
  if (res)
    res.setHeader(
      "Set-Cookie",
      serialize("dx_session", raw, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 43200,
      }),
    );
  return { token: raw, csrf_token: csrf };
}
export async function actorFor(
  db: Database,
  req: Request,
): Promise<Actor | null> {
  let raw = "";
  try {
    raw = parse(req.headers.cookie || "").dx_session || "";
  } catch {
    return null;
  }
  if (!raw) return null;
  return db.run(
    async (sql) =>
      (
        await sql.query<Actor>(
          "SELECT s.user_id,s.tenant_id,s.csrf_token,u.name,u.email,u.platform_admin,m.role,m.department,o.demo FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.tenant_id=s.tenant_id JOIN organizations o ON o.id=s.tenant_id WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT o.suspended",
          [hash(raw)],
        )
      ).rows[0] || null,
  );
}
export async function sendToken(
  sql: Sql,
  email: string,
  purpose: "verify" | "reset" | "invite",
  userId: string | null,
  tenantId: string | null,
  role?: string,
) {
  const raw = token();
  await sql.query(
    "INSERT INTO auth_tokens(token_hash,user_id,tenant_id,email,purpose,role,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+interval '2 hours')",
    [hash(raw), userId, tenantId, email, purpose, role || null],
  );
  const url = `${process.env.APP_ORIGIN || "http://127.0.0.1:4310"}/?${purpose}=${raw}`;
  await sql.query(
    "INSERT INTO mail_outbox(id,recipient,subject,body,token_hash) VALUES($1,$2,$3,$4,$5)",
    [
      id(),
      email,
      `Datrixon ${purpose}`,
      `Use this one-time link within two hours: ${url}`,
      hash(raw),
    ],
  );
  return raw;
}
export async function register(db: Database, input: unknown) {
  const p = registerSchema.parse(input),
    password = await passwordHash(p.password);
  return db.run(async (sql) => {
    insist(
      !(await sql.query("SELECT id FROM users WHERE email=$1", [p.email])).rows
        .length,
      409,
      "This email already has an account. Sign in or reset your password.",
    );
    const userId = id(),
      tenantId = id();
    await sql.query(
      "INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
      [userId, p.email, p.name, password],
    );
    await sql.query("INSERT INTO organizations(id,name) VALUES($1,$2)", [
      tenantId,
      p.organization,
    ]);
    await sql.query(
      "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,$3)",
      [tenantId, userId, "owner"],
    );
    await sql.query("INSERT INTO subscriptions(tenant_id) VALUES($1)", [
      tenantId,
    ]);
    await sql.query("SELECT set_config('datrixon.tenant',$1,true)", [tenantId]);
    await sql.query(
      "INSERT INTO workspaces(tenant_id,id,name) VALUES($1,$2,$3)",
      [tenantId, id(), "Operations"],
    );
    await sql.query("INSERT INTO business_settings(tenant_id) VALUES($1)", [
      tenantId,
    ]);
    await sendToken(sql, p.email, "verify", userId, tenantId);
    return {
      verification_required: true,
      mail_delivery: process.env.SMTP_URL ? "smtp" : "development mailbox",
    };
  });
}
export async function login(db: Database, input: unknown, res: Response) {
  const p = z
    .object({ email: emailSchema, password: z.string().max(128) })
    .strict()
    .parse(input);
  const u = await db.run(
    async (s) =>
      (await s.query("SELECT * FROM users WHERE email=$1", [p.email])).rows[0],
  );
  const valid = await passwordMatches(
    p.password,
    u?.password_hash ||
      "scrypt$00000000000000000000000000000000$" + "00".repeat(64),
  );
  insist(u && valid, 401, "Email or password is incorrect.");
  insist(u.verified, 403, "Verify your email before signing in.");
  return db.run(async (s) => {
    const m = (
      await s.query(
        "SELECT m.* FROM memberships m JOIN organizations o ON o.id=m.tenant_id WHERE m.user_id=$1 AND NOT o.suspended ORDER BY o.created_at LIMIT 1",
        [u.id],
      )
    ).rows[0];
    insist(m, 403, "No active organization membership.");
    await newSession(s, u.id, m.tenant_id, res);
    return { ok: true };
  });
}
export async function useAuthToken(
  db: Database,
  input: unknown,
  res: Response,
  loggedIn: Actor | null,
) {
  const p = z
    .object({
      token: z.string().min(20).max(100),
      purpose: z.enum(["verify", "reset", "invite"]),
      name: z.string().min(2).max(80).optional(),
      password: passwordSchema.optional(),
    })
    .strict()
    .parse(input);
  const newHash = p.password ? await passwordHash(p.password) : null;
  return db.run(async (s) => {
    const t = (
      await s.query(
        "SELECT * FROM auth_tokens WHERE token_hash=$1 AND purpose=$2 AND used_at IS NULL AND expires_at>now() FOR UPDATE",
        [hash(p.token), p.purpose],
      )
    ).rows[0];
    insist(t, 400, "This link is invalid, expired or already used.");
    let userId = t.user_id;
    if (p.purpose === "verify") {
      await s.query("UPDATE users SET verified=true WHERE id=$1", [userId]);
    }
    if (p.purpose === "reset") {
      insist(newHash, 400, "A new password is required.");
      await s.query("UPDATE users SET password_hash=$1 WHERE id=$2", [
        newHash,
        userId,
      ]);
      await s.query("DELETE FROM sessions WHERE user_id=$1", [userId]);
      await s.query(
        "UPDATE auth_tokens SET used_at=now() WHERE user_id=$1 AND purpose='reset' AND used_at IS NULL",
        [userId],
      );
    }
    if (p.purpose === "invite") {
      const existing = (
        await s.query("SELECT * FROM users WHERE email=$1", [t.email])
      ).rows[0];
      if (existing) {
        insist(
          loggedIn?.user_id === existing.id,
          403,
          "Sign in with the invited email before accepting this invitation.",
        );
        userId = existing.id;
      } else {
        insist(newHash && p.name, 400, "Name and password are required.");
        userId = id();
        await s.query(
          "INSERT INTO users(id,email,name,password_hash,verified) VALUES($1,$2,$3,$4,true)",
          [userId, t.email, p.name, newHash],
        );
      }
      const sub = (
        await s.query(
          "SELECT * FROM subscriptions WHERE tenant_id=$1 FOR UPDATE",
          [t.tenant_id],
        )
      ).rows[0];
      const count = (
        await s.query(
          "SELECT count(*)::int AS n FROM memberships WHERE tenant_id=$1",
          [t.tenant_id],
        )
      ).rows[0].n;
      insist(
        count <
          (sub?.plan === "business" ? 100 : sub?.plan === "team" ? 25 : 5),
        409,
        "Seat limit reached.",
      );
      await s.query(
        "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [t.tenant_id, userId, t.role],
      );
    }
    await s.query("UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1", [
      hash(p.token),
    ]);
    await newSession(s, userId, t.tenant_id, res);
    return { ok: true };
  });
}
export async function invite(db: Database, a: Actor, input: unknown) {
  allow(a, ["owner", "admin"]);
  insist(
    !a.demo,
    403,
    "Use a registered organization to invite real colleagues.",
  );
  const p = z
    .object({
      email: emailSchema,
      role: z
        .enum(roles)
        .refine((x) => x !== "owner", "Owner transfer is not supported."),
    })
    .strict()
    .parse(input);
  return scoped(db, a.tenant_id, async (s) => {
    await sendToken(s, p.email, "invite", null, a.tenant_id, p.role);
    await audit(s, a, "invited", "member", p.email, { role: p.role });
    return { ok: true };
  });
}
export async function resetRequest(db: Database, input: unknown) {
  const p = z.object({ email: emailSchema }).strict().parse(input);
  await db.run(async (s) => {
    const u = (await s.query("SELECT * FROM users WHERE email=$1", [p.email]))
      .rows[0];
    if (u)
      await sendToken(
        s,
        p.email,
        "reset",
        u.id,
        (
          await s.query(
            "SELECT tenant_id FROM memberships WHERE user_id=$1 LIMIT 1",
            [u.id],
          )
        ).rows[0]?.tenant_id || null,
      );
  });
  return {
    ok: true,
    message: "If this account exists, a reset link has been queued.",
  };
}
