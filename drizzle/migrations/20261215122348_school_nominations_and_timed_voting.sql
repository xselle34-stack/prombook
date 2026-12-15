ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

ALTER TABLE public.candidates
  ADD COLUMN IF NOT EXISTS avatar_url text;

ALTER TABLE public.prom_events
  ADD COLUMN IF NOT EXISTS voting_starts_at timestamptz;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, bio, interests, grade, avatar_url, visibility, date_status)
  ON public.profiles TO authenticated;

DROP POLICY IF EXISTS event_read ON public.prom_events;
CREATE POLICY event_read ON public.prom_events FOR SELECT TO authenticated
  USING (school_id = public.my_school());

DROP POLICY IF EXISTS event_admin_update ON public.prom_events;
CREATE POLICY event_admin_update ON public.prom_events FOR UPDATE TO authenticated
  USING (
    school_id = public.my_school()
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND is_admin = true
    )
  )
  WITH CHECK (
    school_id = public.my_school()
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND is_admin = true
    )
  );
GRANT UPDATE (voting_starts_at, voting_closes_at) ON public.prom_events TO authenticated;

CREATE OR REPLACE FUNCTION public.is_school_admin(p_user_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id::text = p_user_id
      AND school_id = public.my_school()
      AND is_admin = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_school_admin(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_school_admin(text) TO authenticated;

DROP POLICY IF EXISTS candidate_read ON public.candidates;
CREATE POLICY candidate_read ON public.candidates FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.prom_events e
      WHERE e.id = candidates.event_id
        AND e.school_id = public.my_school()
    )
  );

GRANT INSERT, DELETE ON public.candidates TO authenticated;

DROP POLICY IF EXISTS candidates_admin_insert ON public.candidates;
CREATE POLICY candidates_admin_insert ON public.candidates FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.prom_events e ON e.id = candidates.event_id
      WHERE p.id = auth.uid()
        AND p.is_admin = true
        AND p.school_id = e.school_id
        AND e.school_id = public.my_school()
        AND e.voting_starts_at IS NULL
    )
  );

DROP POLICY IF EXISTS candidates_admin_delete ON public.candidates;
CREATE POLICY candidates_admin_delete ON public.candidates FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.prom_events e ON e.id = candidates.event_id
      WHERE p.id = auth.uid()
        AND p.is_admin = true
        AND p.school_id = e.school_id
        AND e.school_id = public.my_school()
        AND e.voting_starts_at IS NULL
    )
  );

CREATE TABLE IF NOT EXISTS public.prom_nominations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id),
  event_id uuid NOT NULL REFERENCES public.prom_events(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  nominee_name text NOT NULL CHECK (char_length(btrim(nominee_name)) BETWEEN 1 AND 80),
  category text NOT NULL CHECK (category IN ('queen', 'king')),
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prom_nominations_school_event_status_idx
  ON public.prom_nominations (school_id, event_id, status, created_at DESC);

GRANT SELECT, INSERT ON public.prom_nominations TO authenticated;
GRANT ALL ON public.prom_nominations TO service_role;
ALTER TABLE public.prom_nominations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nominations_read ON public.prom_nominations;
CREATE POLICY nominations_read ON public.prom_nominations FOR SELECT TO authenticated
  USING (
    submitted_by = auth.uid()
    OR (
      school_id = public.my_school()
      AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND is_admin = true AND school_id = prom_nominations.school_id
      )
    )
  );

DROP POLICY IF EXISTS nominations_submit ON public.prom_nominations;
CREATE POLICY nominations_submit ON public.prom_nominations FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by = auth.uid()
    AND school_id = public.my_school()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.prom_events e
      WHERE e.id = prom_nominations.event_id
        AND e.school_id = public.my_school()
        AND e.voting_starts_at IS NULL
    )
  );

DROP POLICY IF EXISTS votes_admin_read ON public.votes;

CREATE OR REPLACE FUNCTION public.validate_prom_vote()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.candidates c
    JOIN public.prom_events e ON e.id = c.event_id
    WHERE c.id = NEW.candidate_id
      AND c.category = NEW.category
      AND c.event_id = NEW.event_id
      AND e.school_id = public.my_school()
      AND e.voting_starts_at <= now()
      AND e.voting_closes_at > now()
  ) THEN
    RAISE EXCEPTION 'Voting is not open or this candidate is not eligible';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_prom_voting_schedule()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.voting_starts_at IS NOT NULL THEN
    RAISE EXCEPTION 'A voting schedule cannot be restarted or changed';
  END IF;
  IF NEW.voting_starts_at IS NULL
    OR NEW.voting_starts_at > now() + interval '1 minute'
    OR NEW.voting_starts_at < now() - interval '1 minute'
    OR NEW.voting_closes_at < NEW.voting_starts_at + interval '1 hour'
    OR NEW.voting_closes_at > NEW.voting_starts_at + interval '720 hours'
  THEN
    RAISE EXCEPTION 'Voting duration must be between 1 hour and 30 days';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_prom_voting_schedule ON public.prom_events;
