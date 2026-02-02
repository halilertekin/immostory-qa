import { Injectable, Inject, ForbiddenException, NotFoundException } from '@nestjs/common';
import { eq, and, desc, count, gte, sql } from 'drizzle-orm';
import { users, videoJobs, listings, videos } from '@dakdak/database';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AdminService {
  constructor(@Inject(DATABASE_CONNECTION) private readonly db: any) {}

  /**
   * Verify requesting user is superadmin
   */
  private async verifySuperAdmin(userId: string) {
    const user = await this.findById(userId);
    if (!user || user.role !== 'superadmin') {
      throw new ForbiddenException('Access denied. Superadmin role required.');
    }
    return user;
  }

  private async findById(id: string) {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return user || null;
  }

  /**
   * Get platform statistics
   */
  async getStats(requestingUserId: string) {
    await this.verifySuperAdmin(requestingUserId);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Get counts
    const [totalUsers] = await this.db
      .select({ count: count() })
      .from(users)
      .where(eq(users.role, 'user'));

    const [totalAgents] = await this.db
      .select({ count: count() })
      .from(users)
      .where(eq(users.role, 'agent'));

    const [totalJobs] = await this.db
      .select({ count: count() })
      .from(videoJobs);

    const [totalVideos] = await this.db
      .select({ count: count() })
      .from(videos);

    // Get users who created jobs in the last 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [activeUsersData] = await this.db
      .select({ count: count() })
      .from(users)
      .where(
        sql`${users.id} IN (SELECT DISTINCT ${videoJobs.requestedBy} FROM ${videoJobs} WHERE ${videoJobs.createdAt} >= ${thirtyDaysAgo})`
      )
      .where(eq(users.role, 'user'));

    // Jobs this month
    const [jobsThisMonth] = await this.db
      .select({ count: count() })
      .from(videoJobs)
      .where(gte(videoJobs.createdAt, startOfMonth));

    // Calculate costs - simpler approach without complex SQL
    const allJobs = await this.db
      .select({
        duration: videoJobs.duration,
        createdAt: videoJobs.createdAt,
      })
      .from(videoJobs);

    const totalCost = allJobs.reduce((sum, job) => {
      const duration = Number(job.duration) || 0;
      return sum + (duration * 0.01);
    }, 0);

    const costThisMonth = allJobs
      .filter(job => new Date(job.createdAt) >= startOfMonth)
      .reduce((sum, job) => {
        const duration = Number(job.duration) || 0;
        return sum + (duration * 0.01);
      }, 0);

    return {
      totalUsers: totalUsers.count || 0,
      totalAgents: totalAgents.count || 0,
      totalJobs: totalJobs.count || 0,
      totalVideos: totalVideos.count || 0,
      totalCost,
      activeUsers: activeUsersData.count || 0,
      jobsThisMonth: jobsThisMonth.count || 0,
      costThisMonth,
    };
  }

  /**
   * Get users with optional role filter
   */
  async getUsers(requestingUserId: string, role?: string) {
    await this.verifySuperAdmin(requestingUserId);

    // Build query based on role
    let query = this.db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users);

    // Apply role filter if provided
    if (role) {
      query = query.where(sql`${users.role} = ${role}`);
    }

    // Order and execute
    const userList = await query.orderBy(desc(users.createdAt));

    // Get counts for each user
    const usersWithData = await Promise.all(
      userList.map(async (user) => {
        const [jobsCount] = await this.db
          .select({ count: count() })
          .from(videoJobs)
          .where(eq(videoJobs.requestedBy, user.id));

        // Videos are related to jobs, count videos created from user's jobs
        const [videosCount] = await this.db
          .select({ count: count() })
          .from(videos)
          .innerJoin(videoJobs, eq(videos.id, videoJobs.videoId))
          .where(eq(videoJobs.requestedBy, user.id));

        return {
          ...user,
          _count: {
            jobs: jobsCount.count || 0,
            listings: 0, // Listings are not directly tied to users
            videos: videosCount.count || 0,
          },
        };
      })
    );

    return {
      data: usersWithData,
      meta: {
        total: usersWithData.length,
      },
    };
  }

  /**
   * Create new user
   */
  async createUser(requestingUserId: string, dto: CreateAdminUserDto) {
    await this.verifySuperAdmin(requestingUserId);

    // Check if user already exists
    const existing = await this.findByEmail(dto.email);
    if (existing) {
      throw new ForbiddenException('User with this email already exists');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const [newUser] = await this.db
      .insert(users)
      .values({
        email: dto.email.trim().toLowerCase(),
        passwordHash,
        role: dto.role,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return this.sanitizeUser(newUser);
  }

  /**
   * Update user role
   */
  async updateUserRole(requestingUserId: string, targetUserId: string, dto: UpdateUserRoleDto) {
    await this.verifySuperAdmin(requestingUserId);

    const targetUser = await this.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    // Prevent superadmin from changing their own role
    if (targetUserId === requestingUserId) {
      throw new ForbiddenException('Cannot change your own role');
    }

    const [updated] = await this.db
      .update(users)
      .set({
        role: dto.role,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId))
      .returning();

    return this.sanitizeUser(updated);
  }

  /**
   * Delete user
   */
  async deleteUser(requestingUserId: string, targetUserId: string) {
    await this.verifySuperAdmin(requestingUserId);

    const targetUser = await this.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    // Prevent superadmin from deleting themselves
    if (targetUserId === requestingUserId) {
      throw new ForbiddenException('Cannot delete your own account');
    }

    await this.db.delete(users).where(eq(users.id, targetUserId));

    return { deleted: true };
  }

  /**
   * Get all job costs
   */
  async getCosts(requestingUserId: string) {
    await this.verifySuperAdmin(requestingUserId);

    const COST_PER_SECOND = 0.01;

    const jobs = await this.db
      .select({
        id: videoJobs.id,
        requestedBy: videoJobs.requestedBy,
        status: videoJobs.status,
        duration: videoJobs.duration,
        createdAt: videoJobs.createdAt,
      })
      .from(videoJobs)
      .orderBy(desc(videoJobs.createdAt))
      .limit(100);

    // Enrich with user email and calculate costs
    const jobsWithCosts = await Promise.all(
      jobs.map(async (job) => {
        const user = await this.findById(job.requestedBy);
        const estimatedCost = (Number(job.duration) || 0) * COST_PER_SECOND;

        return {
          ...job,
          userId: job.requestedBy,
          user: {
            email: user?.email || 'Unknown',
          },
          estimatedCost,
          actualCost: job.status === 'completed' ? estimatedCost : undefined,
        };
      })
    );

    return {
      data: jobsWithCosts,
      meta: {
        total: jobsWithCosts.length,
      },
    };
  }

  /**
   * Get all jobs
   */
  async getAllJobs(
    requestingUserId: string,
    options: { page?: number; limit?: number; userId?: string }
  ) {
    await this.verifySuperAdmin(requestingUserId);

    const page = options.page || 1;
    const limit = Math.min(options.limit || 50, 100);
    const offset = (page - 1) * limit;

    // Build query
    let query = this.db
      .select({
        id: videoJobs.id,
        requestedBy: videoJobs.requestedBy,
        status: videoJobs.status,
        sourceUrl: videoJobs.sourceUrl,
        createdAt: videoJobs.createdAt,
      })
      .from(videoJobs);

    // Apply user filter if provided
    if (options.userId) {
      query = query.where(eq(videoJobs.requestedBy, options.userId));
    }

    // Order and paginate
    const jobsList = await query
      .orderBy(desc(videoJobs.createdAt))
      .limit(limit)
      .offset(offset);

    // Enrich with user email
    const jobsWithUsers = await Promise.all(
      jobsList.map(async (job) => {
        const user = await this.findById(job.requestedBy);
        return {
          ...job,
          userId: job.requestedBy,
          listingUrl: job.sourceUrl,
          user: {
            email: user?.email || 'Unknown',
          },
        };
      })
    );

    return {
      data: jobsWithUsers,
      meta: {
        page,
        limit,
        total: jobsWithUsers.length,
      },
    };
  }

  /**
   * Get all listings
   */
  async getAllListings(
    requestingUserId: string,
    options: { page?: number; limit?: number; userId?: string }
  ) {
    await this.verifySuperAdmin(requestingUserId);

    const page = options.page || 1;
    const limit = Math.min(options.limit || 50, 100);
    const offset = (page - 1) * limit;

    const selectFields = {
      id: listings.id,
      title: listings.title,
      price: listings.price,
      source: listings.source,
      sourceUrl: listings.sourceUrl,
      createdAt: listings.createdAt,
    };

    let listingsList: any[];

    if (options.userId) {
      listingsList = await this.db
        .select(selectFields)
        .from(listings)
        .leftJoin(videoJobs, eq(videoJobs.listingId, listings.id))
        .where(eq(videoJobs.requestedBy, options.userId))
        .groupBy(
          listings.id,
          listings.title,
          listings.price,
          listings.source,
          listings.sourceUrl,
          listings.createdAt
        )
        .orderBy(desc(listings.createdAt))
        .limit(limit)
        .offset(offset);
    } else {
      listingsList = await this.db
        .select(selectFields)
        .from(listings)
        .orderBy(desc(listings.createdAt))
        .limit(limit)
        .offset(offset);
    }

    return {
      data: listingsList,
      meta: {
        page,
        limit,
        total: listingsList.length,
      },
    };
  }

  private async findByEmail(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    return user || null;
  }

  private sanitizeUser(user: any) {
    const { passwordHash, refreshToken, refreshTokenExpiresAt, ...sanitized } = user;
    return sanitized;
  }
}
