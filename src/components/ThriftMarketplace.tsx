import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  Heart,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { isValidOffer, validSellerSocialProfiles } from "@/lib/marketplace-rules";
import toteImage from "@/assets/item-denim-tote.jpg";
import rugbyImage from "@/assets/item-rugby-shirt.jpg";
import jacketImage from "@/assets/item-vintage-jacket.jpg";
import sneakerImage from "@/assets/item-white-sneakers.jpg";
import editorialImage from "@/assets/thrift-editorial.jpg";

type Product = Database["public"]["Tables"]["products"]["Row"];
type Category = Database["public"]["Tables"]["categories"]["Row"];
type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
type Offer = Database["public"]["Tables"]["offers"]["Row"];
type Review = Database["public"]["Tables"]["reviews"]["Row"];
type User = { id: string; email?: string; user_metadata?: Record<string, unknown> };
type Seller = {
  user_id: string;
  store_name: string;
  verification_status: string;
  trust_score: number;
  response_rate: number;
  completed_orders: number;
  average_rating: number;
  instagram_url: string | null;
  facebook_url: string | null;
};

const previewItems = [
  { title: "The denim tote", label: "Good things, again", image: toteImage },
  { title: "Sunday rugby", label: "A softer kind of rare", image: rugbyImage },
  { title: "The old-school layer", label: "Found, not fast", image: jacketImage },
  { title: "Clean pair, new story", label: "Keep it in rotation", image: sneakerImage },
];
const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;

