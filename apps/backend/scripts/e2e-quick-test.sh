#!/bin/bash
set -e

API_BASE="http://localhost:3234/api/v1"
EMAIL="admin@admin.com"
PASSWORD="test123"

echo "=========================================="
echo "E2E Video Generation Test - Quick Test"
echo "=========================================="

# Step 1: Login
echo ""
echo "Step 1: Login..."
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")

TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.accessToken')
echo "Got token: ${TOKEN:0:20}..."

# Step 2: Get existing awaiting_approval job with images
echo ""
echo "Step 2: Finding job with valid previewData..."
JOBS_RESPONSE=$(curl -s -X GET "$API_BASE/jobs?limit=50" -H "Authorization: Bearer $TOKEN")

# Find first awaiting_approval job with valid previewData and images
JOB_ID=$(echo "$JOBS_RESPONSE" | jq -r '.data[] | select(.status == "awaiting_approval") | select(.previewData.images != null and (.previewData.images | length) > 0) | .id' | head -n 1)

if [ -z "$JOB_ID" ] || [ "$JOB_ID" = "null" ]; then
  echo "No valid job found. Creating a new one..."
  # Use the immoscoop URL that worked before
  PREVIEW_RESPONSE=$(curl -s -X POST "$API_BASE/jobs/preview" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d '{"url":"https://www.immoscoop.be/te-koop/2000-antwerpen/1042974"}')
  
  echo "Preview Response:"
  echo "$PREVIEW_RESPONSE" | jq .
  
  JOB_ID=$(echo "$PREVIEW_RESPONSE" | jq -r '.jobId')
  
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
TITLE=$(echo "$JOB_DETAILS" | jq -r '.previewData.title // "N/A"')
IMAGES=$(echo "$JOB_DETAILS" | jq '.previewData.images | length')
echo "Title: $TITLE"
echo "Images: $IMAGES"

# Step 4: Approve job with correct style
echo ""
echo "Step 4: Approving job (style: modern)..."
APPROVE_RESPONSE=$(curl -s -X POST "$API_BASE/jobs/$JOB_ID/approve" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"language":"nl","style":"modern","duration":45}')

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
  AUDIO_URL=$(echo $STATUS_RESPONSE | jq -r '.audioUrl // "null"')
  SUBTITLES_URL=$(echo $STATUS_RESPONSE | jq -r '.subtitlesUrl // "null"')
  
  echo ""
  echo "=========================================="
  echo "[$i/60] Status: $STATUS"
  echo "=========================================="
  
  [ "$STORY" != "null" ] && echo "✅ Story: ${STORY:0:80}..."
  [ "$AUDIO_URL" != "null" ] && echo "✅ Audio: $AUDIO_URL"
  [ "$SUBTITLES_URL" != "null" ] && echo "✅ Subtitles: $SUBTITLES_URL"
  [ "$VIDEO_URL" != "null" ] && echo "✅ Video: $VIDEO_URL"
  
  # Show backend logs
  echo "--- Backend Logs ---"
  tail -30 /tmp/backend.log | grep -E "\[VideoGenerator\]|\[FFmpeg\]|\[Ken Burns\]|\[Story\]|\[TTS\]|\[Subtitle\]|\[JobsService\]" || tail -10 /tmp/backend.log
  
  if [ "$STATUS" = "completed" ] || [ "$STATUS" = "done" ]; then
    echo ""
    echo "=========================================="
    echo "SUCCESS! Video generation completed!"
    echo "=========================================="
    echo "Video URL: $VIDEO_URL"
    
    # Verify MinIO upload
    if [ "$VIDEO_URL" != "null" ]; then
      echo ""
      echo "Verifying MinIO upload..."
      HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$VIDEO_URL")
      echo "HTTP Status: $HTTP_CODE"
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
echo "TIMEOUT"
