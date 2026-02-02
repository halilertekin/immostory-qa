#!/bin/bash
set -e

API_BASE="http://localhost:3234/api/v1"
EMAIL="admin@admin.com"
PASSWORD="test123"

echo "=========================================="
echo "E2E Video Generation Test (With Existing Job)"
echo "=========================================="

# Step 1: Login
echo ""
echo "Step 1: Login..."
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")

TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.accessToken')
echo "Got token: ${TOKEN:0:20}..."

# Step 2: Get existing awaiting_approval job
echo ""
echo "Step 2: Finding existing awaiting_approval job..."
JOBS_RESPONSE=$(curl -s -X GET "$API_BASE/jobs" -H "Authorization: Bearer $TOKEN")

# Find first awaiting_approval job with valid previewData and images
JOB_ID=$(echo "$JOBS_RESPONSE" | jq -r '.data[] | select(.status == "awaiting_approval") | select(.previewData.images != null and (.previewData.images | length) > 0) | .id' | head -n 1)

if [ -z "$JOB_ID" ] || [ "$JOB_ID" = "null" ]; then
  echo "No valid awaiting_approval job found. Creating new one with mock data..."
  
  # Create a new job with mock data
  CREATE_RESPONSE=$(curl -s -X POST "$API_BASE/jobs" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d '{
      "url": "https://www.immoweb.be/nl/zoekertje/huis/te-koop/mol/2400/21304045",
      "language": "nl",
      "style": "reels",
      "duration": 45
    }')
  
  echo "Create Response: $CREATE_RESPONSE"
  JOB_ID=$(echo "$CREATE_RESPONSE" | jq -r '.jobId // .id')
  
  if [ -z "$JOB_ID" ] || [ "$JOB_ID" = "null" ]; then
    echo "ERROR: Could not create job"
    exit 1
  fi
fi

echo "Using Job ID: $JOB_ID"

# Step 3: Get job details
echo ""
echo "Step 3: Getting job details..."
JOB_DETAILS=$(curl -s -X GET "$API_BASE/jobs/$JOB_ID" -H "Authorization: Bearer $TOKEN")
echo "$JOB_DETAILS" | jq .

TITLE=$(echo "$JOB_DETAILS" | jq -r '.previewData.title // "N/A"')
IMAGES=$(echo "$JOB_DETAILS" | jq '.previewData.images | length')
echo "Title: $TITLE"
echo "Images: $IMAGES"

# Step 4: Approve job
echo ""
echo "Step 4: Approving job to start video generation..."
APPROVE_RESPONSE=$(curl -s -X POST "$API_BASE/jobs/$JOB_ID/approve" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"language":"nl","style":"reels","duration":45}')

echo "Approve Response:"
echo "$APPROVE_RESPONSE" | jq .

# Step 5: Poll job status
echo ""
echo "Step 5: Polling job status..."
for i in {1..60}; do
  STATUS_RESPONSE=$(curl -s -X GET "$API_BASE/jobs/$JOB_ID" \
    -H "Authorization: Bearer $TOKEN")

  STATUS=$(echo $STATUS_RESPONSE | jq -r '.status')
  VIDEO_URL=$(echo $STATUS_RESPONSE | jq -r '.videoUrl // .signedUrl // "null"')
  STORY=$(echo $STATUS_RESPONSE | jq -r '.storyScript // "null"')
  
  echo ""
  echo "=========================================="
  echo "[$i/60] Status: $STATUS"
  echo "=========================================="
  
  # Show relevant backend logs
  echo "--- Backend Logs (video related) ---"
  tail -50 /tmp/backend.log | grep -E "\[VideoGenerator\]|\[FFmpeg\]|\[Ken Burns\]|\[Story\]|\[TTS\]|\[Subtitle\]" | tail -20
  
  if [ "$STORY" != "null" ] && [ ! -z "$STORY" ]; then
    echo ""
    echo "✅ Story Generated: ${STORY:0:100}..."
  fi
  
  if [ "$STATUS" = "completed" ] || [ "$STATUS" = "done" ]; then
    echo ""
    echo "=========================================="
    echo "SUCCESS! Video generation completed!"
    echo "=========================================="
    echo "Video URL: $VIDEO_URL"
    echo "$STATUS_RESPONSE" | jq .
    
    # Verify MinIO upload
    if [ "$VIDEO_URL" != "null" ]; then
      echo ""
      echo "Checking MinIO upload..."
      curl -s -I "$VIDEO_URL" | head -5
    fi
    
    exit 0
  fi

  if [ "$STATUS" = "failed" ]; then
    echo ""
    echo "=========================================="
    echo "FAILED! Video generation failed"
    echo "=========================================="
    echo "$STATUS_RESPONSE" | jq .
    
    # Show error logs
    echo ""
    echo "--- Error Logs ---"
    tail -100 /tmp/backend.log | grep -i error
    exit 1
  fi

  sleep 10
done

echo ""
echo "TIMEOUT: Polling ended after 10 minutes"
