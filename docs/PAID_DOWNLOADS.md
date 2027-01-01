# Paid score downloads — design draft

2027-01-01 · Codex · **Design only. Owner approval is required before a migration,
function deployment, file upload or sales launch.** No provider is selected and no
current availability claim about a payment provider is made here.

The proposal sells access to a reviewed PDF through a private `paid-scores`
bucket. A signed-in buyer requests a download from an Edge Function; the function
checks a paid purchase and issues a URL valid for **60 seconds**. The payment
adapter is replaceable. This document does not implement checkout or payments.

## Fit with this repository

The existing `scores` bucket is unsuitable for paid originals: migration
`202608260001_composer_archive.sql` grants object reads for published songs.
`src/data/song-repository.ts` also signs ordinary `song_files` resources for an
hour. Keep paid PDFs out of `song_files`, `songs.score_pdf_url`, learning exports,
portfolio data, static pages and public release assets. Existing free scores stay
as they are. Never put a paid original in a public location even temporarily.

Use a new immutable product per PDF revision, with object key
`<product UUID>/<SHA-256>.pdf`. Upload with overwrite disabled. A product references
one owner-reviewed PDF, its song and hash; it starts unavailable. Preview samples,
if later approved, are separate files. Composer correction and rights clearance
are prerequisites; the existing DRAFT lead sheets are not sale inventory.

## Download boundary

Proposed endpoint: `POST /functions/v1/paid-score-download`, body
`{"purchaseId":"<uuid>"}` and the buyer's bearer access token.

1. Apply a small request-body limit, allow only the expected UUID field and validate
   the request origin against the configured site origin. Support OPTIONS for that
   origin only. CORS is not authentication. Accept bearer authentication, not a
   cookie supplied by a cross-site form.
2. Validate the user token with Supabase Auth (`auth.getUser(token)`); never trust
   decoded claims, a client-supplied user ID or the presence of a token alone.
   Preserve gateway JWT verification where supported by the deployed key setup;
   handler validation is mandatory. Do not use an admin key as the buyer token.
3. Apply an atomic shared rate limit, initially 10 requests/minute per user and
   60/minute per source IP. Do not trust arbitrary forwarded headers for that IP.
   Return 429 on exhaustion and fail closed if the limiter is unavailable. CORS
   rejection, malformed input or failed authentication must never mint a URL.
4. In a caller-scoped database client, fetch the purchase by ID. RLS limits it to
   `auth.uid() = user_id`; also explicitly require that owner match and
   `status = 'paid'`. Return the same 404 for an absent, non-owned or ineligible
   purchase. A query error produces a generic 503, never a successful response.
5. Use a separate server-only admin client to resolve that purchase's product.
   Require `available = true`, an owner review date/reviewer and the exact
   database key/hash convention. The bucket name is the constant `paid-scores`.
   Never accept a bucket, object path, product substitution, expiry, remote URL or
   redirect target from the request. Missing product/object fails closed.
6. Recheck purchase status immediately before signing to reduce refund races;
   use `storage.from('paid-scores').createSignedUrl(product.object_key, 60,
   { download: 'score.pdf' })`. Check the SDK error and URL before returning it.
   The admin key is used only after authorization because it bypasses RLS.
7. Respond with `{ "url": "...", "expiresIn": 60 }`,
   `Cache-Control: private, no-store` and no redirect. Add `Vary: Origin` to CORS
   responses. The future page uses `Referrer-Policy: no-referrer`, no analytics on
   the download URL and no persistent browser cache of it. A fresh request is
   required after expiry.

No anon/authenticated `storage.objects` policy is added for this bucket, including
buyers. This prevents direct browser listing/download/signing and prevents a
buyer choosing an unlimited signing lifetime through the Storage API. The Edge
Function's server client is the only signer. The upload/review operator also uses
a trusted backend workflow; ordinary site-admin browser storage writes do not
gain access automatically.

A signed URL is a temporary bearer capability: anyone holding it can use it until
expiry, and a refund or sign-out does not revoke it immediately. There is a small
check-to-sign race as well as the 60-second download-start window. Once downloaded,
the PDF cannot be recalled. These are access controls, not copy protection. For an
urgent incident disable signing and investigate object/key revocation with the
owner; routine refunds must not rotate project-wide signing keys. Do not log URL
tokens, authorization headers, raw webhook bodies or payment secrets. Log request
ID, coarse outcome and latency; keep internal payment references access-controlled.

## Provider-independent checkout and webhook contract

Checkout requires a signed-in buyer. The future checkout backend selects an
available, reviewed product and fixes the user, product, amount in integer minor
units and currency server-side in a **pending** purchase before contacting the
provider. A supported currency list and currency precision belong to that adapter.
The browser cannot choose the price or grant itself an entitlement. The provider
receives a server-generated purchase reference; bind its checkout/order ID back
to that purchase, and recover a crash between those steps by that reference.
Validate the binding through the provider API before accepting an early webhook.
No access is granted by the checkout return page, an email match or a client
success message. Guest checkout/account claiming is deferred.

Each adapter must implement these operations before a provider is enabled:

| Operation | Required result |
| --- | --- |
| Create checkout | Bound order reference, exact expected amount/currency, supported payment method |
| Verify webhook | Verified signature over raw bytes, timestamp/replay checks using that provider's rules, stable event ID |
| Reconcile payment | Authoritative current settlement/refund/dispute state, order ID, purchase reference and exact amount/currency |
| Normalize | Provider name + merchant account, event ID, purchase ID, order ID and state: pending / paid / refunded / chargeback / revoked |

