-- Add optional preset domicile city key for privacy-safe local weather & timezone sync (FR-2, FR-38, FR-46)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS city_key text;
