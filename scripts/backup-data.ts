/**
 * Everything behind `npm run backup` (R-02): which database to read, one
 * read-only view of the 4 tables, and a file that is complete or absent.
 *
 * No message built here may contain an address, a host, a user or a password.
 */
import { link, mkdir, open, readFile, rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseEnv } from "node:util";
import { sql, type SQL } from "drizzle-orm";
import { type Db, withDb } from "@/db/client";
import { backupStamp } from "@/lib/dates";
import { normaliseHost } from "./seed-guard";

export const BACKUP_FORMAT = "br-tracker-13-backup";
export const BACKUP_VERSION = 1;

/** In the order a restore would fill them: a row comes after what it refers to. */
export const BACKUP_TABLES = [
  "phases",
  "sessions",
  "completions",
  "phase_changes",
] as const;

type TableName = (typeof BACKUP_TABLES)[number];
/** A row as Postgres writes it in JSON: every column, under its database name. */
export type Row = Record<string, unknown>;
export type Tables = Record<TableName, Row[]>;
export type Counts = Record<TableName, number>;

export type Backup = {
  format: typeof BACKUP_FORMAT;
  formatVersion: typeof BACKUP_VERSION;
  /** ISO 8601, UTC */
  createdAt: string;
  counts: Counts;
  tables: Tables;
};

/** An error whose message is written here, so it is safe to print. */
export class BackupError extends Error {}

/** The variables of an env file; a missing file has none. */
export async function readEnvFile(
  path: string,
): Promise<Record<string, string | undefined>> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  // Windows editors may start a UTF-8 file with a byte order mark.
  return parseEnv(text.replace(/^\uFEFF/, ""));
}

const HOW_TO_SET = [
  "Create the file .env.backup at the root of the project, saved as UTF-8, with one line:",
  "  BACKUP_DATABASE_URL=<connection string of the Neon branch to save>",
  "Copy that string from the Neon console (project, branch `main` for Production, Connect).",
  "The file is ignored by Git. No other file or variable is used instead.",
].join("\n");

/** `env` is the content of `.env.backup`, never `process.env`. */
export function backupUrl(env: Record<string, string | undefined>): string {
  const url = env.BACKUP_DATABASE_URL?.trim();
  if (!url) {
    throw new BackupError(`BACKUP_DATABASE_URL is missing.\n${HOW_TO_SET}`);
  }
  if (!/^postgres(ql)?:\/\//.test(url) || !URL.canParse(url)) {
    throw new BackupError(
      `BACKUP_DATABASE_URL is not a postgres:// connection string.\n${HOW_TO_SET}`,
    );
  }
  return url;
}

/** Null when `SEED_DATABASE_HOST` is not set: then nothing can be told. */
export function isDevDatabase(
  url: string,
  seedHost: string | undefined,
): boolean | null {
  if (!seedHost?.trim()) return null;
  return normaliseHost(new URL(url).hostname) === normaliseHost(seedHost);
}

async function select<T>(db: Db, query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows;
}

/**
 * Runs `work` in a transaction that Postgres itself keeps from writing, and
 * where every query sees the database as it was at the first one.
 */
