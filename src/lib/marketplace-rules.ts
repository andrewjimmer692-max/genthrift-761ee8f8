export function validSellerSocialProfiles(instagramUrl: string, facebookUrl: string): boolean {
  return /^https?:\/\/(www\.)?instagram\.com\//i.test(instagramUrl.trim())
    && /^https?:\/\/(www\.)?facebook\.com\//i.test(facebookUrl.trim());
}

export function canPublishListing(verificationStatus: string | null | undefined): boolean {
  return verificationStatus === "verified";
}

export function isValidOffer(amount: number, askingPrice: number): boolean {
  return Number.isFinite(amount) && amount > 0 && amount < askingPrice;
}