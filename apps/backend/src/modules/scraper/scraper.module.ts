import { Module } from '@nestjs/common';
import { ScraperService } from './scraper.service';
import { ProxyRotationService } from './proxy-rotation.service';
import { CaptchaSolvingService } from './captcha-solving.service';
import { ApifyService } from './apify.service';
import { BrightDataSdkService } from './brightdata-sdk.service';

@Module({
  providers: [ScraperService, ProxyRotationService, CaptchaSolvingService, ApifyService, BrightDataSdkService],
  exports: [ScraperService, ProxyRotationService, CaptchaSolvingService, ApifyService, BrightDataSdkService],
})
export class ScraperModule {}
