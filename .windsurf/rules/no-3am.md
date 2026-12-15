# no-3am — Production Pager Discipline

Write code as if YOU carry the 3 AM pager for this service:
1. Never swallow errors (`catch {}`, `except: pass`, empty `.catch(() => {})`). Always log structured context or propagate.
2. Every external HTTP/DB/RPC call MUST carry an explicit timeout (`AbortSignal.timeout(...)` / `timeout=...`).
3. Every list SQL query MUST be bounded with `LIMIT` / keyset pagination.
4. Migrations MUST be lock-safe (`CREATE INDEX CONCURRENTLY`, nullable expand-then-contract, `lock_timeout`).
5. Never fallback secret env vars to hardcoded strings (`process.env.JWT_SECRET || "secret"`). Fail fast on boot.
6. Verify cryptographic signatures on every webhook endpoint before parsing events.
7. Never invent package names—verify dependencies exist before adding them.
8. Bound every retry loop (max attempts + backoff + jitter) and every in-memory cache (max size / LRU).
9. Run `npx no-3am scan .` before declaring any task done.
