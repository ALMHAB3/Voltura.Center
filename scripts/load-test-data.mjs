// Loads the sample catalogue used by the automated tests into the LOCAL database.
// Usage (after `npx supabase db reset`): npm run test:data
// It refuses any database that is not on this machine, so it cannot touch the live store.
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const host = new URL(url).hostname;
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error(`Refusing to load test data into ${host}: only the local database is allowed.`);
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  const [{ count }] = await sql`select count(*)::int as count from public.products`;
  if (count > 0) {
    console.log(`The local database already has ${count} products; run \`npx supabase db reset\` first for a clean test run.`);
  } else {
    await sql.unsafe(await readFile(new URL("../tests/fixtures/sample-catalog.sql", import.meta.url), "utf8"));
    console.log("Loaded the sample catalogue (40 products, 8 brands, coupon VOLTURA10) into the local database.");
  }
} finally {
  await sql.end();
}
