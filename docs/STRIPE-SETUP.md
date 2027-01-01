# Stripe setup (no coding needed)

Stripe is the company that takes card and bank payments for packages and event passes. This guide connects
Stripe to the **QA site** in **test mode**: Stripe's practice mode, where nothing is real. Test cards work, real
cards don't, and no money ever moves. You'll use it to try every payment screen before anything goes live.

> 🔒 **Golden rule:** never paste a Stripe key into a chat, email, or GitHub comment. You'll copy each one
> straight from Stripe into Vercel's settings screen. If a key ever ends up somewhere it shouldn't, tell me and
> we'll replace it ("roll" it) in Stripe.

**Live keys come later.** Real payments wait until every payment screen is built, you've checked them on the QA
site, and your accountant has answered about sales tax. The live site gets its own keys then, with a short guide
of its own. Until then, nothing on the live site can take a payment: the admin switches for card payment and
monthly payment stay off.

Plan on about 20 minutes. Do the steps in order.

---

## 1. Open your Stripe sandbox
1. Sign in at **dashboard.stripe.com** with your business's Stripe account.
2. From the account menu at the top left, pick the sandbox called **Field Command Events LLC sandbox**. A sandbox is
   Stripe's practice copy of your account, and this is the one Claude can look at to check your setup. If you also
   see one called "Test mode", don't use it: its keys and webhook are separate.
3. Stay in that sandbox for every step below. If the bar saying you're in a sandbox is gone, pick it again before you
   copy anything.

## 2. Copy the secret key into the QA website's settings
1. In Stripe (still in the sandbox): **Developers → API keys**.
2. Next to **Secret key**, click **Reveal test key**. It starts with `sk_test_`.
   If it starts with `sk_live_`, you're not in the sandbox: go back to step 1.
3. Click it to copy it.
4. In a new tab, open **vercel.com → fieldcommand-qa → Settings → Environment Variables → Add**:

   | Name | Value |
   |---|---|
   | `STRIPE_SECRET_KEY` | The `sk_test_…` key you just copied ⚠️ (turn on **Sensitive**) |

5. Click **Save**.

The QA site refuses a live key: if one were added by mistake, payments simply stay off there.

## 3. Tell Stripe where to send payment news (the webhook)
Stripe tells the site each time something happens (a payment went through, a card was declined, a monthly payment
was canceled). It sends these to one web address, called a webhook.

1. In Stripe (in the sandbox): **Developers → Webhooks → Add endpoint** (in newer screens: **Workbench → Webhooks →
   Create an event destination**, then pick **Webhook endpoint**).
2. **Endpoint URL:** `https://qa.fieldcommandevents.com/api/stripe/webhook`
3. **Events to send:** pick these twelve (type each name in the search box and tick it):
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed` (added with part 2: a bank payment that fails days later)
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `charge.refunded` (this one and the next three were added with part 3)
   - `refund.failed`
   - `charge.dispute.created`
   - `radar.early_fraud_warning.created`

   Later updates may ask you to tick a few more; their notes will say which.

   If Stripe asks for either of these, pick:
   - **Payload format** (or "style"): **Snapshot**. Stripe may recommend "Thin", but our site reads Snapshot.
   - **API version:** the newest one ending in `.endive` (`2026-12-16.endive`). Not one ending in `.preview`.
4. Click **Add endpoint** (or **Create destination**).
5. On the endpoint's page, find **Signing secret** and click **Reveal**. It starts with `whsec_`. Copy it.
6. Back in Vercel (**fieldcommand-qa → Settings → Environment Variables → Add**):

   | Name | Value |
   |---|---|
   | `STRIPE_WEBHOOK_SECRET` | The `whsec_…` signing secret ⚠️ (turn on **Sensitive**) |

7. Click **Save**.

## 4. Turn off Stripe's own customer emails
Our site sends its own receipts and payment emails, with the right dates and wording, so Stripe's would be doubles.

1. In Stripe (in the sandbox): **Settings → Customer emails** (under "Business").
2. Turn **off** "Successful payments" and "Refunds".
3. In **Settings → Billing → Subscriptions and emails**, turn **off** the emails about failed payments,
   expiring cards, and upcoming renewals.

## 5. Redeploy the QA site
1. In Vercel: **fieldcommand-qa → Deployments → ⋯** (on the newest one) **→ Redeploy**.
2. Wait for it to finish (about two minutes).

## 6. Check it worked
1. Open `https://qa.fieldcommandevents.com` and tap **QA tools** (bottom right).
2. Scroll to **Payments**. The line "Stripe's test keys aren't added yet" should be gone.
3. Tap **Monthly, paid and running**. When it says **Ready**, tap **Stripe test view**: Stripe opens on a
   made-up customer for your test account, with Visa ending 4242 and a monthly subscription.
