# StartUpRipple Frontend Revamp: React SPA served by Django

## Goals
- Replace the Bootstrap/Material Django templates with a modern, consistent React UI.
- Keep Django as the single deployable: it serves the API, the SPA shell, admin, emails, and Paystack callbacks.
- Ship in stages. Every phase is deployable, and pages that haven't moved yet keep working.

## Architecture

| Concern | Choice | Why |
|---|---|---|
| Build | **Vite + React 18 + TypeScript** in `frontend/` | Fast builds and HMR, typed API contracts |
| Styling | **Tailwind CSS v4** with our own component kit (`src/components/ui`) | One design system, no Bootstrap |
| Routing | **React Router** (browser history) | Clean URLs that match today's Django URLs, so links and SEO stay the same |
| Data | **TanStack Query** + a small `fetch` wrapper (CSRF-aware) | Caching, loading and error states |
| API | **Django REST Framework** at `/api/v1/…` in a new `apps.api` app | Serializers and permissions for about 100 endpoints |
| Auth | **Django session cookie + CSRF**, same origin | No tokens, and it works with impersonation, admin and the existing login |
| Serving | `spa` view renders `templates/spa.html`, which injects Vite manifest assets plus bootstrapped JSON (user, site settings) | One request to first paint |
| Deploy | `npm run build` outputs to `static/spa/` (committed) → `collectstatic` → WhiteNoise | Passenger/cPanel needs no Node on the server |
| Dev | `npm run dev` (Vite :5173) + `runserver` (:8000). `spa.html` loads from Vite when `VITE_DEV=1` | HMR during development |

### Migration strategy (strangler pattern)
- Each migrated URL is routed to `spa_view` in `ripple/urls.py`, ahead of the legacy view. Routes that aren't migrated yet keep their Django templates.
- Inside React, links to migrated pages use `<Link>`. Links to legacy pages use plain `<a href>`, which does a full page load.
- Paystack flows stay server-side: React calls `POST /api/v1/.../initialize`, then redirects to `authorization_url`. The existing Django callbacks verify the payment, then redirect back into an SPA route.
- `ProfileCompletionMiddleware` returns a JSON 403 `{code: "profile_incomplete"}` for `/api/` instead of a redirect.
- SEO: `spa_view` renders per-route `<title>`/OG meta on the server for public pages (home, project detail).
- Admin (Jazzmin), email templates and file exports stay in Django.

### Images
Free stock photos (Unsplash license) live in `frontend/src/assets/stock/`. They are placeholders and can be replaced 1:1. When CMS images exist (hero background, project images, etc.), those take precedence.

## Phases

| # | Scope | Pages |
|---|---|---|
| **0** | Foundation | Vite/React/TS/Tailwind scaffold, Django integration (spa view, manifest tag, dev HMR), DRF + `apps.api`, design tokens and UI kit, app shell (nav, footer, announcement bar, impersonation banner), auth context |
| **1** | Public discovery | Home, Projects list, Ventures list, Project/Venture detail, About |
| **2** | Auth & onboarding | Login, Signup, Password reset (4 pages), Email verification, Complete profile, Registration payment |
| **3** | Backer flows | Pledge/donate (Paystack), Investment proposal, My donations, My investments, Investment detail/refund |
| **4** | Founder | Dashboard, Create/Edit project (multi-step with uploads), My projects/ventures, Rewards/Updates, Pending investments, Withdrawals (request/list/detail) |
| **5** | SRT partner portal | Partner dashboard, Become partner, Buy tokens, Withdraw, Ventures, Invest/Modify, Investments, Transactions (exports stay Django), Partner profile |
| **6** | Content & programs | Contact, Legal pages, Team, Testimonials, Incubator (page/apply/thank-you), Sponsorship, LMS (home/dashboard/module/lesson/deliverables) |
| **7** | Staff | Superadmin analytics, SRT analytics, Pending purchases, Founder withdrawal sync |
| **8** | Cleanup | Remove dead templates and Bootstrap/crispy, 404/500 in React, performance (code splitting, image sizes), accessibility pass |

## Phase checklist
Each phase follows the same steps:
1. Build API endpoints and serializers, with tests.
2. Build the React pages.
3. Switch the URLs to `spa_view`.
4. Click through manually against the dev DB.
5. Build and commit `static/spa/`.

## Development workflow

```bash
# one-time
cd frontend && npm install

# day-to-day: two terminals
echo "VITE_DEV_SERVER=http://localhost:5173" >> .env     # use Vite + hot reload
DJANGO_SETTINGS_MODULE=ripple.settings.development env/bin/python manage.py runserver
cd frontend && npm run dev

# before committing / deploying (remove VITE_DEV_SERVER from .env to test the built bundle)
cd frontend && npm run build        # writes static/spa/ — commit it
```

