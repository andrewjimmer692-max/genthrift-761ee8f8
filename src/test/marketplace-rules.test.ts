import { describe, expect, it } from "vitest";
import { canPublishListing, canSellerManageListing, isValidOffer } from "@/lib/marketplace-rules";

describe("seller publication access", () => {
  it("allows sellers to publish immediately without verification", () => {
    expect(canPublishListing("pending")).toBe(true);
    expect(canPublishListing("rejected")).toBe(true);
    expect(canPublishListing(null)).toBe(true);
    expect(canPublishListing(undefined)).toBe(true);
  });

  it("lets sellers manage drafts and live listings, but not items reserved by orders", () => {
    expect(canSellerManageListing("draft")).toBe(true);
    expect(canSellerManageListing("published")).toBe(true);
    expect(canSellerManageListing("reserved")).toBe(false);
  });
});

describe("offers", () => {
  it("accepts a positive offer below the asking price only", () => {
    expect(isValidOffer(900, 1200)).toBe(true);
    expect(isValidOffer(0, 1200)).toBe(false);
    expect(isValidOffer(1200, 1200)).toBe(false);
  });
});