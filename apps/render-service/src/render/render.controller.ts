import { Controller, Get, Post, Delete, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { RenderService } from './render.service';

@Controller('internal/render')
export class RenderController {
  constructor(private readonly renderService: RenderService) {}

  /**
   * Health check endpoint for render service
   * GET /internal/render/health
   */
  @Get('health')
  health() {
    return this.renderService.getHealth();
  }

  /**
   * Get render service metrics
   * GET /internal/render/metrics
   */
  @Get('metrics')
  metrics() {
    return this.renderService.getMetrics();
  }

  /**
   * Trigger render directly (bypass queue)
   * POST /internal/render/trigger
   *
   * This endpoint is for testing/admin purposes only
   * Normal flow should use the queue consumer
   */
  @Post('trigger')
  @HttpCode(HttpStatus.ACCEPTED)
  async triggerRender(@Body() dto: any) {
    return this.renderService.executeRender(dto);
  }

  /**
   * Cancel active render
   * DELETE /internal/render/jobs/:id
   */
  @Delete('jobs/:id')
  async cancelRender(@Param('id') id: string) {
    return this.renderService.cancelRender(id);
  }
}
