/**
 * `npm run backup`: saves the database named in `.env.backup` to a new JSON file
 * in `a.backups/`. It only reads.
 */
import {
  backupUrl,
  describeFailure,
  readEnvFile,
  runBackup,
} from "./backup-data";

function fail(error: unknown): void {
  console.error(describeFailure(error));
  process.exitCode = 1;
}

// Node would print a whole driver error, connection settings included.
process.on("uncaughtException", (error) => {
  fail(error);
  process.exit();
});

async function main() {
  const url = backupUrl(await readEnvFile(".env.backup"));
  // Only this name is taken from .env.local, to recognise the `dev` database.
  const { SEED_DATABASE_HOST } = await readEnvFile(".env.local");
  await runBackup(url, SEED_DATABASE_HOST, "a.backups");
}

main().catch(fail);
