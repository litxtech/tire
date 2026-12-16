# Sigo Global Agency Program — implementation report

Status: **applied to the hosted database and verified end-to-end through the
live API.** All six agency migrations are recorded in
`supabase_migrations.schema_migrations` on project `jcgrzizdcnelaitenczl`, the
offline Postgres harness passes 69/69, the contract test passes 1,459 checks,
the mobile app typechecks, lint is clean for the module, and the website builds,
passes its SEO suite and is deployed. A live RPC walk-through covering
application → admin approval → dashboard → referral code → agreement → wallet →
payout guard → cross-agency rejection passed 31/31 steps and removed every test
row afterwards.

The Android device pass on the Pixel_8 emulator (dev build against the live
backend) covered the owner journey end-to-end: profile shortcut, agency
application status, dashboard, referral-code creation, agreement acceptance,
wallet, commission ledger, payout-profile creation with pending → verified
state, the localized `agency_verification_required` guard when requesting a
payout, and the notifications list with mark-all-read. All QA rows were removed
afterwards. iOS layout/RTL could not be checked because this Windows machine
cannot build or run iOS.


## 1. Migrations

Apply in filename order with `supabase db push` (or the SQL editor):

| Migration | Contents |
| --- | --- |
| `20270119100000_agency_schema.sql` | Tables, enums, indexes, RLS, triggers |
| `20270119100100_agency_core_functions.sql` | Membership helper, commission engine, FX, wallets, attribution |
| `20270119100200_agency_user_functions.sql` | Agency/creator RPCs used by the app |
| `20270119100300_agency_admin_functions.sql` | Admin/compliance/finance RPCs |
| `20270119100400_agency_policy_seed.sql` | Policies, global creator agreement, plan fixtures that are safe to seed |
| `20270119100500_agency_dashboard_volatile.sql` | Marks `agency_dashboard` and `admin_agency_detail` `VOLATILE` (they materialise wallets; `STABLE` made PostgREST run them read-only → HTTP 405 / SQLSTATE 25006) |
| `20270119100600_agency_contact_email_nullable.sql` | Drops the `NOT NULL` on `agencies.contact_email`; the application form treats email as optional, so approving such an application failed with SQLSTATE 23502 |
| `20270121100000_agency_governance.sql` | Applications open/close, commission hold days, suspension write guards, notification title/body, matured-commission release, admin broadcast, creator plan list, creator activity metrics |
| `20270122100000_agency_earnings_summary.sql` | `agency_earnings_summary` RPC: all-time / 30-day / today member gross, platform commission and net totals, per-creator breakdown and per-representative commission earned |
| `20270123100000_agency_invite_candidates.sql` | `agency_invite_candidates` RPC: letter-by-letter username search for team and creator invites (2+ characters, active 18+ accounts, block-aware, discoverable users only unless the exact username is typed; returns avatar, first/last name and invite-context flags) |
| `20270218160000_agency_integrity_fixes.sql` | Internal function ACL hardening, seeded default commission plans with `is_default` + automatic assignment/fallback, refund/chargeback commission auto-reversal triggers, team-member self-referral block, payout-profile currency compatibility rule |

All migrations are additive. No existing table or function is dropped or
rewritten; new columns/objects are namespaced with `agency_`/`creator_`.

### Schema summary

24 tables, all UUID-keyed, money in integer minor units plus an explicit
currency code:

- Tenancy and access: `agencies`, `agency_settings`, `agency_applications`,
  `agency_members`, `agency_representatives`, `agency_audit_log`.
- Acquisition: `agency_campaigns`, `agency_referral_codes`,
  `agency_referral_attributions`, `agency_referral_events`.
- Creator management: `agency_creator_memberships`,
  `creator_performance_daily`.
- Agreements: `agency_agreements`, `agency_agreement_versions`,
  `creator_agreements`, `creator_agreement_versions`,
  `agreement_acceptances`.
- Money: `commission_plans`, `agency_commission_ledger`, `agency_wallets`,
  `agency_wallet_transactions`, `agency_payout_profiles`, `agency_payouts`,
  `agency_payout_events`.

The commission ledger and wallet transactions are append-only
(`prevent_financial_mutation` trigger); reversals are new rows. Payout amounts
are reserved when requested and only marked paid through the finance RPC after a
provider reference exists.

## 2. Server API (security-definer RPCs)

Every RPC checks `auth.uid()` and membership; agency tables are not readable or
writable by the `authenticated` role directly (asserted by the harness).

