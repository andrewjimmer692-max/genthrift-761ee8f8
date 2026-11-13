CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text NOT NULL DEFAULT 'New member',
  avatar_url text,
  city text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles are readable" ON public.profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Members can update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'moderator', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO authenticated;

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Categories are public" ON public.categories FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text NOT NULL,
  pickup_address text NOT NULL,
  instagram_url text NOT NULL,
  facebook_url text NOT NULL,
  verification_code text NOT NULL UNIQUE,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.seller_applications TO authenticated;
GRANT ALL ON public.seller_applications TO service_role;
ALTER TABLE public.seller_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicants can read their own application" ON public.seller_applications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Applicants can submit their own application" ON public.seller_applications FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND verification_status = 'pending');
CREATE POLICY "Applicants can edit pending application details" ON public.seller_applications FOR UPDATE TO authenticated USING (user_id = auth.uid() AND verification_status = 'pending') WITH CHECK (user_id = auth.uid() AND verification_status = 'pending');
CREATE POLICY "Admins can review seller applications" ON public.seller_applications FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update seller verification" ON public.seller_applications FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.seller_profiles (
  user_id uuid PRIMARY KEY,
  store_name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  avatar_url text,
  instagram_url text,
  facebook_url text,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  trust_score integer NOT NULL DEFAULT 0 CHECK (trust_score BETWEEN 0 AND 100),
  response_rate integer NOT NULL DEFAULT 0 CHECK (response_rate BETWEEN 0 AND 100),
  completed_orders integer NOT NULL DEFAULT 0 CHECK (completed_orders >= 0),
  average_rating numeric(3,2) NOT NULL DEFAULT 0 CHECK (average_rating BETWEEN 0 AND 5),
  joined_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.seller_profiles TO anon, authenticated;
