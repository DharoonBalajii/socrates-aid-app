-- Teachers make classes and share an invite link. Students join with it.
-- A teacher then sees the questions of their own classes only, and a student sees the
-- materials of the classes they are in. Before this, every teacher saw every student's
-- questions and every student saw every material.

CREATE TABLE public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  teacher_name text NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  subject text NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.classes (teacher_id);

-- Kept apart from classes so that students in the class cannot read the code of a new link.
CREATE TABLE public.class_invites (
  class_id uuid PRIMARY KEY REFERENCES public.classes(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE
);

CREATE TABLE public.class_members (
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_name text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);
CREATE INDEX ON public.class_members (student_id);
CREATE INDEX ON public.student_query_log (student_id, created_at DESC);

-- These look past the access rules on purpose: the rules of the tables above need each other.
CREATE FUNCTION public.teaches(_class_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM classes WHERE id = _class_id AND teacher_id = auth.uid())
$$;
CREATE FUNCTION public.in_class(_class_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM class_members WHERE class_id = _class_id AND student_id = auth.uid())
$$;
-- Whether this was asked by one of the teacher's students after they joined.
CREATE FUNCTION public.asked_in_my_class(_student_id uuid, _asked_at timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM class_members m JOIN classes c ON c.id = m.class_id
    WHERE m.student_id = _student_id AND m.joined_at < _asked_at AND c.teacher_id = auth.uid()
  )
$$;
REVOKE ALL ON FUNCTION public.teaches(uuid), public.in_class(uuid), public.asked_in_my_class(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teaches(uuid), public.in_class(uuid), public.asked_in_my_class(uuid, timestamptz) TO authenticated;

-- Making a class, making a link and joining go through the server, so there are no rules for adding.
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Teachers and students see their classes" ON public.classes FOR SELECT USING (teacher_id = auth.uid() OR public.in_class(id));
CREATE POLICY "Teachers delete their classes" ON public.classes FOR DELETE USING (teacher_id = auth.uid());
CREATE POLICY "Teachers see their invites" ON public.class_invites FOR SELECT USING (public.teaches(class_id));
CREATE POLICY "Teachers see their students, students see themselves" ON public.class_members FOR SELECT USING (student_id = auth.uid() OR public.teaches(class_id));
CREATE POLICY "Teachers remove students, students leave" ON public.class_members FOR DELETE USING (student_id = auth.uid() OR public.teaches(class_id));

-- Materials belong to a class. Ones from before this have none, and only their teacher sees them.
ALTER TABLE public.teacher_resources ADD COLUMN class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE;
CREATE INDEX ON public.teacher_resources (class_id);
DROP POLICY "Students can view all resources" ON public.teacher_resources;
DROP POLICY "Teachers can manage own resources" ON public.teacher_resources;
CREATE POLICY "Students see their classes' materials" ON public.teacher_resources FOR SELECT USING (public.in_class(class_id));
CREATE POLICY "Teachers manage their classes' materials" ON public.teacher_resources FOR ALL
  USING (teacher_id = auth.uid())
  WITH CHECK (teacher_id = auth.uid() AND public.teaches(class_id));

-- Only the server adds questions to the log.
DROP POLICY "System can insert queries" ON public.student_query_log;
DROP POLICY "Teachers can view student queries" ON public.student_query_log;
CREATE POLICY "Teachers see questions from their classes" ON public.student_query_log FOR SELECT USING (public.asked_in_my_class(student_id, created_at));

-- This counted everyone's questions together. class_topics below takes its place.
DROP POLICY "Teachers can view struggles" ON public.student_struggles;

CREATE VIEW public.class_questions WITH (security_invoker = true) AS
SELECT q.id, m.class_id, m.student_name, q.topic, q.question, q.created_at
FROM public.class_members m
JOIN public.student_query_log q ON q.student_id = m.student_id AND q.created_at > m.joined_at
WHERE public.teaches(m.class_id);

CREATE VIEW public.class_topics WITH (security_invoker = true) AS
SELECT class_id, topic AS id, topic, left((array_agg(question ORDER BY created_at DESC))[1], 100) AS question_summary,
  count(*)::int AS student_count, max(created_at) AS last_asked
FROM public.class_questions
GROUP BY class_id, topic;
