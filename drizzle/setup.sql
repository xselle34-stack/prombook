-- ============================================================
--  PromBook — full database setup
--  Run this once in the Supabase SQL Editor for project
--  nrljtzjyfwnqwhiqqksx (or any fresh project).
--
--  Safe to re-run: CREATE TABLE IF NOT EXISTS / ON CONFLICT
--  guards are used where possible.
-- ============================================================


-- ── 0. Storage bucket ────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'prom-photos',
  'prom-photos',
  false,
  10485760,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO NOTHING;


-- ── 1. Schools ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.schools (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  email_domain text
);
GRANT SELECT ON public.schools TO anon, authenticated;
GRANT ALL    ON public.schools TO service_role;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS schools_read ON public.schools;
CREATE POLICY schools_read ON public.schools FOR SELECT USING (true);

-- Default school used before a real school is configured
INSERT INTO public.schools (id, name)
VALUES ('00000000-0000-4000-8000-000000000001', 'PromBook Preview School')
ON CONFLICT (id) DO NOTHING;


-- ── 2. Profiles ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id           uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'PromBook student'
                    CHECK (char_length(display_name) BETWEEN 1 AND 60),
  school_id    uuid NOT NULL REFERENCES public.schools (id)
                    DEFAULT '00000000-0000-4000-8000-000000000001',
  bio          text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 300),
  interests    text NOT NULL DEFAULT '' CHECK (char_length(interests) <= 200),
  grade        text NOT NULL DEFAULT 'Senior',
  avatar_url   text,
  visibility   text NOT NULL DEFAULT 'private'
                    CHECK (visibility IN ('private', 'school')),
  date_status  text NOT NULL DEFAULT 'searching'
                    CHECK (date_status IN ('searching', 'matched', 'not_searching')),
  is_admin     boolean NOT NULL DEFAULT false
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL             ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Helper: returns the school_id of the currently signed-in user
CREATE OR REPLACE FUNCTION public.my_school()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT school_id FROM public.profiles WHERE id = auth.uid()
$$;
REVOKE ALL     ON FUNCTION public.my_school() FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.my_school() TO authenticated;

DROP POLICY IF EXISTS profile_read ON public.profiles;
DROP POLICY IF EXISTS profile_edit ON public.profiles;
CREATE POLICY profile_read ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid()
      OR (visibility = 'school' AND school_id = public.my_school()));
CREATE POLICY profile_edit ON public.profiles FOR UPDATE TO authenticated
  USING  (id = auth.uid())
  WITH CHECK (id = auth.uid() AND school_id = public.my_school());

-- Auto-create a profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.create_prom_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    left(coalesce(nullif(NEW.raw_user_meta_data->>'display_name', ''), 'PromBook student'), 60)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS prom_profile_signup ON auth.users;
CREATE TRIGGER prom_profile_signup
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.create_prom_profile();


-- ── 3. Prom events ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.prom_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id        uuid NOT NULL REFERENCES public.schools (id),
  title            text NOT NULL,
  theme            text NOT NULL,
  starts_at        timestamptz NOT NULL,
  location         text NOT NULL,
  voting_closes_at timestamptz NOT NULL,
  is_preview       boolean NOT NULL DEFAULT true
);
GRANT SELECT ON public.prom_events TO anon, authenticated;
GRANT ALL    ON public.prom_events TO service_role;
ALTER TABLE public.prom_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS event_read ON public.prom_events;
CREATE POLICY event_read ON public.prom_events FOR SELECT USING (is_preview);

INSERT INTO public.prom_events (id, school_id, title, theme, starts_at, location, voting_closes_at, is_preview)
VALUES (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  'A Night Under the Stars',
  'Modern glamour',
  '2027-05-21 18:00:00+00',
  'The Grand Ballroom',
  '2027-05-21 21:00:00+00',
  true
)
ON CONFLICT (id) DO NOTHING;


-- ── 4. Candidates ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.candidates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id       uuid NOT NULL REFERENCES public.prom_events (id),
  display_name   text NOT NULL,
  category       text NOT NULL CHECK (category IN ('queen', 'king')),
  portrait_index integer NOT NULL,
  avatar_url     text
);
GRANT SELECT ON public.candidates TO anon, authenticated;
GRANT ALL    ON public.candidates TO service_role;
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS candidate_read           ON public.candidates;
DROP POLICY IF EXISTS candidates_admin_insert  ON public.candidates;
DROP POLICY IF EXISTS candidates_admin_delete  ON public.candidates;
CREATE POLICY candidate_read ON public.candidates FOR SELECT USING (true);
CREATE POLICY candidates_admin_insert ON public.candidates FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));
CREATE POLICY candidates_admin_delete ON public.candidates FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));

INSERT INTO public.candidates (id, event_id, display_name, category, portrait_index)
VALUES
  ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002','Amara Nakato',  'queen', 0),
  ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002','Ethan Okello',  'king',  1),
  ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000002','Zara Namuli',   'queen', 2),
  ('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000002','Noah Ouma',     'king',  3)
ON CONFLICT (id) DO NOTHING;


-- ── 5. Votes ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.votes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  event_id     uuid NOT NULL REFERENCES public.prom_events (id),
  candidate_id uuid NOT NULL REFERENCES public.candidates (id),
  category     text NOT NULL CHECK (category IN ('queen', 'king')),
  UNIQUE (user_id, event_id, category)
);
GRANT SELECT, INSERT ON public.votes TO authenticated;
GRANT ALL            ON public.votes TO service_role;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_votes       ON public.votes;
DROP POLICY IF EXISTS cast_vote       ON public.votes;
DROP POLICY IF EXISTS votes_admin_read ON public.votes;
CREATE POLICY own_votes ON public.votes FOR SELECT TO authenticated
  USING (user_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));