Always open the site through Django (`localhost:8000`), never through `:5173`, so the session cookie, CSRF and the bootstrapped state all work.

**Adding a page to the SPA:**
1. Add the API view to `apps/api/views.py` and `apps/api/urls.py`, with tests in `apps/api/tests.py`.
2. Add the path to `spa_urlpatterns` in `ripple/urls.py`.
3. Add the route to `frontend/src/App.tsx`.
4. Add the pattern to `SPA_PATTERNS` in `frontend/src/components/ui/SmartLink.tsx`.
5. Optionally, add server-rendered meta in `apps/core/spa.py`.

**Deploying:** run `pip install -r requirements.txt` (adds `djangorestframework`), then `collectstatic` as usual. The server doesn't need Node.

## Status
- [x] Phase 0: Foundation
- [x] Phase 1: Home, Projects, Ventures, Project/Venture detail, About (Contact, Incubator, Sponsorship and legal pages move in Phase 6)
- [x] Phase 2: Login, signup (both steps), password reset (all four pages), complete profile, registration fee payment
  - Shared logic moved to `apps/accounts/services.py`, used by both the legacy views and the API
  - Django flash messages show as toasts in the SPA
  - Anonymous write endpoints enforce CSRF (`apps/api/utils.enforce_csrf`)
  - Fixed: welcome-email verification links were always rejected (token generator mismatch)
  - Fixed: a failed registration payment no longer blocks retrying until the registration expires
- [x] Phase 3: Backer flows
  - Donate/invest checkout (`/projects/<id>/pledge/`, `/projects/<id>/invest/`), My donations, My investments with in-page refund request. All login-required server-side, plus a client `RequireAuth` guard.
  - Paystack calls live in `apps/payments/paystack.py`; donation/investment/refund logic lives in `apps/projects/services.py`, shared by the legacy views and the API.
  - Paystack callbacks and the legacy refund POST stay as Django views; their flash messages show as toasts in the SPA.
  - New validation: minimum $1, reward minimum, investment term min/max (enforced server-side), and the checkout blocks founders from investing in their own venture upfront.
- [x] Phase 4: Founder
  - Dashboard (`/accounts/dashboard/`, role-aware for founders, investors and donors; partners still go to `/srt/`), My listings, create/edit listing (5 steps, TipTap rich-text editor, inline rewards, inline new category, delete), post update, investments to review, withdrawals (list, request with live bank-account name lookup, detail with cancel).
  - Founder pages are server-guarded by `spa_founder_only`; `/funding/withdrawals/staff/` and the POST-only legacy routes (approve/reject/cancel/delete) stay on Django views.
  - Shared logic: `apps/projects/services.py` (review_investment, deletion_blocker), `apps/funding/services.py` (balances, submit_withdrawal).
  - Security: rich text is sanitized with `nh3` (`apps/core/sanitize.py`) on save and when served by the API. Legacy Django templates that render `|safe` are not covered yet (Phase 8).
  - Safety: listings that have received money can't be deleted or switch type (deleting used to cascade-delete donations).
  - Fixed: slugs for long titles overflowed the 50-character column; every full page load restored the previous page's scroll position.
  - Founder pages are code-split; the rich-text editor (~130 kB gzipped) only loads there.
- [x] Phase 5: SRT partner portal
  - Become partner (public page, logged-out visitors get a login prompt), overview, buy tokens, invest (venture list with filters, invest page with a live return quote), my investments, investment detail with early/partial withdrawal, transactions, cash out, token withdrawals (list, detail with cancel), partner profile. All under a shared dark portal header with tabs.
  - Pages are server-guarded by `spa_partner_only` (non-partners go to `/srt/become-partner/`) and a client `RequirePartner` guard. Routes that used to take POSTs (`/srt/withdraw/`, `/srt/projects/<id>/invest/`, `/srt/investments/<ref>/modify/`, `/srt/become-partner/`) use `spa_get`: GET serves the SPA, other methods still reach the legacy view.
  - Stay on Django: the Paystack callback, CSV/Excel exports, staff pending purchases, and the old admin-created Venture pages under `/srt/ventures/` (9 rows, no investments; the menu and footer now link to `/srt/invest/` instead).
  - Shared logic in `apps/srt/services.py`, used by the legacy views, the API and `process_matured_investments`. Every balance change runs in a transaction with the account row locked.
  - Fixed (money): investing only locks tokens, but early withdrawal and maturity added the whole payout back to the balance, so partners gained the principal a second time. Early withdrawal now costs only the penalty and maturity credits only the profit. Early withdrawal also crashed for project investments and never reduced the venture's SRT raised.
  - Fixed: tokens in a pending cash-out request could still be invested; the token-purchase finaliser now locks rows so the callback and the cron can't both credit a purchase; the project page offered SRT investment only when `srt_enabled` was set, unlike the legacy page, which allowed it on every approved venture.
