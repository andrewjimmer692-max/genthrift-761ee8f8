DROP POLICY IF EXISTS "Sellers can update their listings" ON public.products;
CREATE POLICY "Sellers can update their listings" ON public.products
FOR UPDATE TO authenticated
USING (
  seller_user_id = (SELECT auth.uid())
  AND status IN ('draft', 'published')
)
WITH CHECK (
  seller_user_id = (SELECT auth.uid())
  AND status IN ('draft', 'published')
);