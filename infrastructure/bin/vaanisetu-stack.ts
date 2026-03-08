#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { VaaniSetuStack } from '../lib/vaanisetu-stack';
import { ConnectStack } from '../lib/connect-stack';

import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const app = new cdk.App();

new VaaniSetuStack(app, 'VaaniSetuStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'ap-south-1',
  },
  description: 'VaaniSetu - Voice-First AI Platform for Rural India',
  tags: {
    Project: 'VaaniSetu',
    Environment: 'Production',
    ManagedBy: 'CDK',
  },
});

// Amazon Connect is not available in ap-south-1 (Mumbai). Deploy Connect stack in a supported region (e.g. Singapore).
const connectRegion = process.env.CONNECT_REGION || 'ap-southeast-1';
const connectStack = new ConnectStack(app, 'VaaniSetuConnectStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: connectRegion,
  },
  usersTableName: app.node.tryGetContext('usersTableName') || 'vaanisetu-users',
  applicationsTableName: app.node.tryGetContext('applicationsTableName') || 'vaanisetu-applications',
  sessionsTableName: app.node.tryGetContext('sessionsTableName') || 'vaanisetu-sessions',
  mainTablesRegion: process.env.CDK_DEFAULT_REGION || 'ap-south-1',
  bedrockAgentId: process.env.BEDROCK_AGENT_ID,
  bedrockAgentAliasId: process.env.BEDROCK_AGENT_ALIAS_ID,
});

app.synth();
