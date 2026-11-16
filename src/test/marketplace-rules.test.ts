import { describe, expect, it } from "vitest";
import { canPublishListing, isValidOffer, validSellerSocialProfiles } from "@/lib/marketplace-rules";

describe("seller social profile requirements", () => {
  it("requires Instagram and Facebook profile URLs", () => {
    expect(validSellerSocialProfiles("https://instagram.com/thriftfinds", "https://facebook.com/thriftfinds")).toBe(true);
    expect(validSellerSocialProfiles("https://instagram.com/thriftfinds", "")).toBe(false);
    expect(validSellerSocialProfiles("", "https://facebook.com/thriftfinds")).toBe(false);
  });
});

describe("seller publication access", () => {
  it("only allows verified sellers to publish", () => {
    expect(canPublishListing("verified")).toBe(true);
    expect(canPublishListing("pending")).toBe(false);
    expect(canPublishListing("rejected")).toBe(false);
  });
});

describe("offers", () => {
  it("accepts a positive offer below the asking price only", () => {
    expect(isValidOffer(900, 1200)).toBe(true);
    expect(isValidOffer(0, 1200)).toBe(false);
    expect(isValidOffer(1200, 1200)).toBe(false);
  });
});