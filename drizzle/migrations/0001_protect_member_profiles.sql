REVOKE SELECT ON public.profiles FROM anon;
DROP POLICY IF EXISTS "Profiles are readable" ON public.profiles;
CREATE POLICY "Members can read their own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());