-- ============================================================================
-- Annual Sports Meet 2026–2027 — COMPLETE SUPABASE SCHEMA (Updated)
-- Safe to paste and run in Supabase SQL Editor.
-- Includes: Dynamic Sports, Google-Forms Schema, Teams, Players, Matches,
-- Admins + One-Time Invite Code, Shared Notes, News, and AI RAG Knowledge Base.
-- NO sports are pre-seeded — add them manually from the Admin Sports tab.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Sports (clean slate — add manually from Admin Panel)
CREATE TABLE IF NOT EXISTS public.sports (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  gender_category text NOT NULL CHECK (gender_category IN ('men', 'women', 'mixed')),
  min_players integer NOT NULL DEFAULT 5 CHECK (min_players >= 1),
  max_players integer NOT NULL DEFAULT 15 CHECK (max_players >= min_players),
  max_substitutes integer NOT NULL DEFAULT 2 CHECK (max_substitutes >= 0),
  max_teams integer,
  format text NOT NULL DEFAULT 'knockout' CHECK (format IN ('knockout', 'league', 'groups_knockout')),
  points_win integer NOT NULL DEFAULT 2,
  points_draw integer NOT NULL DEFAULT 1,
  points_loss integer NOT NULL DEFAULT 0,
  score_label text NOT NULL DEFAULT 'Score',
  registration_open boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT false,
  venue text DEFAULT '',
  rules text DEFAULT '',
  form_schema jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sports ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false;
ALTER TABLE public.sports ADD COLUMN IF NOT EXISTS form_schema jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 2. Teams (with final captain submission lock & dynamic form responses)
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  sport_id uuid NOT NULL REFERENCES public.sports(id) ON DELETE CASCADE,
  team_name text NOT NULL,
  department text NOT NULL DEFAULT 'General',
  year text NOT NULL DEFAULT 'All',
  captain_name text NOT NULL,
  captain_email text NOT NULL,
  captain_phone text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'disqualified')),
  bonus_marks numeric NOT NULL DEFAULT 0,
  notes text DEFAULT '',
  is_submitted boolean NOT NULL DEFAULT false,
  submitted_at timestamptz,
  form_responses jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sport_id, team_name)
);

ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS is_submitted boolean NOT NULL DEFAULT false;
ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS form_responses jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_teams_sport ON public.teams(sport_id);
CREATE INDEX IF NOT EXISTS idx_teams_status ON public.teams(status);
CREATE INDEX IF NOT EXISTS idx_teams_dept ON public.teams(department);
CREATE INDEX IF NOT EXISTS idx_teams_captain_email ON public.teams(lower(captain_email));

-- 3. Players (prevents duplicate roll numbers in the same sport)
CREATE TABLE IF NOT EXISTS public.players (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  sport_id uuid NOT NULL REFERENCES public.sports(id) ON DELETE CASCADE,
  name text NOT NULL,
  roll_no text NOT NULL,
  department text NOT NULL DEFAULT 'General',
  year text NOT NULL DEFAULT '1st',
  phone text DEFAULT '',
  is_captain boolean NOT NULL DEFAULT false,
  is_substitute boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sport_id, roll_no)
);

CREATE INDEX IF NOT EXISTS idx_players_team ON public.players(team_id);
CREATE INDEX IF NOT EXISTS idx_players_sport ON public.players(sport_id);
CREATE INDEX IF NOT EXISTS idx_players_roll ON public.players(lower(roll_no));

