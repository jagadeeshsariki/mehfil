#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/docker-env.sh
export AWS_PROFILE="${AWS_PROFILE:-mehfil}"
export AWS_PAGER=""
stack="${STACK_NAME:-mehfil-slice1}"
case "${1:-app}" in
  smoke) template=smoke.yaml ;;
  app) template=template.yaml ;;
  *) echo 'Use scripts/deploy.sh [smoke|app]' >&2; exit 2 ;;
esac
aws sts get-caller-identity --region "$AWS_DEFAULT_REGION" --query 'length(Account)' >/dev/null
if [ "$template" = smoke.yaml ]; then
  # Avoid removing Amplify if someone repeats the initial smoke step.
  existing=$(aws cloudformation list-stacks --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE UPDATE_ROLLBACK_COMPLETE \
    --query "StackSummaries[?StackName=='$stack'].StackName | [0]" --output text)
  if [ "$existing" = "$stack" ]; then
    echo "Use the current stack's /smoke endpoint. Skipping bootstrap to preserve the existing stack."
    url=$(aws cloudformation describe-stacks --stack-name "$stack" \
      --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
    curl -fsS "$url/smoke"
    exit 0
  fi
fi
docker info --format 'Docker {{.ServerVersion}} / {{.Architecture}}'
sam validate --lint --template-file "$template" --region "$AWS_DEFAULT_REGION"
sam build --template-file "$template"
sam deploy --template-file .aws-sam/build/template.yaml --stack-name "$stack" \
  --region "$AWS_DEFAULT_REGION" --capabilities CAPABILITY_IAM \
  --resolve-image-repos --resolve-s3 --no-confirm-changeset --no-fail-on-empty-changeset
url=$(aws cloudformation describe-stacks --region "$AWS_DEFAULT_REGION" --stack-name "$stack" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
echo "API: $url"
curl --fail --silent --show-error --retry 3 "$url/smoke" | python3 -c '
import json, sys
data = json.load(sys.stdin)
print(data)
if data.get("status") != "OPTIMAL" or data.get("x") != 3 or data.get("architecture") != "aarch64":
    raise SystemExit("CP-SAT smoke failed")
'
if [ "$template" = template.yaml ]; then
  ./scripts/publish.sh
fi
