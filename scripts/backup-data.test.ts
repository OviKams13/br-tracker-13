import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { createTestDb } from "@/test/db";
import {
  type Backup,
  BACKUP_TABLES,
  BackupError,
  backupUrl,
  describeFailure,
  inReadOnlySnapshot,
  isDevDatabase,
  readEnvFile,
  readTables,
  verifyBackup,
  writeBackup,
} from "./backup-data";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;

let source: TestDb;
let directory: string;

/** Each row as Postgres prints it whole: every column, without JSON. */
async function dump({ db }: TestDb) {
  const result: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLES) {
    const { rows } = await db.execute(
      sql`SELECT t::text AS row FROM ${sql.identifier(name)} AS t ORDER BY t.id`,
    );
    result[name] = rows;
  }
  return result;
}

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "br-backup-"));
  source = await createTestDb();
  const [phase] = await source.db
    .insert(phases)
    .values({
      name: 'La marche "éàç" \\ 13',
      startDate: "2028-02-29",
      createdAt: "2028-02-29 23:59:59.123456+02",
    })
    .returning();
  const [open, closed] = await source.db
    .insert(sessions)
    .values([
      {
        phaseId: phase.id,
        name: "CV & Jobs / Dev Info",
        color: 0,
        position: 0,
        activeFrom: "2028-02-29",
      },
      {
        phaseId: phase.id,
        name: "DBMS",
        color: 9,
        position: 1,
        activeFrom: "2028-02-29",
        activeTo: "2028-03-01",
      },
    ])
    .returning();
  await source.db.insert(completions).values([
    { sessionId: open.id, day: "2028-02-29", doneAt: "2028-03-01 00:10:00" },
    { sessionId: closed.id, day: "2028-03-01", doneAt: null },
  ]);
  await source.db.insert(phaseChanges).values({
    phaseId: phase.id,
    type: "session_replaced",
    effectiveDay: "2028-03-02",
    oldName: "DBMS",
    newName: "System Design",
  });
});

afterAll(async () => {
  await source.close();
  await rm(directory, { recursive: true, force: true });
});

describe("backup file", () => {
  it("restores into an empty database as exactly the same data", async () => {
    const { path, counts } = await writeBackup(source.db, directory);
    expect(counts).toEqual({
      phases: 1,
      sessions: 2,
      completions: 2,
      phase_changes: 1,
    });

    const saved = JSON.parse(await readFile(path, "utf8")) as Backup;
    expect(saved).toMatchObject({
      format: "br-tracker-13-backup",
      formatVersion: 1,
      counts,
    });

    const target = await createTestDb();
    try {
      for (const name of BACKUP_TABLES) {
        const table = sql.identifier(name);
        await target.db.execute(
          sql`INSERT INTO ${table}
              SELECT * FROM jsonb_populate_recordset(
                NULL::${table}, ${JSON.stringify(saved.tables[name])}::jsonb)`,
        );
      }
      expect(await dump(target)).toEqual(await dump(source));
    } finally {
      await target.close();
    }
  });

  it("never replaces an older file and leaves no temporary one", async () => {
    const own = join(directory, "twice");
    const now = new Date("2026-12-31T12:00:00.000Z");
    const first = await writeBackup(source.db, own, now);
    // The tests run in UTC, the clock of this "PC".
    expect(first.path).toMatch(/br-tracker-13_2026-12-31_12-00-00\.json$/);
    const before = await readFile(first.path, "utf8");

    await expect(writeBackup(source.db, own, now)).rejects.toThrow(
      "already exists",
    );
    expect(await readFile(first.path, "utf8")).toBe(before);
    expect(await readdir(own)).toHaveLength(1);
  });

  it("is refused when the counts read back differ, or it is cut", async () => {
    const { path, counts } = await writeBackup(
      source.db,
      join(directory, "verify"),
    );
    await expect(
      verifyBackup(path, { ...counts, completions: 3 }),
    ).rejects.toThrow("does not match");

    const text = await readFile(path, "utf8");
    await writeFile(path, text.slice(0, text.length / 2));
    await expect(verifyBackup(path, counts)).rejects.toThrow("does not match");
  });
});

describe("reading the database", () => {
  it("cannot write inside the snapshot", async () => {
    await expect(
      inReadOnlySnapshot(source.db, (tx) => tx.delete(completions)),
    ).rejects.toMatchObject({ cause: { code: "25006" } });
    expect((await readTables(source.db)).completions).toHaveLength(2);
  });

  it("refuses a database with another table, which it would miss", async () => {
    await source.db.execute(sql`CREATE TABLE notes (id int)`);
    try {
      await expect(readTables(source.db)).rejects.toThrow("incomplete");
    } finally {
      await source.db.execute(sql`DROP TABLE notes`);
    }
  });
});

describe("which database", () => {
  const url = "postgresql://someone:secret@ep-main-1-pooler.eu.neon.tech/db";

  it.each([{}, { BACKUP_DATABASE_URL: "  " }, { DATABASE_URL: url }])(
    "stops without BACKUP_DATABASE_URL (%j)",
    (env) => {
      expect(() => backupUrl(env)).toThrow("BACKUP_DATABASE_URL is missing");
    },
  );

  it("refuses another kind of value without showing it", () => {
    let message = "";
    try {
      backupUrl({ BACKUP_DATABASE_URL: "https://someone:secret@host" });
    } catch (error) {
      message = describeFailure(error);
    }
    expect(message).toContain("not a postgres://");
    expect(message).not.toMatch(/secret|someone/);
  });

  it("reads an env file with a byte order mark; a missing one is empty", async () => {
    const path = join(directory, "env");
    await writeFile(path, `\uFEFFBACKUP_DATABASE_URL="${url}"\r\n`);
    expect(backupUrl(await readEnvFile(path))).toBe(url);
    expect(await readEnvFile(join(directory, "none"))).toEqual({});
  });

  it("recognises the dev database", () => {
    expect(isDevDatabase(url, "ep-main-1.eu.neon.tech")).toBe(true);
    expect(isDevDatabase(url, "ep-dev-1.eu.neon.tech")).toBe(false);
    expect(isDevDatabase(url, undefined)).toBeNull();
  });

  it("prints a code, never the message of the driver", () => {
    const cause = Object.assign(
      new Error('password authentication failed for user "someone"'),
      { code: "28P01" },
    );
    const printed = describeFailure(new Error(`Failed at ${url}`, { cause }));
    expect(printed).toContain("code 28P01");
    expect(printed).not.toMatch(/someone|secret|neon/);
    expect(describeFailure(new BackupError("x"))).toBe("Backup failed: x");
  });
});