- [x] Phase 6: Content & programmes
  - Contact (with FAQs and a Google Maps embed rebuilt from the admin's code, Google hosts only), team, testimonials, legal pages (with contents sidebar), LaunchPadi page, 4-step application form, sponsorship page with enquiry form, thank-you pages, and the LaunchPadi course: home, dashboard, week, lesson.
  - Public forms are CSRF-protected, rate-limited to 20 posts an hour per IP (`public_form` throttle) and have a honeypot field.
  - Course pages are server-guarded by `spa_lms_only` (same access rule as before: an enrollment or an application). Locked weeks show a message instead of redirecting.
  - Stay on Django: `/cms/contact/ajax/`, `/sponsorship/inquire/`, `/lms/enroll/`, `/lms/deliverable/<id>/submit/` (old POST targets, now using the shared rules), and the cookie policy placeholder template (it isn't in the CMS yet; `spa_legal` falls back to the template whenever a document is missing).
  - Shared logic: `apps/lms/services.py`.
  - Fixed: the legal page types were renamed in January without migrating the rows, so the site showed generic placeholder policies (one governed by US law) instead of your own. Migration `cms.0012` renames the rows.
  - Fixed: deliverables could be submitted for locked weeks or by users without course access, and any file type was accepted; pitch decks weren't checked for type or size despite the "PDF, max 10MB" hint. CMS rich text on the Home, About and Team endpoints is now sanitized too.
- [x] Phase 7: Staff pages
  - Platform analytics (with sign-up date range), SRT economy, unconfirmed token purchases (confirm one / check all with Paystack), founder payouts (check transfers with Paystack). Tabs link the four; rows link to their Django admin pages.
  - Guard: `spa_staff_only` on the server, `RequireStaff` in the app. API under `/api/v1/staff/`, `IsAdminUser`.
  - Shared logic: `apps/core/analytics.py` (both analytics pages), `srt.services.staff_confirm_intent` / `staff_clean_up_intents`. The legacy templates and POST URLs still work on top of them.
  - Charts are hand-drawn SVG (no chart library): single-hue bars with empty days filled in, hover tooltips and a table view.
  - Fixed: platform analytics counted token purchases with status `completed`, which never exists (they're `successful`), so SRT revenue and tokens purchased always showed 0.
  - The payouts page now also lists `pending` requests, so everything waiting on staff is in one place. Bank account numbers stay in admin.
- [x] Phase 8: Cleanup
  - New React account page (`/accounts/profile/`, `/accounts/edit-profile/`): details, founder/investor profile, photo, change password (new), resend verification email. API under `/api/v1/account/`.
  - Security: the old profile form let users change their own email and account type. Account type changes skipped role rules, and since LaunchPadi access is matched by email, an email change could take over another applicant's course access. Both are now locked (support changes them). HTML emails escape their variables again (`autoescape off` let an applicant's name inject links into the approval email).
  - Removed 64 unreachable legacy views and 85 templates, `base.html`, Bootstrap, crispy-forms, the old static CSS/JS and the stray pre-restructure `projects/` package. Every app URL the SPA answers now points at `spa_alias` (kept only so `reverse('app:name')` works); `spa_get` is gone, and a POST to an SPA page (an old cached form) redirects back with "please try again".
  - Retired endpoints: `cms/contact/ajax/` (410) and `sponsorship/inquire/` (redirect). They saved submissions without the API's spam protection. The admin-created SRT Venture pages redirect to `/srt/invest/`; nothing linked to them.
  - Legal pages: SPA when published in the CMS, else 404. `cms.0013` seeds an accurate cookie policy (the old placeholder described Google Analytics and product sales).
  - Errors: 404 renders the React app with a 404 status (`spa_not_found`); 500, 403 and CSRF failures use `templates/standalone.html` (inline CSS, no DB) like the impersonation confirm page.
  - Performance: secondary routes lazy-load; React/router/Query in a cached `vendor` chunk with `modulepreload`. Main bundle 497 kB → 94 kB. Stock photos converted to WebP (2.1 MB → 0.8 MB); hero images `fetchPriority="high"`, thumbnails lazy.
  - Accessibility: skip link, route announcer (updates `<title>`, announces the page, moves focus to content on navigation), reduced-motion support, heading order fixes, hints/errors linked with `aria-describedby`, focus moves to the first invalid field on the account form.
  - Fixed: `cleanup_expired_registrations` imported from the uninstalled `projects` package and always crashed.

The revamp is complete: every page a visitor, founder, backer, partner, student or staff member sees is React. Django still renders only the emails, the error pages, the impersonation confirmation and the admin.
