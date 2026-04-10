# Photo Hunt Scaling Plan

This plan is organized into three phases so the current codebase can move from MVP traffic to larger events without a full rewrite.

## Phase 1: Production Baseline (now)

Target: low hundreds of concurrent players, stable launch readiness.

- Move from local Supabase to hosted Supabase project and apply all migrations.
- Deploy `supabase/functions/judge-submission` and set secrets (`OPENAI_API_KEY`, `OPENAI_JUDGE_MODEL`) in hosted environment.
- Configure environment separation:
  - local: `.env.local`
  - production: EAS environment variables for `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- Add runtime observability:
  - enable Supabase logs and alerts for function failures
  - track judge failure rate and average judge latency
- Security cleanup:
  - rotate any exposed API keys
  - remove plaintext secrets from docs

Implementation touchpoints:
- `src/lib/env.ts`
- `src/lib/supabase/client.ts`
- `supabase/functions/judge-submission/index.ts`
- `README.md`

## Phase 2: Growth Architecture (next)

Target: thousands of active players and sustained image submissions.

- Make submission judging asynchronous:
  - `createSubmission()` should write submission as pending and return immediately
  - a worker/edge pipeline processes judging in background
- Add queue-based processing:
  - use a `judging_jobs` table (or queue service) with retry/backoff
  - avoid blocking player request on OpenAI roundtrip
- Add rate limits and abuse controls:
  - per-player submission cooldown (for example 1 submission every N seconds)
  - per-hunt submission burst caps
- Optimize leaderboard reads:
  - keep `scores` as source of truth
  - optionally materialize leaderboard snapshots for heavy reads
- Optimize realtime fanout:
  - keep channels scoped by `hunt_id`
  - cap activity feed payloads and polling refresh windows

Implementation touchpoints:
- `src/features/submissions/api.ts`
- `supabase/functions/judge-submission/index.ts`
- `src/features/leaderboard/api.ts`
- `src/features/activity/api.ts`
- new migration for queue/rate-limit tables

## Phase 3: Large Event Readiness

Target: large concurrent events with predictable latency and cost.

- Multi-stage judging strategy:
  - quick eligibility pass first (cheap)
  - full multimodal confirmation only when needed
- Add idempotency keys for submission processing to prevent duplicate score writes.
- Introduce backpressure controls:
  - reject or defer submissions when queue depth is too high
  - explicit in-app status: "Queued for review"
- Add workload isolation:
  - dedicated projects/regions by event or tenant if required
  - separate staging and production data planes
- Capacity testing:
  - load test submission, storage, and realtime paths with realistic image sizes
  - monitor P95/P99 latency, queue depth, error rates, and OpenAI spend

Implementation touchpoints:
- `supabase/functions/judge-submission/index.ts`
- `src/features/submissions/api.ts`
- `src/features/leaderboard/api.ts`
- additional ops/playbook docs under `docs/`

## Recommended Order (first 2 weeks)

1. Complete Phase 1 production baseline and secrets cleanup.
2. Introduce async judging pipeline from Phase 2.
3. Add rate limits + queue retries.
4. Run a controlled beta load test and tune thresholds.
