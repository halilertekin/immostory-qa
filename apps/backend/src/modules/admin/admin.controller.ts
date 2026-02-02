import {
  Controller,
  Get,
  Post,
  Patch,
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
  ApiQuery,
} from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get platform statistics (superadmin only)' })
  @ApiResponse({ status: 200, description: 'Statistics returned' })
  async getStats(@CurrentUser('sub') userId: string) {
    return this.adminService.getStats(userId);
  }

  @Get('users')
  @ApiOperation({ summary: 'Get all users with optional role filter (superadmin only)' })
  @ApiQuery({ name: 'role', required: false, enum: ['user', 'agent', 'superadmin'] })
  @ApiResponse({ status: 200, description: 'Users list returned' })
  async getUsers(
    @CurrentUser('sub') userId: string,
    @Query('role') role?: string,
  ) {
    return this.adminService.getUsers(userId, role);
  }

  @Post('users')
  @ApiOperation({ summary: 'Create new user (superadmin only)' })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  async createUser(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateAdminUserDto,
  ) {
    return this.adminService.createUser(userId, dto);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user role (superadmin only)' })
  @ApiResponse({ status: 200, description: 'User role updated' })
  async updateUserRole(
    @CurrentUser('sub') userId: string,
    @Param('id') targetUserId: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.adminService.updateUserRole(userId, targetUserId, dto);
  }

  @Delete('users/:id')
  @ApiOperation({ summary: 'Delete user (superadmin only)' })
  @ApiResponse({ status: 200, description: 'User deleted' })
  async deleteUser(
    @CurrentUser('sub') userId: string,
    @Param('id') targetUserId: string,
  ) {
    return this.adminService.deleteUser(userId, targetUserId);
  }

  @Get('costs')
  @ApiOperation({ summary: 'Get all job costs (superadmin only)' })
  @ApiResponse({ status: 200, description: 'Cost data returned' })
  async getCosts(@CurrentUser('sub') userId: string) {
    return this.adminService.getCosts(userId);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'Get all jobs (superadmin only)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'userId', required: false })
  @ApiResponse({ status: 200, description: 'Jobs list returned' })
  async getAllJobs(
    @CurrentUser('sub') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('userId') filterUserId?: string,
  ) {
    return this.adminService.getAllJobs(userId, { page, limit, userId: filterUserId });
  }

  @Get('listings')
  @ApiOperation({ summary: 'Get all listings (superadmin only)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'userId', required: false })
  @ApiResponse({ status: 200, description: 'Listings returned' })
  async getAllListings(
    @CurrentUser('sub') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('userId') filterUserId?: string,
  ) {
    return this.adminService.getAllListings(userId, { page, limit, userId: filterUserId });
  }
}
