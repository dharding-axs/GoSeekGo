-- Store pre-computed CLIP embedding for target reference images.
-- Avoids re-downloading and re-processing the reference image on every submission.
ALTER TABLE targets ADD COLUMN IF NOT EXISTS reference_embedding real[];
