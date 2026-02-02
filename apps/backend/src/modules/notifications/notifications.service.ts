import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { notifications } from '@dakdak/database';
import { eq, and, desc, count, sql } from 'drizzle-orm';

export interface NotificationPaginationResult {
  data: {
    id: string;
    type: string;
    title: string;
    body: string | null;
    data: unknown;
    read: boolean;
    createdAt: Date;
  }[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    unreadCount: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(DATABASE_CONNECTION) private readonly db: any) {}

  /**
   * Create a new notification for a user
   */
  async create(
    userId: string,
    type: string,
    title: string,
    body: string,
    data?: unknown,
  ): Promise<void> {
    await this.db.insert(notifications).values({
      userId,
      type,
      title,
      body,
      data: data ? JSON.parse(JSON.stringify(data)) : null,
      read: false,
    } as any);
  }

  /**
   * Mark a single notification as read
   */
  async markAsRead(userId: string, notificationId: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ read: true } as any)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ read: true } as any)
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  }

  /**
   * Get count of unread notifications for a user
   */
  async getUnreadCount(userId: string): Promise<number> {
    const [{ value }] = await this.db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));

    return Number(value);
  }

  /**
   * Get user notifications with pagination
   * Unread notifications are prioritized (shown first)
   */
  async getUserNotifications(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<NotificationPaginationResult> {
    const offset = (page - 1) * limit;

    // Get total count and unread count
    const [totalResult, unreadResult] = await Promise.all([
      this.db
        .select({ value: count() })
        .from(notifications)
        .where(eq(notifications.userId, userId)),
      this.db
        .select({ value: count() })
        .from(notifications)
        .where(
          and(eq(notifications.userId, userId), eq(notifications.read, false)),
        ),
    ]);

    const total = Number(totalResult[0].value);
    const unreadCount = Number(unreadResult[0].value);
    const totalPages = Math.ceil(total / limit);

    // Get paginated notifications, prioritizing unread ones
    const notificationList = await this.db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        body: notifications.body,
        data: notifications.data,
        read: notifications.read,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(
        // Read status first (unread first), then by date descending
        // Using raw SQL for proper ordering
        sql`${notifications.read} ASC, ${notifications.createdAt} DESC`,
      )
      .limit(limit)
      .offset(offset);

    return {
      data: notificationList,
      meta: {
        page,
        limit,
        total,
        totalPages,
        unreadCount,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }
}
