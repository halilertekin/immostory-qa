#!/bin/bash

API_BASE="http://localhost:3234/api/v1"
EMAIL="admin@admin.com"
PASSWORD="test123"
JOB_ID="8c06934e-1776-440c-92d1-b4dbbd4d793e"

echo "=========================================="
echo "Checking Final Result"
echo "=========================================="

# Login
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")

TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.accessToken')

# Get job status
STATUS_RESPONSE=$(curl -s -X GET "$API_BASE/jobs/$JOB_ID" \
  -H "Authorization: Bearer $TOKEN")

echo ""
echo "Job Status:"
echo "$STATUS_RESPONSE" | jq .

STATUS=$(echo $STATUS_RESPONSE | jq -r '.status')
VIDEO_URL=$(echo $STATUS_RESPONSE | jq -r '.videoUrl // "null"')
STORY=$(echo $STATUS_RESPONSE | jq -r '.storyScript // "null"')
AUDIO_URL=$(echo $STATUS_RESPONSE | jq -r '.audioUrl // "null"')
SUBTITLES_URL=$(echo $STATUS_RESPONSE | jq -r '.subtitlesUrl // "null"')

echo ""
echo "=========================================="
echo "Summary:"
echo "=========================================="
echo "Status: $STATUS"
[ "$STORY" != "null" ] && echo "✅ Story Generated (${STORY:0:50}...)"
[ "$AUDIO_URL" != "null" ] && echo "✅ TTS Audio: $AUDIO_URL"
[ "$SUBTITLES_URL" != "null" ] && echo "✅ Subtitles: $SUBTITLES_URL"
[ "$VIDEO_URL" != "null" ] && echo "✅ Video URL: $VIDEO_URL"

# Check MinIO upload
if [ "$VIDEO_URL" != "null" ]; then
  echo ""
  echo "Checking MinIO upload..."
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$VIDEO_URL")
  echo "HTTP Status: $HTTP_CODE"
  
  if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ Video successfully uploaded to MinIO!"
  else
    echo "❌ MinIO upload verification failed"
  fi
fi

# Show recent logs
echo ""
echo "Recent Backend Logs (video generation):"
tail -200 /tmp/backend.log | grep -E "\[VideoGenerator\]|\[FFmpeg\]|\[Ken Burns\]|\[Story\]|\[TTS\]|\[Subtitle\]|completed" | tail -30
