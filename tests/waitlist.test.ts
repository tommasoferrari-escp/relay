import { expect, test } from "vitest";
import { POST } from "@/app/api/waitlist/route";
import { q } from "@/lib/db";

const call = (email: unknown) => POST(new Request("http://localhost:3210/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, source: "join" }) }), {} as never);

test("waitlist stores an address once and rejects junk", async () => {
  expect((await call("  Ada@Example.test ")).status).toBe(200);
  expect((await call("ada@example.test")).status).toBe(200);
  expect((await call("nope")).status).toBe(400);
  const rows = await q("select email, source from waitlist");
  expect(rows).toEqual([{ email: "ada@example.test", source: "join" }]);
});