export function inReadOnlySnapshot<T>(
  db: Db,
  work: (tx: Db) => Promise<T>,
): Promise<T> {
  return db.transaction(
    async (tx) => {
      const [mode] = await select<{ read_only: string; isolation: string }>(
        tx,
        sql`SELECT current_setting('transaction_read_only') AS read_only,
                   current_setting('transaction_isolation') AS isolation`,
      );
      if (mode.read_only !== "on" || mode.isolation !== "repeatable read") {
        throw new BackupError(
          "The database did not open a read-only snapshot: nothing was read.",
        );
      }
      return work(tx);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export function readTables(db: Db): Promise<Tables> {
  return inReadOnlySnapshot(db, async (tx) => {
    const found = await select<{ name: string }>(
      tx,
      sql`SELECT table_name::text AS name FROM information_schema.tables
          WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const names = found.map((t) => t.name).sort();
    if (names.join() !== [...BACKUP_TABLES].sort().join()) {
      throw new BackupError(
        `The database does not have exactly the tables ${BACKUP_TABLES.join(", ")}: a backup would be incomplete.`,
      );
    }

    const tables = {} as Tables;
    for (const name of BACKUP_TABLES) {
      // to_jsonb keeps every column, and dates and times to the microsecond.
      const rows = await select<{ row: Row }>(
        tx,
        sql`SELECT to_jsonb(t) AS row FROM ${sql.identifier(name)} AS t ORDER BY t.id`,
      );
      tables[name] = rows.map((r) => r.row);
    }
    return tables;
  });
}

function countRows(tables: Tables): Counts {
  return Object.fromEntries(
    BACKUP_TABLES.map((name) => [name, tables[name].length]),
  ) as Counts;
}

/** Throws unless the file holds, for each table, the number of rows expected. */
export async function verifyBackup(path: string, expected: Counts) {
  const wrong = new BackupError(
    "The file read back does not match the database: no backup was kept.",
  );
  let saved: Backup;
  try {
    saved = JSON.parse(await readFile(path, "utf8")) as Backup;
  } catch {
    throw wrong;
  }
  const matches = BACKUP_TABLES.every(
    (name) =>
      saved.counts?.[name] === expected[name] &&
      saved.tables?.[name]?.length === expected[name],
  );
  if (!matches) throw wrong;
}

/**
 * Writes one new file in `directory`. It gets its final name only once it has
 * been read back and checked; an existing file is never replaced.
 */
export async function writeBackup(
  db: Db,
  directory: string,
  now: Date = new Date(),
) {
  const tables = await readTables(db);
  const { createdAt, fileName } = backupStamp(now);
  const counts = countRows(tables);
  const backup: Backup = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_VERSION,
    createdAt,
    counts,
    tables,
  };
  const text = `${JSON.stringify(backup, null, 2)}\n`;

  await mkdir(directory, { recursive: true });
  const path = join(directory, `br-tracker-13_${fileName}.json`);
  const temporary = `${path}.${process.pid}.tmp`;
  const file = await open(temporary, "wx");
  try {
    try {
      await file.writeFile(text, "utf8");
      await file.sync();
    } finally {
      await file.close();
    }
    await verifyBackup(temporary, counts);
    // Unlike rename, link fails if the name is already taken.
    await link(temporary, path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "EEXIST") throw error;
      throw new BackupError(
        "A backup with this name already exists: run the command again.",
      );
    });
  } finally {
    await rm(temporary, { force: true });
  }
  return { path, bytes: Buffer.byteLength(text), counts };
}

/**
 * What to print for any error. Messages of the driver can name the host or the
 * user, so only an error code is taken from them.
 */
export function describeFailure(error: unknown): string {
  if (error instanceof BackupError) return `Backup failed: ${error.message}`;
  let code: string | undefined;
  for (let e = error; e && typeof e === "object"; e = (e as Error).cause) {
    const value = (e as { code?: unknown }).code;
    if (typeof value === "string" && /^[A-Z0-9_]{2,30}$/.test(value)) {
      code = value;
    }
  }
  return [
    `Backup failed${code ? ` (code ${code})` : ""}: no backup file was written.`,
    "Check the internet connection and BACKUP_DATABASE_URL in .env.backup.",
  ].join("\n");
}

/** The whole command once the address is known: save, then say what was saved. */
export async function runBackup(
  url: string,
  seedHost: string | undefined,
  directory: string,
) {
  const dev = isDevDatabase(url, seedHost);
  if (dev) console.log("This is the dev database, not Production.");
  if (dev === null) {
    console.log(
      "SEED_DATABASE_HOST is not set in .env.local: cannot tell if this is the dev database.",
    );
  }

  const { path, bytes, counts } = await withDb(
    (db) => writeBackup(db, directory),
    url,
  );
  console.log(`Backup written: ${relative(process.cwd(), path)}`);
  console.log(`Size: ${(bytes / 1024).toFixed(1)} KB`);
  for (const name of BACKUP_TABLES) {
    console.log(`  ${name}: ${counts[name]} rows`);
  }
  return path;
}
