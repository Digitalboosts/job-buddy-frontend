# Next.js

A modern Next.js 15 application built with TypeScript and Tailwind CSS.

## 🚀 Features

- **Next.js 15** - Latest version with improved performance and features
- **React 19** - Latest React version with enhanced capabilities
- **Tailwind CSS** - Utility-first CSS framework for rapid UI development

## 🛠️ Installation

1. Install dependencies:
  ```bash
  npm install
  # or
  yarn install
  ```

2. Start the development server:
  ```bash
  npm run dev
  # or
  yarn dev
  ```
3. Open [http://localhost:4028](http://localhost:4028) with your browser to see the result.

## 📁 Project Structure

```
nextjs/
├── public/             # Static assets
├── src/
│   ├── app/            # App router components
│   │   ├── layout.tsx  # Root layout component
│   │   └── page.tsx    # Main page component
│   ├── components/     # Reusable UI components
│   ├── styles/         # Global styles and Tailwind configuration
├── next.config.mjs     # Next.js configuration
├── package.json        # Project dependencies and scripts
├── postcss.config.js   # PostCSS configuration
└── tailwind.config.js  # Tailwind CSS configuration

```

## 🧩 Page Editing

You can start editing the page by modifying `src/app/page.tsx`. The page auto-updates as you edit the file.

## 🎨 Styling

This project uses Tailwind CSS for styling with the following features:
- Utility-first approach for rapid development
- Custom theme configuration
- Responsive design utilities
- PostCSS and Autoprefixer integration

## Landing page free-plan CTAs

The home-page “Start for free” CTAs, including the fixed mobile button, navigate
to `/dashboard`. Existing dashboard authentication still applies: signed-out
visitors are redirected to `/login`, and authenticated visitors without a resume
are sent to onboarding. Login continues to the dashboard after authentication.

CTA links include `data-cta-placement` attributes for navigation, hero, product,
pricing, and the mobile bar so a configured analytics provider can identify the
click placement. These attributes do not send analytics events on their own.

## Onboarding Chrome setup

Onboarding now has three steps: resume, job preferences, and Chrome extension setup.
Preferences are saved before the extension step. Connection detection runs automatically
through the extension messaging bridge, on focus/visibility and at 3-second intervals
(1.5 seconds while waiting for installation). Checks never overlap within a mounted
step and stop after connecting or leaving it. A real PING reply reveals the animated
success panel; a URL parameter or closing the store never marks the browser connected.
Users can install later and continue to the dashboard. The current onboarding step
is kept in the URL so a reload after installation returns to Chrome setup.

The store link carries a random `jobbuddy_install_id` and `jobbuddy_return_to` URL;
the original page keeps the same `install_flow`. The companion Chrome extension
**1.0.1** handles fresh installation by validating the target against its
`externally_connectable` origins, reloading/focusing that onboarding tab, then closing
only the matching store tab. If the original tab has closed, it creates a replacement.
Chrome Web Store isolates its opener, so this requires the extension-side handler,
not website `window.close()`. Upload the companion 1.0.1 release to the Web Store
before expecting this automatic return with public installations. Add production
origins to the extension manifest before publishing for a different domain.

The bridge checks the published extension (`obeaafndjmgcjkildmfkbbpjbbklfamp`) as
well as an optional `NEXT_PUBLIC_LINKEDIN_EXTENSION_ID` for local development.
After a successful check, the responding ID is reused for dashboard messages and
remembered in session storage for this browser tab.

## Applied Jobs persistence

Confirmed extension submissions are saved by `AppliedJobsSync` in the authenticated
app layout, including when the user switches from the dashboard to Applied Jobs.
The client sends `POST /api/jobpilot/jobs/applied/` with `{ jobs: [job] }`, one job
per request, and Bearer
authentication. The proxy forwards it to the configured backend's `/jobs/applied/`;
the default backend is `http://20.244.10.52:9090/ehatech/jobbuddy`.

A first-time GET 404 is treated as an empty collection so it cannot block the first
POST. Other API errors remain visible. Failed saves are queued in browser storage
per user and retried while an authenticated app page is open,
including after a reload or clearing collected jobs. Retries preserve the original
application time; existing saved jobs are not posted again. Confirmed success in
`applicationState` is supported even when the extension did not update its job row.
Saving emits an event to refresh the Applied Jobs table and dashboard statistics.
The browser must reopen the app to retry work queued when all app tabs are closed.

Successful saves replace usage with the backend's `usage` response. A 429 retains
the unsaved job, updates usage from the error body and pauses quota retries until
the server reset time or a refreshed positive allowance after upgrading.

## Plans, usage and checkout

`GET profile/` is the source for the current plan, expiry, day/week/month usage and
`can_apply`. Login refreshes it, and every search batch, match and individual apply
refreshes it again. Free users can apply within their allowance without paying.
Requested batches are capped by the server allowance; `null` is unlimited and zero
blocks applying with the reset time shown in India time. Failed usage requests do
not allow applying with an assumed unlimited allowance. An application confirmation
is saved before starting the next application, and allowance is never decremented
locally. Dashboard usage and the Applied Jobs table refresh after saving.

Pricing and billing read `GET subscription/plans/?status=active`. Prices in this
catalog are **rupees**; Razorpay order amounts are **paise**. The removed
`subscription/plan/` and old `subscription/` status endpoints are no longer called.
Free has no checkout. Billing offers paid plans and only more expensive upgrades
for a paid user, using the catalog to compare prices. The chosen numeric plan ID is
sent as `{ plan_id: id }` to `POST subscription/order/`. Razorpay gets the returned
key, order ID, amount and currency unchanged. Payment verification still posts to
`subscription/subscribe/`, followed by a fresh profile request. Order errors support
retry, unavailable payments, and refreshing removed plans or changed subscriptions.

Regression checks: `node --test tests/*.test.cjs` (API/proxy, persistence, usage,
one-job saves, quotas, token changes, catalog prices and mocked payment verification).

## 📦 Available Scripts

- `npm run dev` - Start development server on port 4028
- `npm run build` - Build the application for production
- `npm run start` - Start the development server
- `npm run serve` - Start the production server
- `npm run lint` - Run ESLint to check code quality
- `npm run lint:fix` - Fix ESLint issues automatically
- `npm run format` - Format code with Prettier

## 📱 Deployment

Build the application for production:

  ```bash
  npm run build
  ```

## 📚 Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial

You can check out the [Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## 🙏 Acknowledgments

- Built with [Rocket.new](https://rocket.new)
- Powered by Next.js and React
- Styled with Tailwind CSS

Built with ❤️ on Rocket.new# JobBuddy
# linkedin-job-finder