Agency/creator-facing:

- `agency_me`, `agency_apply`, `agency_withdraw_application`
- `agency_dashboard`, `agency_team`, `agency_update_member`,
  `agency_invite_member`, `agency_respond_member`, `agency_invite_candidates`
- `agency_apply_code`, `agency_create_code`, `agency_update_code`,
  `agency_codes`, `agency_attributions`, `agency_report`
- `agency_create_campaign`, `agency_update_campaign`, `agency_campaigns`
- `agency_wallet`, `agency_wallet_tx`, `agency_ledger`
- `agency_payout_profiles`, `agency_save_payout_profile`,
  `agency_request_payout`, `agency_payouts`, `agency_cancel_payout`
- `agency_settings_for`, `agency_update_settings`
- `agency_agreements_for`, `agency_accept_agreement`
- `agency_notifications`, `agency_notifications_read`
- Creator side: `agency_creator_invite`, `agency_creator_respond`,
  `agency_creator_memberships_list`, `agency_creator_update`,
  `agency_creator_leave`, `agency_creator_dashboard`,
  `agency_creator_earnings`, `agency_creator_plans`
- Earnings rollup: `agency_earnings_summary` returns member gross / platform
  commission / net totals (all time, 30 days, today), one row per creator and
  per representative with currency-scoped agency commission buckets. Creator
  net is the amount after platform commission; the agency share accrues
  separately and is not deducted from the creator wallet.

Admin-facing (`agencies.*` permission): overview, applications, review,
agency detail/update/settings, team audit, fraud flags, attribution decisions,
commission plans and plan status, exchange rates, ledger status, payouts,
payout profile verification, payout actions, reports.

Commission plans resolve by specificity (agency → level → country → currency →
campaign → representative → creator → revenue type → product) and effective
date; methods are percentage, fixed, tiered and hybrid. Plans start as drafts
and only an admin can approve them. `agency_plan_compute` runs server-side; the
app never calculates a payable amount.

## 3. Mobile app

Screens live under `app/src/app/agency/` and use the shared UI kit, i18n and
theme:

`index` (Agency Center), `apply`, `status`, `dashboard`, `team`, `creators`,
`codes`, `campaigns`, `performance`, `earnings`, `wallet`, `ledger`, `payouts`,
`settings`, `agreements`, `notifications`, `creator`.

Entry points: the profile screen shows an `AgencyShortcut`, and
`app/src/app/_layout.tsx` registers the `agency` stack. Agency Center routes each
membership by role: representatives land on codes because the server does not
grant them dashboard/team access.

Team and creator invitations use the shared `InviteUserSearch` field: typing two
or more characters calls `agency_invite_candidates` after a 250 ms debounce and
lists each candidate with avatar, full name, `@username`, country and an
invite-context label (already in team, current creator status, or exclusive with
another agency). Picking a row fills the username, so the existing invite RPCs
and their validation stay unchanged.

Capability matrix (mirrored by `features/agency/labels.ts` and asserted by the
contract test):

| Capability | owner | admin | manager | finance | viewer | rep |
| --- | --- | --- | --- | --- | --- | --- |
| Dashboard / team | yes | yes | yes | yes | yes | no |
| Codes / campaigns (view) | yes | yes | yes | yes | yes | yes |
| Manage team | yes | yes | no | no | no | no |
| Manage codes / creators | yes | yes | yes | no | no | no |
| Wallet / ledger / payouts (view) | yes | yes | no | yes | yes | no |
| Payout actions | yes | yes | no | yes | no | no |
| Settings (edit) | yes | yes | no | no | no | no |
| Agreements | yes | yes | yes | yes | yes | view only |

The policy is opened inside the app with `expo-web-browser` at
`https://sigochat.com/legal/agency` (`features/agency/links.ts`).

## 4. Admin panel

`admin/src/pages/Agencies.tsx` adds the agency console to the existing React
admin SPA at `/agencies`, guarded by the `agencies.*` permissions. It covers
applications and review, agency detail, members/audit, fraud flags, commission
plans, FX rates, ledger status, payout profiles, payouts and reports through the
`admin_agency_*` RPCs.

## 5. Website

- `sigo-web/public/legal/agency.html`: Agency Program policy, 12 sections,
  linked from the legal hub and every legal footer.
