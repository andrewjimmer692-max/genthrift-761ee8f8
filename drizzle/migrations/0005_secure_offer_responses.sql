REVOKE UPDATE ON TABLE public.offers FROM authenticated;
GRANT UPDATE (status, counter_inr, updated_at) ON TABLE public.offers TO authenticated;
DROP POLICY IF EXISTS "Sellers can respond to offers" ON public.offers;
CREATE POLICY "Sellers can respond to offers" ON public.offers FOR UPDATE TO authenticated USING (seller_user_id = auth.uid() AND status = 'pending') WITH CHECK (seller_user_id = auth.uid() AND status IN ('accepted', 'declined', 'countered'));
CREATE POLICY "Buyers can respond to seller counters" ON public.offers FOR UPDATE TO authenticated USING (buyer_user_id = auth.uid() AND status = 'countered') WITH CHECK (buyer_user_id = auth.uid() AND status IN ('accepted', 'declined'));