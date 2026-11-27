import { database, migrate } from "./db.ts";
import { createApp } from "./app.ts";
import { sendQueuedMail } from "./integrations.ts";
const db = await database();
if (process.env.NODE_ENV !== "production") await migrate(db);
else
  await db.run(async (s) => {
    await s.query("SELECT version FROM migrations LIMIT 1");
  });
const app = createApp(db);
if (process.env.NODE_ENV === "production") {
  if (!process.env.APP_ORIGIN?.startsWith("https://"))
    throw new Error("Production requires an HTTPS APP_ORIGIN.");
  if (!process.env.SMTP_URL || !process.env.MAIL_FROM)
    throw new Error("Production requires configured email delivery.");
  app.use(
    (await import("express")).default.static("dist/client", { index: false }),
  );
  app.get("/{*path}", async (_req, res) =>
    res.sendFile("index.html", { root: "dist/client" }),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 4310),
  host = process.env.HOST || "127.0.0.1";
const server = app.listen(port, host, () =>
  console.log(`Datrixon 3: http://${host}:${port}`),
);
const mailTimer = setInterval(
  () => sendQueuedMail(db).catch(() => console.error("Mail worker failed.")),
  30000,
);
mailTimer.unref();
async function stop() {
  clearInterval(mailTimer);
  server.close();
  await db.close();
  process.exit(0);
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
