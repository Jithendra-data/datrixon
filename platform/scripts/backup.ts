import { mkdir, open, cp, writeFile, unlink } from "node:fs/promises";
import { resolve, dirname, relative } from "node:path";
import { spawn } from "node:child_process";
const destination = resolve(
  process.env.BACKUP_DIR ||
    ".data/backups/" + new Date().toISOString().replaceAll(":", "-"),
);
await mkdir(dirname(destination), { recursive: true });
if (process.env.DATABASE_URL) {
  await new Promise<void>((done, reject) => {
    const child = spawn(
      "pg_dump",
      ["--format=custom", "--file", destination + ".dump"],
      {
        env: { ...process.env, PGDATABASE: process.env.DATABASE_URL },
        stdio: ["ignore", "ignore", "ignore"],
      },
    );
    child.once("error", () =>
      reject(new Error("pg_dump must be installed for PostgreSQL backups.")),
    );
    child.once("exit", (code) =>
      code === 0
        ? done()
        : reject(
            new Error(
              "PostgreSQL backup failed; inspect database connectivity.",
            ),
          ),
    );
  });
  console.log("PostgreSQL backup created at " + destination + ".dump");
} else {
  const source = resolve(process.env.DATA_DIR || ".data/postgres");
  const rel = relative(source, destination);
  if (rel === "" || (!rel.startsWith("..") && !resolve(rel).startsWith("..")))
    throw new Error(
      "Backup destination must be outside the database directory.",
    );
  const lockPath = source + ".lock";
  const lock = await open(lockPath, "wx").catch(() => {
    throw new Error(
      "Stop the local application and database tools before making an embedded backup.",
    );
  });
  try {
    await cp(source, destination, {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
    await writeFile(
      destination + "/backup-manifest.json",
      JSON.stringify(
        {
          format: "offline-pglite-directory",
          created_at: new Date().toISOString(),
          application: "3.0.0-alpha.1",
        },
        null,
        2,
      ),
    );
    console.log("Offline embedded backup created at " + destination);
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}