The webhook endpoint is separate from the buyer endpoint. External webhooks may
need gateway user-JWT verification disabled; in that case the adapter's signature
verification is mandatory before parsing a trusted event or touching the database.
The user download endpoint must retain its own token validation.

Within one database transaction, deduplicate `(provider, merchant_account,
event_id)`, lock the existing purchase, verify all server-stored bindings and
apply the reconciled state. Record the event and entitlement update atomically;
never acknowledge success after inserting only a receipt. A future internal RPC
must be executable by `service_role` only, with a fixed search path and no client
privileges. A duplicate committed event returns success without a second grant;
a database/provider failure returns a retryable error. Unmapped or mismatched
payments stay unentitled and go to restricted operational review.

The adapter must reconcile current state rather than trust event arrival order:
an old paid event must not undo a refund. Serialize reconciliation per purchase
(or use a provider's validated monotonic version plus compare-and-swap); fetching
provider state concurrently and then blindly writing it is insufficient. In the
initial design refunded/chargeback/revoked states are terminal for that purchase.
Repurchase creates a new purchase. Partial refunds revoke the whole PDF entitlement
pending operator review. Validate the gross settled amount against the expected
price before the first paid transition; validate cumulative refunds/disputes
against the bound transaction, not against a browser-supplied amount. Multi-item
checkouts are deferred: one provider order per purchase simplifies this binding.

## Migration draft

The companion [SQL draft](drafts/paid-downloads.sql) creates the private bucket,
products, purchases and webhook receipts, plus explicit grants/RLS. It is outside
`supabase/migrations/`, begins a transaction and ends with **ROLLBACK**. It has not
been applied to any database. It intentionally fails on existing objects instead
of replacing tables, rows or bucket settings. This is a schema proposal, not a
production-ready webhook transaction implementation.

Products and receipts have no client access. Buyers may read only their purchases
and cannot create/update them. Server credentials remain in function secrets;
never use `VITE_*` variables, repository files or the browser. Store only the
normalized minimum receipt fields, not card details or raw provider payloads.
Auth-user deletion is restricted by purchase references in the draft; decide
account erasure, financial retention and anonymization before launch.

## Acceptance and rollout

After approval, first run the proposed migration in an isolated Supabase project
with a dummy PDF and two test users. Verify the following behavior against real
Postgres RLS and Storage, not just mocked SDK responses:

| Scenario | Expected result |
| --- | --- |
| Anonymous, expired/forged token or another buyer's purchase ID | No signed URL; 401 or indistinguishable 404 |
| Pending/refunded/chargeback/revoked purchase | No signed URL |
| Paid buyer, unavailable/unreviewed product or missing file | No signed URL |
| Paid buyer, reviewed available product | One 60-second URL; download succeeds, expiry prevents new requests |
| Direct Storage list/download/sign/upload with anon, buyer or ordinary admin JWT | Denied |
| Client purchase insert/update or product/receipt read | Denied; own purchase read only |
| Altered amount/currency/order/user/product, bad webhook signature or stale timestamp | No grant |
| Duplicate webhook, concurrent retries or refund before late payment event | One receipt/state change; revoked access stays revoked |
| Refund during signing or URL already issued | Future grants denied; documented short-lived URL limitation |
| Database/Storage/provider/limiter outage | No URL/grant; correct retry behavior and no secret-bearing logs |
| Existing free scores, karaoke and song pages | Existing access unchanged |

Audit the live database's complete permissive Storage policies before any upload:
an unrelated broad SELECT policy can defeat this design even when the new bucket
is private. The checked-in archive policy excludes `paid-scores`, but this is not
proof of production policy state. Check table default grants and deployed JWT-key
configuration too. Do not seed a paid product until the owner has approved that
corrected PDF's rights, price and licence. Confirm the selected provider's country,
merchant/payout support, webhook contract, refund behavior and tax handling during
provider selection; none is assumed in this design.

Only after isolated acceptance and explicit owner approval: promote the reviewed
SQL into a real migration, implement/test the two functions and checkout adapter,
install function secrets, upload an approved PDF privately, and enable one pilot
product. The owner separately approves the sales UI/publication. A shutdown first
disables checkout/signing and product availability, preserving purchase/receipt
history; do not drop tables, delete paid files or rewrite production purchases.

## References

Supabase documentation consulted 2027-01-01:

- [Private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals): private access requires authorization or signed URLs.
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control): server keys bypass RLS; signed URLs bypass subsequent policy checks.
- [Serving downloads](https://supabase.com/docs/guides/storage/serving/downloads): server-issued time-limited links.
- [Edge Function authentication](https://supabase.com/docs/guides/functions/auth): user and externally signed webhook authentication are distinct.
- [Storage signing keys](https://supabase.com/docs/guides/storage/security/signing-keys): emergency revocation has wider effects than one purchase.

Validation for this design: pglast 8.9 parsed all 17 SQL statements without
execution, including the terminal rollback. Repository typecheck, tests,
build/performance budgets and secret scan are recorded in the task result. No live entitlement, RLS,
provider or Storage acceptance is claimed; those require the isolated rollout.