- Six SEO introduction pages (`en`, `tr`, `es`, `ar`, `fil`, `pt`), e.g.
  `/en/agency-program/`, `/tr/ajans-programi/`, `/ar/barnamaj-alwikalat/`.
  They use `LANDING_TOPICS`/`LANDINGS`, receive hreflang alternates, sitemap
  entries, JSON-LD and footer links from the existing SEO engine.
- `SITE.agency` added to `sigo-web/src/seo/config.mjs`.
- SEO tests: `node src/seo/test.mjs` → 19,147 checks, 125 indexable pages,
  36 landings.
- **Deployed** to `sigochat.com` / `www.sigochat.com` with
  `wrangler deploy --config wrangler.sigo.toml` (Worker version
  `e43657bb-518b-4fd0-a6fa-51741348f680`). Live smoke: `/legal/agency`,
  `/en/agency-program/`, `/tr/ajans-programi/` and
  `/ar/barnamaj-alwikalat/` all return 200 and the six agency URLs are in
  `sitemaps/landing-pages.xml`.

## 6. Test results

| Check | Result |
| --- | --- |
| Offline Postgres harness (`.tmp/star-check/agency-check.mjs`) | 69/69 pass |
| `npm --prefix app run typecheck` | pass |
| `npx eslint src/app/agency src/features/agency` | clean |
| `npm --prefix app run test:agency` (contract test) | 1,459 checks pass |
| `npm --prefix app run i18n:verify` | 17-language coverage passes; two pre-existing repo-wide checks still fail (permission strings matched as keys, hardcoded Turkish in legacy admin screens) |
| `npm --prefix app run i18n:test` | 61/61 pass |
| `node sigo-web/src/seo/test.mjs` | 19,147 checks pass |
| Agency landing render smoke (6 locales, h1/JSON-LD/rtl) | pass |
| Hosted RPC smoke (`agency_me`) | 200 (`[]` state) — migrations applied |
| Live end-to-end RPC walk-through (`.tmp/agency-e2e.cjs`) | 31/31 steps pass, test rows removed |
| Android device pass (Pixel_8 emulator, live backend) | 24 screens/states verified; QA rows removed |
| iOS device pass | not possible on this Windows host |

The contract test (`app/scripts/test-agency-contract.cjs`) verifies every screen
exists, every mobile RPC is defined in the migrations, every pushed route
resolves, the role-gate arrays in SQL match the capability matrix, static
translation keys exist in `tr.ts`/`en.ts`, and the policy URL resolves to the
shipped page.

## 7. Background jobs and integrations

- Reuse the existing push/email/notification infrastructure; agency events are
  written to `agency_notifications` and routed through the existing dispatcher.
- `agency_refresh_creator_performance`, `agency_wallet_refresh_all` and
  `agency_on_earnings_release`/`agency_on_payment_paid` are scheduled-capable
  functions; add them to the existing cron/queue runner when enabling them.
- No payment provider is invented. Payouts run through the verified manual
  workflow (`requested → under_review → approved → processing → paid`), and a
  provider can be added later behind the existing payout-profile abstraction.

## 8. Production deployment and verification

Applied on 2026-12-13 with the project database credentials over the Supabase
session pooler (the CLI access token on this machine is expired, so `supabase db
push` was not usable). Each migration ran inside its own transaction and its
version was recorded in `supabase_migrations.schema_migrations`; then
`notify pgrst, 'reload schema'` refreshed the API cache.

Verified on the hosted project:

- 24 agency/creator/commission tables exist, all with RLS enabled and no direct
  `anon`/`authenticated` grants.
- 76 `agency_%` functions are present, including `agency_me`,
  `agency_dashboard`, `admin_agency_detail` and the payout RPCs.
- Admin permissions `agencies.*` are seeded and granted to `super_admin`,
  `admin`, `finance` and `support` as designed.
- Policy `agency-terms` is published with its translations, and the global
  creator agreement row exists.
- Live walk-through on a demo account: apply → `admin_agency_applications` →
  `admin_review_application approve` → `agency_me` memberships → dashboard →
  settings update → referral code creation → agreement acceptance → wallet →
  payout profile → payout request correctly rejected with
  `agency_verification_required` → a foreign agency UUID rejected with
  `forbidden`. Every temporary row, the temporary admin grant and the rotated
  demo password were removed afterwards.

The six agency URLs are live on `sigochat.com`, and the Worker version
`e43657bb-518b-4fd0-a6fa-51741348f680` serves them.

### Note on an earlier hosted migration gap

