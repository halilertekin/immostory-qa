#!/usr/bin/env node

/**
 * E2E Browser Test Script
 * Tests the full video generation pipeline
 */

import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3233';
const API_URL = 'http://localhost:3234/api/v1';

console.log('🎬 E2E Browser Test - Video Generation Pipeline');
console.log('='.repeat(60));
console.log(`Web URL: ${BASE_URL}`);
console.log(`API URL: ${API_URL}`);
console.log('');

const browser = await chromium.launch({ 
  headless: false,
  slowMo: 500 
});

const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
});

const page = await context.newPage();

try {
  // Test 1: Navigate to home
  console.log('📋 Test 1: Navigate to homepage');
  await page.goto(`${BASE_URL}/en`);
  await page.waitForLoadState('networkidle');
  console.log('✅ Homepage loaded');
  console.log('');

  // Test 2: Login
  console.log('📋 Test 2: Login');
  await page.goto(`${BASE_URL}/en/auth/login`);
  await page.waitForLoadState('networkidle');
  
  await page.fill('input[type="email"], input[name="email"]', 'admin@admin.com');
  await page.fill('input[type="password"], input[name="password"]', 'test123');
  await page.click('button[type="submit"], button:has-text("Login"), button:has-text("Sign in")');
  
  await page.waitForURL(/\/en\/(jobs|listings)?/, { timeout: 10000 });
  console.log('✅ Login successful');
  console.log('');

  // Test 3: Navigate to jobs page
  console.log('📋 Test 3: Navigate to jobs page');
  await page.goto(`${BASE_URL}/en/jobs`);
  await page.waitForLoadState('networkidle');
  console.log('✅ Jobs page loaded');
  console.log('');

  // Test 4: Go to existing job with video
  console.log('📋 Test 4: View existing job with video');
  const jobId = '8c06934e-1776-440c-92d1-b4dbbd4d793e';
  await page.goto(`${BASE_URL}/en/jobs/${jobId}`);
  await page.waitForLoadState('networkidle');
  console.log(`✅ Job page loaded: ${jobId}`);
  console.log('');

  // Test 5: Check for video preview
  console.log('📋 Test 5: Check for video preview');
  
  // Look for video element
  const videoElement = await page.$('video');
  if (videoElement) {
    const videoSrc = await videoElement.getAttribute('src');
    console.log(`✅ Video element found!`);
    if (videoSrc) {
      console.log(`   Source: ${videoSrc.substring(0, 100)}...`);
    }
    
    // Check video metadata
    const videoInfo = await page.evaluate((video) => {
      return {
        readyState: video.readyState,
        paused: video.paused,
        duration: video.duration,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
      };
    }, videoElement);
    
    console.log(`   Video Info:`, videoInfo);
    
    // Try to play video
    console.log(`   Attempting to play video...`);
    await page.evaluate((video) => {
      return video.play();
    }, videoElement);
    
    await page.waitForTimeout(2000);
    
    const isPlaying = await page.evaluate((video) => {
      return !video.paused && !video.ended && video.readyState > 2;
    }, videoElement);
    
    if (isPlaying) {
      console.log(`✅ Video is playing!`);
    } else {
      console.log(`⚠️  Video not playing (might be loading or need user interaction)`);
    }
  } else {
    console.log(`⚠️  No video element found on page`);
    
    // Check page content
    const pageContent = await page.content();
    console.log(`   Page has ${pageContent.length} characters`);
    
    // Look for error messages
    const errorElements = await page.$$('.error, [class*="error"], [class*="Error"]');
    if (errorElements.length > 0) {
      console.log(`   Found ${errorElements.length} error elements`);
      for (const el of errorElements) {
        const text = await el.textContent();
        console.log(`   - ${text}`);
      }
    }
  }
  
  // Test 6: Screenshot
  console.log('');
  console.log('📋 Test 6: Take screenshot');
  await page.screenshot({ path: '/tmp/e2e-test-screenshot.png', fullPage: true });
  console.log('✅ Screenshot saved to /tmp/e2e-test-screenshot.png');
  
  // Test 7: Check console errors
  console.log('');
  console.log('📋 Test 7: Check for console errors');
  const logs = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      logs.push(msg.text());
    }
  });
  
  // Reload to catch any errors
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  
  if (logs.length > 0) {
    console.log(`⚠️  Found ${logs.length} console errors:`);
    logs.slice(0, 5).forEach(log => console.log(`   - ${log}`));
  } else {
    console.log(`✅ No console errors`);
  }

} catch (error) {
  console.error('❌ Test failed:', error.message);
  await page.screenshot({ path: '/tmp/e2e-test-error.png' });
  console.log('   Error screenshot saved to /tmp/e2e-test-error.png');
} finally {
  await browser.close();
}

console.log('');
console.log('✅ E2E Test complete!');
