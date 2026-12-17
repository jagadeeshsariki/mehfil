# shellcheck shell=sh
# Use the dedicated Mac VM if present. Respect an explicit DOCKER_HOST.
if [ -z "${DOCKER_HOST:-}" ] && [ -S "$HOME/.colima/mehfil/docker.sock" ]; then
  export DOCKER_HOST="unix://$HOME/.colima/mehfil/docker.sock"
fi
export AWS_DEFAULT_REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-ap-southeast-2}}"
export SAM_CLI_TELEMETRY=0
export BUILDX_NO_DEFAULT_ATTESTATIONS=1
