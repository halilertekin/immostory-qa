#!/bin/bash

set -e

# MinIO configuration from .env
MINIO_ENDPOINT="minio2run.be:443"
MINIO_ACCESS_KEY="67RvX8RCtzObipmPOiMQ"
MINIO_SECRET_KEY="kktN9T2jEnJPtRNqTXRAyiGgEU5PHCF8m7d9cQjs"
MINIO_BUCKET="immostory"

echo "=========================================="
echo "MinIO Upload Test"
echo "=========================================="

# Install MinIO CLI if not exists
if ! command -v mc &> /dev/null; then
    echo "Installing MinIO Client..."
    if [[ "$OSTYPE" == "darwin"* ]]; then
        curl -sLo /tmp/mc https://dl.min.io/client/mc/release/darwin-amd64/archive/mc.RELEASE.2024-09-21T05-27-15Z >& /dev/null
        unzip -o /tmp/mc.zip -d /usr/local/bin 2>&1 | tail -5
        rm /tmp/mc.zip
    else
        wget -q https://dl.min.io/client/mc/release/linux-amd64/archive/mc.RELEASE.2024-09-21T05-27-15Z -O /tmp/mc.zip
        unzip -o /tmp/mc.zip -d /usr/local/bin 2>&1 | tail -5
        rm /tmp/mc.zip
    fi
    echo "MinIO Client installed"
fi

# Configure MinIO alias
echo ""
echo "Configuring MinIO client..."
mc alias set minio https://$MINIO_ENDPOINT $MINIO_ACCESS_KEY $MINIO_SECRET_KEY --api S3v4 2>&1 || echo "Alias may already exist"

# Test bucket
echo ""
echo "Test 1: Check bucket existence"
echo "----------------------------------------"
if mc ls minio/$MINIO_BUCKET >&/dev/null; then
    echo "✅ Bucket '$MINIO_BUCKET' exists"
else
    echo "⚠️  Bucket '$MINIO_BUCKET' not found or access denied"
    echo "Creating bucket..."
    mc mb minio/$MINIO_BUCKET 2>&1 || echo "Note: May need policy setup"
fi

# Test 2: Create a test file
echo ""
echo "Test 2: Upload test file"
echo "----------------------------------------"
TEST_FILE="/tmp/minio_test_$(date +%s).txt"
echo "This is a test file for MinIO upload verification - $(date)" > "$TEST_FILE"
echo "Created test file: $TEST_FILE"

# Upload test
UPLOAD_OUTPUT=$(mc cp "$TEST_FILE" minio/$MINIO_BUCKET/test/ 2>&1)
if echo "$UPLOAD_OUTPUT" | grep -q "Error\|error\|failed"; then
    echo "❌ Upload failed:"
    echo "$UPLOAD_OUTPUT"
else
    echo "✅ Upload successful"
    
    # List files to verify
    echo ""
    echo "Files in bucket test/ prefix:"
    mc ls minio/$MINIO_BUCKET/test/ 2>&1 || echo "Note: May need to check with different command"
fi

# Test 3: Check if video from E2E test exists
echo ""
echo "Test 3: Check uploaded video"
echo "----------------------------------------"
VIDEO_KEY="videos/8c06934e-1776-440c-92d1-b4dbbd4d793e/video_8c06934e-1776-440c-92d1-b4dbbd4d793e.mp4"

if mc stat minio/$MINIO_BUCKET/$VIDEO_KEY >&/dev/null; then
    echo "✅ Video file EXISTS in MinIO!"
    echo "Key: $VIDEO_KEY"
    
    # Get file size
    SIZE=$(mc stat minio/$MINIO_BUCKET/$VIDEO_KEY --json 2>&1 | jq '.size // "unknown"')
    echo "Size: $SIZE bytes"
else
    echo "❌ Video file NOT found in MinIO"
    echo "Key: $VIDEO_KEY"
    echo ""
    echo "Checking what videos exist..."
    mc ls minio/$MINIO_BUCKET/videos/ 2>&1 | head -20 || echo "Could not list videos"
fi

# Test 4: Check bucket policy
echo ""
echo "Test 4: Bucket policy"
echo "echo "----------------------------------------"
echo "Current bucket policy:"
mc policy get minio/$MINIO_BUCKET 2>&1 || echo "Could not get policy (bucket may be private)"

echo ""
echo "=========================================="
echo "MinIO Test Complete"
echo "=========================================="
