// lib/db.ts
import postgres from "postgres";

export function getSql() {
  return postgres(process.env.DATABASE_URL!, {
    ssl: "require",
    max: 1, // Single connection per request in Workers
    idle_timeout: 2, // Close socket quickly so the Worker doesn't hang
    connect_timeout: 10, // Fail fast instead of hanging forever
    prepare: false, // Required for Supabase Transaction Pooler (port 6543)
  });
}

// Proxy wrapper so you don't have to rewrite any of your existing `sql` queries
const sql = new Proxy((() => {}) as unknown as ReturnType<typeof postgres>, {
  apply(_target, _thisArg, args) {
    const client = getSql();
    return (client as any)(...args);
  },
  get(_target, prop) {
    const client = getSql();
    const value = (client as any)[prop];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export default sql;
