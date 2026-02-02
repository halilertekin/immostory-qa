import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes, ApiBody, ApiResponse } from '@nestjs/swagger';
import { BrandService } from './brand.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateBrandAssetDto, UpdateBrandAssetDto } from './dto';
import { BrandAssetType } from '@dakdak/shared';

// Inline type definition for Multer file
interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@ApiTags('brand')
@Controller('brand')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BrandController {
  constructor(private readonly brandService: BrandService) { }

  @Post('assets')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload a brand asset' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        name: { type: 'string' },
        type: { type: 'string', enum: ['logo', 'watermark', 'intro_video', 'outro_video'] },
        isDefault: { type: 'boolean' },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Asset uploaded successfully' })
  async uploadAsset(
    @CurrentUser('sub') userId: string,
    @UploadedFile() file: MulterFile,
    @Body() dto: CreateBrandAssetDto,
  ) {
    const asset = await this.brandService.uploadAsset({
      userId,
      name: dto.name,
      type: dto.type as BrandAssetType,
      file: {
        buffer: file.buffer,
        mimetype: file.mimetype,
        originalname: file.originalname,
      },
      isDefault: dto.isDefault,
    });

    return { asset };
  }

  @Get('assets')
  @ApiOperation({ summary: 'Get all brand assets for current user' })
  @ApiResponse({ status: 200, description: 'List of brand assets' })
  async getAssets(
    @CurrentUser('sub') userId: string,
    @Query('type') type?: BrandAssetType,
  ) {
    const assets = await this.brandService.getUserAssets(userId, type);
    return { assets };
  }

  @Get('assets/:id')
  @ApiOperation({ summary: 'Get a specific brand asset' })
  @ApiResponse({ status: 200, description: 'Brand asset details' })
  async getAsset(
    @CurrentUser('sub') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const asset = await this.brandService.getAssetById(id, userId);
    const url = await this.brandService.getAssetUrl(id, userId);
    return { asset, url };
  }

  @Patch('assets/:id')
  @ApiOperation({ summary: 'Update a brand asset' })
  @ApiResponse({ status: 200, description: 'Asset updated successfully' })
  async updateAsset(
    @CurrentUser('sub') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrandAssetDto,
  ) {
    const asset = await this.brandService.updateAsset(id, userId, dto.name);
    return { asset };
  }

  @Patch('assets/:id/default')
  @ApiOperation({ summary: 'Set asset as default' })
  @ApiResponse({ status: 200, description: 'Asset set as default' })
  async setAsDefault(
    @CurrentUser('sub') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const asset = await this.brandService.setAsDefault(id, userId);
    return { asset };
  }

  @Delete('assets/:id')
  @ApiOperation({ summary: 'Delete a brand asset' })
  @ApiResponse({ status: 200, description: 'Asset deleted successfully' })
  async deleteAsset(
    @CurrentUser('sub') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.brandService.deleteAsset(id, userId);
    return { success: true };
  }
}
