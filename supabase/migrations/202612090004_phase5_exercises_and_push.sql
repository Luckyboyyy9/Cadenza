-- 202612090004_phase5_exercises_and_push.sql
-- Phase 5: Expand exercises catalog to 34 runner-focused movements & add push_subscriptions with strict RLS.

-- ==========================================
-- 1. Web Push Subscriptions (per user/device)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  reminder_hour smallint NOT NULL DEFAULT 6 CHECK (reminder_hour BETWEEN 0 AND 23),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_enabled
  ON public.push_subscriptions (user_id, enabled);

DROP TRIGGER IF EXISTS set_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER set_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_subscriptions_select_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_select_own
  ON public.push_subscriptions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS push_subscriptions_insert_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_insert_own
  ON public.push_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS push_subscriptions_update_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_update_own
  ON public.push_subscriptions
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS push_subscriptions_delete_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_delete_own
  ON public.push_subscriptions
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ==========================================
-- 2. Runner Exercise Catalog (+26 => 34 total)
-- ==========================================
INSERT INTO public.exercises (
  slug, name, category, body_part, target_muscle, muscles, level, equipment, instructions, safety_notes
)
VALUES
  -- Strength (Runner-focused single-leg, glute, core, calf)
  (
    'bulgarian-split-squat',
    'Bulgarian Split Squat',
    'strength',
    'lower_legs',
    'quadriceps',
    ARRAY['quadriceps', 'glutes', 'hamstrings'],
    'intermediate',
    ARRAY['bench', 'dumbbell'],
    'Letakkan punggung satu kaki di bangku rendah di belakang, turunkan pinggul tegak lurus hingga paha depan sejajar lantai, lalu dorong melalui tumit depan.',
    'Jaga lutut depan segaris jari kaki agar tidak bergeser ke dalam; mulai tanpa beban sebelum menambah dumbbell.'
  ),
  (
    'step-up-knee-drive',
    'Step-Up dengan Knee Drive',
    'strength',
    'hips',
    'glutes',
    ARRAY['glutes', 'quadriceps', 'hip_flexors'],
    'beginner',
    ARRAY['step', 'bench'],
    'Naikkan satu kaki ke kotak atau tangga kokoh, dorong melalui tumit untuk berdiri sambil mengangkat lutut sisi lain setinggi pinggul seperti fase dorong lari.',
    'Hindari menolak lantai menggunakan kaki belakang; kontrol gerakan turun secara perlahan.'
  ),
  (
    'side-lying-hip-abduction',
    'Side-Lying Hip Abduction / Clamshell',
    'strength',
    'hips',
    'gluteus_medius',
    ARRAY['gluteus_medius', 'hips'],
    'beginner',
    ARRAY['mat', 'resistance_band'],
    'Berbaring miring dengan panggul bertumpuk tegak lurus, angkat kaki atas sekitar 30 derajat ke atas-belakang dengan ujung kaki menghadap ke depan.',
    'Jangan memutar panggul ke belakang agar kerja tetap terfokus pada gluteus medius penstabil lutut.'
  ),
  (
    'monster-band-walk',
    'Lateral Mini-Band Walk',
    'strength',
    'hips',
    'gluteus_medius',
    ARRAY['gluteus_medius', 'glutes'],
    'beginner',
    ARRAY['resistance_band'],
    'Pasang mini-band di atas pergelangan kaki atau lutut, tekuk lutut seperempat squat, lalu melangkah menyamping secara terkontrol menjaga tegangan karet.',
    'Pertahankan jarak antar kaki tetap aktif; hentikan bila muncul ketegangan berlebih di sisi luar lutut.'
  ),
  (
    'nordic-hamstring-eccentric',
    'Eccentric Hamstring Slide',
    'strength',
    'posterior_chain',
    'hamstrings',
    ARRAY['hamstrings', 'glutes'],
    'intermediate',
    ARRAY['mat'],
    'Telentang dalam posisi bridge, geser tumit ke depan secara perlahan selama 4 detik sampai hampir lurus, lalu turunkan pinggul dan ulangi.',
    'Hentikan segera bila terasa kram atau tertarik tajam di bagian belakang paha.'
  ),
  (
    'seated-soleus-calf-raise',
    'Bent-Knee / Seated Soleus Raise',
    'strength',
    'lower_legs',
    'soleus',
    ARRAY['soleus', 'achilles', 'calves'],
    'beginner',
    ARRAY['chair', 'dumbbell'],
    'Duduk dengan lutut ditekuk 90 derajat dan tumit menapak, angkat tumit setinggi mungkin dengan beban ringan di atas paha lalu turunkan 3 detik.',
    'Otot soleus menopang 6-8x berat badan saat lari; naikkan beban bertahap.'
  ),
  (
    'tibialis-anterior-raise',
    'Wall Tibialis Raise',
    'strength',
    'lower_legs',
    'tibialis_anterior',
    ARRAY['tibialis_anterior', 'ankles'],
    'beginner',
    ARRAY['wall'],
    'Sandarkan punggung ke dinding dengan tumit melangkah 30 cm ke depan, tarik jari-jari kaki ke arah tulang kering setinggi mungkin lalu turunkan perlahan.',
    'Membantu mencegah shin splints; hentikan bila nyeri tulang kering memburuk.'
  ),
  (
    'copenhagen-adductor-plank',
    'Short-Lever Copenhagen Plank',
    'strength',
    'hips',
    'adductors',
    ARRAY['adductors', 'core', 'obliques'],
    'advanced',
    ARRAY['bench', 'mat'],
    'Tumpu sisi dalam lutut atas di atas bangku dan lengan bawah di matras, angkat pinggul hingga tubuh sejajar lurus selama 20–30 detik per sisi.',
    'Mulai dari tuas pendek (lutut) sebelum mencoba tuas panjang (pergelangan kaki).'
  ),
  (
    'pallof-press-anti-rotation',
    'Standing Band Pallof Press',
    'strength',
    'core',
    'obliques',
    ARRAY['core', 'obliques', 'glutes'],
    'intermediate',
    ARRAY['resistance_band'],
    'Berdiri menyamping dari titik jangkar karet, dorong kedua tangan lurus ke depan dada melawan tarikan samping selama 2 detik, lalu tarik kembali.',
    'Kunci panggul dan rusuk tetap menghadap ke depan tanpa ikut terpuntir.'
  ),
  (
    'reverse-lunge-overhead-reach',
    'Reverse Lunge terkontrol',
    'strength',
    'lower_legs',
    'glutes',
    ARRAY['glutes', 'quadriceps', 'core'],
    'beginner',
    ARRAY['bodyweight', 'dumbbell'],
    'Langkahkan satu kaki ke belakang hingga kedua lutut membentuk sudut sekitar 90 derajat, lalu dorong kembali berdiri menggunakan kaki depan.',
    'Lebih ramah bagi lutut dibanding forward lunge; jaga badan tetap tegak.'
  ),

  -- Plyometrics
  (
    'a-skip-running-drill',
    'A-Skip Cadence Drill',
    'plyometrics',
    'lower_legs',
    'hip_flexors',
    ARRAY['hip_flexors', 'calves', 'glutes'],
    'beginner',
    ARRAY['none'],
    'Lakukan skip ritmis dengan lutut diangkat sejajar pinggul dan telapak kaki dorsifleksi (jari ke atas), mendarat tepat di bawah pusat gravitasi.',
    'Fokus pada irama cepat dan pendaratan lembut, bukan tinggi lompatan.'
  ),
  (
    'single-leg-hop-stick',
    'Single-Leg Hop & Stick',
    'plyometrics',
    'lower_legs',
    'quadriceps',
    ARRAY['quadriceps', 'glutes', 'ankles'],
    'intermediate',
    ARRAY['none'],
    'Melompat pendek ke depan dengan satu kaki dan tahan pendaratan stabil selama 2 detik dengan lutut sedikit ditekuk.',
    'Pastikan lutut tidak jatuh ke dalam saat mendarat; batasi total 12–16 repetisi per kaki.'
  ),
  (
    'bounding-strides-drill',
    'Alternating Power Bounds',
    'plyometrics',
    'full_body',
    'glutes',
    ARRAY['glutes', 'hamstrings', 'calves'],
    'advanced',
    ARRAY['none'],
    'Dorong tubuh ke depan secara bergantian seperti langkah lari yang dipanjangkan dengan ayunan lengan penuh dan kontak tanah aktif.',
    'Hanya untuk pelari berpengalaman tanpa riwayat cedera hamstring atau Achilles aktif.'
  ),

  -- Mobility
  (
    'hip-90-90-switch',
    '90/90 Hip Internal-External Switch',
    'mobility',
    'hips',
    'hip_rotators',
    ARRAY['hip_rotators', 'glutes', 'hip_flexors'],
    'beginner',
    ARRAY['mat'],
    'Duduk di lantai dengan kedua lutut ditekuk 90 derajat (satu di depan, satu di samping), putar kedua lutut perlahan ke sisi berlawanan menjaga punggung tegak.',
    'Boleh menopang tangan di belakang bila panggul terasa kaku.'
  ),
  (
    'half-kneeling-hip-flexor-pulse',
    'Half-Kneeling Hip Flexor Mobilization',
    'mobility',
    'hips',
    'hip_flexors',
    ARRAY['hip_flexors', 'quadriceps', 'glutes'],
    'beginner',
    ARRAY['mat'],
    'Berlutut satu kaki (half-kneeling), kencangkan bokong sisi lutut bawah (posterior pelvic tilt) lalu dorong pinggul sedikit ke depan hingga terasa regangan paha depan atas.',
    'Hindari melengkungkan punggung bawah untuk mencari sensasi regangan palsu.'
  ),
  (
    'thoracic-open-book',
    'Side-Lying Thoracic Open Book',
    'mobility',
    'upper_back',
    'thoracic_spine',
    ARRAY['thoracic_spine', 'chest', 'shoulders'],
    'beginner',
    ARRAY['mat'],
    'Berbaring miring dengan lutut atas ditekuk menyentuh lantai/bantal, buka lengan atas memutar dada ke sisi berlawanan mengikuti arah pandangan.',
    'Jaga lutut atas tetap menempel lantai agar rotasi terjadi di punggung atas, bukan pinggang.'
  ),
  (
    'active-hamstring-floss',
    'Supine Active Hamstring Floss',
    'mobility',
    'posterior_chain',
    'hamstrings',
    ARRAY['hamstrings', 'calves', 'sciatic_nerve'],
    'beginner',
    ARRAY['mat'],
    'Telentang sambil memegang belakang satu paha pada sudut 90 derajat, luruskan dan tekuk lutut perlahan sambil menggerakkan pergelangan kaki naik-turun.',
    'Tarik hanya hingga regangan ringan 5/10 tanpa kesemutan.'
  ),
  (
    'leg-swings-frontal-sagittal',
    'Dynamic Leg Swings (Depan & Samping)',
    'mobility',
    'hips',
    'hip_flexors',
    ARRAY['hip_flexors', 'hamstrings', 'adductors'],
    'beginner',
    ARRAY['wall'],
    'Pegang dinding sebagai penyeimbang, ayunkan satu tungkai lurus ke depan-belakang 10x lalu ke kiri-kanan 10x sebagai pemanasan dinamis sebelum lari.',
    'Mulai dari ayunan kecil dan tingkatkan rentang gerak secara bertahap.'
  ),
  (
    'calf-plantar-roll-release',
    'Foot Intrinsic & Toe Yoga Splay',
    'mobility',
    'ankles',
    'foot_arch',
    ARRAY['foot_arch', 'ankles', 'calves'],
    'beginner',
    ARRAY['none'],
    'Berdiri tanpa alas kaki, tekan bola ibu jari ke lantai lalu angkat empat jari lain bergantian dengan mengangkat ibu jari saja untuk melatih lengkung telapak kaki.',
    'Lakukan tanpa memaksa bila telapak kaki mudah kram.'
  ),

  -- Yoga (Runner Recovery & Breath)
  (
    'downward-dog-pedal',
    'Downward Dog dengan Heel Pedal',
    'yoga',
    'posterior_chain',
    'calves',
    ARRAY['calves', 'hamstrings', 'shoulders'],
    'beginner',
    ARRAY['mat'],
    'Masuk posisi huruf V terbalik, dorong satu tumit ke lantai bergantian sambil menekuk lutut sisi lain perlahan seiring napas dalam.',
    'Tekuk kedua lutut sedikit bila hamstring sangat kaku agar punggung tetap memanjang.'
  ),
  (
    'reclined-pigeon-figure-four',
    'Reclined Figure-4 Glute Release',
    'yoga',
    'hips',
    'piriformis',
    ARRAY['piriformis', 'glutes', 'hips'],
    'beginner',
    ARRAY['mat'],
    'Telentang, silangkan satu pergelangan kaki di atas paha lainnya, lalu tarik paha penopang perlahan ke arah dada selama 5–8 napas.',
    'Jaga kepala dan bahu tetap rileks di matras; jangan menarik bila lutut terpuntir nyeri.'
  ),
  (
    'low-lunge-anjaneyasana',
    'Low Lunge & Side Stretch',
    'yoga',
    'hips',
    'hip_flexors',
    ARRAY['hip_flexors', 'psoas', 'obliques'],
    'beginner',
    ARRAY['mat'],
    'Dari posisi lunge lutut belakang di matras, angkat kedua lengan ke atas sambil bernapas tenang dan condongkan tubuh sedikit ke sisi kaki depan.',
    'Letakkan alas lipat di bawah lutut belakang bila terasa keras.'
  ),
  (
    'legs-up-the-wall-viparita',
    'Legs-Up-the-Wall Pemulihan',
    'yoga',
    'full_body',
    'recovery',
    ARRAY['hamstrings', 'lower_back', 'calves'],
    'beginner',
    ARRAY['wall', 'mat'],
    'Dekatkan panggul ke dinding dan sandarkan kedua kaki lurus ke atas dinding selama 3–5 menit dengan pernapasan diafragma lambat.',
    'Ideal setelah long run atau race; bangkit perlahan melalui posisi miring.'
  ),

  -- Pilates (Pelvic & Core Control for Running Economy)
  (
    'bird-dog-core-control',
    'Bird-Dog Anti-Extension',
    'pilates',
    'core',
    'multifidus',
    ARRAY['core', 'glutes', 'upper_back'],
    'beginner',
    ARRAY['mat'],
    'Dari posisi merangkak netral, panjangkan lengan kanan ke depan dan kaki kiri ke belakang tanpa menggoyang pinggul atau melengkungkan pinggang.',
    'Bayangkan meletakkan segelas air di atas punggung bawah agar tidak tumpah.'
  ),
  (
    'pelvic-curl-articulation',
    'Pilates Pelvic Curl & March',
    'pilates',
    'core',
    'glutes',
    ARRAY['glutes', 'hamstrings', 'transverse_abdominis'],
    'beginner',
    ARRAY['mat'],
    'Angkat tulang belakang ruas demi ruas menuju bridge, lalu angkat satu kaki bergantian setinggi 5 cm (marching) tanpa menjatuhkan sisi panggul.',
    'Hembuskan napas saat mengaktifkan otot perut bawah dan mengangkat kaki.'
  ),
  (
    'side-plank-hip-dip',
    'Side Plank dengan Hip Stability',
    'pilates',
    'core',
    'obliques',
    ARRAY['obliques', 'gluteus_medius', 'shoulders'],
    'intermediate',
    ARRAY['mat'],
    'Bertumpu di satu lengan bawah dengan bahu tepat di atas siku, tahan garis lurus kepala hingga tumit selama 25–40 detik per sisi.',
    'Tekuk lutut bawah 90 derajat untuk versi lebih ringan bila bahu terasa lelah.'
  )
ON CONFLICT (slug) DO NOTHING;
