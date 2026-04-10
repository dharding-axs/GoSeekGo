export type Target = {
  id: string;
  hunt_id: string;
  name: string;
  description: string | null;
  clue: string | null;
  points: number;
  reference_image_url: string | null;
  reference_image_signed_url?: string | null;
  name_audio_url?: string | null;
  name_audio_signed_url?: string | null;
  clue_audio_url?: string | null;
  clue_audio_signed_url?: string | null;
  reference_latitude?: number | null;
  reference_longitude?: number | null;
  reference_location_accuracy_meters?: number | null;
  reference_location_captured_at?: string | null;
  zone: string | null;
  is_active: boolean;
  created_at: string;
};

export type TargetReferenceLocation = {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  capturedAt?: string;
};

export type CreateTargetInput = {
  huntId: string;
  name: string;
  clue?: string;
  imageUri?: string | null;
  nameAudioUri?: string | null;
  clueAudioUri?: string | null;
  referenceLocation?: TargetReferenceLocation | null;
};