CREATE POLICY cast_vote ON public.votes FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Prevent voting outside the window or for wrong school
CREATE OR REPLACE FUNCTION public.validate_prom_vote()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.candidates c
    JOIN public.prom_events e ON e.id = c.event_id
    WHERE c.id = NEW.candidate_id
      AND c.category = NEW.category
      AND c.event_id = NEW.event_id
      AND e.school_id = public.my_school()
      AND e.voting_closes_at > now()
  ) THEN
    RAISE EXCEPTION 'Voting is closed or this candidate is not eligible';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS validate_vote ON public.votes;
CREATE TRIGGER validate_vote
  BEFORE INSERT ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.validate_prom_vote();


-- ── 6. Posts ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.posts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  image_path text NOT NULL,
  caption    text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  kind       text NOT NULL DEFAULT 'post' CHECK (kind IN ('post', 'story')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.posts TO authenticated;
GRANT ALL                    ON public.posts TO service_role;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS posts_read   ON public.posts;
DROP POLICY IF EXISTS posts_create ON public.posts;
DROP POLICY IF EXISTS posts_delete ON public.posts;
CREATE POLICY posts_read ON public.posts FOR SELECT TO authenticated
  USING (user_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = posts.user_id
          AND p.visibility = 'school'
          AND p.school_id = public.my_school()
      ));
CREATE POLICY posts_create ON public.posts FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND image_path LIKE auth.uid()::text || '/%');
CREATE POLICY posts_delete ON public.posts FOR DELETE TO authenticated
  USING (user_id = auth.uid());


-- ── 7. Date requests ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.date_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id    uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  status       text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> recipient_id),
  UNIQUE (sender_id, recipient_id)
);
GRANT SELECT, INSERT            ON public.date_requests TO authenticated;
GRANT UPDATE (status)           ON public.date_requests TO authenticated;
GRANT ALL                       ON public.date_requests TO service_role;
ALTER TABLE public.date_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS request_read  ON public.date_requests;
DROP POLICY IF EXISTS request_send  ON public.date_requests;
DROP POLICY IF EXISTS request_reply ON public.date_requests;
CREATE POLICY request_read ON public.date_requests FOR SELECT TO authenticated
  USING (auth.uid() IN (sender_id, recipient_id));
CREATE POLICY request_send ON public.date_requests FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = recipient_id
        AND p.visibility = 'school'
        AND p.school_id = public.my_school()
    )
  );
CREATE POLICY request_reply ON public.date_requests FOR UPDATE TO authenticated
  USING  (recipient_id = auth.uid() AND status = 'pending')
  WITH CHECK (recipient_id = auth.uid() AND status IN ('accepted', 'declined'));


-- ── 8. Messages ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.date_requests (id) ON DELETE CASCADE,
  sender_id  uuid NOT NULL REFERENCES public.profiles (id)      ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL            ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS message_read ON public.messages;
DROP POLICY IF EXISTS message_send ON public.messages;
CREATE POLICY message_read ON public.messages FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.date_requests r
    WHERE r.id = request_id
      AND r.status = 'accepted'
      AND auth.uid() IN (r.sender_id, r.recipient_id)
  ));
CREATE POLICY message_send ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.date_requests r
      WHERE r.id = request_id
        AND r.status = 'accepted'
        AND auth.uid() IN (r.sender_id, r.recipient_id)
    )
  );

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;


-- ── 9. Storage policies ──────────────────────────────────────
DROP POLICY IF EXISTS prom_photo_upload ON storage.objects;
DROP POLICY IF EXISTS prom_photo_read   ON storage.objects;
DROP POLICY IF EXISTS prom_photo_delete ON storage.objects;

CREATE POLICY prom_photo_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'prom-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY prom_photo_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'prom-photos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id::text = (storage.foldername(name))[1]
          AND p.visibility = 'school'
          AND p.school_id = public.my_school()
      )
    )
  );

CREATE POLICY prom_photo_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'prom-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );


-- ── 10. Post likes ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.post_likes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    uuid NOT NULL REFERENCES public.posts (id)    ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.post_likes TO authenticated;
GRANT ALL                    ON public.post_likes TO service_role;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS likes_read   ON public.post_likes;
DROP POLICY IF EXISTS likes_insert ON public.post_likes;
DROP POLICY IF EXISTS likes_delete ON public.post_likes;
CREATE POLICY likes_read   ON public.post_likes FOR SELECT TO authenticated USING (true);
CREATE POLICY likes_insert ON public.post_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY likes_delete ON public.post_likes FOR DELETE TO authenticated USING (user_id = auth.uid());


-- ── 11. Post comments ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.post_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    uuid NOT NULL REFERENCES public.posts (id)    ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.post_comments TO authenticated;
GRANT ALL                    ON public.post_comments TO service_role;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS comments_read   ON public.post_comments;
DROP POLICY IF EXISTS comments_insert ON public.post_comments;
DROP POLICY IF EXISTS comments_delete ON public.post_comments;
CREATE POLICY comments_read   ON public.post_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY comments_insert ON public.post_comments FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY comments_delete ON public.post_comments FOR DELETE TO authenticated USING (user_id = auth.uid());
