#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/docker-env.sh
export AWS_PROFILE="${AWS_PROFILE:-mehfil}"
export AWS_PAGER=""
stack="${STACK_NAME:-mehfil-slice1}"
url=$(aws cloudformation describe-stacks --stack-name "$stack" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
python3 scripts/verify.py "$url"
app_id=$(aws cloudformation describe-stacks --stack-name "$stack" \
  --query "Stacks[0].Outputs[?OutputKey=='AmplifyId'].OutputValue | [0]" --output text)
npm --prefix frontend ci --ignore-scripts --no-fund
VITE_API_URL="$url" npm --prefix frontend run build
python3 scripts/publish.py "$app_id"
aws cloudformation describe-stacks --stack-name "$stack" \
  --query "Stacks[0].Outputs[?OutputKey=='WebUrl'].OutputValue | [0]" --output text
