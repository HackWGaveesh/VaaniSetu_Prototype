#!/bin/bash
# VaaniSetu — AWS Connect Setup Script
# Run this AFTER deploying the main stack

set -e

REGION="${AWS_REGION:-ap-south-1}"
STACK_NAME="VaaniSetuConnectStack"

echo "🔧 Deploying Connect Stack..."
cd "$(dirname "$0")/.."

# Get existing stack outputs
USERS_TABLE=$(aws cloudformation describe-stacks \
  --stack-name VaaniSetuStack \
  --query "Stacks[0].Outputs[?OutputKey=='UsersTableName'].OutputValue" \
  --output text --region "$REGION" 2>/dev/null || echo "vaanisetu-users")

APPS_TABLE=$(aws cloudformation describe-stacks \
  --stack-name VaaniSetuStack \
  --query "Stacks[0].Outputs[?OutputKey=='ApplicationsTableName'].OutputValue" \
  --output text --region "$REGION" 2>/dev/null || echo "vaanisetu-applications")

SESSIONS_TABLE=$(aws cloudformation describe-stacks \
  --stack-name VaaniSetuStack \
  --query "Stacks[0].Outputs[?OutputKey=='SessionsTableName'].OutputValue" \
  --output text --region "$REGION" 2>/dev/null || echo "vaanisetu-sessions")

echo "📦 Tables: users=$USERS_TABLE apps=$APPS_TABLE sessions=$SESSIONS_TABLE"

# Deploy CDK
cd infrastructure
npx cdk deploy $STACK_NAME \
  --context usersTableName="$USERS_TABLE" \
  --context applicationsTableName="$APPS_TABLE" \
  --context sessionsTableName="$SESSIONS_TABLE" \
  --require-approval never \
  --region "$REGION"

# Get Lambda ARN
LAMBDA_ARN=$(aws cloudformation describe-stacks \
  --stack-name $STACK_NAME \
  --query "Stacks[0].Outputs[?OutputKey=='ConnectLambdaArn'].OutputValue" \
  --output text --region "$REGION")

echo ""
echo "✅ Connect Lambda deployed!"
echo "📌 Lambda ARN: $LAMBDA_ARN"
echo ""
echo "NEXT STEPS:"
echo "1. Go to Amazon Connect console: https://${REGION}.console.aws.amazon.com/connect"
echo "2. Create an instance (if not already created)"
echo "3. Add Lambda integration: Instance → Flows → AWS Lambda → Add Lambda Function"
echo "4. Paste this ARN: $LAMBDA_ARN"
echo "5. Import contact-flow.json under Contact Flows → Import"
echo "6. Replace REPLACE_WITH_YOUR_LAMBDA_ARN in the flow with: $LAMBDA_ARN"
echo "7. Claim a phone number and assign this contact flow"
echo ""
echo "⚠️  After importing contact-flow.json, open it in the Connect visual editor"
echo "   and verify each block has the Lambda ARN set correctly."
echo "   Connect sometimes drops Lambda ARN references on import."
echo "   Re-select your Lambda in any \"Invoke AWS Lambda\" block that shows an error."
echo ""
echo "CONNECT CONSOLE — EXTRA STEP FOR SPEECH:"
echo "  Instance → Flows → Amazon Lex → Add Lex bot (e.g. VaaniSetuVoiceBot, hi_IN)."
echo "  In your contact flow, use \"Get customer input\" with Lex enabled for speech capture."
echo "  Without this, only DTMF (button presses) will work — fine for demo."
echo ""
echo "🎉 Done! Call your number to test."
