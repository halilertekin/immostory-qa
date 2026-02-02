#!/bin/bash
set -e

API_BASE="http://localhost:3234/api/v1"
EMAIL="admin@admin.com"
PASSWORD="test123"
# Immoweb URL instead - more reliable
LISTING_URL="https://www.immoweb.be/en/search/house/for-sale/antwerp/2000?countries=BE&page=0&orderBy=newest"

echo "=========================================="
echo "E2E Video Generation Test"
echo "=========================================="

# Step 1: Login
echo ""
echo "Step 1: Login..."
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")

echo "Login Response: $LOGIN_RESPONSE"

TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.accessToken // .access_token // .token')

if [ "$TOKEN" = "null" ] || [ -z "$TOKEN" ]; then
  echo "ERROR: Failed to get access token"
  exit 1
fi

echo "Got token: ${TOKEN:0:20}..."

# Step 2: Preview Job (Use a working immoweb listing)
echo ""
echo "Step 2: Preview Job (Testing with direct immoweb listing)..."
# Using a specific listing URL
PREVIEW_RESPONSE=$(curl -s -X POST "$API_BASE/jobs/preview" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"url\":\"https://www.immoweb.be/en/classified/house/for-sale/antwerp/2000/1043009?id=12345\"}")

echo "Preview Response:"
echo "$PREVIEW_RESPONSE" | jq .

JOB_ID=$(echo $PREVIEW_RESPONSE | jq -r '.jobId')

if [ "$JOB_ID" = "null" ] || [ -z "$JOB_ID" ]; then
  echo "ERROR: Failed to get job ID - checking if listing exists in DB..."
  # Try to get any existing job to verify connection
  curl -s -X GET "$API_BASE/jobs" -H "Authorization: Bearer $TOKEN" | jq .
  exit 1
fi

echo "Job ID: $JOB_ID"

# Check listing data
TITLE=$(echo $PREVIEW_RESPONSE | jq -r '.listing.title')
IMAGES=$(echo $PREVIEW_RESPONSE | jq '.listing.images | length')
echo "Listing Title: $TITLE"
echo "Images Count: $IMAGES"

# Step 3: Approve Job (Start video generation)
echo ""
echo "Step 3: Approving job to start video generation..."
APPROVE_RESPONSE=$(curl -s -X POST "$API_BASE/jobs/$JOB_ID/approve" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"language":"nl","style":"modern","duration":45}')

echo "Approve Response:"
echo "$APPROVE_RESPONSE" | jq .

# Step 4: Poll job status with backend logs
echo ""
echo "Step 4: Polling job status and checking backend logs..."
for i in {1..30}; do
  STATUS_RESPONSE=$(curl -s -X GET "$API_BASE/jobs/$JOB_ID" \
    -H "Authorization: Bearer $TOKEN")

  STATUS=$(echo $STATUS_RESPONSE | jq -r '.status')
  VIDEO_URL=$(echo $STATUS_RESPONSE | jq -r '.videoUrl // .signedUrl // "null"')
  
  # Show latest backend logs for this job
  echo ""
  echo "[$i/30] Status: $STATUS"
  echo "--- Backend Logs (last 20 lines) ---"
  tail -20 /tmp/backend.log | grep -E "\[JobsService\]|\[VideoGenerator\]|\[FFmpeg\]|\[Story\]|\[TTS\]|\[Subtitle\]|\[Ken Burns\]" || tail -20 /tmp/backend.log

  # Check for completion or failure
  if [ "$STATUS" = "completed" ] || [ "$STATUS" = "done" ]; then
    echo ""
    echo "=========================================="
    echo "SUCCESS! Video generation completed!"
    echo "=========================================="
    echo "Video URL: $VIDEO_URL"
    echo "$STATUS_RESPONSE" | jq .
    
    # Check MinIO upload
    echo ""
    echo "Checking MinIO upload..."
    if [ "$VIDEO_URL" != "null" ]; then
      echo "Video uploaded to: $VIDEO_URL"
    fi
    
    exit 0
  fi

  if [ "$STATUS" = "failed" ]; then
    echo ""
    echo "=========================================="
    echo "FAILED! Video generation failed"
    echo "=========================================="
    echo "$STATUS_RESPONSE" | jq .
    exit 1
  fi

  sleep 10
done

echo ""
echo "=========================================="
echo "TIMEOUT: Video generation did not complete"
echo "=========================================="
echo "Final status:"
curl -s -X GET "$API_BASE/jobs/$JOB_ID" -H "Authorization: Bearer $TOKEN" | jq .
exit 1
