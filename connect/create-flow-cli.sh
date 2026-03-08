#!/bin/bash
# Create VaaniSetu contact flow via AWS CLI.
# Usage: ./create-flow-cli.sh [instance-id]
# Instance ID default: feb06179-c91e-45d7-aff4-ca04ccd5fff4

set -e
INSTANCE_ID="${1:-feb06179-c91e-45d7-aff4-ca04ccd5fff4}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
FLOW_FILE="${SCRIPT_DIR}/contact-flow.json"

# Content must be a single string; minify JSON so it passes correctly
CONTENT=$(jq -c . "$FLOW_FILE" 2>/dev/null || cat "$FLOW_FILE" | tr -d '\n' | sed 's/  */ /g')

echo "Creating flow (status SAVED to avoid publish validation)..."
aws connect create-contact-flow \
  --instance-id "$INSTANCE_ID" \
  --name "VaaniSetuFlow" \
  --type "CONTACT_FLOW" \
  --content "$CONTENT" \
  --status "SAVED" \
  --region ap-southeast-1

echo "Done. Flow created as SAVED. Open it in the Connect console, fix any blocks, then Save and Publish."