-- 4. Matches / Fixtures
CREATE TABLE IF NOT EXISTS public.matches (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  sport_id uuid NOT NULL REFERENCES public.sports(id) ON DELETE CASCADE,
  round_number integer NOT NULL DEFAULT 1,
  match_number integer NOT NULL DEFAULT 1,
  group_name text,
  team_a_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_b_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  is_bye boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz,
  venue text DEFAULT '',
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed')),
  score_a numeric,
  score_b numeric,
  score_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  winner_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  next_match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  next_match_slot text CHECK (next_match_slot IN ('A', 'B')),
  is_locked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_matches_sport ON public.matches(sport_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches(status);

-- 5. Admins (strictly DB-managed)
CREATE TABLE IF NOT EXISTS public.admins (
  email text PRIMARY KEY,
  name text DEFAULT '',
  role text NOT NULL DEFAULT 'sport_coordinator' CHECK (role IN ('super_admin', 'sport_coordinator')),
  assigned_sport_id uuid REFERENCES public.sports(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Audit logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_email text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Site settings (public read-safe fields only — secrets live in admin_secrets)
CREATE TABLE IF NOT EXISTS public.site_settings (
  id text PRIMARY KEY DEFAULT 'main',
  event_title text NOT NULL DEFAULT 'Annual Sports Meet 2026–2027',
  subtitle text NOT NULL DEFAULT 'Sri Indu Institute of Engineering & Technology',
  announcement text DEFAULT '',
  registration_enabled boolean NOT NULL DEFAULT true,
  gallery_photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.site_settings (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- 7b. Private admin secrets table (NO public SELECT policy — RPC-only access)
CREATE TABLE IF NOT EXISTS public.admin_secrets (
  id text PRIMARY KEY DEFAULT 'main',
  admin_invite_code text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.admin_secrets (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- 8. Shared Admin Notes (visible to all admins with author & timestamp)
CREATE TABLE IF NOT EXISTS public.admin_notes (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  content text NOT NULL,
  author_name text NOT NULL DEFAULT 'Admin',
  author_email text NOT NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_notes_created ON public.admin_notes(created_at DESC);

-- 9. News & Announcements
CREATE TABLE IF NOT EXISTS public.news (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  title text NOT NULL,
  body text NOT NULL,
  category text NOT NULL DEFAULT 'announcement' CHECK (category IN ('announcement', 'schedule', 'result', 'general')),
  is_published boolean NOT NULL DEFAULT true,
  author_name text NOT NULL DEFAULT 'Admin',
  author_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_news_created ON public.news(created_at DESC);

-- 10. AI RAG Knowledge Base (Sri Indu sports history, FAQs, rules, past winners)
CREATE TABLE IF NOT EXISTS public.knowledge_base (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  title text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'history' CHECK (category IN ('history', 'rules', 'venue', 'faq', 'general')),
  is_published boolean NOT NULL DEFAULT true,
  author_name text NOT NULL DEFAULT 'Admin',
  author_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kb_created ON public.knowledge_base(created_at DESC);

-- 11. Helper function to check admin role inside RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 12. First-Time Admin Invite Code Claim RPC (asked only once)
CREATE OR REPLACE FUNCTION public.claim_admin_access(p_code text, p_name text DEFAULT '')
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_email text;
  v_stored_code text;
BEGIN
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  IF v_email = '' THEN
    RAISE EXCEPTION 'You must be signed in first.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.admins WHERE lower(email) = v_email) THEN
    RETURN true;
  END IF;

  SELECT admin_invite_code INTO v_stored_code FROM public.admin_secrets WHERE id = 'main';
  IF v_stored_code IS NULL OR trim(v_stored_code) = '' THEN
    RAISE EXCEPTION 'Admin invite code is not configured yet.';
  END IF;

  IF trim(coalesce(p_code, '')) <> trim(v_stored_code) THEN
    RAISE EXCEPTION 'Invalid admin access code.';
  END IF;

  INSERT INTO public.admins (email, name, role)
  VALUES (v_email, coalesce(nullif(trim(p_name), ''), v_email), 'sport_coordinator')
  ON CONFLICT (email) DO NOTHING;

  INSERT INTO public.audit_logs (actor_email, action, entity_type, entity_id, details)
  VALUES (v_email, 'claimed_admin_access', 'admins', v_email, jsonb_build_object('name', p_name));

  RETURN true;
END;
$$;

-- 13. Atomic RPC for race-free team registration under heavy concurrent traffic
CREATE OR REPLACE FUNCTION public.register_team_atomic(
  p_sport_id uuid,
  p_team_name text,
  p_department text,
  p_year text,
  p_captain_name text,
  p_captain_email text,
  p_captain_phone text,
  p_players jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sport public.sports%ROWTYPE;
  v_team_count integer;
  v_team_id uuid;
  v_player jsonb;
  v_player_count integer;
BEGIN
  SELECT * INTO v_sport FROM public.sports WHERE id = p_sport_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sport not found.';
  END IF;

  IF NOT v_sport.registration_open THEN
    RAISE EXCEPTION 'Registration is currently closed for %.', v_sport.name;
  END IF;

  IF v_sport.max_teams IS NOT NULL THEN
    SELECT count(*) INTO v_team_count
    FROM public.teams
    WHERE sport_id = p_sport_id AND status <> 'rejected';

    IF v_team_count >= v_sport.max_teams THEN
      RAISE EXCEPTION 'Maximum team limit (%) reached for %.', v_sport.max_teams, v_sport.name;
    END IF;
  END IF;

  v_player_count := jsonb_array_length(coalesce(p_players, '[]'::jsonb));
  IF v_player_count < v_sport.min_players THEN
    RAISE EXCEPTION 'Minimum % players required for %.', v_sport.min_players, v_sport.name;
  END IF;
  IF v_player_count > (v_sport.max_players + v_sport.max_substitutes) THEN
    RAISE EXCEPTION 'Maximum % players (including substitutes) allowed for %.',
      (v_sport.max_players + v_sport.max_substitutes), v_sport.name;
  END IF;

  INSERT INTO public.teams (
    sport_id, team_name, department, year, captain_name, captain_email, captain_phone, status
  ) VALUES (
    p_sport_id, trim(p_team_name), trim(p_department), trim(p_year),
    trim(p_captain_name), lower(trim(p_captain_email)), trim(p_captain_phone), 'pending'
  ) RETURNING id INTO v_team_id;

  FOR v_player IN SELECT * FROM jsonb_array_elements(p_players) LOOP
    INSERT INTO public.players (
      team_id, sport_id, name, roll_no, department, year, phone, is_captain, is_substitute
    ) VALUES (
      v_team_id,
      p_sport_id,
      trim(v_player ->> 'name'),
      upper(trim(v_player ->> 'roll_no')),
      coalesce(nullif(trim(v_player ->> 'department'), ''), trim(p_department)),
      coalesce(nullif(trim(v_player ->> 'year'), ''), trim(p_year)),
      coalesce(trim(v_player ->> 'phone'), ''),
      coalesce((v_player ->> 'is_captain')::boolean, false),
      coalesce((v_player ->> 'is_substitute')::boolean, false)
    );
  END LOOP;

  RETURN v_team_id;
END;
$$;

-- 13b. Captain Final Submission RPC (works for unauthenticated captains under strict RLS)
CREATE OR REPLACE FUNCTION public.submit_captain_team_final(
  p_team_id uuid,
  p_sport_id uuid,
  p_captain_phone text,
  p_team_name text,
  p_department text,
  p_year text,
  p_players jsonb,
  p_form_responses jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_team public.teams%ROWTYPE;
  v_player jsonb;
  v_clean_input_phone text;
  v_clean_stored_phone text;
BEGIN
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team not found.';
  END IF;

  IF v_team.is_submitted THEN
    RAISE EXCEPTION 'This team submission is already final and locked.';
  END IF;

  -- Verify captain phone matches the last 10 digits on file (unless caller is admin)
  IF NOT public.is_admin() THEN
    v_clean_input_phone := right(regexp_replace(coalesce(p_captain_phone, ''), '\D', '', 'g'), 10);
    v_clean_stored_phone := right(regexp_replace(coalesce(v_team.captain_phone, ''), '\D', '', 'g'), 10);
    IF v_clean_stored_phone <> '' AND v_clean_input_phone <> v_clean_stored_phone THEN
      RAISE EXCEPTION 'Captain verification failed.';
    END IF;
  END IF;

  UPDATE public.teams
  SET
    team_name = coalesce(nullif(trim(p_team_name), ''), team_name),
    is_submitted = true,
    submitted_at = now(),
    form_responses = coalesce(p_form_responses, '{}'::jsonb),
    updated_at = now()
  WHERE id = p_team_id;

  IF jsonb_array_length(coalesce(p_players, '[]'::jsonb)) > 0 THEN
    DELETE FROM public.players WHERE team_id = p_team_id;
    FOR v_player IN SELECT * FROM jsonb_array_elements(p_players) LOOP
      INSERT INTO public.players (
        team_id, sport_id, name, roll_no, department, year, phone, is_captain, is_substitute
      ) VALUES (
        p_team_id,
        p_sport_id,
        trim(v_player ->> 'name'),
        upper(trim(v_player ->> 'roll_no')),
        coalesce(nullif(trim(v_player ->> 'department'), ''), trim(p_department)),
        coalesce(nullif(trim(v_player ->> 'year'), ''), trim(p_year)),
        coalesce(trim(v_player ->> 'phone'), ''),
        coalesce((v_player ->> 'is_captain')::boolean, false),
        false
      );
    END LOOP;
  END IF;

  RETURN true;
END;
$$;

-- 14. Row Level Security (RLS)
ALTER TABLE public.sports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_base ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_sports" ON public.sports;
CREATE POLICY "public_read_sports" ON public.sports FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "public_read_teams" ON public.teams;
CREATE POLICY "public_read_teams" ON public.teams FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_players" ON public.players;
CREATE POLICY "public_read_players" ON public.players FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_matches" ON public.matches;
CREATE POLICY "public_read_matches" ON public.matches FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_settings" ON public.site_settings;
CREATE POLICY "public_read_settings" ON public.site_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_published_news" ON public.news;
CREATE POLICY "public_read_published_news" ON public.news FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "public_read_published_kb" ON public.knowledge_base;
CREATE POLICY "public_read_published_kb" ON public.knowledge_base FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "admin_all_sports" ON public.sports;
CREATE POLICY "admin_all_sports" ON public.sports FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_teams" ON public.teams;
CREATE POLICY "admin_all_teams" ON public.teams FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_players" ON public.players;
CREATE POLICY "admin_all_players" ON public.players FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_matches" ON public.matches;
CREATE POLICY "admin_all_matches" ON public.matches FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_read_admins" ON public.admins;
CREATE POLICY "admin_read_admins" ON public.admins FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "self_read_admin" ON public.admins;
CREATE POLICY "self_read_admin" ON public.admins FOR SELECT
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "admin_all_logs" ON public.audit_logs;
CREATE POLICY "admin_all_logs" ON public.audit_logs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_settings" ON public.site_settings;
CREATE POLICY "admin_all_settings" ON public.site_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_notes" ON public.admin_notes;
CREATE POLICY "admin_all_notes" ON public.admin_notes FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_news" ON public.news;
CREATE POLICY "admin_all_news" ON public.news FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_kb" ON public.knowledge_base;
CREATE POLICY "admin_all_kb" ON public.knowledge_base FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 15. Realtime Publication (safe idempotent wrapper)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'sports') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sports;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'teams') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.teams;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'matches') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'admin_notes') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notes;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'news') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.news;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'knowledge_base') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.knowledge_base;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'site_settings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
  END IF;
END $$;

-- Optional: If you previously ran the old schema with seeded sports and want a clean slate, uncomment & run:
-- TRUNCATE TABLE public.matches, public.players, public.teams, public.sports RESTART IDENTITY CASCADE;

DROP POLICY IF EXISTS "admin_all_secrets" ON public.admin_secrets;
CREATE POLICY "admin_all_secrets" ON public.admin_secrets FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Set your first-time admin invite code (replace with your secret):
-- UPDATE public.admin_secrets SET admin_invite_code = 'YOUR-SECRET-CODE' WHERE id = 'main';

-- Add your first Super Admin:
-- INSERT INTO public.admins (email, name, role) VALUES ('you@college.edu', 'Event Admin', 'super_admin') ON CONFLICT (email) DO NOTHING;

-- Seed Lakshya 2026 (SPORTS REVIEW.pdf) Knowledge Base entries for RAG AI Search
INSERT INTO public.knowledge_base (title, content, category, is_published, author_name, author_email)
SELECT v.title, v.content, 'history', true, 'Sports Review Archive', 'admin@college.edu'
FROM (VALUES
  (
    'Lakshya 2026 (2025–2026) — Overview, Dates & Patrons',
    'Source: SPORTS REVIEW.pdf (Lakshya 2026 — Annual Sports Meet 2025–2026, EMINENCE – 25 Years of Legacy, "Aim to Win"). Sri Indu Institute of Engineering & Technology (UGC Autonomous, NBA & NAAC Accredited, Affiliated to JNTUH Hyderabad), Sheriguda (V), Ibrahimpatnam (M), R.R. Dist, Telangana - 501510. Dates: 09-02-2026 to 17-02-2026. Chief Patron: Sri. R. Venkat Rao (Chairman). Patron: Sri. R. Anup Chakravarthy (Secretary & Correspondent). Co-Patron: Sri. J. Srikar (Joint Secretary). Director: E Krishna Murthy. Principals: Dr. K. Sadasiva Rao (SIIET), Dr. Suresh (SICET), Dr. Bhaskar Rao (SIIM), Dr. Vishnu Priya (SIIP). PDs: PD Rama Krishna, PD Narasimha, PD Suresh. Highlights: Sports Lamp lighting, Torch Relay by JNTU-represented students, Pledge of Honor, Sports Oath by PD Rama Krishna, March Past by all departments.'
  ),
  (
    'Lakshya 2026 — Faculty Heads & Sports Co-ordinators',
    'Faculty Sports Heads: PD Ram Krishna, Dr. G. Aruna Giri, Dr. B. Babu Rao. Core Committee Sports Head: K Varsha Goud (AI&DS). Co-ordinators: Cricket - Vinod, Tug of War - Naveen, Badminton - Vikas, Chess - Vinay, Athletics - Rahul, Throwball - Mahesh Kandhula, Kho-Kho - Vittal, Volleyball - Charan. Others: Goutham, Varshini, Manoj, Sai Harshavardhan, Rasagna, Vasanthi, Ashwini, Shivani.'
  ),
  (
    'Lakshya 2026 — Overall Championship & Department Trophy Tally',
    'Overall Championship Trophy Winner: Department of CSE with 7 trophies. Tally: CSE 7, AI&DS 3, DS 3, AIML 3, Cyber Security 1, ECE 1, IOT 1. CSE 7 trophies: 1st Year Cricket (M), Kho-Kho (M), Kho-Kho (W), Tug of War (M); 2nd Year Kho-Kho (W), Tug of War (W); 3rd Year Kho-Kho (W).'
  ),
  (
    'Lakshya 2026 — 1st Year Winners, Runners-up & Captains',
    'Kho-Kho (W): Winner CSE (P. Anusha), Runner ECE (L. Sakshitha Reddy). Tug of War (W): Runner Cyber Security (Dhruva Thara). Tug of War (M): Winner Cyber Security (Chandra Shekar). Cricket (M): Winner CSE (Bharath Kumar), Runner AIML (D. Pavan). Volleyball (M): Runner AIML (Anish Reddy). Chess: Anudeep Reddy (ECE), P. Anusha (CSE). Badminton: Y. Yeshwanth Reddy (CSE), K. Dhruva Thara (Cyber Security).'
  ),
  (
    'Lakshya 2026 — 2nd Year Winners, Runners-up & Captains',
    'Tug of War (W): Winner CSE (Y. Nandini). Cricket (M): Runner CSE (Aravind). Volleyball (M): Winner AIML (Charan Kumar Goud), Runner DS (Sridhar). Kho-Kho (M): Winner DS (Vittal), Runner AIML (E. Anil Kumar / J. Karthik Reddy). Tug of War (M): Winner AIML (J. Karthik Reddy), Runner DS (B. Sandeep). Kho-Kho (W): Runner AIML (M. Sri Sai Jyothi).'
  ),
  (
    'Lakshya 2026 — 3rd Year Winners, Runners-up & Captains',
    'Volleyball (M): Winner ECE (Shiva), Runner CSE (Sidhartha). Tug of War (M): Winner DS (K. Prudvilas). Tug of War (W): Winner AI&DS (Varsha Goud). Throwball (W): Winner AI&DS (Afreen), Runner ECE (Charishma). Kho-Kho (M): Runner ECE (Ravi). Cricket (M): Winner AIML (Ravi).'
  )
) AS v(title, content)
WHERE NOT EXISTS (
  SELECT 1 FROM public.knowledge_base kb WHERE kb.title = v.title
);

-- 17. Customizable Main Page Scrolling Gallery Photos (min 6, max 15)
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS gallery_photos jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 18. Optional image & category metadata on News & Announcements
ALTER TABLE public.news ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.news ADD COLUMN IF NOT EXISTS meta jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 19. Shared Admin Configs synced across devices (Years, Matchmaking Pools, Form Presets, Showcase Players)
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS custom_years jsonb NOT NULL DEFAULT '["1st","2nd","3rd","4th"]'::jsonb;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS custom_departments jsonb NOT NULL DEFAULT '["CSE","ECE","EEE","MECH","AIML","DS","IT","CIVIL","MBA"]'::jsonb;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS custom_pools jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS form_presets jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS showcase_players jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 20. Supabase Storage bucket `media` for gallery & news images (public read, admin write)
INSERT INTO storage.buckets (id, name, public)
VALUES ('media', 'media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "public_read_media" ON storage.objects;
CREATE POLICY "public_read_media" ON storage.objects
  FOR SELECT USING (bucket_id = 'media');

DROP POLICY IF EXISTS "admin_insert_media" ON storage.objects;
CREATE POLICY "admin_insert_media" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'media' AND public.is_admin());

DROP POLICY IF EXISTS "admin_update_media" ON storage.objects;
CREATE POLICY "admin_update_media" ON storage.objects
  FOR UPDATE USING (bucket_id = 'media' AND public.is_admin());

DROP POLICY IF EXISTS "admin_delete_media" ON storage.objects;
CREATE POLICY "admin_delete_media" ON storage.objects
  FOR DELETE USING (bucket_id = 'media' AND public.is_admin());

-- 13c. Gmail User Department + Year + Sport Final Submission RPC (prevents resubmission!)
CREATE OR REPLACE FUNCTION public.submit_dept_sport_registration(
  p_sport_id uuid,
  p_department text,
  p_year text,
  p_team_name text,
  p_captain_name text,
  p_captain_email text,
  p_captain_phone text,
  p_players jsonb,
  p_form_responses jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_email text;
  v_team_id uuid;
  v_existing public.teams%ROWTYPE;
  v_player jsonb;
BEGIN
  v_email := lower(coalesce(nullif(auth.jwt() ->> 'email', ''), nullif(trim(p_captain_email), '')));
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Please sign in with Google before submitting.';
  END IF;

  -- Check if already submitted for this Sport + Department + Year (NO resubmission!)
  SELECT * INTO v_existing
  FROM public.teams
  WHERE sport_id = p_sport_id
    AND lower(department) = lower(trim(p_department))
    AND lower(year) = lower(trim(p_year))
  LIMIT 1
  FOR UPDATE;

  IF FOUND AND v_existing.is_submitted THEN
    RAISE EXCEPTION 'A submission for % (% Year) has already been locked.', trim(p_department), trim(p_year);
  END IF;

  IF FOUND THEN
    UPDATE public.teams
    SET
      team_name = coalesce(nullif(trim(p_team_name), ''), team_name),
      captain_name = coalesce(nullif(trim(p_captain_name), ''), captain_name),
      captain_email = v_email,
      captain_phone = coalesce(nullif(trim(p_captain_phone), ''), captain_phone),
      is_submitted = true,
      submitted_at = now(),
      form_responses = coalesce(p_form_responses, '{}'::jsonb),
      updated_at = now()
    WHERE id = v_existing.id
    RETURNING id INTO v_team_id;
  ELSE
    INSERT INTO public.teams (
      sport_id, team_name, department, year, captain_name, captain_email, captain_phone,
      status, is_submitted, submitted_at, form_responses
    ) VALUES (
      p_sport_id,
      coalesce(nullif(trim(p_team_name), ''), trim(p_department) || ' (' || trim(p_year) || ')'),
      trim(p_department),
      trim(p_year),
      coalesce(nullif(trim(p_captain_name), ''), v_email),
      v_email,
      coalesce(trim(p_captain_phone), ''),
      'pending',
      true,
      now(),
      coalesce(p_form_responses, '{}'::jsonb)
    )
    RETURNING id INTO v_team_id;
  END IF;

  IF jsonb_array_length(coalesce(p_players, '[]'::jsonb)) > 0 THEN
    DELETE FROM public.players WHERE team_id = v_team_id;
    FOR v_player IN SELECT * FROM jsonb_array_elements(p_players) LOOP
      INSERT INTO public.players (
        team_id, sport_id, name, roll_no, department, year, phone, is_captain, is_substitute
      ) VALUES (
        v_team_id,
        p_sport_id,
        trim(v_player ->> 'name'),
        upper(trim(v_player ->> 'roll_no')),
        trim(p_department),
        trim(p_year),
        coalesce(trim(v_player ->> 'phone'), ''),
        coalesce((v_player ->> 'is_captain')::boolean, false),
        false
      );
    END LOOP;
  END IF;

  RETURN v_team_id;
END;
$$;

-- Force Supabase PostgREST to reload schema cache immediately
NOTIFY pgrst, 'reload schema';

-- 21. Custom Roles, Visitor Tracking, Player Applications & Notifications
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL UNIQUE,
  description text DEFAULT '',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tracked_users (
  email text PRIMARY KEY,
  name text DEFAULT '',
  roles jsonb NOT NULL DEFAULT '[]'::jsonb,
  visit_count integer NOT NULL DEFAULT 1,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  is_revoked boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.player_applications (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  roll_no text NOT NULL,
  department text NOT NULL,
  year text NOT NULL,
  sport_name text NOT NULL,
  phone text DEFAULT '',
  bio text DEFAULT '',
  photo_url text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'needs_info')),
  admin_note text DEFAULT '',
  reviewed_by text DEFAULT '',
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  recipient_email text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  sender_name text NOT NULL DEFAULT 'Admin',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_all_roles" ON public.roles;
CREATE POLICY "admin_all_roles" ON public.roles FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_tracked_users" ON public.tracked_users;
CREATE POLICY "admin_all_tracked_users" ON public.tracked_users FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "public_insert_applications" ON public.player_applications;
CREATE POLICY "public_insert_applications" ON public.player_applications FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "admin_all_applications" ON public.player_applications;
CREATE POLICY "admin_all_applications" ON public.player_applications FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

ALTER TABLE public.player_applications ADD COLUMN IF NOT EXISTS photo_url text DEFAULT '';

DROP POLICY IF EXISTS "user_read_own_notifications" ON public.notifications;
CREATE POLICY "user_read_own_notifications" ON public.notifications FOR SELECT
  USING (lower(recipient_email) = lower(coalesce(auth.jwt() ->> 'email', '')) OR public.is_admin());

DROP POLICY IF EXISTS "admin_all_notifications" ON public.notifications;
CREATE POLICY "admin_all_notifications" ON public.notifications FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
