# Stripe sandbox checkout

Apply [stripe-sandbox.sql](../apps/web/supabase/stripe-sandbox.sql) in the Supabase SQL Editor for the environment you use to test billing. Sandbox subscriptions are stored separately from any future live access.

Set these server-side variables in `apps/web/.env.local` or in the Vercel Preview environment.

| Variable | Value |
| --- | --- |
| `PREMIUM_PAYWALL_ENABLED` | `true` to test the paywall and new checkout. Leave unset for free access. |
| `STRIPE_SECRET_KEY` | Sandbox API secret beginning with `sk_test_` |
| `STRIPE_PRICE_ID` | Sandbox recurring price beginning with `price_` |
| `STRIPE_WEBHOOK_SECRET` | Signing secret beginning with `whsec_` from the endpoint or local listener that sends the events |
| `STRIPE_APP_URL` | Exact test site origin, such as `http://localhost:3000` |

For local testing, run the Stripe CLI listener.

```sh
stripe listen --events customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed --forward-to localhost:3000/api/billing/webhook
```

For a deployed preview, register `/api/billing/webhook` in the sandbox with the same event list. Stripe must be able to reach that endpoint without signing into the app or Vercel. Use the deployed endpoint's signing secret for that preview.

Sign in and open **Premium subscription** on `/account`. Complete Checkout with [Stripe test card details](https://docs.stripe.com/testing). After the webhook is delivered, refresh the Account page and verify that Sandbox Premium is active. Cancel the test subscription immediately in the Stripe Dashboard and verify that a subsequent refresh shows inactive. Also verify that granting access requires successful billing events even if you open the return URL directly.

Before deploying the web measurement features, apply the **Optional measurement weights and photo estimates** block in [setup.sql](../apps/web/supabase/setup.sql) through the Supabase SQL Editor. Existing height-only and weight entries remain valid.

Open **Growth rate and BMI** from a child's History. The latest same-day height and weight screening is available to signed-in users. Sandbox Premium unlocks the comparison across dates and the on-demand AI explanation. Explanations use the existing server-side `OPENAI_API_KEY` and shared AI usage limits.

Open **Measure from photo** from a child's History. Use a synthetic test image with the top and base of an upright reference and the top and base of a taller target at the same floor level. Mark all four points, review the estimate, and save it. History and CSV identify the entry as a photo estimate. The browser keeps the image locally, and the server stores the confirmed height and date. Photo estimates stay out of growth-rate and BMI calculations.
