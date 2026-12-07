import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type SellerProfile = Database["public"]["Tables"]["seller_profiles"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];
type Order = Database["public"]["Tables"]["orders"]["Row"];
type Report = Database["public"]["Tables"]["reports"]["Row"];
type Review = Database["public"]["Tables"]["reviews"]["Row"];

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;

export function AdminDashboard({ adminId }: { adminId: string }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [sellers, setSellers] = useState<SellerProfile[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      supabase
        .from("profiles")
        .select("id,display_name,email,city,created_at,updated_at,avatar_url")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("seller_profiles").select("*").order("joined_at", { ascending: false }).limit(100),
      supabase.from("products").select("*").order("created_at", { ascending: false }).limit(100),
      supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(100),
      supabase
        .from("reports")
        .select("*")
        .in("status", ["open", "reviewing"])
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("reviews")
        .select("*")
        .neq("moderation_status", "approved")
        .order("created_at", { ascending: false })
        .limit(100),
    ]).then(([profileResult, sellerResult, productResult, orderResult, reportResult, reviewResult]) => {
      if (!active) return;
      const failed = [
        profileResult.error,
        sellerResult.error,
        productResult.error,
        orderResult.error,
        reportResult.error,
        reviewResult.error,
      ].some(Boolean);
      setLoadError(failed ? "Some dashboard information could not be loaded. Refresh and try again." : "");
      setProfiles(profileResult.data ?? []);
      setSellers(sellerResult.data ?? []);
      setProducts(productResult.data ?? []);
      setOrders(orderResult.data ?? []);
      setReports(reportResult.data ?? []);
      setReviews(reviewResult.data ?? []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [adminId]);

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const sellerById = new Map(sellers.map((seller) => [seller.user_id, seller]));
  const buyerOrderCounts = new Map<string, number>();
  const sellerOrderCounts = new Map<string, number>();
  for (const order of orders) {
    buyerOrderCounts.set(order.buyer_user_id, (buyerOrderCounts.get(order.buyer_user_id) ?? 0) + 1);
    sellerOrderCounts.set(order.seller_user_id, (sellerOrderCounts.get(order.seller_user_id) ?? 0) + 1);
  }

  async function resolveReport(report: Report) {
    const { error } = await supabase
      .from("reports")
      .update({ status: "resolved" })
      .eq("id", report.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setReports((current) => current.filter((item) => item.id !== report.id));
    toast.success("Report resolved.");
  }

  async function hideListing(product: Product) {
    const { data, error } = await supabase
      .from("products")
      .update({ status: "removed" })
      .eq("id", product.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setProducts((current) => current.map((item) => (item.id === data.id ? data : item)));
    toast.success("Listing removed from the public shop.");
  }

  async function moderateReview(review: Review, moderationStatus: "approved" | "rejected") {
    const { data, error } = await supabase
      .from("reviews")
      .update({ moderation_status: moderationStatus })
      .eq("id", review.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setReviews((current) => current.filter((item) => item.id !== review.id));
    if (moderationStatus === "approved") {
      setReviews((current) => [data, ...current]);
    }
    toast.success(moderationStatus === "approved" ? "Review approved." : "Review declined.");
  }

  async function removeReview(review: Review) {
    const { error } = await supabase.from("reviews").delete().eq("id", review.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setReviews((current) => current.filter((item) => item.id !== review.id));
    toast.success("Review removed.");
  }

  const liveListings = products.filter((product) => product.status === "published");
  const memberName = (userId: string) => profileById.get(userId)?.display_name || "Thrift member";

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="eyebrow">Thrift operations</p>
          <h3 className="mt-2 font-display text-3xl font-semibold">Admin dashboard</h3>
        </div>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">
          Accounts, live listings, orders, reports, and buyer feedback. Seller listings do not wait for approval.
        </p>
      </header>

      {loadError && <p role="alert" className="border border-destructive/40 p-3 text-sm">{loadError}</p>}
      {loading ? (
        <p className="py-8 text-sm text-muted-foreground">Loading marketplace activity…</p>
      ) : (
        <>
          <section aria-label="Marketplace totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Metric label="Members" value={profiles.length} />
            <Metric label="Seller shops" value={sellers.length} />
            <Metric label="Live listings" value={liveListings.length} />
            <Metric label="Orders" value={orders.length} />
            <Metric label="Open reports" value={reports.length} />
          </section>

          <section className="border-t border-border pt-6">
            <h4 className="font-display text-2xl font-semibold">Seller accounts</h4>
            {sellers.length ? (
              <ul className="mt-3 divide-y divide-border">
                {sellers.map((seller) => {
                  const sellerListings = products.filter((product) => product.seller_user_id === seller.user_id);
                  return (
                    <li key={seller.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{seller.store_name}</p>
                        <p className="text-sm text-muted-foreground">
                          {memberName(seller.user_id)} · {profileById.get(seller.user_id)?.email ?? "No email on profile"}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm text-muted-foreground">
                        {sellerListings.filter((product) => product.status === "published").length} live · {sellerOrderCounts.get(seller.user_id) ?? 0} orders
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-3 text-sm text-muted-foreground">No seller shops yet.</p>
            )}
          </section>

          <section className="border-t border-border pt-6">
            <h4 className="font-display text-2xl font-semibold">Members and buyer activity</h4>
            {profiles.length ? (
              <div className="mt-3 divide-y divide-border">
                {profiles.map((profile) => (
                  <div key={profile.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{profile.display_name}</p>
                      <p className="truncate text-muted-foreground">
                        {profile.email ?? "No email on profile"}{profile.city ? ` · ${profile.city}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-muted-foreground">
                      {sellerById.has(profile.id) ? "Seller" : "Buyer"} · {buyerOrderCounts.get(profile.id) ?? 0} purchases
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-3 text-sm text-muted-foreground">No members yet.</p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Showing the latest 100 member accounts.</p>
          </section>

          <section className="border-t border-border pt-6">
            <h4 className="font-display text-2xl font-semibold">Recent orders</h4>
            {orders.length ? (
              <ul className="mt-3 divide-y divide-border">
                {orders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium">{memberName(order.buyer_user_id)} → {memberName(order.seller_user_id)}</p>
                      <p className="text-muted-foreground">Order {order.id.slice(0, 8)} · {order.order_status}</p>
                    </div>
                    <p className="shrink-0 font-medium">{money(order.total_inr)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-sm text-muted-foreground">No orders yet.</p>
            )}
          </section>

          <section className="border-t border-border pt-6">
            <h4 className="font-display text-2xl font-semibold">Latest listings</h4>
            {products.length ? (
              <ul className="mt-3 divide-y divide-border">
                {products.map((product) => (
                  <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{product.title} · {money(product.price_inr)}</p>
                      <p className="text-muted-foreground">{memberName(product.seller_user_id)} · {product.status}</p>
                    </div>
                    {product.status === "published" && (
                      <Button size="sm" variant="outline" onClick={() => void hideListing(product)}>Remove listing</Button>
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
              <h4 className="font-display text-2xl font-semibold">Open reports</h4>
              {reports.length ? (
                <ul className="mt-3 divide-y divide-border">
                  {reports.map((report) => (
                    <li key={report.id} className="py-3 text-sm">
                      <p>{report.reason}</p>
                      <p className="mt-1 text-muted-foreground">
                        {report.product_id ? `Listing ${report.product_id.slice(0, 8)}` : "Member report"} · {report.status}
                      </p>
                      <Button className="mt-2" size="sm" onClick={() => void resolveReport(report)}>Resolve report</Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-3 text-sm text-muted-foreground">No open reports.</p>
              )}
            </section>

            <section>
              <h4 className="font-display text-2xl font-semibold">Reviews to moderate</h4>
              {reviews.length ? (
                <ul className="mt-3 divide-y divide-border">
                  {reviews.map((review) => (
                    <li key={review.id} className="py-3 text-sm">
                      <p className="font-medium">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
                      {review.body && <p className="my-2 text-muted-foreground">{review.body}</p>}
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => void moderateReview(review, "approved")}>Approve review</Button>
                        <Button size="sm" variant="outline" onClick={() => void moderateReview(review, "rejected")}>Decline</Button>
                        <Button size="sm" variant="ghost" onClick={() => void removeReview(review)}>Remove</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-3 text-sm text-muted-foreground">No reviews need moderation.</p>
              )}
            </section>
          </div>
          <p className="text-xs text-muted-foreground">Orders and listings show the latest 100 records.</p>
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