export function ThriftMarketplace() {
  const [user, setUser] = useState<User | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sellers, setSellers] = useState<Record<string, Seller>>({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [followedSellers, setFollowedSellers] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("newest");
  const [maxPrice, setMaxPrice] = useState("");
  const [sizeFilter, setSizeFilter] = useState("");
  const [conditionFilter, setConditionFilter] = useState("all");
  const [panel, setPanel] = useState<"auth" | "sell" | "account" | "cart" | "admin" | null>(null);
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [selected, setSelected] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<Product[]>([]);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    let alive = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (alive) setUser(data.user as User | null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user as User | null);
      if (!session) {
        setWishlist([]);
        setFollowedSellers([]);
      } else {
        void loadWishlist(session.user.id);
        void loadFollowedSellers(session.user.id);
      }
    });
    void loadCatalog();
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function loadWishlist(userId: string) {
    const { data } = await supabase.from("wishlists").select("product_id").eq("user_id", userId);
    setWishlist((data ?? []).map((item) => item.product_id));
  }

  async function loadFollowedSellers(userId: string) {
    const { data } = await supabase
      .from("follows")
      .select("seller_user_id")
      .eq("follower_user_id", userId);
    setFollowedSellers((data ?? []).map((row) => row.seller_user_id));
  }

  async function toggleFollow(sellerId: string) {
    if (!user) {
      setPanel("auth");
      setAuthMode("sign-in");
      return;
    }
    const isFollowing = followedSellers.includes(sellerId);
    const result = isFollowing
      ? await supabase
          .from("follows")
          .delete()
          .eq("follower_user_id", user.id)
          .eq("seller_user_id", sellerId)
      : await supabase.from("follows").insert({ follower_user_id: user.id, seller_user_id: sellerId });
    if (result.error) toast.error(result.error.message);
    else {
      setFollowedSellers((current) =>
        isFollowing ? current.filter((id) => id !== sellerId) : [...current, sellerId],
      );
      toast.success(isFollowing ? "Seller unfollowed." : "You’re following this seller.");
    }
  }

  async function loadCatalog() {
    const [productResult, categoryResult] = await Promise.all([
      supabase
        .from("products")
        .select("*")
        .eq("status", "published")
        .order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("name"),
    ]);
    if (productResult.error) toast.error("The shop could not load. Please refresh and try again.");
    setProducts(productResult.data ?? []);
    setCategories(categoryResult.data ?? []);
    const sellerIds = [...new Set((productResult.data ?? []).map((item) => item.seller_user_id))];
    if (sellerIds.length) {
      const { data } = await supabase
        .from("seller_profiles")
        .select(
          "user_id, store_name, verification_status, trust_score, response_rate, completed_orders, average_rating, instagram_url, facebook_url",
        )
        .in("user_id", sellerIds);
      setSellers(
        Object.fromEntries((data ?? []).map((seller) => [seller.user_id, seller as Seller])),
      );
    }
  }

  const visibleProducts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = products.filter((product) => {
      const matchesQuery =
        !needle ||
        [product.title, product.brand, product.description, product.color, ...product.tags]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      const matchesCategory = category === "all" || product.category_id === category;
      const matchesPrice = !maxPrice || product.price_inr <= Number(maxPrice);
      const matchesSize =
        !sizeFilter || product.size.toLowerCase().includes(sizeFilter.toLowerCase());
      const matchesCondition = conditionFilter === "all" || product.condition === conditionFilter;
      return matchesQuery && matchesCategory && matchesPrice && matchesSize && matchesCondition;
    });
    if (sort === "price-low") list.sort((a, b) => a.price_inr - b.price_inr);
    if (sort === "price-high") list.sort((a, b) => b.price_inr - a.price_inr);
    return list;
  }, [products, query, category, maxPrice, sizeFilter, conditionFilter, sort]);

  function requireUser(action: string) {
    if (user) return true;
    setAuthMode("sign-in");
    setPanel("auth");
    toast.message(`Sign in to ${action}.`);
    return false;
  }

  async function toggleWishlist(product: Product) {
    if (!user) {
      requireUser("save finds");
      return;
    }
    const saved = wishlist.includes(product.id);
    const result = saved
      ? await supabase
          .from("wishlists")
          .delete()
          .eq("user_id", user.id)
          .eq("product_id", product.id)
      : await supabase.from("wishlists").insert({ user_id: user.id, product_id: product.id });
    if (result.error) {
      toast.error(result.error.message);
      return;
    }
    setWishlist((current) =>
      saved ? current.filter((id) => id !== product.id) : [...current, product.id],
    );
  }

  async function signOut() {
    await supabase.auth.signOut();
    setPanel(null);
    toast.success("You’re signed out.");
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="bg-foreground px-4 py-2 text-center text-xs font-medium text-background">
        A better find is already out there. Go find it. <span className="ml-1 text-primary">→</span>
      </div>
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-5 px-4 py-4 sm:px-8">
          <Link to="/" className="font-display text-3xl font-bold leading-none">
            thrift<span className="text-primary">.</span>
          </Link>
          <nav
            className="hidden items-center gap-7 text-sm font-medium lg:flex"
            aria-label="Main navigation"
          >
            <a href="#shop" className="transition-opacity hover:opacity-60">
              Shop all
            </a>
            <a href="#categories" className="transition-opacity hover:opacity-60">
              Categories
            </a>
            <a href="#how-it-works" className="transition-opacity hover:opacity-60">
              How it works
            </a>
          </nav>
          <div className="hidden min-w-48 flex-1 items-center gap-2 rounded-sm border border-border px-3 lg:flex xl:max-w-sm">
            <Search className="size-4 text-muted-foreground" aria-hidden="true" />
            <Input
              aria-label="Search the shop"
              placeholder="Search the good stuff"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-10 border-0 px-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label="Open saved finds"
              title="Saved finds"
              onClick={() => (user ? setPanel("account") : requireUser("see your saved finds"))}
            >
              <Heart className="size-5" />
              {wishlist.length > 0 && (
                <span className="absolute right-1 top-1 size-2 rounded-full bg-primary" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label="Open bag"
              title="Your bag"
              onClick={() => setPanel("cart")}
            >
              <ShoppingBag className="size-5" />
              {cart.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
                  {cart.length}
                </span>
              )}
            </Button>
            <Button
              variant="outline"
              className="hidden sm:inline-flex"
              onClick={() => (user ? setPanel("sell") : (setAuthMode("sign-in"), setPanel("auth")))}
            >
              {user ? "Sell a find" : "Sign in"}
            </Button>
            {user && (
              <Button
                variant="outline"
                className="hidden sm:inline-flex"
                onClick={() => setPanel("account")}
              >
                Account
              </Button>
            )}
            {user && (
              <Button
                variant="ghost"
                size="icon"
                className="sm:hidden"
                aria-label="Open account"
                title="Account"
                onClick={() => setPanel("account")}
              >
                <span className="text-xs font-semibold">
                  {String(user.email ?? "T")
                    .slice(0, 1)
                    .toUpperCase()}
                </span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open menu"
              onClick={() => setMobileMenu((value) => !value)}
            >
              {mobileMenu ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
        {mobileMenu && (
          <div className="border-t border-border px-4 py-4 lg:hidden">
            <Input
              aria-label="Search the shop"
              placeholder="Search the good stuff"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
              <a href="#shop" onClick={() => setMobileMenu(false)}>
                Shop all
              </a>
              <a href="#categories" onClick={() => setMobileMenu(false)}>
                Categories
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenu(false)}>
                How it works
              </a>
              <Button
                size="sm"
                variant="outline"
                onClick={() => (user ? setPanel("sell") : setPanel("auth"))}
              >
                {user ? "Sell a find" : "Sign in"}
              </Button>
              {user && (
                <Button size="sm" variant="outline" onClick={() => setPanel("account")}>
                  Account
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        <section className="relative isolate overflow-hidden bg-muted">
          <img
            src={editorialImage}
            alt="A curated mix of pre-loved streetwear and vintage finds"
            className="absolute inset-0 -z-20 size-full object-cover object-center"
          />
          <div className="absolute inset-0 -z-10 bg-foreground/45" />
          <div className="mx-auto flex min-h-[480px] max-w-[1440px] items-end px-5 pb-12 pt-16 sm:min-h-[560px] sm:px-10 sm:pb-16 lg:min-h-[610px] lg:px-16">
            <div className="max-w-2xl text-background">
              <p className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em]">
                <Sparkles className="size-4 text-primary" /> Good clothes. Second chapters.
              </p>
              <h1 className="font-display text-6xl font-bold leading-[0.94] sm:text-7xl lg:text-8xl">
                Thrift.
                <br />
                Flex.
                <br />
                <span className="text-primary">Repeat.</span>
              </h1>
              <p className="mt-6 max-w-md text-base leading-7 text-background/85">
                The pieces you’ll wear on repeat are already out there. Meet your next favourite,
                from someone else’s wardrobe.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button
                  size="lg"
                  className="h-12 rounded-none px-6"
                  onClick={() =>
                    document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  Find your thing <ArrowRight />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-none border-background/70 bg-background/10 px-6 text-background hover:bg-background hover:text-foreground"
                  onClick={() => (user ? setPanel("sell") : setPanel("auth"))}
                >
                  Start selling
                </Button>
              </div>
            </div>
            <span className="absolute bottom-7 right-8 hidden text-right text-xs uppercase tracking-widest text-background/75 md:block">
              One-off finds
              <br />
              Less new, more you.
            </span>
          </div>
        </section>

        <section className="border-b border-border bg-primary">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-center gap-x-10 gap-y-2 px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider sm:gap-x-16 sm:text-sm">
            <span>Wear it longer</span>
            <span aria-hidden="true">✳</span>
            <span>Find the one-off</span>
            <span aria-hidden="true">✳</span>
            <span>Pass it on</span>
            <span aria-hidden="true">✳</span>
            <span>Make it yours</span>
          </div>
        </section>

        <section id="categories" className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Your next rabbit hole</p>
              <h2 className="section-title">Browse the good stuff</h2>
            </div>
            <span className="hidden text-sm text-muted-foreground sm:inline">
              Little categories. Big personality.
            </span>
          </div>
          <div
            className="flex gap-2 overflow-x-auto pb-2"
            role="group"
            aria-label="Filter by category"
          >
            <Button
              variant={category === "all" ? "default" : "outline"}
              size="sm"
              className="shrink-0 rounded-none"
              onClick={() => setCategory("all")}
            >
              All finds
            </Button>
            {categories.map((item) => (
              <Button
                key={item.id}
                variant={category === item.id ? "default" : "outline"}
                size="sm"
                className="shrink-0 rounded-none"
                onClick={() => setCategory(item.id)}
              >
                {item.name}
              </Button>
            ))}
          </div>
        </section>

        <section
          id="shop"
          className="mx-auto max-w-[1440px] scroll-mt-24 px-4 pb-16 sm:px-8 sm:pb-20"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
            <div>
              <p className="eyebrow">Curated by people, not algorithms</p>
              <h2 className="section-title">
                The latest finds{" "}
                <span className="ml-2 align-middle font-sans text-sm font-normal text-muted-foreground">
                  {products.length}
                </span>
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:hidden">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search the shop"
                  placeholder="Search the good stuff"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="pl-9"
                />
              </div>
              <Input
                aria-label="Maximum price in rupees"
                inputMode="numeric"
                type="number"
                min="0"
                placeholder="Max ₹"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
                className="w-24"
              />
              <Input
                aria-label="Filter by size"
                placeholder="Size"
                value={sizeFilter}
                onChange={(event) => setSizeFilter(event.target.value)}
                className="w-20"
              />
              <label className="sr-only" htmlFor="condition-products">
                Filter by condition
              </label>
              <select
                id="condition-products"
                value={conditionFilter}
                onChange={(event) => setConditionFilter(event.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">Any condition</option>
                <option>New with tags</option>
                <option>Like new</option>
                <option>Good</option>
                <option>Fair</option>
              </select>
              <label className="sr-only" htmlFor="sort-products">
                Sort finds
              </label>
              <select
                id="sort-products"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="newest">Newest</option>
                <option value="price-low">Price: low to high</option>
                <option value="price-high">Price: high to low</option>
              </select>
            </div>
          </div>
          {visibleProducts.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-y-10">
              {visibleProducts.map((product, index) => (
                <article key={product.id} className="group min-w-0">
                  <div className="relative aspect-[4/5] overflow-hidden bg-muted">
                    <button
                      className="size-full cursor-zoom-in"
                      aria-label={`View ${product.title}`}
                      onClick={() => setSelected(product)}
                    >
                      <img
                        src={product.image_url || previewItems[index % previewItems.length]?.image}
                        alt={product.title}
                        loading="lazy"
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </button>
                    <span className="absolute left-2 top-2 bg-background px-2 py-1 text-[10px] font-semibold uppercase tracking-wide">
                      {product.condition}
                    </span>
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={
                        wishlist.includes(product.id) ? "Remove from saved finds" : "Save this find"
                      }
                      className="absolute right-2 top-2 size-9 rounded-full"
                      onClick={() => void toggleWishlist(product)}
                    >
                      <Heart className={wishlist.includes(product.id) ? "fill-current" : ""} />
                    </Button>
                  </div>
                  <button
                    className="mt-3 block w-full text-left"
                    onClick={() => setSelected(product)}
                  >
                    <span className="block truncate text-sm font-medium">{product.title}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {product.brand} · Size {product.size}
                    </span>
                  </button>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <strong>{money(product.price_inr)}</strong>
                    {sellers[product.seller_user_id]?.verification_status === "verified" && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                        <BadgeCheck className="size-3 text-foreground" /> Verified
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid min-h-72 place-items-center border-y border-border px-6 py-14 text-center">
              <div className="max-w-md">
                <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-primary">
                  <ShoppingBag className="size-5" />
                </span>
                <h3 className="font-display text-2xl font-semibold">
                  {products.length
                    ? "No finds in this filter."
                    : "The first finds are on their way."}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {products.length
                    ? "Try another category or a different search."
                    : "Thrift is ready for its first sellers. Start with something you love and give it a next chapter."}
                </p>
                {!products.length && (
                  <Button
                    className="mt-5 rounded-none"
                    onClick={() => (user ? setPanel("sell") : setPanel("auth"))}
                  >
                    Become a seller <ArrowRight />
                  </Button>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="bg-foreground text-background">
          <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:px-16">
            <div>
              <p className="eyebrow text-primary">Good for your wardrobe. Better for the loop.</p>
              <h2 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">
                The best thing about a favourite? Finding it again.
              </h2>
              <p className="mt-5 max-w-xl text-sm leading-7 text-background/70">
                Thrift brings together the pieces people already love and the people who are ready
                to love them next. Less throwaway. More wear-your-own-way.
              </p>
              <Button
                className="mt-7 rounded-none"
                onClick={() => (user ? setPanel("sell") : setPanel("auth"))}
              >
                Pass a piece along <ArrowRight />
              </Button>
            </div>
            <div
              id="how-it-works"
              className="grid gap-5 border-l border-background/25 pl-6 sm:pl-8"
            >
              <Step
                number="01"
                title="Find your next"
                body="Browse one-offs from real wardrobes."
              />
              <Step
                number="02"
                title="Make it yours"
                body="Save a find or make an offer to its seller."
              />
              <Step
                number="03"
                title="Keep it moving"
                body="When you’re done, list a piece for its next chapter."
              />
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-[1440px] gap-7 px-4 py-12 sm:grid-cols-4 sm:px-8 sm:py-16">
          {previewItems.map((item) => (
            <div key={item.title} className="group">
              <div className="aspect-[4/5] overflow-hidden bg-muted">
                <img
                  loading="lazy"
                  src={item.image}
                  alt={item.title}
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <p className="eyebrow mt-4">{item.label}</p>
              <h3 className="mt-1 font-display text-xl font-semibold">{item.title}</h3>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-5 py-9 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div>
            <Link to="/" className="font-display text-3xl font-bold">
              thrift<span className="text-primary">.</span>
            </Link>
            <p className="mt-2 text-sm text-muted-foreground">
              Good clothes deserve another chapter.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
            <a href="#how-it-works">How it works</a>
            <a href="#shop">Shop</a>
            <button onClick={() => (user ? setPanel("account") : setPanel("auth"))}>
              Your account
            </button>
            <button onClick={() => setPanel("sell")}>Seller guide</button>
          </div>
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Thrift. Made for the second life.
          </p>
        </div>
      </footer>

      {selected && (
        <ProductDialog
          product={selected}
          seller={sellers[selected.seller_user_id]}
          user={user}
          following={followedSellers.includes(selected.seller_user_id)}
          onClose={() => setSelected(null)}
          onWishlist={() => void toggleWishlist(selected)}
          onFollow={() => void toggleFollow(selected.seller_user_id)}
          onRequireAuth={() => {
            setSelected(null);
            setPanel("auth");
            setAuthMode("sign-in");
          }}
          saved={wishlist.includes(selected.id)}
          onBuy={() => {
            setCart((items) =>
              items.some((item) => item.id === selected.id) ? items : [...items, selected],
            );
            setSelected(null);
            setPanel("cart");
          }}
          onOffer={async (amount) => {
            if (!requireUser("make an offer")) return;
            const { error } = await supabase
              .from("offers")
              .insert({
                product_id: selected.id,
                buyer_user_id: user?.id ?? "",
                seller_user_id: selected.seller_user_id,
                offer_inr: amount,
              });
            if (error) toast.error(error.message);
            else toast.success("Offer sent to the seller.");
          }}
        />
      )}
      {panel && (
        <AppPanel
          panel={panel}
          user={user}
          authMode={authMode}
          setAuthMode={setAuthMode}
          busy={busy}
          setBusy={setBusy}
          cart={cart}
          setCart={setCart}
          onClose={() => setPanel(null)}
          onNavigate={(nextPanel) => setPanel(nextPanel)}
          onSignOut={() => void signOut()}
          onSignedIn={(nextUser) => setUser(nextUser)}
          onRefresh={() => void loadCatalog()}
          onRequireAuth={() => {
            setPanel("auth");
            setAuthMode("sign-in");
          }}
        />
      )}
      <div className="sr-only" aria-live="polite">
        {visibleProducts.length} finds shown
      </div>
    </div>
  );
}

function Step({ number, title, body }: { number: string; title: string; body: string }) {
  return (
    <div className="grid grid-cols-[48px_1fr] gap-3">
      <span className="font-display text-lg text-primary">{number}</span>
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-background/65">{body}</p>
      </div>
    </div>
  );
}

function ProductDialog({
  product,
  seller,
  user,
  saved,
  following,
  onClose,
  onWishlist,
  onFollow,
  onBuy,
  onOffer,
  onRequireAuth,
}: {
  product: Product;
  seller: Seller | undefined;
  user: User | null;
  saved: boolean;
  following: boolean;
  onClose: () => void;
  onWishlist: () => void;
  onFollow: () => void;
  onBuy: () => void;
  onOffer: (amount: number) => Promise<void>;
  onRequireAuth: () => void;
}) {
  const [showOffer, setShowOffer] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [offer, setOffer] = useState("");
  const [message, setMessage] = useState("");
  const [report, setReport] = useState("");
  const [reviews, setReviews] = useState<Review[]>([]);
  useEffect(() => {
    let active = true;
    void supabase
      .from("reviews")
      .select("*")
      .eq("product_id", product.id)
      .eq("moderation_status", "approved")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (active) setReviews(data ?? []);
      });
    return () => {
      active = false;
    };
  }, [product.id]);
  return (
    <Modal title={product.title} onClose={onClose}>
      <div className="grid gap-5 sm:grid-cols-2">
        <img
          src={product.image_url || previewItems[0]?.image}
          alt={product.title}
          className="aspect-[4/5] w-full bg-muted object-cover"
        />
        <div className="flex flex-col">
          <p className="eyebrow">
            {product.brand} · {product.condition}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold">{product.title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Size {product.size} · {product.color}
          </p>
          <strong className="mt-4 text-xl">{money(product.price_inr)}</strong>
          <p className="mt-5 whitespace-pre-line text-sm leading-6">
            {product.description || "A one-off find, ready for its next chapter."}
          </p>
          <div className="mt-5 border-y border-border py-4">
            <div className="flex items-center gap-2 font-medium">
              {seller?.store_name ?? "Thrift seller"}
              {seller?.verification_status === "verified" && <BadgeCheck className="size-4" />}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {seller?.verification_status === "verified"
                ? `Verified seller · ${seller.trust_score}/100 trust score`
                : "Seller details shared after sign-in"}
            </p>
            {seller?.verification_status === "verified" && (
              <>
                <p className="mt-2 text-xs text-muted-foreground">
                  {seller.average_rating.toFixed(1)} / 5 · {seller.completed_orders} completed sales · {seller.response_rate}% response rate
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  <Button size="sm" variant="outline" onClick={onFollow}>
                    {following ? "Following" : "Follow shop"}
                  </Button>
                  {seller.instagram_url && (
                    <a href={seller.instagram_url} target="_blank" rel="noreferrer" className="underline underline-offset-4">Instagram</a>
                  )}
                  {seller.facebook_url && (
                    <a href={seller.facebook_url} target="_blank" rel="noreferrer" className="underline underline-offset-4">Facebook</a>
                  )}
                </div>
              </>
            )}
          </div>
          <section className="mt-5 border-b border-border pb-4">
            <h3 className="font-display text-xl font-semibold">Buyer reviews</h3>
            {reviews.length ? (
              <div className="mt-3 space-y-3">
                {reviews.map((review) => (
                  <article key={review.id} className="border-t border-border pt-3">
                    <p className="text-sm font-medium">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)} · Verified purchase</p>
                    {review.body && <p className="mt-1 text-sm text-muted-foreground">{review.body}</p>}
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No approved reviews yet.</p>
            )}
          </section>
          <div className="mt-auto space-y-2 pt-5">
            <Button className="w-full rounded-none" onClick={onBuy}>
              Add to bag <ShoppingBag />
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="rounded-none" onClick={onWishlist}>
                <Heart className={saved ? "fill-current" : ""} />
                {saved ? "Saved" : "Save"}
              </Button>
              <Button
                variant="outline"
                className="rounded-none"
                onClick={() => setShowOffer((value) => !value)}
              >
                Make an offer
              </Button>
            </div>
            {showOffer && (
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const value = Number(offer);
                  if (!isValidOffer(value, product.price_inr)) {
                    toast.error("Enter an offer below the listed price.");
                    return;
                  }
                  void onOffer(value);
                  setShowOffer(false);
                }}
              >
                <Input
                  aria-label="Offer amount in rupees"
                  type="number"
                  min="1"
                  max={product.price_inr - 1}
                  required
                  value={offer}
                  onChange={(event) => setOffer(event.target.value)}
                  placeholder="Offer in ₹"
                />
                <Button type="submit">Send</Button>
              </form>
            )}
            {user ? (
              <>
                <form
                  className="flex gap-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const { error } = await supabase
                      .from("messages")
                      .insert({
                        product_id: product.id,
                        sender_user_id: user.id,
                        recipient_user_id: product.seller_user_id,
                        body: message,
                      });
                    if (error) toast.error(error.message);
                    else {
                      toast.success("Message sent.");
                      setMessage("");
                    }
                  }}
                >
                  <Input
                    aria-label="Message the seller"
                    required
                    maxLength={4000}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Ask the seller something"
                  />
                  <Button type="submit" variant="outline">
                    Send
                  </Button>
                </form>
                <Button
                  size="sm"
                  variant="ghost"
                  className="self-start text-muted-foreground"
                  onClick={() => setShowReport((value) => !value)}
                >
                  Report this listing
                </Button>
                {showReport && (
                  <form
                    className="space-y-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const { error } = await supabase
                        .from("reports")
                        .insert({
                          reporter_user_id: user.id,
                          product_id: product.id,
                          seller_user_id: product.seller_user_id,
                          reason: report,
                        });
                      if (error) toast.error(error.message);
                      else {
                        toast.success("Report sent for review.");
                        setReport("");
                        setShowReport(false);
                      }
                    }}
                  >
                    <Textarea
                      aria-label="Reason for report"
                      minLength={4}
                      maxLength={1000}
                      required
                      value={report}
                      onChange={(event) => setReport(event.target.value)}
                      placeholder="Tell us what needs a closer look."
                    />
                    <Button type="submit" size="sm">
                      Send report
                    </Button>
                  </form>
                )}
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="self-start text-muted-foreground"
                onClick={onRequireAuth}
              >
                Sign in to message or report this listing
              </Button>
            )}
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4" /> Cash on delivery · No online payment or escrow is
              set up
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function AppPanel({
  panel,
  user,
  authMode,
  setAuthMode,
  busy,
  setBusy,
  cart,
  setCart,
  onClose,
  onNavigate,
  onSignOut,
  onSignedIn,
  onRefresh,
  onRequireAuth,
}: {
  panel: "auth" | "sell" | "account" | "cart" | "admin";
  user: User | null;
  authMode: "sign-in" | "sign-up";
  setAuthMode: (mode: "sign-in" | "sign-up") => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  cart: Product[];
  setCart: (items: Product[]) => void;
  onClose: () => void;
  onNavigate: (panel: "auth" | "sell" | "account" | "cart" | "admin") => void;
  onSignOut: () => void;
  onSignedIn: (user: User) => void;
  onRefresh: () => void;
  onRequireAuth: () => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Database["public"]["Tables"]["orders"]["Row"][]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [sellerApplication, setSellerApplication] = useState<
    Database["public"]["Tables"]["seller_applications"]["Row"] | null
  >(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notice, setNotice] = useState("");
  const [adminQueue, setAdminQueue] = useState<
    Database["public"]["Tables"]["seller_applications"]["Row"][]
  >([]);
  const [reportQueue, setReportQueue] = useState<Database["public"]["Tables"]["reports"]["Row"][]>(
    [],
  );
  const [listingQueue, setListingQueue] = useState<Product[]>([]);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      supabase
        .from("products")
        .select("*")
        .eq("seller_user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("offers").select("*").order("created_at", { ascending: false }),
      supabase.from("seller_applications").select("*").eq("user_id", user.id).maybeSingle(),
      supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }),
      supabase.from("order_items").select("*").order("created_at", { ascending: false }),
      supabase.from("reviews").select("*").order("created_at", { ascending: false }),
    ]).then(([productResult, orderResult, offerResult, applicationResult, adminResult, itemResult, reviewResult]) => {
      setProducts(productResult.data ?? []);
      setOrders(orderResult.data ?? []);
      setOffers(offerResult.data ?? []);
      setSellerApplication(applicationResult.data);
      setIsAdmin(adminResult.data === true);
      setOrderItems(itemResult.data ?? []);
      setReviews(reviewResult.data ?? []);
    });
  }, [user]);

  useEffect(() => {
    if (panel !== "admin" || !isAdmin) return;
    void Promise.all([
      supabase
        .from("seller_applications")
        .select("*")
        .neq("verification_status", "verified")
        .order("created_at"),
      supabase.from("reports").select("*").in("status", ["open", "reviewing"]).order("created_at"),
      supabase.from("reviews").select("*").neq("moderation_status", "approved").order("created_at"),
      supabase.from("products").select("*").eq("status", "pending").order("created_at"),
    ]).then(([applications, reports, reviewRows, listingRows]) => {
      setAdminQueue(applications.data ?? []);
      setReportQueue(reports.data ?? []);
      setReviews((current) => {
        const approved = current.filter((review) => review.moderation_status === "approved");
        return [...approved, ...(reviewRows.data ?? [])];
      });
      setListingQueue(listingRows.data ?? []);
    });
  }, [panel, isAdmin]);

  async function submitAuth(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    try {
      const email = String(form.get("email") ?? "");
      const password = String(form.get("password") ?? "");
      const result =
        authMode === "sign-up"
          ? await supabase.auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: window.location.origin,
                data: { full_name: String(form.get("name") ?? "") },
              },
            })
          : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (authMode === "sign-up" && !result.data.session) {
        setNotice("Check your email for a confirmation link. You can sign in after confirming.");
        return;
      }
      if (result.data.user) onSignedIn(result.data.user as User);
      toast.success(authMode === "sign-up" ? "Welcome to Thrift." : "Welcome back.");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn’t sign you in.");
    } finally {
      setBusy(false);
    }
  }

  async function submitSeller(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const form = new FormData(event.currentTarget);
    const instagram = String(form.get("instagram") ?? "").trim();
    const facebook = String(form.get("facebook") ?? "").trim();
    if (!validSellerSocialProfiles(instagram, facebook)) {
      toast.error("Add valid Instagram and Facebook profile links.");
      return;
    }
    const code = `THRIFT-${Math.floor(10000 + Math.random() * 90000)}`;
    setBusy(true);
    const { error } = await supabase
      .from("seller_applications")
      .insert({
        user_id: user.id,
        full_name: String(form.get("full_name") ?? ""),
        phone: String(form.get("phone") ?? ""),
        pickup_address: String(form.get("address") ?? ""),
        instagram_url: instagram,
        facebook_url: facebook,
        verification_code: code,
      });
    if (error) {
      setBusy(false);
      toast.error(
        error.code === "23505"
          ? "That social profile is already linked to a seller account."
          : error.message,
      );
      return;
    }
    const { error: storefrontError } = await supabase
      .from("seller_profiles")
      .upsert(
        {
          user_id: user.id,
          store_name: String(form.get("store") ?? ""),
          bio: String(form.get("bio") ?? ""),
          instagram_url: instagram,
          facebook_url: facebook,
        },
        { onConflict: "user_id" },
      );
    setBusy(false);
    if (storefrontError) {
      toast.error(storefrontError.message);
      return;
    }
    setSellerApplication({
      id: "",
      user_id: user.id,
      full_name: String(form.get("full_name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      pickup_address: String(form.get("address") ?? ""),
      instagram_url: instagram,
      facebook_url: facebook,
      verification_code: code,
      verification_status: "pending",
      admin_note: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    toast.success("Seller application received.");
  }

  async function addListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    const { error } = await supabase
      .from("products")
      .insert({
        seller_user_id: user.id,
        title: String(form.get("title") ?? ""),
        brand: String(form.get("brand") ?? "Vintage"),
        size: String(form.get("size") ?? "One size"),
        condition: String(form.get("condition") ?? "Good"),
        color: String(form.get("color") ?? "Multi"),
        price_inr: Number(form.get("price")),
        description: String(form.get("description") ?? ""),
        status: "draft",
      });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(
      sellerApplication?.verification_status === "verified"
        ? "Listing saved as a draft."
        : "Draft saved. Seller verification is needed before publishing.",
    );
    const refreshed = await supabase
      .from("products")
      .select("*")
      .eq("seller_user_id", user.id)
      .order("created_at", { ascending: false });
    setProducts(refreshed.data ?? []);
    formElement.reset();
    onRefresh();
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const address = {
      full_name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      address: String(form.get("address") ?? ""),
      city: String(form.get("city") ?? ""),
      postal_code: String(form.get("postal") ?? ""),
    };
    const results = await Promise.all(
      cart.map(async (product) =>
        supabase.rpc("create_cod_order", { p_product_id: product.id, p_shipping_address: address }),
      ),
    );
    setBusy(false);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      toast.error(failed.error.message);
      return;
    }
    setCart([]);
    toast.success(
      "Order placed. This order is pay-on-delivery; payment processing is not handled here.",
    );
    onClose();
  }

  const title =
    panel === "auth"
      ? authMode === "sign-up"
        ? "Join the loop."
        : "Good to see you."
      : panel === "sell"
        ? "Your second life starts here."
        : panel === "cart"
          ? "Your bag."
          : panel === "admin"
            ? "Marketplace review."
            : "Your Thrift.";
  return (
    <Modal
      title={title}
      onClose={onClose}
      wide={panel === "account" || panel === "sell" || panel === "admin"}
    >
      {panel === "auth" && (
        <div className="mx-auto max-w-md">
          <p className="mb-6 text-sm text-muted-foreground">
            {authMode === "sign-up"
              ? "Create your account. We’ll send a confirmation link to your email."
              : "Sign in to save finds, make offers, and sell."}
          </p>
          {notice && (
            <p role="status" className="mb-4 border border-border bg-muted p-3 text-sm">
              {notice}
            </p>
          )}
          <form className="space-y-4" onSubmit={(event) => void submitAuth(event)}>
            {authMode === "sign-up" && (
              <Field name="name" label="Your name" required autoComplete="name" />
            )}
            <Field name="email" label="Email" type="email" required autoComplete="email" />
            <Field
              name="password"
              label="Password"
              type="password"
              required
              minLength={8}
              autoComplete={authMode === "sign-up" ? "new-password" : "current-password"}
            />
            <Button className="w-full rounded-none" disabled={busy}>
              {busy ? "One sec…" : authMode === "sign-up" ? "Create account" : "Sign in"}
            </Button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            OR
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button
            variant="outline"
            className="w-full rounded-none"
            onClick={async () => {
              const result = await lovable.auth.signInWithOAuth("google", {
                redirect_uri: window.location.origin,
              });
              if (result.error) toast.error(result.error.message);
            }}
          >
            <GoogleMark />
            Continue with Google
          </Button>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {authMode === "sign-up" ? "Already part of the loop?" : "New to Thrift?"}{" "}
            <button
              className="font-medium text-foreground underline underline-offset-4"
              onClick={() => {
                setNotice("");
                setAuthMode(authMode === "sign-up" ? "sign-in" : "sign-up");
              }}
            >
              {authMode === "sign-up" ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>
      )}
      {panel === "cart" && (
        <div>
          {cart.length === 0 ? (
            <div className="py-8 text-center">
              <ShoppingBag className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                Your bag is waiting for a good find.
              </p>
              <Button className="mt-4" onClick={onClose}>
                Keep browsing
              </Button>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {cart.map((product) => (
                  <li key={product.id} className="flex items-center gap-4 py-4">
                    <img
                      src={product.image_url || previewItems[0]?.image}
                      alt=""
                      className="size-16 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{product.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {product.brand} · {money(product.price_inr)}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${product.title}`}
                      onClick={() => setCart(cart.filter((item) => item.id !== product.id))}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex justify-between border-t border-border py-4 font-semibold">
                <span>Total</span>
                <span>{money(cart.reduce((sum, product) => sum + product.price_inr, 0))}</span>
              </div>
              <div className="mb-4 border-l-2 border-primary bg-muted p-3 text-xs leading-5 text-muted-foreground">
                Cash on delivery only. This order form does not collect online payment, and Thrift
                does not hold or escrow funds.
              </div>
              <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(event) => void checkout(event)}
              >
                <Field name="name" label="Full name" required />
                <Field name="phone" label="Phone number" type="tel" required />
                <Field name="address" label="Delivery address" required />
                <Field name="city" label="City" required />
                <Field name="postal" label="PIN code" required />
                <Button className="rounded-none sm:col-span-2" disabled={busy || !user}>
                  {busy
                    ? "Placing order…"
                    : !user
                      ? "Sign in to check out"
                      : "Place cash-on-delivery order"}
                </Button>
                {!user && (
                  <Button
                    type="button"
                    variant="outline"
                    className="sm:col-span-2"
                    onClick={onRequireAuth}
                  >
                    Sign in to continue
                  </Button>
                )}
              </form>
            </>
          )}
        </div>
      )}
      {panel === "sell" && !user && (
        <p className="text-sm text-muted-foreground">
          Please sign in before applying to sell or creating a draft listing.
        </p>
      )}
      {panel === "sell" && user && (
        <div className="grid gap-8 lg:grid-cols-2">
          <section>
            <p className="mb-5 text-sm leading-6 text-muted-foreground">
              Real sellers keep the marketplace feeling real. Tell us who you are; seller approval
              is reviewed before listings can go live.
            </p>
            {sellerApplication ? (
              <div className="border border-border p-4">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="size-4" />
                  Application {sellerApplication.verification_status}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Instagram bio check code:{" "}
                  <strong className="text-foreground">{sellerApplication.verification_code}</strong>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Add this code to your Instagram bio for the review. Phone number is collected but
                  OTP verification is not available yet.
                </p>
              </div>
            ) : (
              <form className="space-y-3" onSubmit={(event) => void submitSeller(event)}>
                <Field name="full_name" label="Full name" required />
                <Field name="store" label="Shop name" required />
                <Field name="phone" label="Phone number" type="tel" required />
                <Field name="address" label="Pickup address" required />
                <Field
                  name="instagram"
                  label="Instagram profile link"
                  type="url"
                  placeholder="https://instagram.com/yourname"
                  required
                />
                <Field
                  name="facebook"
                  label="Facebook profile link"
                  type="url"
                  placeholder="https://facebook.com/yourname"
                  required
                />
                <label className="block">
                  <Label htmlFor="seller-bio">Shop intro</Label>
                  <Textarea
                    id="seller-bio"
                    name="bio"
                    maxLength={1000}
                    className="mt-1"
                    placeholder="A little about what you find."
                  />
                </label>
                <Button className="w-full rounded-none" disabled={busy}>
                  {busy ? "Sending…" : "Submit for verification"}
                </Button>
              </form>
            )}
          </section>
          <section className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <h3 className="font-display text-2xl font-semibold">Start with a draft</h3>
            <p className="my-2 text-sm text-muted-foreground">
              Unverified sellers can save drafts. Only verified sellers can publish a listing.
            </p>
            <form className="space-y-3" onSubmit={(event) => void addListing(event)}>
              <Field name="title" label="Item name" required maxLength={120} />
              <div className="grid grid-cols-2 gap-3">
                <Field name="brand" label="Brand" defaultValue="Vintage" required />
                <Field name="size" label="Size" defaultValue="One size" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <Label htmlFor="condition">Condition</Label>
                  <select
                    id="condition"
                    name="condition"
                    className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option>New with tags</option>
                    <option>Like new</option>
                    <option>Good</option>
                    <option>Fair</option>
                  </select>
                </label>
                <Field name="color" label="Color" defaultValue="Multi" required />
              </div>
              <Field name="price" label="Price (₹)" type="number" min="1" required />
              <label className="block">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  name="description"
                  maxLength={4000}
                  required
                  className="mt-1"
                />
              </label>
              <p className="text-xs leading-5 text-muted-foreground">
                Listing images are not publicly enabled in this workspace, so a draft cannot include
                a buyer-visible photo yet.
              </p>
              <Button className="w-full rounded-none" disabled={busy}>
                {busy ? "Saving…" : "Save draft"}
              </Button>
            </form>
            <div className="mt-6 space-y-2">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-3 border-t border-border py-3 text-sm"
                >
                  <span className="truncate">{product.title}</span>
                  <span className="shrink-0 text-muted-foreground">{product.status}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {panel === "account" && user && (
        <div className="grid gap-7 lg:grid-cols-2">
          <section>
            <p className="text-sm text-muted-foreground">Signed in as</p>
            <p className="mt-1 font-medium">{user.email}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" onClick={onSignOut}>
                Sign out
              </Button>
              {isAdmin && <Button onClick={() => onNavigate("admin")}>Admin tools</Button>}
            </div>
            <div className="mt-7">
              <h3 className="font-display text-2xl font-semibold">Your listings</h3>
              {products.length ? (
                products.map((product) => (
                  <div
                    key={product.id}
                    className="flex justify-between gap-3 border-b border-border py-3 text-sm"
                  >
                    <span className="truncate">{product.title}</span>
                    <span>{product.status}</span>
                  </div>
                ))
              ) : (
                <p className="py-3 text-sm text-muted-foreground">No listings yet.</p>
              )}
            </div>
            <div className="mt-7">
              <h3 className="font-display text-2xl font-semibold">Your orders</h3>
              {orders.length ? (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex justify-between gap-3 border-b border-border py-3 text-sm"
                  >
                    <span>
                      Order {order.id.slice(0, 8)} · {money(order.total_inr)}
                    </span>
                    <span>{order.order_status}</span>
                  </div>
                ))
              ) : (
                <p className="py-3 text-sm text-muted-foreground">No orders yet.</p>
              )}
            </div>
          </section>
          <section className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <h3 className="font-display text-2xl font-semibold">Offers</h3>
            {offers.length ? (
              offers.map((offer) => (
                <div
                  key={offer.id}
                  className="flex justify-between gap-3 border-b border-border py-3 text-sm"
                >
                  <span>
                    {money(offer.offer_inr)}
                    {offer.counter_inr ? ` · counter ${money(offer.counter_inr)}` : ""}
                  </span>
                  <span>{offer.status}</span>
                </div>
              ))
            ) : (
              <p className="py-3 text-sm text-muted-foreground">No offers yet.</p>
            )}
            <h3 className="mt-7 font-display text-2xl font-semibold">Saved finds</h3>
            <WishlistList userId={user.id} />
            <h3 className="mt-7 font-display text-2xl font-semibold">Seller status</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {sellerApplication?.verification_status ?? "Not applied"}
            </p>
            <Button className="mt-3 rounded-none" onClick={() => onNavigate("sell")}>
              Open seller desk
            </Button>
          </section>
        </div>
      )}
      {panel === "account" && !user && (
        <p className="text-sm text-muted-foreground">Sign in to see your account.</p>
      )}
      {panel === "admin" && (!user || !isAdmin) && (
        <p className="text-sm text-muted-foreground">
          This area is only available to approved Thrift administrators.
        </p>
      )}
      {panel === "admin" && user && isAdmin && (
        <div className="grid gap-7 lg:grid-cols-2">
          <section>
            <h3 className="font-display text-2xl font-semibold">Seller applications</h3>
            {adminQueue.map((application) => (
              <div key={application.id} className="border-b border-border py-4 text-sm">
                <p className="font-semibold">
                  {application.full_name} · {application.phone}
                </p>
                <p className="my-1 text-muted-foreground">
                  {application.instagram_url} · code {application.verification_code}
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      const { error } = await supabase
                        .from("seller_applications")
                        .update({ verification_status: "verified" })
                        .eq("id", application.id);
                      if (error) toast.error(error.message);
                      else setAdminQueue(adminQueue.filter((row) => row.id !== application.id));
                    }}
                  >
                    Verify
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const { error } = await supabase
                        .from("seller_applications")
                        .update({ verification_status: "rejected" })
                        .eq("id", application.id);
                      if (error) toast.error(error.message);
                      else setAdminQueue(adminQueue.filter((row) => row.id !== application.id));
                    }}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </section>
          <section>
            <h3 className="font-display text-2xl font-semibold">Open reports</h3>
            {reportQueue.map((report) => (
              <div key={report.id} className="border-b border-border py-4 text-sm">
                <p>{report.reason}</p>
                <Button
                  className="mt-2"
                  size="sm"
                  onClick={async () => {
                    const { error } = await supabase
                      .from("reports")
                      .update({ status: "resolved" })
                      .eq("id", report.id);
                    if (error) toast.error(error.message);
                    else setReportQueue(reportQueue.filter((row) => row.id !== report.id));
                  }}
                >
                  Resolve
                </Button>
              </div>
            ))}
          </section>
          <section>
            <h3 className="font-display text-2xl font-semibold">Listings to review</h3>
            {listingQueue.map((product) => (
              <div key={product.id} className="border-b border-border py-4 text-sm">
                <p className="font-semibold">{product.title} · {money(product.price_inr)}</p>
                <p className="my-1 text-muted-foreground">{product.brand} · {product.condition} · {product.size}</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={async () => {
                    const { error } = await supabase.from("products").update({ status: "published" }).eq("id", product.id);
                    if (error) toast.error(error.message);
                    else { setListingQueue((rows) => rows.filter((row) => row.id !== product.id)); toast.success("Listing published."); }
                  }}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={async () => {
                    const { error } = await supabase.from("products").update({ status: "rejected" }).eq("id", product.id);
                    if (error) toast.error(error.message);
                    else { setListingQueue((rows) => rows.filter((row) => row.id !== product.id)); toast.success("Listing declined."); }
                  }}>Decline</Button>
                </div>
              </div>
            ))}
            {!listingQueue.length && <p className="py-3 text-sm text-muted-foreground">No listings need review.</p>}
          </section>
          <section>
            <h3 className="font-display text-2xl font-semibold">Reviews to moderate</h3>
            {reviews.filter((review) => review.moderation_status !== "approved").map((review) => (
              <div key={review.id} className="border-b border-border py-4 text-sm">
                <p className="font-medium">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
                {review.body && <p className="my-2 text-muted-foreground">{review.body}</p>}
                <div className="flex gap-2">
                  <Button size="sm" onClick={async () => {
                    const { error } = await supabase.from("reviews").update({ moderation_status: "approved" }).eq("id", review.id);
                    if (error) toast.error(error.message);
                    else { setReviews((rows) => rows.map((row) => row.id === review.id ? { ...row, moderation_status: "approved" } : row)); toast.success("Review approved."); }
                  }}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={async () => {
                    const { error } = await supabase.from("reviews").update({ moderation_status: "rejected" }).eq("id", review.id);
                    if (error) toast.error(error.message);
                    else { setReviews((rows) => rows.map((row) => row.id === review.id ? { ...row, moderation_status: "rejected" } : row)); toast.success("Review declined."); }
                  }}>Decline</Button>
                  <Button size="sm" variant="ghost" onClick={async () => {
                    const { error } = await supabase.from("reviews").delete().eq("id", review.id);
                    if (error) toast.error(error.message);
                    else { setReviews((rows) => rows.filter((row) => row.id !== review.id)); toast.success("Review removed."); }
                  }}>Remove</Button>
                </div>
              </div>
            ))}
            {!reviews.some((review) => review.moderation_status !== "approved") && <p className="py-3 text-sm text-muted-foreground">No reviews need review.</p>}
          </section>
        </div>
      )}
    </Modal>
  );
}

function WishlistList({ userId }: { userId: string }) {
  const [items, setItems] = useState<{ id: string; title: string; price_inr: number }[]>([]);
  useEffect(() => {
    void supabase
      .from("wishlists")
      .select("product_id")
      .eq("user_id", userId)
      .then(async ({ data }) => {
        const ids = (data ?? []).map((row) => row.product_id);
        if (!ids.length) return setItems([]);
        const result = await supabase.from("products").select("id,title,price_inr").in("id", ids);
        setItems(result.data ?? []);
      });
  }, [userId]);
  return items.length ? (
    items.map((item) => (
      <div key={item.id} className="flex justify-between border-b border-border py-3 text-sm">
        <span>{item.title}</span>
        <span>{money(item.price_inr)}</span>
      </div>
    ))
  ) : (
    <p className="py-3 text-sm text-muted-foreground">Nothing saved just yet.</p>
  );
}

function Field({
  name,
  label,
  ...props
}: { name: string; label: string } & React.ComponentProps<typeof Input>) {
  const id = `field-${name}`;
  return (
    <label className="block">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} className="mt-1" {...props} />
    </label>
  );
}

function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-foreground/60 p-3 sm:p-8"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative mx-auto my-4 max-h-[calc(100vh-2rem)] w-full overflow-y-auto border border-border bg-background p-5 shadow-xl sm:my-8 sm:p-8 ${wide ? "max-w-5xl" : "max-w-2xl"}`}
      >
        <div className="mb-6 flex items-start justify-between gap-4 border-b border-border pb-4">
          <h2 className="font-display text-3xl font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            <X />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
