// Development helper: serves an in-memory Postgres over TCP so the hosted database path (the `postgres` driver)
// can be exercised locally. Usage: node scripts/local-postgres.mjs [port]
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.argv[2] ?? 5544);
const db = await PGlite.create();
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });
await server.start();
console.log(`local postgres ready on postgres://postgres:postgres@127.0.0.1:${port}/postgres`);
process.on("SIGINT", async () => { await server.stop(); await db.close(); process.exit(0); });
