import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import * as path from 'path';

// NOTE: Amazon Connect instances cannot be reliably created via CDK.
// Create your Connect instance manually in the AWS console BEFORE running this stack.
// This stack only deploys: Lambda + DynamoDB + IAM + SSM parameter for the ARN.
// After deploying, copy the Lambda ARN output and add it to your Connect instance manually.

/** Region where main app tables live (users, applications, sessions). Connect is not in Mumbai. */
const MAIN_TABLES_REGION_DEFAULT = 'ap-south-1';

interface ConnectStackProps extends cdk.StackProps {
  usersTableName: string;
  applicationsTableName: string;
  sessionsTableName: string;
  /** Region of users/applications/sessions tables (e.g. ap-south-1). Lambda uses this for cross-region access. */
  mainTablesRegion?: string;
  bedrockAgentId?: string;
  bedrockAgentAliasId?: string;
}

export class ConnectStack extends cdk.Stack {
  public readonly connectHandlerArn: string;

  constructor(scope: Construct, id: string, props: ConnectStackProps) {
    super(scope, id, props);

    // ── Connect Sessions Table ─────────────────────────────────────────────
    const connectSessionsTable = new dynamodb.Table(this, 'ConnectSessionsTable', {
      tableName: 'vaanisetu-connect-sessions',
      partitionKey: { name: 'contact_id', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // ── Lambda for Connect ─────────────────────────────────────────────────
    const connectHandler = new lambdaNodejs.NodejsFunction(this, 'ConnectInboundHandler', {
      functionName: 'vaanisetu-connect-inbound',
      entry: path.join(__dirname, '../../backend/src/api/connect/inbound-handler.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(29), // Connect has 30s timeout — stay under
      memorySize: 512,
      environment: {
        USERS_TABLE: props.usersTableName,
        APPLICATIONS_TABLE: props.applicationsTableName,
        SESSIONS_TABLE: props.sessionsTableName,
        CONNECT_SESSIONS_TABLE: connectSessionsTable.tableName,
        MAIN_TABLES_REGION: props.mainTablesRegion || MAIN_TABLES_REGION_DEFAULT,
        REGION: props.mainTablesRegion || MAIN_TABLES_REGION_DEFAULT,
        BEDROCK_AGENT_ID: props.bedrockAgentId || '',
        BEDROCK_AGENT_ALIAS_ID: props.bedrockAgentAliasId || 'TSTALIASID',
        LOG_LEVEL: 'info',
      },
      bundling: {
        externalModules: ['@aws-sdk/*'],
        minify: false,
        sourceMap: true,
      },
    });

    // Lex bot for speech: Create VaaniSetuVoiceBot (hi_IN) in Amazon Lex console and add
    // it to your Connect instance (Instance → Flows → Amazon Lex). Use "Get customer input"
    // with Lex enabled so the Lambda receives speech via lexSlots.UserSpeech.

    // ── Permissions ────────────────────────────────────────────────────────

    // DynamoDB access
    connectSessionsTable.grantReadWriteData(connectHandler);

    // Access to main app tables in another region (e.g. Mumbai)
    const dataRegion = props.mainTablesRegion || MAIN_TABLES_REGION_DEFAULT;
    connectHandler.addToRolePolicy(new iam.PolicyStatement({
      actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:Query', 'dynamodb:UpdateItem'],
      resources: [
        `arn:aws:dynamodb:${dataRegion}:${this.account}:table/${props.usersTableName}`,
        `arn:aws:dynamodb:${dataRegion}:${this.account}:table/${props.applicationsTableName}`,
        `arn:aws:dynamodb:${dataRegion}:${this.account}:table/${props.sessionsTableName}`,
      ],
    }));

    // Bedrock access
    connectHandler.addToRolePolicy(new iam.PolicyStatement({
      actions: [
        'bedrock:InvokeAgent',
        'bedrock:InvokeModel',
        'bedrock-agent-runtime:InvokeAgent',
      ],
      resources: ['*'],
    }));

    // Polly access
    connectHandler.addToRolePolicy(new iam.PolicyStatement({
      actions: ['polly:SynthesizeSpeech', 'polly:DescribeVoices'],
      resources: ['*'],
    }));

    // Transcribe access
    connectHandler.addToRolePolicy(new iam.PolicyStatement({
      actions: ['transcribe:StartStreamTranscription', 'transcribe:StartTranscriptionJob'],
      resources: ['*'],
    }));

    // Allow Amazon Connect to invoke this Lambda
    connectHandler.addPermission('AllowConnect', {
      principal: new iam.ServicePrincipal('connect.amazonaws.com'),
      action: 'lambda:InvokeFunction',
    });

    // ── SSM Parameters for easy reference ─────────────────────────────────
    new ssm.StringParameter(this, 'ConnectHandlerArn', {
      parameterName: '/vaanisetu/connect/lambda-arn',
      stringValue: connectHandler.functionArn,
    });

    // ── Outputs ────────────────────────────────────────────────────────────
    this.connectHandlerArn = connectHandler.functionArn;

    new cdk.CfnOutput(this, 'ConnectLambdaArn', {
      value: connectHandler.functionArn,
      description: 'Lambda ARN to use in Amazon Connect contact flow',
      exportName: 'VaaniSetuConnectLambdaArn',
    });

    new cdk.CfnOutput(this, 'ConnectSessionsTableName', {
      value: connectSessionsTable.tableName,
      description: 'DynamoDB table for Connect call sessions',
    });
  }
}
