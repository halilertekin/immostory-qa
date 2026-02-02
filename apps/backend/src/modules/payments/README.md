# Stripe Payment Module

Payment processing module for ImmoStory AI video purchases using Stripe.

## Features

- **Guest Checkout**: One-time video purchase without registration
- **User Payments**: Payment intents for registered users
- **Package Pricing**: Single video, 5-pack, and 10-pack options
- **Webhook Handling**: Secure payment confirmation processing

## Pricing Structure

| Package | Price (EUR) | Price (Cents) |
|---------|-------------|---------------|
| Single Video | €29.00 | 2900 |
| Pack of 5 | €99.00 | 9900 |
| Pack of 10 | €149.00 | 14900 |
| Enterprise | Custom | 0 |

## API Endpoints

### Get Pricing
```
GET /api/v1/payments/pricing
```
Returns current pricing structure.

**Response:**
```json
{
  "singleVideo": 2900,
  "pack5": 9900,
  "pack10": 14900,
  "enterprise": 0
}
```

### Create Guest Checkout
```
POST /api/v1/payments/guest/checkout
```
Create a Stripe checkout session for guest users (no auth required).

**Request Body:**
```json
{
  "jobId": "uuid-of-job",
  "videoUrl": "https://storage.example.com/video-preview.mp4",
  "packageType": "single",
  "metadata": {
    "customerEmail": "guest@example.com"
  }
}
```

**Response:**
```json
{
  "sessionId": "cs_test_...",
  "checkoutUrl": "https://checkout.stripe.com/c/pay/...",
  "expiresAt": "2026-01-29T12:00:00.000Z"
}
```

### Create Payment Intent (Registered Users)
```
POST /api/v1/payments/payment-intent
Authorization: Bearer <jwt-token>
```
Create a payment intent for registered users.

**Request Body:**
```json
{
  "packageType": "pack5",
  "jobId": "uuid-of-job",
  "metadata": {}
}
```

**Response:**
```json
{
  "intentId": "pi_...",
  "clientSecret": "pi_..._secret_...",
  "amount": 9900,
  "currency": "eur"
}
```

### Webhook Handler
```
POST /api/v1/payments/webhook
```
Stripe webhook endpoint for payment confirmation. Verifies signature and processes successful payments.

**Headers:**
- `stripe-signature`: Stripe webhook signature

**Events Handled:**
- `payment_intent.succeeded`: Updates job status, generates download link

## Environment Variables

```bash
# Required
STRIPE_SECRET_KEY=sk_test_...          # Stripe secret key
STRIPE_WEBHOOK_SECRET=whsec_...        # Webhook signing secret
FRONTEND_URL=http://localhost:3001     # Frontend URL for redirects

# Optional
STRIPE_PUBLISHABLE_KEY=pk_test_...     # Not used server-side, for reference
```

## Setup Instructions

### 1. Get Stripe API Keys

1. Go to https://dashboard.stripe.com/apikeys
2. Create a test account or use existing
3. Reveal your secret key and webhook signing secret
4. Copy keys to `.env` file

### 2. Configure Webhook

1. In Stripe Dashboard, go to Developers → Webhooks
2. Add endpoint: `https://your-api-domain.com/api/v1/payments/webhook`
3. Select events: `payment_intent.succeeded`
4. Copy webhook signing secret to `.env` as `STRIPE_WEBHOOK_SECRET`

### 3. Test Payment Flow

**Guest Checkout Flow:**
```bash
# 1. Create guest checkout session
curl -X POST http://localhost:3000/api/v1/payments/guest/checkout \
  -H "Content-Type: application/json" \
  -d '{
    "jobId": "job-uuid",
    "videoUrl": "https://example.com/preview.mp4",
    "packageType": "single"
  }'

# 2. Redirect user to checkoutUrl from response
# 3. User completes payment
# 4. Stripe sends webhook to /webhook
# 5. Job status updated, download link generated
```

## Payment Success Flow

When a payment succeeds:

1. Stripe sends webhook to `/webhook`
2. Signature verified with `STRIPE_WEBHOOK_SECRET`
3. `handlePaymentSuccess()` processes payment:
   - Extracts `jobId` from metadata
   - Updates job status to `completed`
   - Generates download link from video storage
   - (TODO) Sends confirmation email with download link

## TODO Items

- [ ] Integrate with JobsService for status updates
- [ ] Generate secure download links after payment
- [ ] Implement email notifications
- [ ] Add payment history tracking
- [ ] Implement refund handling
- [ ] Add invoice generation

## Security Considerations

- **Webhook Signature**: Always verify webhook signatures to prevent fraudulent payment notifications
- **Raw Body**: Use `@RawBody()` decorator to get unparsed body for signature verification
- **Environment Variables**: Never commit Stripe keys to repository
- **HTTPS**: Always use HTTPS in production for payment endpoints

## Testing

### Test Mode
Stripe provides test card numbers for testing:
- **Success**: `4242 4242 4242 4242`
- **Decline**: `4000 0000 0000 0002`
- **Require 3DS**: `4000 0025 0000 3155`

See https://stripe.com/docs/testing for more test cards.

### Local Testing with Stripe CLI
```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe

# Login to Stripe
stripe login

# Forward webhooks to localhost
stripe forward http://localhost:3000/api/v1/payments/webhook
```

## Troubleshooting

### Webhook Signature Verification Failed
- Ensure `STRIPE_WEBHOOK_SECRET` matches exactly in Stripe Dashboard
- Check that webhook endpoint URL is correct
- Verify you're using `@RawBody()` decorator, not `@Body()`

### Payment Not Processing
- Check Stripe Dashboard for payment status
- Verify webhook events are being received
- Check server logs for errors

### Checkout Session Expired
- Default expiration is 30 minutes
- User must complete payment within this window
- Create new session if expired
