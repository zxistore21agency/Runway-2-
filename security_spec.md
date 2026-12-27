# RUNWAY 2 — Security Specification & Data Invariants

## Data Invariants
1. **Default-Deny Safety Net**: Every document path defaults to `allow read, write: if false;`.
2. **Global Super Admin Access Gate**: Only `cbsmr562@gmail.com` (verified email) or an entry in `/platform_admins/{uid}` may access Super Admin collections (`platform_settings`, `platform_admins`, `subscription_plans` writes, `subscription_payments`, `support_inquiries` reads, global restaurant `list`, and `accessEnabled` toggle).
3. **Instant Tenant Suspension (ON/OFF Switch)**: Every tenant subcollection rule validates `isRestaurantAccessible(restaurantId)` (`accessEnabled == true && subscriptionStatus == 'active'`). Flipping `accessEnabled` to `false` synchronously denies owner, staff, and guest operations without deleting or modifying business data.
4. **Cross-Tenant Isolation**: Authenticated users can only read/write `/restaurants/{restaurantId}/...` if they are `isSuperAdmin()`, `ownerUid == request.auth.uid`, or an active staff member of that exact `restaurantId`.
5. **PII Split Isolation**: Owner email, phone, and GSTIN live strictly inside `/restaurants/{restaurantId}`. Public QR ordering reads only non-PII branding from `/restaurant_public/{restaurantId}`.
6. **QR Token Guest Integrity**: Guest orders and guest waiter calls require an active unguessable token verified against `/restaurants/{restaurantId}/qr_tokens/{qrToken}` matching `tableId`. Listing `qr_tokens` or `order_status` is strictly forbidden.
7. **Immutable Fields & Terminal State Locking**: `ownerUid`, `restaurantId`, and `createdAt` cannot be modified after creation. Cancelled/completed orders and audit logs cannot be silently overwritten by non-admins.
8. **Strict Schema & Bounds**: All IDs match `^[a-zA-Z0-9_\\-]+$`, all strings enforce `.size()` bounds, all arrays enforce `.size() <= MAX`, and all writes pass through standalone `isValid[Entity]()` validators.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/restaurants/rest_abc` (owner PII exposure).
2. Unauthenticated `list` on `/restaurants/rest_abc/orders` (order scraping).
3. Restaurant Owner A attempting to read `/restaurants/rest_B/bills/bill_1` (cross-tenant access).
4. Suspended Restaurant Owner (`accessEnabled: false`) creating a menu item (access switch bypass).
5. Restaurant Owner setting `accessEnabled: true` on their own restaurant (privilege escalation).
6. Restaurant Owner changing `subscriptionStatus` from `expired` to `active` (subscription bypass).
7. User creating `/platform_admins/{ownUid}` (Super Admin self-assignment).
8. Unverified email spoofing `cbsmr562@gmail.com` with `email_verified: false`.
9. Guest submitting an order with a forged or missing `qrToken`.
10. Guest submitting an order with 100KB string in `notes` (resource exhaustion).
11. Waiter creating a shadow field `{ isAdmin: true }` inside `/waiter_calls/{id}`.
12. Non-admin modifying an existing `/audit_logs/{id}` entry (audit tampering).
