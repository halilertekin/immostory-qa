// Test setup file for Jest
// This runs before all tests to set up the test environment

// Set mock environment variables for tests
// These are required by packages/database/src/client.ts
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';

// Mock other environment variables that might be needed
process.env.JWT_SECRET = 'test-secret-key-for-jwt-tokens';
process.env.JWT_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.RABBITMQ_URL = 'amqp://localhost:5672';