4. In Stripe: **Developers → Webhooks →** your endpoint. The newest events should show a green **200**.

Tell me "Stripe test mode is set up" when it's done. If a step looks different from what's written here, send me a
screenshot of the screen (with no keys showing) and I'll point to the right button.

---

## Trying part 2: ordering and paying (QA site)
Do these once, before your first test order:

1. **Database:** run `supabase/migrations/20270320000000_stripe_orders.sql` in the QA site's Supabase SQL Editor.
2. **One more webhook event:** in Stripe (in the sandbox), open **Workbench → Webhooks →** your endpoint **→ Edit
   destination**, tick `checkout.session.async_payment_failed`, and save.
3. **Sales tax (optional; leave it for later if you like):** in Stripe (in the sandbox), open **Tax → Settings**, and
   add your head office address. Under **Registrations**, add **Texas**. This is practice mode: it registers nothing
   with the state.
4. **Turn it on:** on the QA site, open **Admin → Packages → Payments** and switch **Card payment** and **Monthly
   payment** on. Switch **Sales tax** on only if you did step 3. Leave all three off on the live site.

5. **Managed Payments off:** in Stripe, go to **Settings → Managed Payments** and turn off using it by default (in the
   sandbox now, and in the live account before payments start). It makes Stripe the seller, with its own tax and refunds.
6. **Bank account payments on:** in Stripe, go to **Settings → Payments → Payment methods** and turn on **ACH Direct
   Debit**. The site leaves out Klarna, Affirm, Cash App, and the rest, even if they're on there.
7. **Prices:** the QA site has its own prices. In **Admin → Packages**, check that every package and event pass has
   one. A package with no yearly price isn't offered on the order page.

Then place a test order:

1. On the QA site: **QA tools → Payments → Clear payments**, so your test account starts fresh.
2. Open **Account → Set up payment** (or **Choose a package**).
3. Pick yearly or monthly, and tap the button at the bottom. Stripe's page opens.
4. Pay with card `4242 4242 4242 4242`, any future date, any 3 digits, and any ZIP.
5. You land back on Account, which says what's on. The receipt is in the QA **Outbox**.

---

## Trying part 3: refunds, canceling, and a new card (QA site)
Do these once:

1. **Database:** run `supabase/migrations/20270321000000_stripe_self_serve.sql` in the QA site's Supabase SQL Editor.
2. **Four more webhook events:** in Stripe (in the sandbox), open **Workbench → Webhooks →** your endpoint **→ Edit
   destination**, tick `charge.refunded`, `refund.failed`, `charge.dispute.created`, and
   `radar.early_fraud_warning.created`, and save.
3. **Trying a declined card again:** in Stripe, go to **Settings → Billing → Subscriptions and emails** (or **Revenue
   recovery → Retries**). Set retries to end within **2 weeks**, and what happens after the last one to **leave the
   subscription past due**. Our site ends it after 14 days and tells the customer. Do this in the live account too,
   before payments start.

