# App Store Checklist

Use this checklist to prepare the app for TestFlight and App Store release.

## Brand and Identity

- [ ] Finalize app name in `app.json` (`expo.name`)
- [ ] Confirm icon and splash assets are final and consistent
- [ ] Remove old/internal naming from UI copy
- [ ] Add creator/developer identity in-app (About screen)

## Developer and Support Presence

- [ ] Set a public support email
- [ ] Prepare a support URL
- [ ] Prepare a marketing website URL
- [ ] Add in-app Help/Support entry points

## Legal and Policy Requirements

- [ ] Publish a Privacy Policy URL
- [ ] Publish Terms of Use URL (recommended)
- [ ] Add data deletion/contact instructions
- [ ] Add third-party licenses/attribution page

## App Store Connect Metadata

- [ ] App name
- [ ] Subtitle
- [ ] Keywords
- [ ] Short and full description
- [ ] Category and age rating
- [ ] Support URL
- [ ] Marketing URL
- [ ] Privacy Policy URL
- [ ] Required screenshots for iPhone sizes
- [ ] Optional app preview video

## Privacy and Data Disclosure

- [ ] Document all collected data (photos, display name, join code, location if enabled)
- [ ] Complete App Privacy labels in App Store Connect
- [ ] Ensure in-app permission prompts match actual data usage
- [ ] Verify optional geolocation behavior and copy

## Backend and Environment Readiness

- [ ] Confirm hosted Supabase project is configured
- [ ] Run migrations on hosted DB (`npx supabase db push`)
- [ ] Deploy edge functions (for example, `judge-submission`)
- [ ] Set required Supabase secrets (OpenAI key/model if used)
- [ ] Ensure EAS env vars point to hosted Supabase values

## Build and Release Pipeline

- [ ] Verify Expo/EAS login (`npx eas-cli whoami`)
- [ ] Confirm iOS bundle identifier is final and unique
- [ ] Build iOS production binary (`npx eas-cli build -p ios --profile production`)
- [ ] Submit latest build (`npx eas-cli submit -p ios --latest`)
- [ ] Add internal testers in TestFlight
- [ ] Add external testers after internal validation

## In-App Quality Gates

- [ ] End-to-end host flow works (create game, add targets, share link/code)
- [ ] End-to-end player flow works (join, submit photos, leaderboard, completion)
- [ ] Error states are user-friendly (network, permissions, upload failures)
- [ ] Confirm links open correctly (join deep link/share link)
- [ ] Verify fonts/colors/layout on target iPhone devices

## Final Pre-Publish Pass

- [ ] Replace placeholder emails/URLs/branding with final values
- [ ] Re-run smoke tests on fresh install
- [ ] Validate release notes
- [ ] Confirm support contact is monitored