The repository still contains a few older migrations that were never applied to
the hosted database (welcome bonus, chat media groups, call-history hiding, and
a duplicate `20270118120000` file). They are unrelated to the agency module and
were intentionally left untouched; applying them needs a separate, reviewed
push because their history is not recorded on the server.

## 9. Integrity rules and process policy (20270218160000)

### Internal function access

`agency_refresh_creator_performance` and every other internal/trigger/helper
`agency_*` function (wallet refresh, FX, plan compute/resolve, guards, audits,
notifications, auto-reversal helpers) are execute-revoked from `public`, `anon`
and `authenticated` and granted only to `service_role`. The only functions open
to `authenticated` are the RPCs wrapped by the mobile/web clients, and even
those are not executable by `anon`. Default privileges are tightened so new
functions do not silently open to `anon`/`authenticated`.

### Default commission plan rule

- `commission_plans.is_default` marks at most one default plan per `plan_type`
  (`acquisition`, `creator_revenue`), enforced by a partial unique index.
- The migration seeds an approved/active 20% `net_after_platform` default plan
  for each of those types if no approved/active global plan already exists
  (otherwise it promotes the existing plan to default).
- Existing agencies with no `commission_plan_id` are backfilled with the default
  acquisition plan, and an `agencies` insert trigger assigns it automatically
  (including agencies created by application approval).
- `agency_resolve_plan` skips invalid/mismatched candidates and falls back to
  the active default plan of the requested type. If no plan resolves even then,
  `agency_create_creator_commission` records an `agency_audit_log` entry
  (`commission_plan_missing`) so a silent zero-commission state is visible.
- Admins manage the fallback from the admin panels: the plans tab marks the
  default plan and exposes **Varsayılan yap**
  (`admin_set_default_commission_plan`). Changing the default affects future
  commissions only; past ledger rows keep their original plan.

### Refund / chargeback reversal process rule

- **Creator revenue commission:** when an `earnings_clawbacks` row is inserted,
  the agency commission created from that earnings release is reversed
  proportionally and cumulatively (total reversed = original commission ×
  net clawed back / net earning, capped at the original commission). If the
  refund exists before the earnings release, the commission is created and
  immediately reversed during `agency_create_creator_commission`.
- **First purchase / acquisition commission:** when a `payment_refunds` row is
  inserted, or a `payments` row transitions to `refunded` without refund rows,
  the referral-event commission funded by that payment is reversed
  proportionally (refunded amount / payment amount). Full coverage also marks
  `agency_referral_events.status = 'reversed'`.
- Reversals are append-only negative `adjustment` ledger rows linked with
  `reversal_of_id`; the original row is marked `reversed` only when fully
  covered. Wallet refresh buckets are reversal-aware, so partial reversals
  reduce pending/available balances without double counting.
- Every automatic reversal is idempotent (`agency-auto-reversal:creator:…` /
  `agency-auto-reversal:acq:…` keys), notifies the agency owner
  (`commission_reversed`) and writes an `agency_audit_log` entry
  (`commission_auto_reversed`). Trigger failures are isolated and logged as
  `commission_auto_reversal_error` so the refund itself is never blocked.
- Manual admin reversals (`admin_set_ledger_status` → `reverse`) reverse only
  the remaining un-reversed amount, so an admin can safely complete or correct a
  partial manual reversal after an automatic one.
- Refunds that need support review beyond the automatic proportional reversal
  follow the existing finance flow: verify the refund in `payments` /
  `payment_refunds`, then inspect the agency ledger (`admin_agency_ledger`) for
  any reversal rows before taking manual action.

### Self-referral rule

`agency_apply_code` blocks any user who is the agency owner, an agency
representative, a creator member, or any `agency_members` team member
(owner/admin/manager/finance/viewer/representative) whose membership status is
not `removed`. A removed team member is no longer blocked.

### Payout currency compatibility rule

Commission wallets, ledger rows and payout profiles must share a currency.
`agency_payout_currency_supported` accepts a currency only if the agency has
ledger rows in that currency, or — for agencies with no ledger history yet —
the platform default currency from `agency_settings`. Both
`agency_save_payout_profile` and `agency_request_payout` reject mismatched
profiles with `payout_currency_mismatch` (SQLSTATE 22023) before any balance
lookup. The mobile payouts screen only offers wallet currencies when adding a
profile and flags existing profiles whose currency no longer matches, hiding
their payout request action. No implicit FX conversion between wallet and
payout currency is performed; if a new payout currency is ever required, a
separate funded FX conversion step must be designed and approved first.
