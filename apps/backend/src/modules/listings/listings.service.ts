import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { DATABASE_CONNECTION } from '../../database/database.module';
import type { Database } from '../../database/database.module';
import {
  listings,
  type Listing,
} from '@dakdak/database';
import { eq, and, gte, lte, sql, desc, asc, or, SQL, inArray } from 'drizzle-orm';
import {
  CreateListingDto,
  UpdateListingDto,
  SearchListingsDto,
} from './dto';
import { PaginationResult } from '../../common/dto/pagination.dto';

@Injectable()
export class ListingsService {
  constructor(@Inject(DATABASE_CONNECTION) private readonly db: Database) { }

  /**
   * Find a listing by ID
   */
  async findById(id: string): Promise<Listing | null> {
    const [listing] = await this.db
      .select()
      .from(listings)
      .where(eq(listings.id, id))
      .limit(1);

    return listing || null;
  }

  /**
   * Find a listing by external ID and source
   */
  async findByExternalId(
    externalId: string,
    source: string,
  ): Promise<Listing | null> {
    const [listing] = await this.db
      .select()
      .from(listings)
      .where(
        and(
          eq(listings.externalId, externalId),
          sql`${listings.source}::text = ${source}`,
        ),
      )
      .limit(1);

    return listing || null;
  }

