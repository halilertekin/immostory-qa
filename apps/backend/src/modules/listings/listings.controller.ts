import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { ListingsService } from './listings.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
  CreateListingDto,
  UpdateListingDto,
  SearchListingsDto,
} from './dto';
import { UserRole } from '@dakdak/shared';

@ApiTags('listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Search listings' })
  @ApiResponse({ status: 200, description: 'Paginated listing results' })
  async search(@Query() dto: SearchListingsDto) {
    return this.listingsService.search(dto);
  }

  @Get('nearby')
  @Public()
  @ApiOperation({ summary: 'Find nearby listings' })
  @ApiQuery({ name: 'lat', required: true, type: Number })
  @ApiQuery({ name: 'lng', required: true, type: Number })
  @ApiQuery({ name: 'radius', required: false, type: Number, description: 'Radius in km (default: 5)' })
  @ApiResponse({ status: 200, description: 'Nearby listings' })
  async findNearby(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radius') radius?: string,
  ) {
    return this.listingsService.findNearby(
      Number(lat),
      Number(lng),
      radius ? Number(radius) : 5,
    );
  }

  @Get('map')
  @Public()
  @ApiOperation({ summary: 'Get listings for map display' })
  @ApiQuery({ name: 'bounds', required: false, description: 'Map bounds (swLat,swLng,neLat,neLng)' })
  @ApiResponse({ status: 200, description: 'Map data (id, position, price, images)' })
  async getMapData(
    @Query('bounds') bounds?: string,
  ) {
    // For map display, return lightweight data
    const searchDto: SearchListingsDto = {
      page: 1,
      limit: 100,
    };

    // Parse bounds if provided
    if (bounds) {
      const [swLat, swLng, neLat, neLng] = bounds.split(',').map(Number);
      // Could use bounding box filter here
    }

    const result = await this.listingsService.search(searchDto);

    // Return only essential data for map
    return {
      data: result.data.map((listing) => ({
        id: listing.id,
        lat: listing.latitude,
        lng: listing.longitude,
        price: listing.price,
        priceType: listing.priceType,
        propertyType: listing.propertyType,
        bedrooms: listing.bedrooms,
        images: listing.images?.slice(0, 1) || [],
        title: listing.title,
        city: listing.city,
      })),
      meta: result.meta,
    };
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get listing by ID' })
  @ApiParam({ name: 'id', description: 'Listing ID' })
  @ApiResponse({ status: 200, description: 'Listing details' })
  @ApiResponse({ status: 404, description: 'Listing not found' })
  async findOne(@Param('id') id: string) {
    const listing = await this.listingsService.findById(id);
    if (!listing) {
      throw new Error('Listing not found');
    }
    return listing;
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin, UserRole.Agent)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new listing' })
  @ApiResponse({ status: 201, description: 'Listing created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async create(@Body() dto: CreateListingDto) {
    return this.listingsService.create(dto);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin, UserRole.Agent)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a listing' })
  @ApiParam({ name: 'id', description: 'Listing ID' })
  @ApiResponse({ status: 200, description: 'Listing updated successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Listing not found' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateListingDto,
  ) {
    return this.listingsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a listing' })
  @ApiParam({ name: 'id', description: 'Listing ID' })
  @ApiResponse({ status: 204, description: 'Listing deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Listing not found' })
  async delete(@Param('id') id: string) {
    await this.listingsService.delete(id);
  }
}
