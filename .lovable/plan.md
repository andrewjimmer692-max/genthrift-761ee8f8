# Thrift marketplace

Build the supplied peer-to-peer fashion marketplace brief as a functional, responsive first release under the user-selected Thrift identity.

## Product scope

- Create an editorial storefront with category navigation, search, trending listings, seller trust highlights, and responsive mobile navigation.
- Implement product browsing, category and filter controls, product details, wishlist, offers, cart/checkout preparation, and buyer account views.
- Implement Cloud Auth sign-up/sign-in, saved buyer and seller profiles, seller onboarding and verification status, listing management, orders, reviews, messaging, and reports, with appropriate owner/admin boundaries.
- Add the requested marketplace pages and lightweight content for About, safety, seller guide, FAQ, terms, privacy, and contact.
- Keep payment integration provider and any required merchant account setup as a separate decision; do not invent payment credentials or claim escrow, COD, UPI, or Razorpay payment completion without a verified provider flow.
- Leave GitHub account access unconnected because the previous connection request was declined; revisit only if the user asks again.

## Experience and design

- Use the selected Thrift identity: premium vintage editorial / Gen Z streetwear, acid lime (#C6FF3D), warm off-white (#F7F4EF), near-black (#111111), with restrained neutral accents.
- Build the marketplace itself as the first screen, with product imagery, scannable listings, clear trust signals, and touch-friendly layouts.
- Provide each content page with its own title, description, Open Graph metadata, and Twitter card metadata.

## Technical approach

- Use the existing TanStack Start, React, Tailwind CSS v4, and Lovable Cloud stack; do not port the uploaded Next.js-specific suggestions into a different framework.
- Build application data in Cloud tables with explicit grants, RLS policies, indexes, and profile ownership rules. Use a separate protected role table for administrative authorization.
- Use Cloud Auth for user accounts, including email/password and managed Google sign-in, with profile creation tied to user signup. Keep profile/social verification data private until explicitly approved for public display.
- Place privileged or secret-backed operations behind authenticated TanStack server functions; ordinary user-owned data uses the authenticated client and RLS.
- Store listing images in Cloud Storage with file limits and owner-scoped access.
- Add tests for concrete seller verification and marketplace permission rules.

## Delivery sequence

1. Establish Cloud auth/profile, core marketplace schema and safeguards, and working seed catalog for the storefront.
2. Build the responsive storefront, category browsing, product detail, search/filtering, wishlist, and cart flows.
3. Build seller onboarding and verification, listing/order management, buyer account, offers, reviews, messaging, reports, and admin review surfaces.
4. Verify key public and signed-in workflows, update project documentation, and list any provider setup still needed for real payments or external GitHub account access.