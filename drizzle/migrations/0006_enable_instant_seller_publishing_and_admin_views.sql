DROP POLICY IF EXISTS "Members can read their own profile" ON public.profiles;
CREATE POLICY "Members and admins can read profiles" ON public.profiles
FOR SELECT TO authenticated
USING (
  id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);

DROP POLICY IF EXISTS "Sellers can create listings" ON public.products;
CREATE POLICY "Sellers can create listings" ON public.products
FOR INSERT TO authenticated
WITH CHECK (
  seller_user_id = (SELECT auth.uid())
  AND status IN ('draft', 'published')
);

DROP POLICY IF EXISTS "Sellers can update their listings" ON public.products;
CREATE POLICY "Sellers can update their listings" ON public.products
FOR UPDATE TO authenticated
USING (seller_user_id = (SELECT auth.uid()))
WITH CHECK (seller_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Verified storefronts are public" ON public.seller_profiles;
DROP POLICY IF EXISTS "Sellers can read their own storefront" ON public.seller_profiles;
CREATE POLICY "Public can read active seller storefronts" ON public.seller_profiles
FOR SELECT TO anon
USING (verification_status IN ('pending', 'verified'));
CREATE POLICY "Members can read active, owned, or admin storefronts" ON public.seller_profiles
FOR SELECT TO authenticated
USING (
  verification_status IN ('pending', 'verified')
  OR user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);