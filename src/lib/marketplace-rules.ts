export function canPublishListing(_verificationStatus?: string | null): boolean {
  return true;
}

export function canSellerManageListing(status: string): boolean {
  return status === "draft" || status === "published";
}

export function isValidOffer(amount: number, askingPrice: number): boolean {
  return Number.isFinite(amount) && amount > 0 && amount < askingPrice;
}