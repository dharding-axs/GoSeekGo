# Hunt Party

Expo Router + Supabase scavenger hunt app.

## Run

```bash
npm install
npm run start
```

## Environment

Use `.env.local` or `.env`:

```bash
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

## Supabase setup

- Run `supabase/migrations/001_initial_schema.sql`
- Run `supabase/migrations/002_storage.sql`
- Run `supabase/migrations/003_rls_policies.sql`
- Run `npx supabase db reset` to apply migrations and seed data.

See `docs/api-contracts.md` for table and storage contracts.
See `docs/scaling-plan.md` for phased scaling guidance.

## Submission judging function (OpenAI)

Set secrets for the edge function:

```bash
npx supabase secrets set OPENAI_API_KEY=your_real_key
npx supabase secrets set OPENAI_JUDGE_MODEL=gpt-4.1-mini
```

Serve functions locally (or deploy to hosted Supabase):

```bash
npx supabase functions serve
```

The app invokes `judge-submission` after each upload. If the function is unavailable, the client falls back to a local heuristic judge to keep gameplay unblocked.

## TestFlight quick start (iOS)

1. Confirm `app.json` has a unique iOS bundle id for your Apple account:
   - `expo.ios.bundleIdentifier`
2. Log in to Expo/EAS:
   - `npx eas-cli@latest login`
3. Set production app env vars in EAS:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
4. Build for App Store Connect:
   - `npx eas build -p ios --profile production`
5. Submit latest build to TestFlight:
   - `npx eas submit -p ios --latest`
