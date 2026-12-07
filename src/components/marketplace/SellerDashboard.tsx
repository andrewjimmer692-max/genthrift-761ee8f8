import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { canPublishListing, canSellerManageListing } from "@/lib/marketplace-rules";

type Product = Database["public"]["Tables"]["products"]["Row"];
type SellerProfile = Database["public"]["Tables"]["seller_profiles"]["Row"];
type Order = Database["public"]["Tables"]["orders"]["Row"];
type Offer = Database["public"]["Tables"]["offers"]["Row"];

type SellerDashboardProps = {
  userId: string;
  userEmail: string;
  userDisplayName: string;
  onRefresh: () => void;
};

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;

export function SellerDashboard({
  userId,
  userEmail,
  userDisplayName,
  onRefresh,
}: SellerDashboardProps) {
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  const defaultShopName = useMemo(
    () => userDisplayName.trim() || userEmail.split("@")[0] || "Thrift seller",
    [userDisplayName, userEmail],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      supabase.from("seller_profiles").select("*").eq("user_id", userId).maybeSingle(),
      supabase
        .from("products")
        .select("*")
        .eq("seller_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("orders")
        .select("*")
        .eq("seller_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("offers")
        .select("*")
        .eq("seller_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("categories").select("id,name").order("name"),
    ]).then(([profileResult, productResult, orderResult, offerResult, categoryResult]) => {
      if (!active) return;
      const failed = [
        profileResult.error,
        productResult.error,
        orderResult.error,
        offerResult.error,
        categoryResult.error,
      ].some(Boolean);
      setLoadError(failed ? "Some seller information could not be loaded. Refresh and try again." : "");
      setProfile(profileResult.data);
      setProducts(productResult.data ?? []);
      setOrders(orderResult.data ?? []);
      setOffers(offerResult.data ?? []);
      setCategories(categoryResult.data ?? []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const liveListings = products.filter((product) => product.status === "published").length;
  const openOffers = offers.filter((offer) => offer.status === "pending").length;

  async function saveShop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("seller_profiles")
        .upsert(
          {
            user_id: userId,
            store_name: String(form.get("store") ?? "").trim(),
            bio: String(form.get("bio") ?? "").trim(),
            instagram_url: String(form.get("instagram") ?? "").trim() || null,
            facebook_url: String(form.get("facebook") ?? "").trim() || null,
            verification_status: profile?.verification_status ?? "pending",
          },
          { onConflict: "user_id" },
        )
        .select("*")
        .single();
      if (error) throw error;
      setProfile(data);
      toast.success("Shop profile saved. You can publish listings now.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your shop profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function publishListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    try {
      let activeProfile = profile;
      if (!activeProfile) {
        const { data, error } = await supabase
          .from("seller_profiles")
          .upsert(
            {
              user_id: userId,
              store_name: defaultShopName,
              bio: "",
              verification_status: "pending",
            },
            { onConflict: "user_id" },
          )
          .select("*")
          .single();
        if (error) throw error;
        activeProfile = data;
        setProfile(data);
      }

      const status = canPublishListing(activeProfile.verification_status) ? "published" : "draft";
      const categoryId = String(form.get("category") ?? "");
      const { data, error } = await supabase
        .from("products")
        .insert({
          seller_user_id: userId,
          title: String(form.get("title") ?? "").trim(),
          brand: String(form.get("brand") ?? "Vintage").trim(),
          size: String(form.get("size") ?? "One size").trim(),
          condition: String(form.get("condition") ?? "Good"),
          color: String(form.get("color") ?? "Multi").trim(),
          price_inr: Number(form.get("price")),
          description: String(form.get("description") ?? "").trim(),
          category_id: categoryId || null,
          status,
        })
        .select("*")
        .single();
      if (error) throw error;
      setProducts((current) => [data, ...current]);
      formElement.reset();
      onRefresh();
      toast.success(status === "published" ? "Your listing is live on Thrift." : "Draft saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your listing could not be published.");
    } finally {
      setBusy(false);
    }
  }

  async function updateListing(product: Product) {
    if (!canSellerManageListing(product.status)) return;
    const nextStatus = product.status === "published" ? "draft" : "published";
    const { data, error } = await supabase
      .from("products")
      .update({ status: nextStatus })
      .eq("id", product.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setProducts((current) => current.map((item) => (item.id === data.id ? data : item)));
    onRefresh();
    toast.success(nextStatus === "published" ? "Listing is live." : "Listing paused.");
  }

  async function updateOrder(order: Order, nextStatus: "shipped" | "delivered") {
    const { data, error } = await supabase
      .from("orders")
      .update({ order_status: nextStatus })
      .eq("id", order.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setOrders((current) => current.map((item) => (item.id === data.id ? data : item)));
    toast.success(nextStatus === "shipped" ? "Order marked as shipped." : "Order marked as delivered.");
  }

  async function respondToOffer(offer: Offer, status: "accepted" | "declined") {
    const { data, error } = await supabase
      .from("offers")
      .update({ status })
      .eq("id", offer.id)
      .eq("status", "pending")
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setOffers((current) => current.map((item) => (item.id === data.id ? data : item)));
    toast.success(status === "accepted" ? "Offer accepted." : "Offer declined.");
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="eyebrow">Seller dashboard</p>
          <h3 className="mt-2 font-display text-3xl font-semibold">
            {profile?.store_name ?? defaultShopName}
          </h3>
        </div>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">
          No seller approval is required. Publish a clothing listing and it appears in the shop right away.
        </p>
      </header>

      {loadError && <p role="alert" className="border border-destructive/40 p-3 text-sm">{loadError}</p>}
      {loading ? (
        <p className="py-8 text-sm text-muted-foreground">Loading your shop…</p>
      ) : (
        <>
          <section aria-label="Shop summary" className="grid gap-3 sm:grid-cols-3">
            <Metric label="Live listings" value={liveListings} />
            <Metric label="Orders received" value={orders.length} />
            <Metric label="Open offers" value={openOffers} />
          </section>

          <div className="grid gap-8 xl:grid-cols-2">
            <section>
              <h4 className="font-display text-2xl font-semibold">Shop profile</h4>
              <form
                key={profile?.updated_at ?? userId}
                className="mt-4 space-y-3"
                onSubmit={(event) => void saveShop(event)}
              >
                <Field name="store" label="Shop name" required defaultValue={profile?.store_name ?? defaultShopName} />
                <label className="block">
                  <Label htmlFor="seller-bio">Shop intro</Label>
                  <Textarea
                    id="seller-bio"
                    name="bio"
                    className="mt-1"
                    maxLength={1000}
                    defaultValue={profile?.bio ?? ""}
                    placeholder="Tell buyers what you like to find."
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    name="instagram"
                    label="Instagram (optional)"
                    type="url"
                    defaultValue={profile?.instagram_url ?? ""}
                  />
                  <Field
                    name="facebook"
                    label="Facebook (optional)"
                    type="url"
                    defaultValue={profile?.facebook_url ?? ""}
                  />
                </div>
                <Button type="submit" variant="outline" disabled={busy}>
                  {busy ? "Saving…" : "Save shop profile"}
                </Button>
              </form>
            </section>

            <section className="border-t border-border pt-6 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
              <h4 className="font-display text-2xl font-semibold">Publish a clothing item</h4>
              <p className="mt-2 text-sm text-muted-foreground">
                Your item goes live immediately after publishing. Listings are currently text-only because public photo uploads are unavailable.
              </p>
              <form className="mt-4 space-y-3" onSubmit={(event) => void publishListing(event)}>
                <Field name="title" label="Item name" required maxLength={120} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="brand" label="Brand" defaultValue="Vintage" required />
                  <Field name="size" label="Size" defaultValue="One size" required />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <Label htmlFor="seller-category">Category</Label>
                    <select
                      id="seller-category"
                      name="category"
                      defaultValue=""
                      className="mt-1 h-10 w-full border border-input bg-background px-3 text-sm"
                    >
                      <option value="">Choose a category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>{category.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <Label htmlFor="seller-condition">Condition</Label>
                    <select
                      id="seller-condition"
                      name="condition"
                      className="mt-1 h-10 w-full border border-input bg-background px-3 text-sm"
                    >
                      <option>New with tags</option>
                      <option>Like new</option>
                      <option>Good</option>
                      <option>Fair</option>
                    </select>
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="color" label="Color" defaultValue="Multi" required />
                  <Field name="price" label="Price (₹)" type="number" min="1" required />
                </div>
                <label className="block">
                  <Label htmlFor="seller-description">Description</Label>
                  <Textarea
                    id="seller-description"
                    name="description"
                    className="mt-1"
                    maxLength={4000}
                    required
                  />
                </label>
                <Button type="submit" className="w-full rounded-none" disabled={busy}>
                  {busy ? "Publishing…" : "Publish listing"}
                </Button>
              </form>
            </section>
          </div>

          <section className="border-t border-border pt-6">
            <h4 className="font-display text-2xl font-semibold">Your listings</h4>
            {products.length ? (
              <ul className="mt-3 divide-y divide-border">
                {products.map((product) => (
                  <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{product.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {money(product.price_inr)} · {product.status === "reserved" ? "Reserved for an order" : product.status}
                      </p>
                    </div>
                    {canSellerManageListing(product.status) && (
                      <Button size="sm" variant={product.status === "published" ? "outline" : "default"} onClick={() => void updateListing(product)}>
                        {product.status === "published" ? "Pause listing" : "Publish now"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-sm text-muted-foreground">No listings yet.</p>
            )}
          </section>

          <div className="grid gap-8 border-t border-border pt-6 xl:grid-cols-2">
            <section>
              <h4 className="font-display text-2xl font-semibold">Orders to fulfil</h4>
              {orders.length ? (
                <ul className="mt-3 divide-y divide-border">
                  {orders.map((order) => (
                    <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-medium">Order {order.id.slice(0, 8)} · {money(order.total_inr)}</p>
                        <p className="text-sm text-muted-foreground">Cash on delivery · {order.order_status}</p>
                      </div>
                      {order.order_status === "shipped" ? (
                        <Button size="sm" onClick={() => void updateOrder(order, "delivered")}>Mark delivered</Button>
                      ) : !["delivered", "completed", "cancelled"].includes(order.order_status) ? (
                        <Button size="sm" onClick={() => void updateOrder(order, "shipped")}>Mark shipped</Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-3 text-sm text-muted-foreground">No orders yet.</p>
              )}
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Online payments and seller payouts are not connected; orders are cash on delivery.
              </p>
            </section>

            <section>
              <h4 className="font-display text-2xl font-semibold">Offers on your items</h4>
              {offers.length ? (
                <ul className="mt-3 divide-y divide-border">
                  {offers.map((offer) => (
                    <li key={offer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-medium">{money(offer.offer_inr)}</p>
                        <p className="text-sm text-muted-foreground">{offer.status}</p>
                      </div>
                      {offer.status === "pending" && (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => void respondToOffer(offer, "accepted")}>Accept</Button>
                          <Button size="sm" variant="outline" onClick={() => void respondToOffer(offer, "declined")}>Decline</Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-3 text-sm text-muted-foreground">No offers yet.</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold">{value}</p>
    </div>
  );
}

function Field({
  name,
  label,
  ...props
}: { name: string; label: string } & React.ComponentProps<typeof Input>) {
  const id = `seller-${name}`;
  return (
    <label className="block">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} className="mt-1" {...props} />
    </label>
  );
}