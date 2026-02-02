import { Controller, Post, Get, Body, Headers, Req, RawBody } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { Public } from '../../common/decorators/public.decorator';
import Stripe from 'stripe';

interface CreateGuestCheckoutDto {
  jobId: string;
  videoUrl: string;
  packageType?: 'single' | 'pack5' | 'pack10';
  metadata?: Record<string, string>;
}

interface CreatePaymentIntentDto {
  packageType: 'single' | 'pack5' | 'pack10' | 'enterprise';
  jobId: string;
  metadata?: Record<string, string>;
}

@Controller('payments')
export class StripeController {
  constructor(private readonly stripeService: StripeService) { }

  /**
   * Get pricing information
   */
  @Get('pricing')
  getPricing() {
    return this.stripeService.getPricing();
  }

  /**
   * Create guest checkout session (no registration required)
   */
  @Public()
  @Post('guest/checkout')
  async createGuestCheckout(
    @Body() dto: CreateGuestCheckoutDto,
    @Headers() headers: Record<string, string>
  ) {
    const session = await this.stripeService.createGuestCheckout(
      dto.jobId,
      dto.videoUrl,
      dto.packageType,
      dto.metadata
    );

    return {
      sessionId: session.sessionId,
      checkoutUrl: session.checkoutUrl,
      expiresAt: session.expiresAt,
    };
  }

  /**
   * Create payment intent for registered users
   */
  @Post('payment-intent')
  async createPaymentIntent(
    @Body() dto: CreatePaymentIntentDto,
    @Req() req: any
  ) {
    const userId = req.user?.id; // From JWT
    if (!userId) {
      return { error: 'User not authenticated' };
    }

    const intent = await this.stripeService.createPaymentIntent(
      userId,
      dto.jobId,
      dto.packageType,
      dto.metadata
    );

    return {
      intentId: intent.intentId,
      clientSecret: intent.clientSecret,
      amount: intent.amount,
      currency: intent.currency,
    };
  }

  /**
   * Stripe webhook handler
   */
  @Public()
  @Post('webhook')
  async handleWebhook(
    @RawBody() rawBody: Buffer,
    @Headers() headers: Record<string, string>
  ) {
    const signature = headers['stripe-signature'];

    if (!signature) {
      return { error: 'No signature provided' };
    }

    const isValid = this.stripeService.verifyWebhookSignature(
      rawBody.toString(),
      signature
    );

    if (!isValid) {
      return { error: 'Invalid signature' };
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString());
    } catch (error) {
      return { error: 'Invalid payload' };
    }

    // Handle payment success
    if (event.type === 'payment_intent.succeeded') {
      await this.stripeService.handlePaymentSuccess(
        event.data.object as Stripe.PaymentIntent
      );
    }

    return { received: true };
  }
}
