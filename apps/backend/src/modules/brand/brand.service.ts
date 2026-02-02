/**
 * Brand Service
 * Manages brand assets (logos, watermarks, intro/outro videos)
 */

import { Injectable, Logger, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, and } from 'drizzle-orm';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { brandAssets, BrandAsset, NewBrandAsset } from '@dakdak/database';
import { StorageService } from '../storage/storage.service';
import { BrandAssetType } from '@dakdak/shared';

export interface UploadBrandAssetOptions {
  userId: string;
  name: string;
  type: BrandAssetType;
  file: {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
  };
  isDefault?: boolean;
}

export interface BrandAssetMetadata {
  width?: number;
  height?: number;
  duration?: number;
  format?: string;
  fileSize?: number;
}

@Injectable()
export class BrandService {
  private readonly logger = new Logger(BrandService.name);
  private readonly maxFileSizeMb: number;

  constructor(
    private readonly config: ConfigService,
    @Inject(DATABASE_CONNECTION) private readonly db: any,
    private readonly storageService: StorageService,
  ) {
    this.maxFileSizeMb = this.config.get<number>('BRAND_ASSETS_MAX_SIZE_MB') || 50;
    this.logger.log('Brand service initialized');
  }

  /**
   * Upload a brand asset
   */
  async uploadAsset(options: UploadBrandAssetOptions): Promise<BrandAsset> {
    const { userId, name, type, file, isDefault = false } = options;

    // Validate file size
    const fileSizeMb = file.buffer.length / (1024 * 1024);
    if (fileSizeMb > this.maxFileSizeMb) {
      throw new BadRequestException(`File size exceeds maximum of ${this.maxFileSizeMb}MB`);
    }

    // Validate file type based on asset type
    this.validateFileType(type, file.mimetype);

    // Generate storage path
    const extension = file.originalname.split('.').pop() || 'bin';
    const storagePath = `brand/${userId}/${type}/${Date.now()}.${extension}`;

    // Upload to storage
    this.logger.log(`Uploading brand asset: ${name} (${type})`);
    const uploadResult = await this.storageService.uploadBuffer(file.buffer, storagePath, file.mimetype);

    // Get metadata (dimensions for images, duration for videos)
    const metadata: BrandAssetMetadata = {
      fileSize: file.buffer.length,
      format: extension,
    };

    // If setting as default, unset other defaults of same type
    if (isDefault) {
      await this.unsetDefaultForType(userId, type);
    }

    // Create database record (type assertion for Drizzle insert compatibility)
    const newAsset = {
      userId,
      name,
      type,
      filePath: uploadResult.path,
      isDefault,
      ...(metadata && { metadata }),
    } as NewBrandAsset;

    const [asset] = await this.db.drizzle.insert(brandAssets).values(newAsset).returning();

    this.logger.log(`Brand asset created: ${asset.id}`);
    return asset;
  }

  /**
   * Get all brand assets for a user
   */
  async getUserAssets(userId: string, type?: BrandAssetType): Promise<BrandAsset[]> {
    const conditions = [eq(brandAssets.userId, userId)];
    if (type) {
      conditions.push(eq(brandAssets.type, type));
    }

    return this.db.drizzle
      .select()
      .from(brandAssets)
      .where(and(...conditions))
      .orderBy(brandAssets.createdAt);
  }

  /**
   * Get a specific brand asset
   */
  async getAssetById(id: string, userId: string): Promise<BrandAsset> {
    const [asset] = await this.db.drizzle
      .select()
      .from(brandAssets)
      .where(and(eq(brandAssets.id, id), eq(brandAssets.userId, userId)));

    if (!asset) {
      throw new NotFoundException('Brand asset not found');
    }

    return asset;
  }

  /**
   * Get default asset by type
   */
  async getDefaultAsset(userId: string, type: BrandAssetType): Promise<BrandAsset | null> {
    const [asset] = await this.db.drizzle
      .select()
      .from(brandAssets)
      .where(
        and(eq(brandAssets.userId, userId), eq(brandAssets.type, type), eq(brandAssets.isDefault, true)),
      );

    return asset || null;
  }

  /**
   * Set an asset as default
   */
  async setAsDefault(id: string, userId: string): Promise<BrandAsset> {
    const asset = await this.getAssetById(id, userId);

    // Unset other defaults of same type
    await this.unsetDefaultForType(userId, asset.type);

    // Set this asset as default
    const [updated] = await this.db.drizzle
      .update(brandAssets)
      .set({ isDefault: true, updatedAt: new Date() })
      .where(eq(brandAssets.id, id))
      .returning();

    return updated;
  }

  /**
   * Delete a brand asset
   */
  async deleteAsset(id: string, userId: string): Promise<void> {
    const asset = await this.getAssetById(id, userId);

    // Delete from storage
    try {
      await this.storageService.deleteFile(asset.filePath);
    } catch (error: any) {
      this.logger.warn(`Failed to delete file from storage: ${error.message}`);
    }

    // Delete from database
    await this.db.drizzle.delete(brandAssets).where(eq(brandAssets.id, id));

    this.logger.log(`Brand asset deleted: ${id}`);
  }

  /**
   * Update asset name
   */
  async updateAsset(id: string, userId: string, name: string): Promise<BrandAsset> {
    await this.getAssetById(id, userId); // Verify ownership

    const [updated] = await this.db.drizzle
      .update(brandAssets)
      .set({ name, updatedAt: new Date() })
      .where(eq(brandAssets.id, id))
      .returning();

    return updated;
  }

  /**
   * Get presigned URL for asset
   */
  async getAssetUrl(id: string, userId: string): Promise<string> {
    const asset = await this.getAssetById(id, userId);
    return this.storageService.getSignedUrl(asset.filePath);
  }

  /**
   * Unset default flag for all assets of a type
   */
  private async unsetDefaultForType(userId: string, type: BrandAssetType): Promise<void> {
    await this.db.drizzle
      .update(brandAssets)
      .set({ isDefault: false })
      .where(and(eq(brandAssets.userId, userId), eq(brandAssets.type, type)));
  }

  /**
   * Validate file type for asset type
   */
  private validateFileType(assetType: BrandAssetType, mimetype: string): void {
    const imageTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'];
    const videoTypes = ['video/mp4', 'video/quicktime', 'video/webm'];

    switch (assetType) {
      case 'logo':
      case 'watermark':
        if (!imageTypes.includes(mimetype)) {
          throw new BadRequestException(`Invalid file type for ${assetType}. Expected image.`);
        }
        break;
      case 'intro_video':
      case 'outro_video':
        if (!videoTypes.includes(mimetype)) {
          throw new BadRequestException(`Invalid file type for ${assetType}. Expected video.`);
        }
        break;
    }
  }
}
