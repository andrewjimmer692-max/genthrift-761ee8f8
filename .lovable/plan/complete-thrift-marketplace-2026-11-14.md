# Complete Thrift Marketplace

## What will be built
- A live storefront with browse/search/category filters, item details, seller trust signals, and clear buyer and seller entry points.
- Working Cloud-authenticated buyer and seller journeys backed by the existing marketplace data: seller applications and verification, listings, orders, offers, wishlists/follows, reviews, messages, and reports.
- Account and administration surfaces scoped to the current user's data and verified admin roles.
- Clear boundaries where a real provider setup is still required, especially phone OTP, paid online checkout, image uploads, and any escrow-like payment hold.
- App-specific page metadata, responsive presentation, and workflow checks.
- A repaired profile privacy rule so public visitors cannot read members' email addresses.

## GitHub
Lovable's Git sync creates the repository from Project settings → Git. I will finish the app first; the project owner must complete that connection in Lovable, after which the GitHub repository link can be shown. No direct repository URL exists to report before connection.

## Technical details
- Keep TanStack Start and Lovable Cloud; use the existing schema and explicit RLS. Use authenticated functions/client access for private operations and the existing admin role check for moderation.
- Do not claim Razorpay/UPI, escrow, phone OTP, or image storage is live without the provider setup and a verified end-to-end flow. Do not add fabricated customer, address, or social-proof records.
- Run relevant checks and update the project roadmap with any remaining external setup or blocked workflow.
