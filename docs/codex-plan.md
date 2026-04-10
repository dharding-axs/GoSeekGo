# Hunt Party Codex Plan

## Product Goal

Build a mobile party scavenger hunt app where:
- a host creates a hunt
- the host adds targets with reference photos and clues
- players join using a short code
- players submit photo proof of finds
- AI helps judge submissions
- scores update live
- a voice AI game host gives clues and status updates

## Product Feel

The experience should feel like:
- playful
- social
- easy to understand
- fast-paced
- competitive but lighthearted

This is a party game, not an enterprise tool.

## MVP Scope

### Host
- Create a hunt
- Name the hunt
- Pick a mode
- Add targets
- Upload target reference photos
- Start the hunt

### Player
- Join with code
- Enter display name
- View active hunt
- Submit photo finds
- View score and rank
- Ask voice host for clues

### Game System
- Store shared hunt state
- Allow one claim per target
- Award points for accepted claims
- Maintain live leaderboard
- Maintain activity feed

### AI
- Judge target submissions using target metadata and reference images
- Power the voice host using backend tools for state lookup

## Tech Stack

- Expo + React Native + TypeScript
- Expo Router
- Supabase database, storage, and realtime
- OpenAI voice via Realtime API
- OpenAI multimodal judging for submitted images
- Zod for validation
- TanStack Query for async data
- Zustand for lightweight client state

## Architecture Principles

1. Keep screens thin
   Screens should assemble UI and call hooks. Business logic belongs in feature modules.

2. Group by feature
   Organize code by hunts, targets, players, submissions, leaderboard, and voice.

3. Backend is source of truth
   The app UI and voice host should not invent or calculate authoritative game state independently.

4. Prefer small, shippable milestones
   Build one vertical slice at a time.

5. Keep the product playable early
   The first goal is a working party game, not a perfect system.

## Folder Rules

### `app/`
Routing and screens only.

### `src/components/`
Reusable UI components only.

### `src/features/`
Feature-specific hooks, API calls, utilities, and types.

### `src/lib/`
External clients and setup:
- Supabase
- OpenAI
- env
- query client

### `supabase/`
SQL migrations, edge functions, and seed data.

### `docs/`
Living product and engineering documentation.

## Coding Standards

- Use TypeScript everywhere
- Prefer named exports unless a default export is clearer
- Use Zod for API validation
- Keep functions small and testable
- Co-locate feature types with the feature unless shared broadly
- Avoid business logic inside components
- Update README when setup steps change

## Milestones

### Milestone 1: Scaffold
Deliver:
- app routes
- placeholder screens
- theme files
- Supabase client setup
- docs skeleton
- README

### Milestone 2: Database
Deliver:
- initial schema
- storage buckets
- indexes
- basic RLS
- seed data

### Milestone 3: Host Flow
Deliver:
- create hunt form
- generate join code
- add target form
- reference image upload
- host lobby

### Milestone 4: Player Flow
Deliver:
- join hunt
- play screen
- camera/photo selection
- submission upload
- live leaderboard view

### Milestone 5: Judging
Deliver:
- submission judging endpoint
- accepted / uncertain / rejected result
- claim creation
- score updates
- activity events

### Milestone 6: Voice Host
Deliver:
- talk button
- realtime voice session
- backend tool endpoints
- spoken hints
- spoken score/status updates

## Definition of Done for MVP

The MVP is done when:
- a host can create a hunt with 5 targets
- 3 players can join with a code
- players can submit photos
- successful finds update the live leaderboard
- the voice host can provide clues and score updates
- the game can end and declare a winner

## Known Non-Goals for v1

Do not build yet:
- accounts with full profile systems
- always-on microphone
- live map mode
- advanced anti-cheat
- AR overlays
- deep moderation tools
- social sharing
- cosmetics and avatars

## Codex Prompting Rules

When working in Codex:
- complete one milestone at a time
- summarize changed files after each task
- stop after a milestone instead of continuing automatically
- explain assumptions clearly
- update docs when new setup steps or APIs are added

## Important Domain Rules

- one target can only be claimed once
- first accepted player gets the points
- uncertain submissions should prompt for better evidence
- voice host must use backend tools for facts
- backend game state is authoritative
