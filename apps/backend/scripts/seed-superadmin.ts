/**
 * Seed script to create a superadmin user
 * Run: npx ts-node scripts/seed-superadmin.ts
 */

import * as bcrypt from 'bcrypt';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { eq } from 'drizzle-orm';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '.env' });

// Import schema
import { users } from '../packages/database/src/schema';

const SUPERADMIN_EMAIL = 'admin@admin.com';
const SUPERADMIN_PASSWORD = 'test123';
const SUPERADMIN_NAME = 'Super Admin';

async function seedSuperAdmin() {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
        console.error('❌ DATABASE_URL environment variable is not set');
        process.exit(1);
    }

    const pool = new Pool({
        connectionString: databaseUrl,
    });

    const db = drizzle(pool);

    try {
        console.log('🔍 Checking for existing superadmin user...');

        // Check if user already exists
        const existingUser = await db
            .select()
            .from(users)
            .where(eq(users.email, SUPERADMIN_EMAIL))
            .limit(1);

        if (existingUser.length > 0) {
            console.log('⚠️  Superadmin user already exists, updating role to superadmin...');

            // Update existing user to superadmin
            await db
                .update(users)
                .set({ role: 'superadmin' })
                .where(eq(users.email, SUPERADMIN_EMAIL));

            console.log('✅ Updated existing user to superadmin role');
        } else {
            console.log('📝 Creating new superadmin user...');

            // Hash password
            const passwordHash = await bcrypt.hash(SUPERADMIN_PASSWORD, 10);

            // Create superadmin user
            await db.insert(users).values({
                email: SUPERADMIN_EMAIL,
                passwordHash,
                name: SUPERADMIN_NAME,
                role: 'superadmin',
                emailVerified: true,
                preferences: {
                    language: 'en',
                    notifications: {
                        email: true,
                        push: true,
                        newListings: true,
                        priceChanges: true,
                        videoReady: true,
                    },
                },
            });

            console.log('✅ Superadmin user created successfully!');
        }

        console.log(`
📧 Email: ${SUPERADMIN_EMAIL}
🔑 Password: ${SUPERADMIN_PASSWORD}
👤 Role: superadmin
    `);

    } catch (error) {
        console.error('❌ Error seeding superadmin:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

seedSuperAdmin();