Then try each one. Before each, set the situation up again in **QA tools → Payments**. On **Account**, everything except
the card's main button is inside **Manage your package**: tap it to open the list.

1. **Cancel and get the month back:** set up **Monthly, paid and running**, then on **Account** tap **Cancel or get a refund** and check the package. If
   you haven't published anything, the button says how much comes back, and Account says when it went back. That
   situation's last charge is made up, so Stripe has nothing to refund. To see a refund in Stripe, use **Clear
   payments**, choose a package and pay monthly with a test card, then cancel: the payment shows **Refunded**.
2. **Cancel and keep the month:** publish an event first, then cancel. It names the event, and monthly stays on
   through its last day. **Restart monthly** brings it back.
3. **A declined card:** set up the card declined situation, then move the QA date **1 day ahead**, twice, so Stripe
   really tries the card and it fails. Then tap **Update card**, and pay with `4242 4242 4242 4242`. Account
   turns green and says what was paid. The **Outbox** has the emails, and their **Update card** button works without
   signing in.
4. **The 14 days running out:** set up the declined card again, and move the QA date ahead 7 days. The account moves
   to Free, and Stripe shows the subscription canceled.
5. **Canceling in the 14 days:** set up the declined card and move the QA date **1 day ahead**, twice, then cancel the package in **Cancel or get a refund**. The card says the package stays on
   through the 14th day, and nothing is owed. In Stripe, the unpaid invoice shows **Void**. Move the QA date past that day,
   and the account moves to Free.
6. **An event pass:** buy one from an event's Publish step, and don't publish it: the Publish step says a
   refund after that means canceling the event. On **Account**, check the pass in **Cancel or get a refund**. Buy it after the last
   situation you set up: a new situation clears the payment, and then there's nothing to refund.
7. **Receipts:** on **Account**, tap **All receipts**. A pass says which event it was for, even after a refund.

## Trying the refund list and canceling an event (QA site)
**Database, once:** two updates, one at a time and in this order: `20270322000000_event_canceled_status.sql`, wait for
"Success", then `20270323000000_cancel_events.sql`. Run together, the second one fails.

1. **Get a used month back:** pay monthly with a test card, publish a volunteer event for a later day, and sign up for it
   once from its public page. On **Account**, open **Cancel or get a refund**: it says to cancel the event first. Tap
   **Cancel** and the event's name, then finish. Account says the refund is on its way, and Stripe shows **Refunded**.
2. **Stop halfway:** do the same, but close the window after canceling the event. Account shows **Your refund isn't done
   yet**. Try **Cancel your refund**: the package stays on.
3. **A published pass:** buy a pass, publish its event, then cancel the event from the list. The pass comes back in full.
4. **What people see:** the **Outbox** has the emails, and the event's public link says it's canceled.
5. **Event settings:** under **Publishing and more**, **Cancel event** does the same, without the refund.

---

## What the QA tools do with Stripe
- **Situations** put your test account in a payment state (paid monthly, card declined, invoice overdue, and
  more). With the keys added, each one also makes a matching customer, test card, and monthly subscription in
  Stripe's test mode, on a **test clock**: a Stripe feature that lets time jump ahead for that one customer.
- **QA date** buttons move time ahead for your test account only, and Stripe's test clock moves with it, so the
  charges and declines Stripe would make on those days happen, and their news comes back through the webhook.
  Time never moves back: to start over, set up the situation again.
- **Clear payments** takes the situation off your test account and deletes its test clock in Stripe. Your test
  events stay.
- Stripe's test clocks can move at most two monthly charges at a time. If "30 days ahead" says Stripe's clock
  didn't move, try "7 days ahead" a few times instead.

## Test cards (QA site only)
| What happens | Card number |
|---|---|
| Pays | 4242 4242 4242 4242 |
| Declines | 4000 0000 0000 0002 |

Any date in the future, any 3 digits, any ZIP. For a bank payment, pick the test bank Stripe offers.
