#!/bin/sh
set -eu

ENDPOINT_URL="${VITAL_S3_ENDPOINT_URL:-http://localstack:4566}"
EVIDENCE_BUCKET="${VITAL_S3_EVIDENCE_BUCKET:-vital-evidence-private}"
SOCIAL_BUCKET="${VITAL_S3_SOCIAL_BUCKET:-vital-social-public}"

ensure_bucket() {
  bucket="$1"
  if aws --endpoint-url="$ENDPOINT_URL" s3api head-bucket --bucket "$bucket" >/dev/null 2>&1; then
    echo "Bucket already exists: $bucket"
  else
    echo "Creating S3 bucket: $bucket"
    aws --endpoint-url="$ENDPOINT_URL" s3 mb "s3://$bucket"
  fi
}

ensure_bucket "$EVIDENCE_BUCKET"
ensure_bucket "$SOCIAL_BUCKET"

# Keep private evidence bucket explicitly locked against public access
aws --endpoint-url="$ENDPOINT_URL" s3api put-public-access-block \
  --bucket "$EVIDENCE_BUCKET" \
  --public-access-block-configuration \
  "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true" >/dev/null 2>&1 || true

echo "LocalStack S3 initialization complete."
