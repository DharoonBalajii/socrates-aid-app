-- The browser no longer decides who is a teacher.
--
-- Before this, handle_new_user() copied the role out of the sign-up data, which
-- the person signing up writes themself, so anyone could become a teacher and
-- read every student's questions.

-- Every new account starts as a student. The chosen subjects are saved here too:
-- when emails have to be confirmed there is no session yet at sign-up, so the
-- browser could not save them.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  chosen jsonb := NEW.raw_user_meta_data->'subjects';
BEGIN
  INSERT INTO public.profiles (id, email, role, full_name, class_number)
  VALUES (
    NEW.id,
    NEW.email,
    'student',
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'class_number', '')
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'student');

  IF jsonb_typeof(chosen) = 'array' THEN
    INSERT INTO public.subjects (user_id, name)
    SELECT DISTINCT NEW.id, s.name
    FROM jsonb_array_elements_text(chosen) AS s(name)
    WHERE length(trim(s.name)) BETWEEN 1 AND 100
    LIMIT 5;
  END IF;

  RETURN NEW;
END;
$function$;

-- Only the server (the teacher-signup function, or you in the SQL editor) can
-- make someone a teacher.
CREATE OR REPLACE FUNCTION public.make_teacher(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.profiles SET role = 'teacher' WHERE id = _user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No profile for user %', _user_id;
  END IF;

  DELETE FROM public.user_roles WHERE user_id = _user_id AND role <> 'teacher';
  INSERT INTO public.user_roles (user_id, role)
  VALUES (_user_id, 'teacher')
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.make_teacher(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.make_teacher(uuid) TO service_role;

-- People could also rewrite the role on their own profile. They can still change
-- their name and class.
REVOKE INSERT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, class_number) ON public.profiles TO authenticated;