  /**
   * Search listings with filters
   */
  async search(dto: SearchListingsDto): Promise<PaginationResult<Listing>> {
    const {
      page = 1,
      limit = 20,
      q,
      sources,
      propertyTypes,
      priceType,
      minPrice,
      maxPrice,
      minBedrooms,
      maxBedrooms,
      minLivingArea,
      maxLivingArea,
      city,
      province,
      sortBy = 'createdAt',
      hasImages,
      lat,
      lng,
      radius,
    } = dto;

    const offset = (page - 1) * limit;

    // Build conditions array
    const conditions: SQL[] = [];

    // Full-text search
    if (q) {
      conditions.push(
        sql`${listings.id} IN (SELECT id FROM ${listings} WHERE to_tsvector('dutch', ${listings.title} || ' ' || COALESCE(${listings.description}, '')) @@ plainto_tsquery('dutch', ${q}))`,
      );
    }

    // Source filter (cast string to enum type)
    if (sources && sources.length > 0) {
      conditions.push(
        sql`${listings.source} = ANY(${sql.raw(`ARRAY[${sources.map(s => `'${s}'`).join(',')}]::listing_source[]`)})`
      );
    }

    // Property type filter (cast string to enum type)
    if (propertyTypes && propertyTypes.length > 0) {
      conditions.push(
        sql`${listings.propertyType} = ANY(${sql.raw(`ARRAY[${propertyTypes.map(p => `'${p}'`).join(',')}]::property_type[]`)})`
      );
    }

    // Price type filter
    if (priceType) {
      conditions.push(eq(listings.priceType, priceType));
    }

    // Price range (cast decimal to numeric for comparison)
    if (minPrice !== undefined) {
      conditions.push(sql`${listings.price}::numeric >= ${minPrice}`);
    }
    if (maxPrice !== undefined) {
      conditions.push(sql`${listings.price}::numeric <= ${maxPrice}`);
    }

    // Bedrooms range
    if (minBedrooms !== undefined) {
      conditions.push(gte(listings.bedrooms, minBedrooms));
    }
    if (maxBedrooms !== undefined) {
      conditions.push(lte(listings.bedrooms, maxBedrooms));
    }

    // Living area range (cast decimal to numeric for comparison)
    if (minLivingArea !== undefined) {
      conditions.push(sql`${listings.livingArea}::numeric >= ${minLivingArea}`);
    }
    if (maxLivingArea !== undefined) {
      conditions.push(sql`${listings.livingArea}::numeric <= ${maxLivingArea}`);
    }

    // City filter
    if (city) {
      conditions.push(
        sql`LOWER(${listings.city}) = LOWER(${city})`,
      );
    }

    // Province filter
    if (province) {
      conditions.push(
        sql`LOWER(${listings.province}) = LOWER(${province})`,
      );
    }

    // Has images filter
    if (hasImages) {
      conditions.push(sql`jsonb_array_length(${listings.images}) > 0`);
    }

    // Geolocation nearby search (using Haversine formula approximation)
    if (lat !== undefined && lng !== undefined && radius) {
      // Simple bounding box approximation for nearby search
      // 1 degree ≈ 111km, so convert radius to degrees
      const latDelta = radius / 111;
      const lngDelta = radius / (111 * Math.cos(lat * Math.PI / 180));

      conditions.push(
        and(
          sql`${listings.latitude} BETWEEN ${lat - latDelta} AND ${lat + latDelta}`,
          sql`${listings.longitude} BETWEEN ${lng - lngDelta} AND ${lng + lngDelta}`,
        ),
      );
    }

    // Combine all conditions
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Determine sort order
    let orderBy;
    switch (sortBy) {
      case 'price':
        orderBy = [asc(listings.price), desc(listings.createdAt)];
        break;
      case 'livingArea':
        orderBy = [desc(listings.livingArea), desc(listings.createdAt)];
        break;
      case 'bedrooms':
        orderBy = [desc(listings.bedrooms), desc(listings.createdAt)];
        break;
      case 'updatedAt':
        orderBy = [desc(listings.updatedAt)];
        break;
      case 'relevance':
        // For relevance, use full-text search ranking
        if (q) {
          orderBy = [
            sql`ts_rank(to_tsvector('dutch', ${listings.title} || ' ' || COALESCE(${listings.description}, '')), plainto_tsquery('dutch', ${q})) DESC`,
          ];
        } else {
          orderBy = [desc(listings.createdAt)];
        }
        break;
      case 'createdAt':
        orderBy = [desc(listings.createdAt)];
        break;
      default:
        // Default to updated at to show recently scraped/processed items first
        orderBy = [desc(listings.updatedAt), desc(listings.createdAt)];
        break;
    }

    // Get count for pagination
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(listings)
      .where(whereClause);

    const total = Number(count);
    const totalPages = Math.ceil(total / limit);

    // Get data
    const data = await this.db
      .select()
      .from(listings)
      .where(whereClause)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  /**
   * Create a new listing
   */
  async create(dto: CreateListingDto): Promise<Listing> {
    // Check if listing already exists
    const existing = await this.findByExternalId(dto.externalId, dto.source);
    if (existing) {
      throw new BadRequestException(
        `Listing with externalId ${dto.externalId} from ${dto.source} already exists`,
      );
    }

    // Prepare data
    const data = {
      ...dto,
      // Convert location object to separate lat/lng fields
      latitude: dto.location?.lat,
      longitude: dto.location?.lng,
      // Default values
      status: 'active' as const,
      country: 'Belgium',
      price: dto.price ?? null,
      priceType: dto.priceType ?? 'sale',
      propertyType: dto.propertyType ?? null,
    };

    const [listing] = await this.db
      .insert(listings)
      .values(data)
      .returning();

    return listing;
  }

  /**
   * Update a listing
   */
  async update(id: string, dto: UpdateListingDto): Promise<Listing> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    // Prepare update data
    const updateData: Record<string, unknown> = { ...dto };

    // Handle location object
    if (dto.location) {
      updateData.latitude = dto.location.lat;
      updateData.longitude = dto.location.lng;
    }

    const [listing] = await this.db
      .update(listings)
      .set(updateData)
      .where(eq(listings.id, id))
      .returning();

    return listing;
  }

