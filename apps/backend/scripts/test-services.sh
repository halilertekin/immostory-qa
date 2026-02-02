#!/bin/bash
set -e

echo "=========================================="
echo "MinIO & ElevenLabs Diagnostic"
echo "=========================================="

# Test 1: MinIO Connection
echo ""
echo "Test 1: MinIO Connection"
echo "----------------------------------------"

MINIO_ENDPOINT="minio.2run.be:443"
echo "Checking MinIO at $MINIO_ENDPOINT..."

HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "https://$MINIO_ENDPOINT" --max-time 10)
echo "HTTP Status: $HTTP_CODE"

if [ "$HTTP_CODE" = "403" ] || [ "$HTTP_CODE" = "401" ]; then
    echo "✅ MinIO server is reachable"
elif [ "$HTTP_CODE" = "000" ]; then
    echo "❌ MinIO server NOT reachable (timeout)"
else
    echo "⚠️  MinIO status: $HTTP_CODE"
fi

# Test 2: ElevenLabs API
echo ""
echo "Test 2: ElevenLabs API"
echo "----------------------------------------"

API_KEY="sk_2e3bb629bc0f6d1cb8b44f7325d01b265c819a9eb817d2da"
echo "Testing ElevenLabs API..."

VOICES_RESPONSE=$(curl -s -w "\n%{http_code}" "https://api.elevenlabs.io/v1/voices" \
  -H "xi-api-key: $API_KEY" \
  --max-time 10)

HTTP_CODE=$(echo "$VOICES_RESPONSE" | tail -n 1)
BODY=$(echo "$VOICES_RESPONSE" | sed '$d')

echo "HTTP Status: $HTTP_CODE"

if [ "$HTTP_CODE" = "200" ]; then
    VOICE_COUNT=$(echo "$BODY" | jq '.voices | length' 2>/dev/null || echo "0")
    echo "✅ ElevenLabs API working! $VOICE_COUNT voices"
elif [ "$HTTP_CODE" = "401" ]; then
    echo "❌ ElevenLabs auth FAILED (401)"
elif [ "$HTTP_CODE" = "000" ]; then
    echo "❌ ElevenLabs NOT reachable"
else
    echo "⚠️  Status: $HTTP_CODE"
fi

# Test 3: ElevenLabs Quota
echo ""
echo "Test 3: ElevenLabs Quota"
echo "----------------------------------------"

QUOTA_RESPONSE=$(curl -s -w "\n%{http_code}" "https://api.elevenlabs.io/v1/user/subscription" \
  -H "xi-api-key: $API_KEY" \
  --max-time 10)

QUOTA_HTTP=$(echo "$QUOTA_RESPONSE" | tail -n 1)
QUOTA_BODY=$(echo "$QUOTA_RESPONSE" | sed '$d')

echo "HTTP Status: $QUOTA_HTTP"

if [ "$QUOTA_HTTP" = "200" ]; then
    CHAR_COUNT=$(echo "$QUOTA_BODY" | jq '.character_count' 2>/dev/null || echo "0")
    CHAR_LIMIT=$(echo "$QUOTA_BODY" | jq '.character_limit' 2>/dev/null || echo "0")
    REMAINING=$(echo "$QUOTA_BODY" | jq '.remaining_characters' 2>/dev/null || echo "0")
    
    echo "✅ ElevenLabs quota:"
    echo "   Used: $CHAR_COUNT / $CHAR_LIMIT"
    echo "   Remaining: $REMAINING"
else
    echo "❌ Quota check failed (HTTP $QUOTA_HTTP)"
fi

echo ""
echo "=========================================="
echo "Diagnostic Complete"
echo "=========================================="
