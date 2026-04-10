# Hunt Party API Contracts

## Core Entities

### Hunt
- id
- code
- name
- status
- mode
- host_user_id
- created_at
- started_at
- ended_at

### Target
- id
- hunt_id
- name
- description
- clue
- points
- reference_image_url
- zone
- is_active
- created_at

### Player
- id
- hunt_id
- display_name
- team_name
- joined_at

### Submission
- id
- hunt_id
- target_id
- player_id
- submission_image_url
- ai_result
- confidence_score
- judge_reason
- created_at

### Score
- id
- hunt_id
- player_id
- points_total
- items_found_count
- updated_at

### Target Claim
- id
- hunt_id
- target_id
- player_id
- submission_id
- claimed_at

### Activity Event
- id
- hunt_id
- player_id
- submission_id
- target_id
- event_type
- event_text
- metadata
- created_at

## Voice Tool Endpoints

### POST `/api/voice-tools/get-player-status`
Request:
- hunt_id
- player_id

Response:
- display_name
- points_total
- rank
- items_found_count
- remaining_target_count

### POST `/api/voice-tools/get-leaderboard`
Request:
- hunt_id
- limit

Response:
- ranked entries
- remaining_target_count
- total_players

### POST `/api/voice-tools/get-remaining-targets`
Request:
- hunt_id
- include_clues

Response:
- remaining_count
- targets[]

### POST `/api/voice-tools/get-next-hint`
Request:
- hunt_id
- player_id
- target_id optional
- hint_level

Response:
- target_id
- target_name
- hint_level
- hint_text
- points

### POST `/api/voice-tools/get-recent-activity`
Request:
- hunt_id
- limit

Response:
- events[]

### POST `/api/voice-tools/explain-submission-result`
Request:
- submission_id

Response:
- ai_result
- confidence_score
- judge_reason
- retake_guidance

## Judging Endpoint

### POST `/api/judge-submission`
Request:
- hunt_id
- player_id
- target_id
- submission_image_url

Response:
- submission_id
- ai_result
- confidence_score
- judge_reason
- accepted_claim_created
- points_awarded
- updated_rank optional