  /**
   * Update or create a listing (for scraping)
   */
  async upsert(
    externalId: string,
    source: string,
    data: Partial<CreateListingDto>,
  ): Promise<Listing> {
    const existing = await this.findByExternalId(externalId, source);

    if (existing) {
      // Update existing - only update fields that exist in the schema
      const [listing] = await this.db
        .update(listings)
        .set({
          title: data.title,
          description: data.description ?? null,
          price: data.price ?? null,
          priceType: data.priceType ?? null,
          propertyType: data.propertyType ?? null,
          bedrooms: data.bedrooms ?? null,
          bathrooms: data.bathrooms ?? null,
          livingArea: data.livingArea ?? null,
          landArea: data.landArea ?? null,
          yearBuilt: data.yearBuilt ?? null,
          energyRating: data.energyRating ?? null,
          address: data.address ?? null,
          city: data.city ?? null,
          postalCode: data.postalCode ?? null,
          province: data.province ?? null,
          latitude: data.location?.lat ?? null,
          longitude: data.location?.lng ?? null,
          images: data.images ?? [],
          features: data.features ?? [],
          rawData: data.rawData ?? null,
        } as any)
        .where(eq(listings.id, existing.id))
        .returning();

      return listing;
    } else {
      // Create new - cast source to proper enum type
      const [listing] = await this.db
        .insert(listings)
        .values({
          externalId,
          source: sql`CAST(${source} AS listing_source)`,
          sourceUrl: data.sourceUrl!,
          title: data.title!,
          description: data.description ?? null,
          price: data.price ?? null,
          priceType: data.priceType ?? null,
          propertyType: data.propertyType ?? null,
          bedrooms: data.bedrooms ?? null,
          bathrooms: data.bathrooms ?? null,
          livingArea: data.livingArea ?? null,
          landArea: data.landArea ?? null,
          yearBuilt: data.yearBuilt ?? null,
          energyRating: data.energyRating ?? null,
          address: data.address ?? null,
          city: data.city ?? null,
          postalCode: data.postalCode ?? null,
          province: data.province ?? null,
          latitude: data.location?.lat ?? null,
          longitude: data.location?.lng ?? null,
          images: data.images ?? [],
          features: data.features ?? [],
          rawData: data.rawData ?? null,
        } as any)
        .returning();

      return listing;
    }
  }

  /**
   * Delete a listing
   */
  async delete(id: string): Promise<void> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    await this.db.delete(listings).where(eq(listings.id, id));
  }

  /**
   * Get nearby listings using PostGIS (if available) or approximate calculation
   */
  async findNearby(
    lat: number,
    lng: number,
    radiusKm: number,
    options: Partial<SearchListingsDto> = {},
  ): Promise<Listing[]> {
    // Use bounding box for initial filter (more efficient)
    const latDelta = radiusKm / 111;
    const lngDelta = radiusKm / (111 * Math.cos(lat * Math.PI / 180));

    const conditions: SQL[] = [
      sql`${listings.latitude} BETWEEN ${lat - latDelta} AND ${lat + latDelta}`,
      sql`${listings.longitude} BETWEEN ${lng - lngDelta} AND ${lng + lngDelta}`,
    ];

    // Add additional filters
    const { sources, propertyTypes, priceType, minPrice, maxPrice } = options;

    if (sources && sources.length > 0) {
      conditions.push(inArray(listings.source, sources as any));
    }
    if (propertyTypes && propertyTypes.length > 0) {
      conditions.push(inArray(listings.propertyType, propertyTypes));
    }
    if (priceType) {
      conditions.push(eq(listings.priceType, priceType));
    }
    if (minPrice !== undefined) {
      conditions.push(sql`${listings.price}::numeric >= ${minPrice}`);
    }
    if (maxPrice !== undefined) {
      conditions.push(sql`${listings.price}::numeric <= ${maxPrice}`);
    }

    const data = await this.db
      .select()
      .from(listings)
      .where(and(...conditions))
      .orderBy(
        sql`POWER(${listings.latitude} - ${lat}, 2) + POWER(${listings.longitude} - ${lng}, 2)`,
      )
      .limit(100);

    // Filter by actual distance using Haversine formula
    return data.filter((listing) => {
      if (!listing.latitude || !listing.longitude) return false;

      const distance = this.calculateDistance(
        lat,
        lng,
        Number(listing.latitude),
        Number(listing.longitude),
      );

      return distance <= radiusKm;
    });
  }

  /**
   * Calculate distance between two points using Haversine formula
   */
  private calculateDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLng = this.toRad(lng2 - lng1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
      Math.cos(this.toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(degrees: number): number {
    return degrees * (Math.PI / 180);
  }
}