CREATE TRIGGER validate_prom_voting_schedule
  BEFORE UPDATE OF voting_starts_at, voting_closes_at ON public.prom_events
  FOR EACH ROW
  WHEN (
    OLD.voting_starts_at IS NOT NULL
    OR OLD.voting_starts_at IS DISTINCT FROM NEW.voting_starts_at
  )
  EXECUTE FUNCTION public.validate_prom_voting_schedule();

CREATE OR REPLACE FUNCTION public.review_prom_nomination(
  p_nomination_id uuid,
  p_status text,
  p_avatar_path text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  nomination public.prom_nominations%ROWTYPE;
  new_candidate_id uuid;
BEGIN
  IF auth.uid() IS NULL OR p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid nomination review request';
  END IF;

  SELECT n.* INTO nomination
  FROM public.prom_nominations n
  JOIN public.profiles reviewer ON reviewer.id = auth.uid()
  WHERE n.id = p_nomination_id
    AND n.school_id = public.my_school()
    AND reviewer.school_id = n.school_id
    AND reviewer.is_admin = true
  FOR UPDATE OF n;

  IF NOT FOUND OR nomination.status <> 'pending' THEN
    RAISE EXCEPTION 'Nomination is unavailable or already reviewed';
  END IF;

  IF p_status = 'approved' THEN
    IF EXISTS (
      SELECT 1 FROM public.prom_events
      WHERE id = nomination.event_id AND voting_starts_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Nominations cannot be approved after voting starts';
    END IF;
    IF p_avatar_path IS NOT NULL
      AND p_avatar_path NOT LIKE auth.uid()::text || '/candidates/%'
    THEN
      RAISE EXCEPTION 'Candidate photo path is not owned by this admin';
    END IF;
    INSERT INTO public.candidates (event_id, display_name, category, portrait_index, avatar_url)
    VALUES (nomination.event_id, nomination.nominee_name, nomination.category, 0, p_avatar_path)
    RETURNING id INTO new_candidate_id;
  END IF;

  UPDATE public.prom_nominations
  SET status = p_status, reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = nomination.id;

  RETURN new_candidate_id;
END;
$$;

REVOKE ALL ON FUNCTION public.review_prom_nomination(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_prom_nomination(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_prom_vote_results(p_event_id uuid)
RETURNS TABLE (candidate_id uuid, category text, vote_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id, c.category, count(v.id)::bigint
  FROM public.candidates c
  JOIN public.prom_events e ON e.id = c.event_id
  LEFT JOIN public.votes v
    ON v.candidate_id = c.id
    AND v.event_id = e.id
    AND v.category = c.category
  WHERE auth.uid() IS NOT NULL
    AND e.id = p_event_id
    AND e.school_id = public.my_school()
    AND e.voting_starts_at IS NOT NULL
    AND e.voting_closes_at <= now()
  GROUP BY c.id, c.category;
$$;

REVOKE ALL ON FUNCTION public.get_prom_vote_results(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_prom_vote_results(uuid) TO authenticated;

UPDATE storage.buckets SET public = false WHERE id = 'prom-photos';

DROP POLICY IF EXISTS prom_photo_upload ON storage.objects;
CREATE POLICY prom_photo_upload ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'prom-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS prom_photo_read ON storage.objects;
CREATE POLICY prom_photo_read ON storage.objects FOR SELECT TO authenticated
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

DROP POLICY IF EXISTS prom_photo_delete ON storage.objects;
CREATE POLICY prom_photo_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'prom-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS posts_create ON public.posts;
CREATE POLICY posts_create ON public.posts FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND image_path LIKE auth.uid()::text || '/%'
  );

DROP POLICY IF EXISTS prom_candidate_photo_read ON storage.objects;
CREATE POLICY prom_candidate_photo_read ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'prom-photos'
    AND (storage.foldername(name))[2] = 'candidates'
    AND public.is_school_admin((storage.foldername(name))[1])
  );