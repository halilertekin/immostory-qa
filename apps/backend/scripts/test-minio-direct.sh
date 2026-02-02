#!/bin/bash

# MinIO Direct Test Script
# Tests MinIO connection and bucket operations

cd /Users/halil/code/habil/dakdak/apps/backend

echo "🪣 MinIO Direct Connection Test"
echo "================================"
echo ""

# Load .env values
MINIO_ENDPOINT=$(grep MINIO_ENDPOINT .env | cut -d'=' -f2)
MINIO_PORT=$(grep MINIO_PORT .env | cut -d'=' -f2)
MINIO_ACCESS_KEY=$(grep MINIO_ACCESS_KEY .env | cut -d'=' -f2)
MINIO_SECRET_KEY=$(grep MINIO_SECRET_KEY .env | cut -d'=' -f2)
MINIO_BUCKET=$(grep MINIO_BUCKET_NAME .env | cut -d'=' -f2)
MINIO_USE_SSL=$(grep MINIO_USE_SSL .env | cut -d'=' -f2)

echo "Configuration:"
echo "  Endpoint: $MINIO_ENDPOINT:$MINIO_PORT"
echo "  Bucket: $MINIO_BUCKET"
echo "  SSL: $MINIO_USE_SSL"
echo ""

# Test with mc (MinIO Client) if available
if command -v mc &> /dev/null; then
    echo "📋 Using MinIO Client (mc)"
    echo "================================"
    
    # Configure alias
    mc alias set dakdak-minio \
        "https://$MINIO_ENDPOINT:$MINIO_PORT" \
        "$MINIO_ACCESS_KEY" \
        "$MINIO_SECRET_KEY" \
        --api S3v4 2>&1
    
    echo ""
    echo "📋 Listing buckets:"
    mc ls dakdak-minio 2>&1 || echo "No buckets found or connection failed"
    
    echo ""
    echo "📋 Checking bucket '$MINIO_BUCKET':"
    mc ls dakdak-minio/$MINIO_BUCKET 2>&1 || echo "Bucket does not exist"
    
    echo ""
    echo "📋 Creating bucket if needed:"
    mc mb dakdak-minio/$MINIO_BUCKET --ignore-existing 2>&1
    
    echo ""
    echo "📋 Testing upload:"
    echo "Test content $(date)" > /tmp/minio-test.txt
    mc cp /tmp/minio-test.txt dakdak-minio/$MINIO_BUCKET/test/connection-test-$(date +%s).txt 2>&1
    
    echo ""
    echo "📋 Bucket contents after upload:"
    mc ls dakdak-minio/$MINIO_BUCKET/ 2>&1
    
else
    echo "⚠️  MinIO Client (mc) not installed"
    echo "Install with: brew install minio/stable/mc"
    echo ""
    echo "📋 Testing with curl:"
    echo "================================"
    
    # Test basic connectivity
    echo "Testing endpoint reachability..."
    curl -s -o /dev/null -w "HTTP %{http_code}\n" \
        --connect-timeout 10 \
        "https://$MINIO_ENDPOINT:$MINIO_PORT/minio/health/live" 2>&1 || echo "Connection failed"
    
    echo ""
    echo "📋 Testing bucket access (should return 403 without proper auth):"
    curl -s -o /dev/null -w "HTTP %{http_code}\n" \
        --connect-timeout 10 \
        "https://$MINIO_ENDPOINT:$MINIO_PORT/$MINIO_BUCKET/" 2>&1
fi

echo ""
echo "✅ Test complete!"