GRANT INSERT (user_id, store_name, bio, avatar_url, instagram_url, facebook_url), UPDATE (store_name, bio, avatar_url, instagram_url, facebook_url, updated_at) ON public.seller_profiles TO authenticated;
GRANT ALL ON public.seller_profiles TO service_role;
ALTER TABLE public.seller_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Verified storefronts are public" ON public.seller_profiles FOR SELECT TO anon, authenticated USING (verification_status = 'verified');
CREATE POLICY "Sellers can read their own storefront" ON public.seller_profiles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Sellers can create their storefront" ON public.seller_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND verification_status = 'pending');
CREATE POLICY "Sellers can edit their public storefront details" ON public.seller_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins can manage storefront verification" ON public.seller_profiles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_user_id uuid NOT NULL,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  brand text NOT NULL DEFAULT 'Vintage',
  size text NOT NULL DEFAULT 'One size',
  condition text NOT NULL DEFAULT 'Good' CHECK (condition IN ('New with tags', 'Like new', 'Good', 'Fair')),
  color text NOT NULL DEFAULT 'Multi',
  price_inr integer NOT NULL CHECK (price_inr > 0),
  image_url text,
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'published', 'reserved', 'sold', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT (seller_user_id, category_id, title, description, brand, size, condition, color, price_inr, image_url, tags, status), UPDATE (category_id, title, description, brand, size, condition, color, price_inr, image_url, tags, status, updated_at), DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Published products are public" ON public.products FOR SELECT TO anon, authenticated USING (status = 'published');
CREATE POLICY "Sellers can read their listings" ON public.products FOR SELECT TO authenticated USING (seller_user_id = auth.uid());
CREATE POLICY "Admins can read all listings" ON public.products FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can create listings" ON public.products FOR INSERT TO authenticated WITH CHECK (
  seller_user_id = auth.uid() AND (
    status = 'draft' OR EXISTS (SELECT 1 FROM public.seller_profiles s WHERE s.user_id = auth.uid() AND s.verification_status = 'verified')
  )
);
CREATE POLICY "Sellers can update their listings" ON public.products FOR UPDATE TO authenticated USING (seller_user_id = auth.uid()) WITH CHECK (
  seller_user_id = auth.uid() AND (status <> 'published' OR EXISTS (SELECT 1 FROM public.seller_profiles s WHERE s.user_id = auth.uid() AND s.verification_status = 'verified'))
);
CREATE POLICY "Sellers can delete their listings" ON public.products FOR DELETE TO authenticated USING (seller_user_id = auth.uid() AND status IN ('draft', 'rejected'));
CREATE POLICY "Admins can moderate listings" ON public.products FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE INDEX products_public_created_idx ON public.products (created_at DESC) WHERE status = 'published';
CREATE INDEX products_category_price_idx ON public.products (category_id, price_inr) WHERE status = 'published';
CREATE INDEX products_seller_idx ON public.products (seller_user_id, created_at DESC);

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_user_id uuid NOT NULL,
  seller_user_id uuid NOT NULL,
  order_status text NOT NULL DEFAULT 'placed' CHECK (order_status IN ('placed', 'shipped', 'delivered', 'completed', 'cancelled')),
  payment_method text NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'online_pending')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  shipping_address jsonb NOT NULL,
  tracking_number text,
  total_inr integer NOT NULL CHECK (total_inr > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_user_id <> seller_user_id)
);
GRANT SELECT ON public.orders TO authenticated;
GRANT UPDATE (order_status, tracking_number, updated_at) ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Order participants can see their orders" ON public.orders FOR SELECT TO authenticated USING (buyer_user_id = auth.uid() OR seller_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers can update order fulfilment" ON public.orders FOR UPDATE TO authenticated USING (seller_user_id = auth.uid()) WITH CHECK (seller_user_id = auth.uid() AND order_status IN ('shipped', 'delivered'));
CREATE POLICY "Buyers can confirm delivered orders" ON public.orders FOR UPDATE TO authenticated USING (buyer_user_id = auth.uid() AND order_status = 'delivered') WITH CHECK (buyer_user_id = auth.uid() AND order_status = 'completed');
CREATE POLICY "Admins can manage orders" ON public.orders FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE INDEX orders_buyer_created_idx ON public.orders (buyer_user_id, created_at DESC);
CREATE INDEX orders_seller_created_idx ON public.orders (seller_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.create_cod_order(p_product_id uuid, p_shipping_address jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_order_id uuid;
  v_product public.products%ROWTYPE;
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Sign in is required'; END IF;
  IF jsonb_typeof(p_shipping_address) <> 'object' OR length(coalesce(p_shipping_address->>'full_name','')) < 2 OR length(coalesce(p_shipping_address->>'phone','')) < 7 OR length(coalesce(p_shipping_address->>'address','')) < 8 THEN
    RAISE EXCEPTION 'A full name, phone number, and complete delivery address are required';
  END IF;
  SELECT * INTO v_product FROM public.products WHERE id = p_product_id AND status = 'published' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This item is no longer available'; END IF;
  IF v_product.seller_user_id = v_buyer THEN RAISE EXCEPTION 'You cannot buy your own listing'; END IF;
  INSERT INTO public.orders (buyer_user_id, seller_user_id, payment_method, shipping_address, total_inr)
  VALUES (v_buyer, v_product.seller_user_id, 'cod', p_shipping_address, v_product.price_inr)
  RETURNING id INTO v_order_id;
  INSERT INTO public.order_items (order_id, product_id, title_snapshot, price_inr, image_url)
  VALUES (v_order_id, v_product.id, v_product.title, v_product.price_inr, v_product.image_url);
  UPDATE public.products SET status = 'reserved', updated_at = now() WHERE id = v_product.id;
  RETURN v_order_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.create_cod_order(uuid, jsonb) TO authenticated;

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  title_snapshot text NOT NULL,
  price_inr integer NOT NULL CHECK (price_inr > 0),
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Order participants can read purchased items" ON public.order_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.buyer_user_id = auth.uid() OR o.seller_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));

CREATE TABLE public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  buyer_user_id uuid NOT NULL,
  seller_user_id uuid NOT NULL,
  offer_inr integer NOT NULL CHECK (offer_inr > 0),
  counter_inr integer CHECK (counter_inr > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'countered', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_user_id <> seller_user_id)
);
GRANT SELECT, INSERT, UPDATE ON public.offers TO authenticated;
GRANT ALL ON public.offers TO service_role;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Offer participants can read offers" ON public.offers FOR SELECT TO authenticated USING (buyer_user_id = auth.uid() OR seller_user_id = auth.uid());
CREATE POLICY "Buyers can make offers on public products" ON public.offers FOR INSERT TO authenticated WITH CHECK (
  buyer_user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.status = 'published' AND p.seller_user_id = seller_user_id AND p.seller_user_id <> auth.uid())
);
CREATE POLICY "Sellers can respond to offers" ON public.offers FOR UPDATE TO authenticated USING (seller_user_id = auth.uid() AND status = 'pending') WITH CHECK (seller_user_id = auth.uid() AND status IN ('accepted', 'declined', 'countered'));
CREATE INDEX offers_buyer_created_idx ON public.offers (buyer_user_id, created_at DESC);
CREATE INDEX offers_seller_created_idx ON public.offers (seller_user_id, created_at DESC);

CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  buyer_user_id uuid NOT NULL,
  seller_user_id uuid NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL DEFAULT '',
  photo_urls text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reviews TO anon, authenticated;
GRANT INSERT (order_id, product_id, buyer_user_id, seller_user_id, rating, body, photo_urls) ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Published reviews are public" ON public.reviews FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Buyers can review completed purchases" ON public.reviews FOR INSERT TO authenticated WITH CHECK (
  buyer_user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.buyer_user_id = auth.uid() AND o.seller_user_id = seller_user_id AND o.order_status = 'completed')
);
CREATE INDEX reviews_seller_created_idx ON public.reviews (seller_user_id, created_at DESC);

CREATE TABLE public.wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
GRANT SELECT, INSERT, DELETE ON public.wishlists TO authenticated;
GRANT ALL ON public.wishlists TO service_role;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage their own wishlist" ON public.wishlists FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seller_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (follower_user_id, seller_user_id),
  CHECK (follower_user_id <> seller_user_id)
);
GRANT SELECT, INSERT, DELETE ON public.follows TO authenticated;
GRANT ALL ON public.follows TO service_role;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage their own follows" ON public.follows FOR ALL TO authenticated USING (follower_user_id = auth.uid()) WITH CHECK (follower_user_id = auth.uid());

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL,
  recipient_user_id uuid NOT NULL,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK (sender_user_id <> recipient_user_id)
);
GRANT SELECT, INSERT, UPDATE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Message participants can read messages" ON public.messages FOR SELECT TO authenticated USING (sender_user_id = auth.uid() OR recipient_user_id = auth.uid());
CREATE POLICY "Buyers can message the seller" ON public.messages FOR INSERT TO authenticated WITH CHECK (
  sender_user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.seller_user_id = recipient_user_id AND p.seller_user_id <> auth.uid())
);
CREATE POLICY "Recipients can mark messages read" ON public.messages FOR UPDATE TO authenticated USING (recipient_user_id = auth.uid()) WITH CHECK (recipient_user_id = auth.uid());
CREATE INDEX messages_conversation_idx ON public.messages (product_id, created_at);

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  seller_user_id uuid,
  reason text NOT NULL CHECK (length(reason) BETWEEN 4 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reporters can read their reports" ON public.reports FOR SELECT TO authenticated USING (reporter_user_id = auth.uid());
CREATE POLICY "Members can submit reports" ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_user_id = auth.uid());
CREATE POLICY "Admins can moderate reports" ON public.reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update report status" ON public.reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE (read_at) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read their notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Members can mark their notifications read" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.create_profile_for_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), NULLIF(NEW.raw_user_meta_data->>'name', ''), split_part(COALESCE(NEW.email, 'new member'), '@', 1), 'New member'),
    NULLIF(NEW.raw_user_meta_data->>'avatar_url', '')
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_profile_for_new_user();

CREATE OR REPLACE FUNCTION public.publish_verified_seller_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.verification_status = 'verified' AND (TG_OP = 'INSERT' OR OLD.verification_status IS DISTINCT FROM 'verified') THEN
    INSERT INTO public.seller_profiles (user_id, store_name, verification_status, instagram_url, facebook_url)
    VALUES (NEW.user_id, NEW.full_name, 'verified', NEW.instagram_url, NEW.facebook_url)
    ON CONFLICT (user_id) DO UPDATE SET
      verification_status = 'verified',
      instagram_url = EXCLUDED.instagram_url,
      facebook_url = EXCLUDED.facebook_url,
      updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_seller_application_verified AFTER INSERT OR UPDATE OF verification_status ON public.seller_applications FOR EACH ROW EXECUTE FUNCTION public.publish_verified_seller_profile();
