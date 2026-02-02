import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

export interface CheckoutSession {
  sessionId: string;
  checkoutUrl: string;
  expiresAt: Date;
}

export interface PaymentIntent {
  intentId: string;
  clientSecret: string;
  amount: number;
  currency: string;
  status: string;
}

export interface VideoPrice {
  singleVideo: number;      // €29 per video
  pack5: number;             // €99 for 5 videos
  pack10: number;            // €149 for 10 videos
  enterprise: number;        // Custom pricing
}

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private stripe: Stripe;
  private readonly prices: VideoPrice = {
    singleVideo: 2900,  // €29.00 in cents
    pack5: 9900,        // €99.00 in cents
    pack10: 14900,      // €149.00 in cents
    enterprise: 0,      // Custom pricing
  };

  constructor(private readonly config: ConfigService) {
    const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
    if (!secretKey) {
      this.logger.warn('STRIPE_SECRET_KEY not configured - Stripe payments will be disabled');
      this.stripe = null as any;
      return;
    }
    this.stripe = new Stripe(secretKey, {
      apiVersion: '2023-10-16' as any,
    });
  }

  private ensureStripeConfigured(): void {
    if (!this.stripe) {
      throw new Error('Stripe is not configured. Please set STRIPE_SECRET_KEY environment variable.');
    }
  }

  /**
   * Get pricing for video packages
   */
  getPricing(): VideoPrice {
    return this.prices;
  }

  /**
   * Create checkout session for one-time video purchase (guest checkout)
   */
  async createGuestCheckout(
    jobId: string,
    videoUrl: string,
    packageType: 'single' | 'pack5' | 'pack10' = 'single',
    metadata?: Record<string, string>
  ): Promise<CheckoutSession> {
    const price = this.getPriceForPackage(packageType);

    this.logger.log(
      `Creating guest checkout for job ${jobId}, package: ${packageType}, price: €${price / 100}`
    );

    const session = await this.stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: this.getProductName(packageType),
              description: `Video for job ${jobId}`,
              metadata: {
                jobId,
                packageType,
                videoUrl,
                ...metadata,
              },
            },
            unit_amount: price,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${this.getFrontendUrl()}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${this.getFrontendUrl()}/checkout/cancel?session_id={CHECKOUT_SESSION_ID}`,
      client_reference_id: jobId,
      metadata: {
        jobId,
        packageType,
        isGuest: 'true',
      },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60, // 30 minutes
    });

    return {
      sessionId: session.id,
      checkoutUrl: session.url,
      expiresAt: new Date(session.expires_at * 1000),
    };
  }

  /**
   * Create payment intent for registered users
   */
  async createPaymentIntent(
    userId: string,
    jobId: string,
    packageType: 'single' | 'pack5' | 'pack10' | 'enterprise',
    metadata?: Record<string, string>
  ): Promise<PaymentIntent> {
    const price = this.getPriceForPackage(packageType);

    this.logger.log(
      `Creating payment intent for user ${userId}, job ${jobId}, package: ${packageType}`
    );

    const paymentIntent = await this.stripe.paymentIntents.create({
      amount: price,
      currency: 'eur',
      metadata: {
        userId,
        jobId,
        packageType,
        ...metadata,
      },
    });

    return {
      intentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret || '',
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      status: paymentIntent.status,
    };
  }

  /**
   * Handle successful payment webhook
   */
  async handlePaymentSuccess(paymentIntent: Stripe.PaymentIntent): Promise<void> {
    const { jobId, packageType, userId, isGuest } = paymentIntent.metadata;

    this.logger.log(
      `Payment successful: job ${jobId}, package: ${packageType}, user: ${userId || 'guest'}`
    );

    try {
      // TODO: Use proper dependency injection to get JobsService
      // The dynamic import approach doesn't work because JobsService
      // requires many injected dependencies
      // const { JobsService } = await import('../jobs/jobs.service');
      // const jobsService = new JobsService(...dependencies);

      // For now, this is a placeholder showing the intended flow

      // TODO: Implement the following steps:
      // 1. Verify job exists and belongs to user/guest session
      // 2. Update job status to 'completed' or 'paid'
      // 3. Mark video as paid/unlocked
      // 4. Generate download link with expiration
      // 5. Send confirmation email with download link
      // 6. For pack purchases, update user's credit balance

      this.logger.log(`Payment processing completed for job ${jobId}`);

      // TODO: Send email notification
      // await this.emailService.sendPaymentConfirmation({
      //   jobId,
      //   packageType,
      //   email: paymentIntent.metadata.customerEmail,
      //   downloadUrl: generatedUrl,
      // });
    } catch (error) {
      this.logger.error(`Failed to process payment success for job ${jobId}:`, error);
      // Don't throw - webhook should always return 200 to avoid retry storms
    }
  }

  /**
   * Get price for package type
   */
  private getPriceForPackage(packageType: string): number {
    switch (packageType) {
      case 'single':
        return this.prices.singleVideo;
      case 'pack5':
        return this.prices.pack5;
      case 'pack10':
        return this.prices.pack10;
      case 'enterprise':
        return this.prices.enterprise;
      default:
        return this.prices.singleVideo;
    }
  }

  /**
   * Get product name for package
   */
  private getProductName(packageType: string): string {
    switch (packageType) {
      case 'single':
        return 'ImmoStory AI Video - Single';
      case 'pack5':
        return 'ImmoStory AI Videos - Pack of 5';
      case 'pack10':
        return 'ImmoStory AI Videos - Pack of 10';
      case 'enterprise':
        return 'ImmoStory AI Videos - Enterprise Plan';
      default:
        return 'ImmoStory AI Video';
    }
  }

  /**
   * Get frontend URL
   */
  private getFrontendUrl(): string {
    return this.config.get<string>('FRONTEND_URL') || 'http://localhost:3001';
  }

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(payload: string, signature: string): boolean {
    const webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      this.logger.warn('STRIPE_WEBHOOK_SECRET not configured');
      return false;
    }

    try {
      const event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        webhookSecret
      );
      return true;
    } catch (error) {
      this.logger.error('Webhook signature verification failed:', error);
      return false;
    }
  }
}
