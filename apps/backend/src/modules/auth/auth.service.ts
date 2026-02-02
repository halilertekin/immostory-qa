import { Injectable, UnauthorizedException, ConflictException, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { eq } from 'drizzle-orm';
import { users } from '@dakdak/database';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';

const TERMS_VERSION = '2026-01-23';
const PRIVACY_VERSION = '2026-01-23';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: any,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async register(dto: RegisterDto): Promise<AuthTokens> {
    // Check if user exists
    const email = this.normalizeEmail(dto.email);
    const existingUser = await this.usersService.findByEmail(email);
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Create user
    let user: any;
    try {
      [user] = await this.db
        .insert(users)
        .values({
          email,
          passwordHash,
          name: dto.name?.trim() || undefined,
          role: 'user',
          termsAcceptedAt: new Date(),
          privacyAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          privacyVersion: PRIVACY_VERSION,
          preferences: {
            language: 'nl',
            notifications: {
              email: true,
              push: true,
              newListings: true,
              priceChanges: true,
              videoReady: true,
            },
          },
        })
        .returning();
    } catch (err: any) {
      // Race-safe: handle unique constraint violation
      // Postgres error code for unique_violation is 23505
      if (err?.code === '23505') {
        throw new ConflictException('Email already registered');
      }
      throw err;
    }

    // Generate tokens
    return this.generateTokens(user);
  }

  async loginWithUser(user: any): Promise<AuthTokens> {
    if (!user?.id) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.db
      .update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id));

    return this.generateTokens(user);
  }

  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.usersService.findByEmail(this.normalizeEmail(email));
    if (!user || !user.passwordHash) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return null;
    }

    return user;
  }

  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    let payload: JwtPayload;
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');
    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET is not configured');
    }
    try {
      payload = this.jwtService.verify<JwtPayload>(refreshToken, { secret: refreshSecret });
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Refresh token expired');
      }
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.usersService.findById(payload.sub);
    if (!user || !user.refreshToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Verify refresh token matches
    const isValid = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!isValid) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Check if refresh token is expired
    if (user.refreshTokenExpiresAt && new Date() > user.refreshTokenExpiresAt) {
      throw new UnauthorizedException('Refresh token expired');
    }

    return this.generateTokens(user);
  }

  async logout(userId: string): Promise<void> {
    await this.db
      .update(users)
      .set({
        refreshToken: null,
        refreshTokenExpiresAt: null,
      })
      .where(eq(users.id, userId));
  }

  private async generateTokens(user: any): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = this.jwtService.sign(payload);

    // Generate refresh token
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');
    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET is not configured');
    }
    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get<string>('jwt.refreshExpiresIn'),
      secret: refreshSecret,
      jwtid: randomUUID(),
    });

    // Hash and store refresh token
    const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
    const refreshExpiresIn = this.configService.get<string>('jwt.refreshExpiresIn');
    const expiresAt = this.calculateExpiryDate(refreshExpiresIn || '7d');

    await this.db
      .update(users)
      .set({
        refreshToken: hashedRefreshToken,
        refreshTokenExpiresAt: expiresAt,
      })
      .where(eq(users.id, user.id));

    return {
      accessToken,
      refreshToken,
      expiresIn: this.getExpiresInSeconds(this.configService.get<string>('jwt.expiresIn') || '15m'),
    };
  }

  private calculateExpiryDate(duration: string): Date {
    const seconds = this.getExpiresInSeconds(duration);
    return new Date(Date.now() + seconds * 1000);
  }

  private getExpiresInSeconds(duration: string): number {
    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) return 900; // Default 15 minutes

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 3600;
      case 'd':
        return value * 86400;
      default:
        return 900;
    }
  }
}
