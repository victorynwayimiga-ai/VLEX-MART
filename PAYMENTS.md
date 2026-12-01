# Paystack payment setup

VlexMart now uses a server-side Paystack integration. The website sends customers to Paystack-hosted checkout; card numbers and wallet credentials are never collected by VlexMart.

## Pricing

The catalog is priced using a fixed rate of **USD 1 = NGN 1,500**, as requested. Product cards, cart totals, checkout, and server-side payment amounts use NGN. The trusted catalog and base prices live in `catalog.js`; the server ignores any price sent by the browser and recalculates the total before initializing payment. Update that catalog when product prices or the approved rate change.

## Local test setup

1. Install Node.js 22.13 or newer. This app uses Node's built-in SQLite support and has no third-party runtime dependencies.
2. In this `VLEXMART` directory, copy `.env.example` to `.env`.
3. Replace the example value with your **Paystack test secret key** from your Paystack dashboard. Never put a secret key in browser code, commit it, or send it in chat.
4. Run `npm test`, then `npm start`.
5. Open `http://localhost:3000` (not a `file://` URL), create the local demo sign-in, and use Paystack test mode to exercise checkout.

Paystack checkout stays disabled if no valid key is configured; it will not show a fake success. The test key must begin with `sk_test_`.
Cash-on-delivery orders can be tested locally without a Paystack key; start the Node server and open the site through its `http://localhost` address.
Manual bank transfers also work without a Paystack key once the three `BANK_TRANSFER_*` values below are configured in the private `.env` file.

## Before accepting live payments

Deploy this Node app behind HTTPS on a host that supports Node.js 22.13+ and a **persistent disk** for `data/vlexmart.sqlite`. It is designed as a single server instance; do not put the SQLite file on an ephemeral/serverless filesystem or run multiple app instances against it. Back up the database securely because it contains customer delivery details and order records.

Set these as private hosting environment variables:

- `NODE_ENV=production`
- `BASE_URL=https://your-domain.example`
- `PAYSTACK_SECRET_KEY=sk_live_...` (copy it directly from your Paystack dashboard into the host; do not paste it into chat or frontend files)
- `PORT` if required by the host
- `DATABASE_PATH` if the host mounts its persistent disk somewhere other than the app's `data` directory
- `BANK_TRANSFER_BANK_NAME`, `BANK_TRANSFER_ACCOUNT_NAME`, and `BANK_TRANSFER_ACCOUNT_NUMBER` to enable manual transfers. These details are shown publicly to customers who select this method, so only configure an account you intend customers to pay.

Then configure the Paystack webhook URL as `https://your-domain.example/api/payments/webhook`. The server validates Paystack's SHA-512 signature and independently verifies successful transactions, including NGN currency, exact amount, reference, and customer email. The callback page only records an order in browser history after server verification.

Do not enable live checkout until HTTPS, persistent storage, live credentials, webhook configuration, and test-mode checkout have all been confirmed. Paystack's available cards, bank methods, and wallets depend on your merchant account and the customer's location; no provider can promise acceptance of every card or bank account worldwide. Refer to Paystack's official [transaction initialization](https://paystack.com/docs/api/transaction/#initialize), [transaction verification](https://paystack.com/docs/api/transaction/#verify), and [webhook](https://paystack.com/docs/payments/webhooks/) documentation.

The login/profile flow remains a browser-only demo, not real authentication. The server stores orders privately in SQLite, while the profile shows orders saved in that browser session. The tracking page can retrieve a matching server order with its reference and checkout email.

## Cash on delivery

Cash on delivery is available alongside Paystack. Choosing it creates a server-side order request with `payment_status = awaiting_confirmation`; no payment is taken and it is not shown as paid. Delivery coverage must be confirmed manually. The store can confirm acceptance by adding the first shipment update in the tracking dashboard. There is no email notification or automatic fulfillment integration.

## Manual bank transfer

Manual bank transfer is available alongside Paystack and cash on delivery. Add these values to the private `.env` file for local use, or to the hosting provider's private environment settings for deployment:

```text
BANK_TRANSFER_BANK_NAME=Your bank
BANK_TRANSFER_ACCOUNT_NAME=Your account name
BANK_TRANSFER_ACCOUNT_NUMBER=Your account number
```

Do not put real account details in frontend files or commit them. The checkout sends the customer the exact server-calculated order total, bank details, and order reference to use as the transfer narration. A transfer request is stored as `payment_status = awaiting_transfer`; the website cannot see or verify a bank deposit. The store must check the bank account and explicitly confirm receipt in the private tracking dashboard before the order can be shipped. There is no automatic payment notification.

## Order and shipment tracking

Customers can open `track-order.html` and enter their order reference plus the email used at checkout. Tracking shows the order/payment state and shipment events entered by the store; it does not invent GPS coordinates or claim automatic courier updates.

The store dashboard is at `store-tracking.html`. Configure a private `TRACKING_ADMIN_TOKEN` with at least 32 characters in `.env` or the hosting environment, then enter it on that page. Generate a strong token locally with:

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep the token private and use the dashboard only over HTTPS when deployed. It is held in page memory only and is not saved in browser storage. The dashboard lists recent orders, allows the store to confirm a bank transfer after checking the bank account, and records shipment status, notes, location, courier, tracking number, and an HTTPS courier link. You can enter Schoolville Limited Asaba as the courier when applicable. Only verified Paystack payments, manually confirmed transfers, and cash-on-delivery orders can receive shipment updates. Updates are manual; connecting a courier API or GPS feed requires separate provider access.
