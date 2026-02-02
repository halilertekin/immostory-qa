import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { WorkflowsService } from './workflows.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { WebhookHmacGuard, IpWhitelistGuard } from '../../common/guards';
import { Public } from '../../common/decorators/public.decorator';
import { TriggerScrapeDto, WebhookCallbackDto } from './dto';
import { UserRole } from '@dakdak/shared';

@ApiTags('workflows')
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Post('scrape')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Trigger scraping workflow (Admin only)' })
  @ApiResponse({ status: 200, description: 'Scraping triggered' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async triggerScrape(@Body() dto: TriggerScrapeDto) {
    return this.workflowsService.triggerScrape(dto.sources);
  }

  @Get('status/:executionId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get workflow execution status (Admin only)' })
  @ApiParam({ name: 'executionId', description: 'Execution ID from n8n' })
  @ApiResponse({ status: 200, description: 'Execution status' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async getExecutionStatus(@Param('executionId') executionId: string) {
    return this.workflowsService.getExecutionStatus(executionId);
  }

  // Webhook endpoints for n8n callbacks

  @Post('webhooks/scrape-complete')
  @Public()
  @UseGuards(WebhookHmacGuard, IpWhitelistGuard)
  @ApiOperation({ summary: 'Webhook: Scrape complete callback (Internal)' })
  @ApiResponse({ status: 200, description: 'Callback processed' })
  @ApiResponse({ status: 401, description: 'Invalid signature' })
  @ApiResponse({ status: 403, description: 'IP not allowed' })
  async scrapeComplete(@Body() dto: WebhookCallbackDto) {
    await this.workflowsService.handleScrapeComplete(dto.data as any);
    return { success: true };
  }

  @Post('webhooks/video-complete')
  @Public()
  @UseGuards(WebhookHmacGuard, IpWhitelistGuard)
  @ApiOperation({ summary: 'Webhook: Video generation complete callback (Internal)' })
  @ApiResponse({ status: 200, description: 'Callback processed' })
  @ApiResponse({ status: 401, description: 'Invalid signature' })
  @ApiResponse({ status: 403, description: 'IP not allowed' })
  async videoComplete(@Body() dto: WebhookCallbackDto) {
    await this.workflowsService.handleVideoComplete(dto.data as any);
    return { success: true };
  }

  @Post('webhooks/publish-complete')
  @Public()
  @UseGuards(WebhookHmacGuard, IpWhitelistGuard)
  @ApiOperation({ summary: 'Webhook: Social publish complete callback (Internal)' })
  @ApiResponse({ status: 200, description: 'Callback processed' })
  @ApiResponse({ status: 401, description: 'Invalid signature' })
  @ApiResponse({ status: 403, description: 'IP not allowed' })
  async publishComplete(@Body() dto: WebhookCallbackDto) {
    await this.workflowsService.handlePublishComplete(dto.data as any);
    return { success: true };
  }

  @Post('webhooks/error')
  @Public()
  @UseGuards(WebhookHmacGuard, IpWhitelistGuard)
  @ApiOperation({ summary: 'Webhook: Workflow error callback (Internal)' })
  @ApiResponse({ status: 200, description: 'Error logged' })
  @ApiResponse({ status: 401, description: 'Invalid signature' })
  @ApiResponse({ status: 403, description: 'IP not allowed' })
  async workflowError(@Body() dto: WebhookCallbackDto) {
    console.error('Workflow error:', dto);
    return { success: true };
  }
}
