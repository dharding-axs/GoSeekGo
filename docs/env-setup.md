# EAS Environment Variable Setup

This project uses profile-specific EAS environments from `eas.json`:

- `development` -> `environment: "development"`
- `preview` -> `environment: "preview"`
- `production` -> `environment: "production"`

## Local vs Build Environments

- Local development uses `.env.local` (on your machine only).
- EAS cloud builds use EAS environment variables for each profile.
- Keep local Supabase values in `.env.local` and hosted values in EAS envs.

## Required Variables

At minimum, set these per environment:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_OPENAI_REALTIME_MODEL` (if needed in build)
- `EXPO_PUBLIC_OPENAI_API_BASE` (if needed in build)

## Option A: Set vars in the EAS Dashboard (easiest)

1. Open Expo dashboard project settings for environment variables.
2. Choose environment: `development`, `preview`, or `production`.
3. Add each variable name/value pair.
4. Save.

## Option B: Set vars in terminal (CLI)

Run these commands from the project root.

### 1) One-time login

```bash
eas login
```

### 2) Create production values

```bash
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT.supabase.co"
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_PROD_ANON_KEY"
eas env:create --environment production --name EXPO_PUBLIC_OPENAI_REALTIME_MODEL --value "gpt-realtime"
eas env:create --environment production --name EXPO_PUBLIC_OPENAI_API_BASE --value "https://api.openai.com/v1"
```

### 3) Create preview values

```bash
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT.supabase.co"
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_PREVIEW_ANON_KEY"
eas env:create --environment preview --name EXPO_PUBLIC_OPENAI_REALTIME_MODEL --value "gpt-realtime"
eas env:create --environment preview --name EXPO_PUBLIC_OPENAI_API_BASE --value "https://api.openai.com/v1"
```

### 4) Create development build values

Use hosted values for cloud development builds. Do not use `127.0.0.1` for cloud builds.

```bash
eas env:create --environment development --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT.supabase.co"
eas env:create --environment development --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_DEV_ANON_KEY"
eas env:create --environment development --name EXPO_PUBLIC_OPENAI_REALTIME_MODEL --value "gpt-realtime"
eas env:create --environment development --name EXPO_PUBLIC_OPENAI_API_BASE --value "https://api.openai.com/v1"
```

## Update an existing var

If a variable already exists, use:

```bash
eas env:update --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT.supabase.co"
```

## Verify values before build

```bash
eas env:list --environment development
eas env:list --environment preview
eas env:list --environment production
```

## Build examples

```bash
eas build --profile development
eas build --profile preview
eas build --profile production
```
