import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BundleCacheService } from './bundle-cache.service';
import { AssetCacheService } from './asset-cache.service';

/**
 * Cache Module
 * 
 * Provides caching services for:
 * - Bundle caching: Remotion project bundle caching with file hash invalidation
 * - Asset caching: Remote asset preloading and local caching
 */
@Module({
  imports: [ConfigModule],
  providers: [BundleCacheService, AssetCacheService],
  exports: [BundleCacheService, AssetCacheService],
})
export class CacheModule {}
