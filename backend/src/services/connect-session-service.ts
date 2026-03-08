/**
 * Connect Session Service
 *
 * Stores call state in DynamoDB so Lambda stays stateless.
 * Each call (ContactId) gets its own session row with 1-hour TTL.
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '../utils/logger.js';

const ddb = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: process.env.AWS_REGION || 'ap-south-1' }),
);

const TABLE = process.env.CONNECT_SESSIONS_TABLE || 'vaanisetu-connect-sessions';
const TTL_SECONDS = 3600; // 1 hour — enough for any call

// In-memory fallback when DynamoDB is unavailable (e.g. local dev without AWS). Session lasts for process lifetime.
const memorySessions = new Map<string, ConnectSession>();

export interface ConnectSession {
  contactId: string;
  userId: string;
  language: string;
  currentStep: string;
  collectionFields?: string[];
  collectionIndex?: number;
  collectedData?: Record<string, string>;
  pendingFieldValue?: Record<string, string>;
  schemeContext?: string;
  lastUpdated: number;
  ttl: number;
}

function newDefaultSession(contactId: string, userId: string): ConnectSession {
  return {
    contactId,
    userId,
    language: 'hi',
    currentStep: 'LANGUAGE_SELECT',
    collectedData: {},
    lastUpdated: Date.now(),
    ttl: Math.floor(Date.now() / 1000) + TTL_SECONDS,
  };
}

export async function loadConnectSession(contactId: string, userId: string): Promise<ConnectSession> {
  const fromMemory = memorySessions.get(contactId);
  if (fromMemory) return fromMemory;

  try {
    const res = await ddb.send(new GetCommand({
      TableName: TABLE,
      Key: { contact_id: contactId },
    }));
    if (res.Item) {
      const session = res.Item as ConnectSession;
      memorySessions.set(contactId, session);
      return session;
    }
  } catch (e) {
    logger.warn('Could not load connect session from DynamoDB, using memory', { contactId, error: e });
  }

  const session = newDefaultSession(contactId, userId);
  memorySessions.set(contactId, session);
  return session;
}

export async function saveConnectSession(session: ConnectSession): Promise<void> {
  session.lastUpdated = Date.now();
  session.ttl = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  memorySessions.set(session.contactId, session);

  try {
    await ddb.send(new PutCommand({
      TableName: TABLE,
      Item: { contact_id: session.contactId, ...session },
    }));
  } catch (e) {
    logger.warn('Could not save connect session to DynamoDB, session kept in memory', { error: e });
    // Don't throw — call must continue; in-memory session will be used on next request
  }
}
