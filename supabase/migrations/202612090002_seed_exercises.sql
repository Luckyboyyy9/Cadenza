-- 0002_seed_exercises.sql
-- Starter sample catalog for runner strength, plyometrics, and mobility.

INSERT INTO public.exercises (
  slug, name, category, body_part, target_muscle, muscles, level, equipment, instructions, safety_notes
)
VALUES
  (
    'bodyweight-squat',
    'Goblet / Bodyweight Squat',
    'strength',
    'lower_legs',
    'quadriceps',
    ARRAY['quadriceps', 'glutes', 'core'],
    'beginner',
    ARRAY['bodyweight', 'dumbbell'],
    'Berdiri selebar bahu, turunkan pinggul ke belakang seolah duduk hingga paha sejajar lantai, lalu dorong tumit untuk berdiri.',
    'Jaga lutut sejajar jari kaki dan punggung netral; hentikan bila muncul nyeri tajam di lutut.'
  ),
  (
    'single-leg-rdl',
    'Single-Leg Romanian Deadlift',
    'strength',
    'posterior_chain',
    'hamstrings',
    ARRAY['hamstrings', 'glutes', 'ankles'],
    'intermediate',
    ARRAY['bodyweight', 'dumbbell'],
    'Bertumpu di satu kaki dengan lutut sedikit menekuk, engselkan pinggul ke belakang sambil mengangkat kaki bebas hingga tubuh sejajar lantai.',
    'Fokus pada keseimbangan panggul agar tidak miring ke samping.'
  ),
  (
    'bent-knee-calf-raise',
    'Single-Leg Calf Raise (Soleus & Gastroc)',
    'strength',
    'lower_legs',
    'calves',
    ARRAY['gastrocnemius', 'soleus', 'achilles'],
    'beginner',
    ARRAY['step', 'wall'],
    'Berdiri di tepi tangga dengan satu kaki, angkat tumit setinggi mungkin selama 1 detik lalu turunkan perlahan 3 detik.',
    'Lakukan perlahan untuk melindungi tendon Achilles; hindari memantul di posisi bawah.'
  ),
  (
    'glute-bridge-single',
    'Single-Leg Glute Bridge',
    'strength',
    'hips',
    'glutes',
    ARRAY['gluteus_maximus', 'gluteus_medius', 'hamstrings'],
    'beginner',
    ARRAY['mat'],
    'Berbaring telentang dengan satu lutut ditekuk, dorong tumit untuk mengangkat pinggul hingga lurus dari bahu ke lutut.',
    'Hindari melengkungkan punggung bawah; kencangkan perut ringan.'
  ),
  (
    'dead-bug',
    'Dead Bug Core Stability',
    'pilates',
    'core',
    'transverse_abdominis',
    ARRAY['core', 'hip_flexors'],
    'beginner',
    ARRAY['mat'],
    'Telentang dengan lutut dan lengan terangkat 90 derajat, turunkan lengan dan kaki berlawanan secara perlahan tanpa mengangkat punggung bawah.',
    'Pastikan punggung bawah selalu menempel ke matras.'
  ),
  (
    'pogo-hops',
    'Low-Amplitude Pogo Hops',
    'plyometrics',
    'lower_legs',
    'calves',
    ARRAY['calves', 'achilles', 'ankles'],
    'intermediate',
    ARRAY['none'],
    'Lompat ringan berulang dengan kontak tanah sesingkat mungkin menggunakan pantulan pergelangan kaki, lutut nyaris lurus.',
    'Hanya lakukan setelah minimal 4 minggu fondasi lari tanpa nyeri betis/tulang kering.'
  ),
  (
    'world-greatest-stretch',
    'World Greatest Stretch (Hip & Thoracic)',
    'mobility',
    'full_body',
    'hip_flexors',
    ARRAY['hip_flexors', 'hamstrings', 'thoracic_spine'],
    'beginner',
    ARRAY['mat'],
    'Masuk posisi lunge panjang, letakkan satu tangan di lantai, lalu putar dada ke atas mengikuti lengan lainnya selama 3–5 napas.',
    'Bergerak pelan tanpa memaksa rentang gerak yang nyeri.'
  ),
  (
    'ankle-dorsiflexion-rock',
    'Knee-to-Wall Ankle Mobility',
    'mobility',
    'ankles',
    'soleus',
    ARRAY['ankles', 'achilles'],
    'beginner',
    ARRAY['wall'],
    'Berdiri menghadap dinding dalam posisi half-kneeling, dorong lutut depan menyentuh dinding tanpa mengangkat tumit.',
    'Jaga tumit tetap menempel penuh di lantai.'
  )
ON CONFLICT (slug) DO NOTHING;
