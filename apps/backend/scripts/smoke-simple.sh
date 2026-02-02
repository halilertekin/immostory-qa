#!/bin/bash

echo "🔥 Simple Smoke Test"
echo "===================="
echo ""

API_URL="http://localhost:3234/api/v1"

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counter
PASS=0
FAIL=0

# Test helper
test_api() {
    local name="$1"
    local method="$2"
    local endpoint="$3"
    local data="$4"
    local token="$5"
    
    echo -n "Testing $name... "
    
    local curl_opts="-s -w '%{http_code}' -o /tmp/smoke_response.txt"
    if [ -n "$data" ]; then
        curl_opts="$curl_opts -X $method -H 'Content-Type: application/json' -d '$data'"
    else
        curl_opts="$curl_opts -X $method"
    fi
    
    if [ -n "$token" ]; then
        curl_opts="$curl_opts -H 'Authorization: Bearer $token'"
    fi
    
    local response=$(curl $curl_opts "${API_URL}${endpoint}")
    local http_code=$(echo "$response" | tail -c 3)
    local body=$(cat /tmp/smoke_response.txt)
    
    if [ "$http_code" = "200" ] || [ "$http_code" = "201" ]; then
        echo -e "${GREEN}✓ PASS${NC} (HTTP $http_code)"
        ((PASS++))
        return 0
    else
        echo -e "${RED}✗ FAIL${NC} (HTTP $http_code)"
        echo "  Response: $body" | head -c 200
        ((FAIL++))
        return 1
    fi
}

echo "Backend Health Check"
test_api "Health Endpoint" "GET" "/health" ""

echo ""
echo "Auth Tests"
echo "-----------"
# Register new user
EMAIL="smoke-$(date +%s)@example.com"
REGISTER_RESPONSE=$(curl -s -X POST "${API_URL}/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"SmokeTest!12345\",\"name\":\"Smoke Test\",\"termsAccepted\":true,\"privacyAccepted\":true}")

TOKEN=$(echo $REGISTER_RESPONSE | jq -r '.accessToken // empty')

if [ "$TOKEN" != "null" ] && [ -n "$TOKEN" ]; then
    echo -e "${GREEN}✓ PASS${NC} - Register successful"
    ((PASS++))
else
    echo -e "${RED}✗ FAIL${NC} - Register failed"
    ((FAIL++))
    echo "  Response: $REGISTER_RESPONSE"
fi

echo ""
echo "Jobs Tests"
echo "----------"

# Preview
test_api "Job Preview" "POST" "/jobs/preview" \
  '{"url":"https://www.immoscoop.be/te-koop/2400-mol/1044423"}' \
  "$TOKEN"

# List jobs
test_api "List Jobs" "GET" "/jobs" "" "$TOKEN"

echo ""
echo "AI Tests"
echo "--------"
test_api "Get Voices" "GET" "/ai/voices" "" "$TOKEN"

echo ""
echo "Storage Tests"
echo "-------------"
test_api "List Storage Files" "GET" "/storage/files/8c06934e-1776-440c-92d1-b4dbbd4d793e" "" "$TOKEN"

echo ""
echo "================================"
echo -e "${GREEN}Passed: $PASS${NC}"
echo -e "${RED}Failed: $FAIL${NC}"
echo "================================"

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}All tests passed!${NC}"
    exit 0
else
    echo -e "${RED}Some tests failed!${NC}"
    exit 1
fi
