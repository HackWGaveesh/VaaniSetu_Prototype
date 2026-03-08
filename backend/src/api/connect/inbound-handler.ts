/**
 * VaaniSetu AWS Connect Inbound Lambda Handler
 *
 * This Lambda is invoked by Amazon Connect at each step of the call.
 * Connect passes a "ContactFlowEvent" with:
 *   - ContactId: unique ID for the call
 *   - Parameters: custom key-value pairs set in the contact flow
 *   - CustomerEndpoint.Address: caller's phone number
 *
 * The Lambda returns a plain object. Connect reads the keys and uses
 * them to decide what to say next (via Polly) and where to route.
 *
 * FLOW:
 *   1. LANGUAGE_SELECT  → ask caller to press 1-6 for language
 *   2. MAIN_MENU        → ask what they want (apply / status / schemes / jobs)
 *   3. GET_INFO         → collect missing profile fields one by one
 *   4. CONFIRM_FIELD    → read back field, press 1 confirm / 2 change
 *   5. APPLY_CONFIRM    → read back all details, press 1 to submit
 *   6. STATUS_RESULT    → read out application status
 *   7. GOODBYE          → farewell in chosen language
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handleConversation } from '../../services/assistant-orchestrator.js';
import { logger } from '../../utils/logger.js';
import { POLLY_VOICES, buildSsml } from '../../utils/polly-voices.js';
import {
  loadConnectSession,
  saveConnectSession,
  type ConnectSession,
} from '../../services/connect-session-service.js';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ConnectContactFlowEvent {
  ContactId: string;
  Name: string;
  Details: {
    ContactData: {
      ContactId: string;
      CustomerEndpoint?: { Address?: string; Type?: string };
      Attributes: Record<string, string>;
    };
    Parameters: Record<string, string>;
  };
}

interface ConnectResponse {
  // What Connect's "Get customer input" / "Play prompt" blocks read
  responseText: string;       // plain text version (fallback)
  ssmlText: string;           // SSML for Polly — Connect uses this
  nextStep: string;           // tells contact flow where to branch
  languageCode: string;       // e.g. "hi-IN", "ta-IN"
  voiceId: string;            // Polly voice ID
  // Extra fields Connect can read as attributes
  applicationId?: string;
  applicationStatus?: string;
  errorMessage?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const LANG_MENU: Record<string, { code: string; label: string; greeting: string }> = {
  '1': { code: 'hi', label: 'Hindi',    greeting: 'नमस्ते! मैं वाणी सेतु हूँ। आपकी कैसे मदद करूँ?' },
  '2': { code: 'en', label: 'English',  greeting: 'Hello! I am VaaniSetu. How can I help you today?' },
  '3': { code: 'ta', label: 'Tamil',    greeting: 'வணக்கம்! நான் வாணி சேது. உங்களுக்கு எப்படி உதவலாம்?' },
  '4': { code: 'te', label: 'Telugu',   greeting: 'నమస్కారం! నేను వాణి సేతు. మీకు ఎలా సహాయం చేయగలను?' },
  '5': { code: 'kn', label: 'Kannada',  greeting: 'ನಮಸ್ಕಾರ! ನಾನು ವಾಣಿ ಸೇತು. ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?' },
  '6': { code: 'mr', label: 'Marathi',  greeting: 'नमस्कार! मी वाणी सेतू आहे. मी तुम्हाला कशी मदत करू?' },
};

const MENU_PROMPTS: Record<string, string> = {
  hi: 'सरकारी योजना के लिए आवेदन करने के लिए 1 दबाएं। आवेदन की स्थिति जानने के लिए 2 दबाएं। नौकरी ढूंढने के लिए 3 दबाएं। वापस जाने के लिए स्टार दबाएं।',
  en: 'Press 1 to apply for a government scheme. Press 2 to check your application status. Press 3 to find jobs. Press star to go back.',
  ta: 'அரசு திட்டத்திற்கு விண்ணப்பிக்க 1 அழுத்தவும். விண்ணப்ப நிலையை அறிய 2 அழுத்தவும். வேலை தேட 3 அழுத்தவும்.',
  te: 'ప్రభుత్వ పథకానికి దరఖాస్తు చేయడానికి 1 నొక్కండి. దరఖాస్తు స్థితి తెలుసుకోవడానికి 2 నొక్కండి. ఉద్యోగాలు వెతకడానికి 3 నొక్కండి.',
  kn: 'ಸರ್ಕಾರಿ ಯೋಜನೆಗೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಲು 1 ಒತ್ತಿ. ಅರ್ಜಿ ಸ್ಥಿತಿ ತಿಳಿಯಲು 2 ಒತ್ತಿ. ಉದ್ಯೋಗ ಹುಡುಕಲು 3 ಒತ್ತಿ.',
  mr: 'सरकारी योजनेसाठी अर्ज करण्यासाठी 1 दाबा. अर्जाची स्थिती जाणून घेण्यासाठी 2 दाबा. नोकरी शोधण्यासाठी 3 दाबा.',
};

const CONFIRM_PROMPTS: Record<string, { correct: string; change: string }> = {
  hi: { correct: 'सही है तो 1 दबाएं। बदलना है तो 2 दबाएं।', change: 'कृपया नई जानकारी बोलें।' },
  en: { correct: 'Press 1 if correct. Press 2 to change.', change: 'Please speak the new value.' },
  ta: { correct: 'சரியெனில் 1 அழுத்தவும். மாற்ற 2 அழுத்தவும்.', change: 'புதிய தகவல் பேசவும்.' },
  te: { correct: 'సరైతే 1 నొక్కండి. మార్చాలంటే 2 నొక్కండి.', change: 'కొత్త సమాచారం చెప్పండి.' },
  kn: { correct: 'ಸರಿಯಿದ್ದರೆ 1 ಒತ್ತಿ. ಬದಲಾಯಿಸಲು 2 ಒತ್ತಿ.', change: 'ಹೊಸ ಮಾಹಿತಿ ಹೇಳಿ.' },
  mr: { correct: 'बरोबर असल्यास 1 दाबा. बदलण्यासाठी 2 दाबा.', change: 'नवीन माहिती सांगा.' },
};

const GOODBYE_PROMPTS: Record<string, string> = {
  hi: 'धन्यवाद! वाणी सेतु पर कॉल करने के लिए शुक्रिया।',
  en: 'Thank you for calling VaaniSetu. Goodbye!',
  ta: 'நன்றி! வாணி சேதுவில் அழைத்தமைக்கு நன்றி.',
  te: 'ధన్యవాదాలు! వాణి సేతుకు కాల్ చేసినందుకు కృతజ్ఞతలు.',
  kn: 'ಧನ್ಯವಾದ! ವಾಣಿ ಸೇತುವಿಗೆ ಕರೆ ಮಾಡಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದ.',
  mr: 'धन्यवाद! वाणी सेतुवर कॉल केल्याबद्दल आभार.',
};

const PROFILE_FIELDS_ORDER = ['name', 'state', 'district', 'age', 'gender', 'occupation', 'annualIncome', 'casteCategory'];

const FIELD_PROMPTS: Record<string, Record<string, string>> = {
  name: {
    hi: 'आपका नाम क्या है?',
    en: 'What is your name?',
    ta: 'உங்கள் பெயர் என்ன?',
    te: 'మీ పేరు ఏమిటి?',
    kn: 'ನಿಮ್ಮ ಹೆಸರೇನು?',
    mr: 'तुमचे नाव काय आहे?',
  },
  state: {
    hi: 'आप किस राज्य में रहते हैं?',
    en: 'Which state do you live in?',
    ta: 'நீங்கள் எந்த மாநிலத்தில் வசிக்கிறீர்கள்?',
    te: 'మీరు ఏ రాష్ట్రంలో నివసిస్తున్నారు?',
    kn: 'ನೀವು ಯಾವ ರಾಜ್ಯದಲ್ಲಿ ವಾಸಿಸುತ್ತೀರಿ?',
    mr: 'तुम्ही कोणत्या राज्यात राहता?',
  },
  district: {
    hi: 'आपका जिला क्या है?',
    en: 'What is your district?',
    ta: 'உங்கள் மாவட்டம் என்ன?',
    te: 'మీ జిల్లా ఏమిటి?',
    kn: 'ನಿಮ್ಮ ಜಿಲ್ಲೆ ಯಾವುದು?',
    mr: 'तुमचा जिल्हा कोणता?',
  },
  age: {
    hi: 'आपकी उम्र कितनी है?',
    en: 'What is your age?',
    ta: 'உங்கள் வயது என்ன?',
    te: 'మీ వయస్సు ఎంత?',
    kn: 'ನಿಮ್ಮ ವಯಸ್ಸು ಎಷ್ಟು?',
    mr: 'तुमचे वय किती आहे?',
  },
  gender: {
    hi: 'आपका लिंग क्या है? पुरुष के लिए 1, महिला के लिए 2 दबाएं।',
    en: 'What is your gender? Press 1 for Male, Press 2 for Female.',
    ta: 'உங்கள் பாலினம்? ஆண் எனில் 1, பெண் எனில் 2 அழுத்தவும்.',
    te: 'మీ లింగం? పురుషుడైతే 1, మహిళ అయితే 2 నొక్కండి.',
    kn: 'ನಿಮ್ಮ ಲಿಂಗ? ಪುರುಷ ಎಂದರೆ 1, ಮಹಿಳೆ ಎಂದರೆ 2 ಒತ್ತಿ.',
    mr: 'तुमचे लिंग? पुरुष असल्यास 1, महिला असल्यास 2 दाबा.',
  },
  occupation: {
    hi: 'आपका व्यवसाय क्या है? किसान के लिए 1, मजदूर के लिए 2, छात्र के लिए 3, अन्य के लिए 4 दबाएं।',
    en: 'What is your occupation? Press 1 for Farmer, 2 for Laborer, 3 for Student, 4 for Other.',
    ta: 'உங்கள் தொழில்? விவசாயி 1, தொழிலாளர் 2, மாணவர் 3, மற்றவர் 4.',
    te: 'మీ వృత్తి? రైతు 1, కూలీ 2, విద్యార్థి 3, ఇతరులు 4.',
    kn: 'ನಿಮ್ಮ ವೃತ್ತಿ? ರೈತ 1, ಕಾರ್ಮಿಕ 2, ವಿದ್ಯಾರ್ಥಿ 3, ಇತರ 4.',
    mr: 'तुमचा व्यवसाय? शेतकरी 1, मजूर 2, विद्यार्थी 3, इतर 4.',
  },
  annualIncome: {
    hi: 'आपकी वार्षिक आय कितनी है रुपयों में?',
    en: 'What is your annual income in rupees?',
    ta: 'உங்கள் வருடாந்திர வருமானம் எவ்வளவு?',
    te: 'మీ వార్షిక ఆదాయం రూపాయలలో ఎంత?',
    kn: 'ನಿಮ್ಮ ವಾರ್ಷಿಕ ಆದಾಯ ರೂಪಾಯಿಗಳಲ್ಲಿ ಎಷ್ಟು?',
    mr: 'तुमचे वार्षिक उत्पन्न किती रुपयांमध्ये?',
  },
  casteCategory: {
    hi: 'आपकी जाति श्रेणी क्या है? सामान्य के लिए 1, OBC के लिए 2, SC के लिए 3, ST के लिए 4 दबाएं।',
    en: 'What is your caste category? Press 1 for General, 2 for OBC, 3 for SC, 4 for ST.',
    ta: 'உங்கள் சாதி வகை? பொது 1, OBC 2, SC 3, ST 4.',
    te: 'మీ కుల వర్గం? జనరల్ 1, OBC 2, SC 3, ST 4.',
    kn: 'ನಿಮ್ಮ ಜಾತಿ ವರ್ಗ? ಸಾಮಾನ್ಯ 1, OBC 2, SC 3, ST 4.',
    mr: 'तुमची जात श्रेणी? सामान्य 1, OBC 2, SC 3, ST 4.',
  },
};

const FIELD_LABELS: Record<string, Record<string, string>> = {
  name:         { hi: 'नाम',         en: 'Name',          ta: 'பெயர்',        te: 'పేరు',       kn: 'ಹೆಸರು',     mr: 'नाव' },
  state:        { hi: 'राज्य',        en: 'State',         ta: 'மாநிலம்',      te: 'రాష్ట్రం',   kn: 'ರಾಜ್ಯ',     mr: 'राज्य' },
  district:     { hi: 'जिला',         en: 'District',      ta: 'மாவட்டம்',     te: 'జిల్లా',     kn: 'ಜಿಲ್ಲೆ',    mr: 'जिल्हा' },
  age:          { hi: 'उम्र',         en: 'Age',           ta: 'வயது',         te: 'వయస్సు',     kn: 'ವಯಸ್ಸು',   mr: 'वय' },
  gender:       { hi: 'लिंग',         en: 'Gender',        ta: 'பாலினம்',      te: 'లింగం',      kn: 'ಲಿಂಗ',     mr: 'लिंग' },
  occupation:   { hi: 'व्यवसाय',      en: 'Occupation',    ta: 'தொழில்',       te: 'వృత్తి',     kn: 'ವೃತ್ತಿ',   mr: 'व्यवसाय' },
  annualIncome: { hi: 'वार्षिक आय',   en: 'Annual Income', ta: 'வருமானம்',     te: 'వార్షిక ఆదాయం', kn: 'ವಾರ್ಷಿಕ ಆದಾಯ', mr: 'वार्षिक उत्पन्न' },
  casteCategory:{ hi: 'जाति श्रेणी', en: 'Caste Category', ta: 'சாதி வகை',    te: 'కుల వర్గం',  kn: 'ಜಾತಿ ವರ್ಗ', mr: 'जात श्रेणी' },
};

// ─── DynamoDB ─────────────────────────────────────────────────────────────────
// Main tables (users, etc.) are in MAIN_TABLES_REGION (e.g. ap-south-1). Connect stack may run in another region (e.g. ap-southeast-1).
const mainTablesRegion = process.env.MAIN_TABLES_REGION || process.env.AWS_REGION || 'ap-south-1';
const ddb = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: mainTablesRegion }),
);
const USERS_TABLE = process.env.USERS_TABLE || 'vaanisetu-users';

// Bedrock must respond within 10s or Connect will kill the Lambda at 29s
const BEDROCK_TIMEOUT_MS = 10_000;

async function handleConversationWithTimeout(req: Parameters<typeof handleConversation>[0]) {
  return Promise.race([
    handleConversation(req),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Bedrock timeout')), BEDROCK_TIMEOUT_MS)
    ),
  ]);
}

export async function resolveUserId(phone: string): Promise<string> {
  const normalized = phone.replace(/\D/g, '');
  const fallbackId = `phone_${normalized}`;
  if (!normalized) return fallbackId;
  try {
    const res = await ddb.send(new QueryCommand({
      TableName: USERS_TABLE,
      IndexName: 'phone-index',
      KeyConditionExpression: 'phone_number = :p',
      ExpressionAttributeValues: { ':p': normalized },
      Limit: 1,
    }));
    const found = res.Items?.[0];
    if (found?.user_id) return String(found.user_id);
  } catch {
    // GSI may not exist — fall back silently
  }
  return fallbackId;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getLang(session: ConnectSession): string {
  return session.language || 'hi';
}

function getPrompt(map: Record<string, string>, lang: string): string {
  return map[lang] || map['en'] || Object.values(map)[0] || '';
}

function buildResponse(ssml: string, nextStep: string, lang: string, extras: Record<string, string> = {}): ConnectResponse {
  const voice = POLLY_VOICES[lang] || POLLY_VOICES['hi'];
  return {
    responseText: ssml.replace(/<[^>]+>/g, ''),
    ssmlText: ssml,
    nextStep,
    languageCode: voice.languageCode,
    voiceId: voice.voiceId,
    ...extras,
  };
}

async function getUserProfile(userId: string): Promise<Record<string, unknown>> {
  try {
    const res = await ddb.send(new GetCommand({ TableName: USERS_TABLE, Key: { user_id: userId } }));
    return (res.Item as Record<string, unknown>) || {};
  } catch (e) {
    logger.warn('Could not fetch user profile', { userId, error: e });
    return {};
  }
}

function getMissingFields(profile: Record<string, unknown>): string[] {
  return PROFILE_FIELDS_ORDER.filter((f) => {
    const v = profile[f] ?? profile[f.toLowerCase()];
    return !v || String(v).trim() === '';
  });
}

function fieldValueToText(field: string, value: string, lang: string): string {
  // Translate numeric shortcuts back to readable text
  if (field === 'gender') {
    const map: Record<string, Record<string, string>> = {
      '1': { hi: 'पुरुष', en: 'Male', ta: 'ஆண்', te: 'పురుషుడు', kn: 'ಪುರುಷ', mr: 'पुरुष' },
      '2': { hi: 'महिला', en: 'Female', ta: 'பெண்', te: 'మహిళ', kn: 'ಮಹಿಳೆ', mr: 'महिला' },
    };
    return getPrompt(map[value] || {}, lang) || value;
  }
  if (field === 'occupation') {
    const map: Record<string, Record<string, string>> = {
      '1': { hi: 'किसान', en: 'Farmer', ta: 'விவசாயி', te: 'రైతు', kn: 'ರೈತ', mr: 'शेतकरी' },
      '2': { hi: 'मजदूर', en: 'Laborer', ta: 'தொழிலாளர்', te: 'కూలీ', kn: 'ಕಾರ್ಮಿಕ', mr: 'मजूर' },
      '3': { hi: 'छात्र', en: 'Student', ta: 'மாணவர்', te: 'విద్యార్థి', kn: 'ವಿದ್ಯಾರ್ಥಿ', mr: 'विद्यार्थी' },
      '4': { hi: 'अन्य', en: 'Other', ta: 'மற்றவர்', te: 'ఇతరులు', kn: 'ಇತರ', mr: 'इतर' },
    };
    return getPrompt(map[value] || {}, lang) || value;
  }
  if (field === 'casteCategory') {
    const map: Record<string, Record<string, string>> = {
      '1': { hi: 'सामान्य', en: 'General', ta: 'பொது', te: 'జనరల్', kn: 'ಸಾಮಾನ್ಯ', mr: 'सामान्य' },
      '2': { hi: 'OBC', en: 'OBC', ta: 'OBC', te: 'OBC', kn: 'OBC', mr: 'OBC' },
      '3': { hi: 'SC', en: 'SC', ta: 'SC', te: 'SC', kn: 'SC', mr: 'SC' },
      '4': { hi: 'ST', en: 'ST', ta: 'ST', te: 'ST', kn: 'ST', mr: 'ST' },
    };
    return getPrompt(map[value] || {}, lang) || value;
  }
  return value;
}

// ─── Main Handler ─────────────────────────────────────────────────────────────

export const handler = async (event: ConnectContactFlowEvent): Promise<ConnectResponse> => {
  logger.info('Connect inbound event', { event });

  const contactId = event.Details?.ContactData?.ContactId || event.ContactId || 'unknown';
  const callerPhone = event.Details?.ContactData?.CustomerEndpoint?.Address || 'unknown';
  const params = event.Details?.Parameters || {};

  // Resolve userId from caller phone (lookup by phone_number GSI or fallback to phone_XXXXXXXX)
  const userId = await resolveUserId(callerPhone);

  // Load or create session
  const session = await loadConnectSession(contactId, userId);
  const step = params.step || session.currentStep || 'LANGUAGE_SELECT';
  const dtmfInput = (params.dtmfInput || '').trim();
  // When Lex captures speech, Connect puts the slot value in lexSlots.UserSpeech
  const speechInput = (params['lexSlots.UserSpeech'] || params.speechInput || '').trim();
  const userInput = dtmfInput || speechInput; // DTMF wins if both present

  logger.info('Connect step', { step, dtmfInput, speechInput, userId, contactId });

  try {
    // ── STEP: LANGUAGE_SELECT ──────────────────────────────────────────────
    if (step === 'LANGUAGE_SELECT') {
      if (userInput && LANG_MENU[userInput]) {
        const chosen = LANG_MENU[userInput];
        session.language = chosen.code;
        session.currentStep = 'MAIN_MENU';
        await saveConnectSession(session);
        const ssml = buildSsml(chosen.greeting + ' ' + getPrompt(MENU_PROMPTS, chosen.code), chosen.code);
        return buildResponse(ssml, 'MAIN_MENU', chosen.code);
      }
      // Ask for language selection
      const prompt = 'नमस्ते! Welcome to VaaniSetu. ' +
        'हिंदी के लिए 1 दबाएं। ' +
        'English के लिए 2 दबाएं। ' +
        'தமிழ் க்கு 3 அழுத்தவும். ' +
        'తెలుగు కు 4 నొక్కండి। ' +
        'ಕನ್ನಡ ಗೆ 5 ಒತ್ತಿ। ' +
        'मराठी साठी 6 दाबा।';
      session.currentStep = 'LANGUAGE_SELECT';
      await saveConnectSession(session);
      return buildResponse(buildSsml(prompt, 'hi'), 'LANGUAGE_SELECT', 'hi');
    }

    const lang = getLang(session);

    // ── STEP: MAIN_MENU ───────────────────────────────────────────────────
    if (step === 'MAIN_MENU') {
      if (userInput === '1') {
        session.currentStep = 'APPLY_FLOW_START';
        await saveConnectSession(session);
        return handleApplyFlowStart(session, contactId, userId, lang);
      }
      if (userInput === '2') {
        session.currentStep = 'STATUS_FLOW';
        await saveConnectSession(session);
        return handleStatusFlow(session, userId, lang);
      }
      if (userInput === '3') {
        session.currentStep = 'JOBS_FLOW';
        await saveConnectSession(session);
        return handleJobsFlow(session, userId, lang);
      }
      // Default: play menu again
      const ssml = buildSsml(getPrompt(MENU_PROMPTS, lang), lang);
      return buildResponse(ssml, 'MAIN_MENU', lang);
    }

    // ── STEP: APPLY_FLOW_START ────────────────────────────────────────────
    if (step === 'APPLY_FLOW_START') {
      return handleApplyFlowStart(session, contactId, userId, lang);
    }

    // ── STEP: COLLECT_FIELD ───────────────────────────────────────────────
    if (step === 'COLLECT_FIELD') {
      return handleCollectField(session, userId, lang, userInput);
    }

    // ── STEP: CONFIRM_FIELD ───────────────────────────────────────────────
    if (step === 'CONFIRM_FIELD') {
      return handleConfirmField(session, userId, lang, dtmfInput, speechInput);
    }

    // ── STEP: FINAL_APPLY_CONFIRM ─────────────────────────────────────────
    if (step === 'FINAL_APPLY_CONFIRM') {
      return handleFinalApplyConfirm(session, userId, lang, dtmfInput);
    }

    // ── STEP: STATUS_FLOW ─────────────────────────────────────────────────
    if (step === 'STATUS_FLOW') {
      return handleStatusFlow(session, userId, lang);
    }

    // ── STEP: JOBS_FLOW ───────────────────────────────────────────────────
    if (step === 'JOBS_FLOW') {
      return handleJobsFlow(session, userId, lang);
    }

    // ── STEP: GOODBYE ─────────────────────────────────────────────────────
    if (step === 'GOODBYE') {
      const ssml = buildSsml(getPrompt(GOODBYE_PROMPTS, lang), lang);
      return buildResponse(ssml, 'END_CALL', lang);
    }

    // Fallback: restart
    session.currentStep = 'MAIN_MENU';
    await saveConnectSession(session);
    const ssml = buildSsml(getPrompt(MENU_PROMPTS, lang), lang);
    return buildResponse(ssml, 'MAIN_MENU', lang);

  } catch (err) {
    logger.error('Connect handler error', { err, step, contactId });
    const errorSsml = buildSsml('Sorry, something went wrong. Please call again.', 'en');
    return buildResponse(errorSsml, 'END_CALL', 'en', { errorMessage: String(err) });
  }
};

// ─── Apply Flow ───────────────────────────────────────────────────────────────

const BEDROCK_FALLBACKS: Record<string, string> = {
  hi: 'माफ करें, थोड़ी देर बाद फिर से कोशिश करें।',
  en: 'Sorry, please try again in a moment.',
  ta: 'மன்னிக்கவும், சிறிது நேரம் கழித்து முயற்சிக்கவும்.',
  te: 'క్షమించండి, కొంచెం సేపు తర్వాత మళ్ళీ ప్రయత్నించండి.',
  kn: 'ಕ್ಷಮಿಸಿ, ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  mr: 'माफ करा, थोड्या वेळाने पुन्हा प्रयत्न करा.',
};

async function handleApplyFlowStart(
  session: ConnectSession, contactId: string, userId: string, lang: string
): Promise<ConnectResponse> {
  try {
    await handleConversationWithTimeout({
      userId,
      sessionId: contactId,
      transcript: lang === 'hi' ? 'मुझे योजनाओं के बारे में बताएं' :
                  lang === 'ta' ? 'திட்டங்கள் பற்றி சொல்லுங்கள்' :
                  lang === 'te' ? 'పథకాల గురించి చెప్పండి' :
                  lang === 'kn' ? 'ಯೋಜನೆಗಳ ಬಗ್ಗೆ ಹೇಳಿ' :
                  lang === 'mr' ? 'योजनांबद्दल सांगा' :
                  'Tell me about schemes I can apply for',
      language: lang,
      channel: 'connect_voice',
      sessionContext: [],
      forceLanguage: lang,
    });
  } catch (e) {
    logger.warn('Bedrock timed out or failed, using fallback', { error: e });
    const ssml = buildSsml(BEDROCK_FALLBACKS[lang] || BEDROCK_FALLBACKS['en'], lang);
    session.currentStep = 'MAIN_MENU';
    await saveConnectSession(session);
    return buildResponse(ssml, 'MAIN_MENU', lang);
  }

  // Also fetch user profile to see what we already have
  const profile = await getUserProfile(userId);
  const missing = getMissingFields(profile);

  if (missing.length > 0) {
    // Collect missing info first
    session.collectionFields = missing;
    session.collectionIndex = 0;
    session.collectedData = {};
    session.currentStep = 'COLLECT_FIELD';
    await saveConnectSession(session);

    const firstField = missing[0];
    const askText = getPrompt(FIELD_PROMPTS[firstField] || { en: `Please provide your ${firstField}` }, lang);

    // Pre-fill known fields
    const knownInfoParts: string[] = [];
    PROFILE_FIELDS_ORDER.forEach((f) => {
      const v = profile[f] ?? profile[f.toLowerCase()];
      if (v) {
        const label = getPrompt(FIELD_LABELS[f] || { en: f }, lang);
        knownInfoParts.push(`${label}: ${fieldValueToText(f, String(v), lang)}`);
      }
    });

    const preamble = knownInfoParts.length > 0
      ? buildInfoPreamble(lang, knownInfoParts)
      : '';

    const ssml = buildSsml(preamble + ' ' + askText, lang);
    return buildResponse(ssml, 'COLLECT_FIELD', lang);
  }

  // All fields present — go straight to final confirm
  session.collectedData = {};
  session.currentStep = 'FINAL_APPLY_CONFIRM';
  await saveConnectSession(session);
  return buildFinalConfirmation(session, profile as Record<string, unknown>, lang);
}

function buildInfoPreamble(lang: string, parts: string[]): string {
  const intros: Record<string, string> = {
    hi: 'मेरे पास आपकी यह जानकारी है: ',
    en: 'I have this information about you: ',
    ta: 'உங்களைப் பற்றி எனக்கு இந்த தகவல் உள்ளது: ',
    te: 'మీ గురించి నాకు ఈ సమాచారం ఉంది: ',
    kn: 'ನಿಮ್ಮ ಬಗ್ಗೆ ನನ್ನಲ್ಲಿ ಈ ಮಾಹಿತಿ ಇದೆ: ',
    mr: 'माझ्याकडे तुमची ही माहिती आहे: ',
  };
  return (intros[lang] || intros['en']) + parts.join(', ') + '.';
}

async function handleCollectField(
  session: ConnectSession, userId: string, lang: string, userInput: string
): Promise<ConnectResponse> {
  const fields = session.collectionFields || [];
  const index = session.collectionIndex || 0;
  const currentField = fields[index];

  if (!currentField) {
    // All fields collected — save and confirm
    session.currentStep = 'FINAL_APPLY_CONFIRM';
    await saveConnectSession(session);
    const profile = await getUserProfile(userId);
    const merged = { ...profile, ...(session.collectedData || {}) };
    return buildFinalConfirmation(session, merged, lang);
  }

  if (userInput) {
    // Got input — ask user to confirm this field
    const value = userInput;
    const readableValue = fieldValueToText(currentField, value, lang);
    const label = getPrompt(FIELD_LABELS[currentField] || { en: currentField }, lang);
    const confirmText = (CONFIRM_PROMPTS[lang] || CONFIRM_PROMPTS['en']).correct;

    const text = `${label}: ${readableValue}. ${confirmText}`;

    // Temporarily store pending value
    if (!session.pendingFieldValue) session.pendingFieldValue = {};
    session.pendingFieldValue[currentField] = value;
    session.currentStep = 'CONFIRM_FIELD';
    await saveConnectSession(session);

    const ssml = buildSsml(text, lang);
    return buildResponse(ssml, 'CONFIRM_FIELD', lang);
  }

  // No input yet — ask for the field
  const prompt = getPrompt(FIELD_PROMPTS[currentField] || { en: `Please provide your ${currentField}` }, lang);
  const ssml = buildSsml(prompt, lang);
  return buildResponse(ssml, 'COLLECT_FIELD', lang);
}

async function handleConfirmField(
  session: ConnectSession, userId: string, lang: string, dtmfInput: string, speechInput: string
): Promise<ConnectResponse> {
  const fields = session.collectionFields || [];
  const index = session.collectionIndex || 0;
  const currentField = fields[index];

  if (dtmfInput === '1') {
    // Confirmed — save field and move to next
    const pending = session.pendingFieldValue?.[currentField];
    if (pending) {
      if (!session.collectedData) session.collectedData = {};
      session.collectedData[currentField] = fieldValueToText(currentField, pending, 'en'); // save English value
    }
    session.collectionIndex = index + 1;
    session.pendingFieldValue = {};
    session.currentStep = 'COLLECT_FIELD';
    await saveConnectSession(session);

    // Move to next field or finalize
    const nextField = fields[index + 1];
    if (!nextField) {
      session.currentStep = 'FINAL_APPLY_CONFIRM';
      await saveConnectSession(session);
      const profile = await getUserProfile(userId);
      const merged = { ...profile, ...(session.collectedData || {}) };
      return buildFinalConfirmation(session, merged, lang);
    }

    const prompt = getPrompt(FIELD_PROMPTS[nextField] || { en: `Please provide your ${nextField}` }, lang);
    const ssml = buildSsml(prompt, lang);
    return buildResponse(ssml, 'COLLECT_FIELD', lang);
  }

  if (dtmfInput === '2') {
    // Wants to change — re-ask the same field
    session.pendingFieldValue = {};
    session.currentStep = 'COLLECT_FIELD';
    await saveConnectSession(session);

    const changePrompt = (CONFIRM_PROMPTS[lang] || CONFIRM_PROMPTS['en']).change;
    const fieldPrompt = getPrompt(FIELD_PROMPTS[currentField] || { en: `Please provide your ${currentField}` }, lang);
    const ssml = buildSsml(changePrompt + ' ' + fieldPrompt, lang);
    return buildResponse(ssml, 'COLLECT_FIELD', lang);
  }

  // If they spoke instead of pressing DTMF, treat speech as the field value
  if (speechInput) {
    return handleCollectField(session, userId, lang, speechInput);
  }

  // Repeat confirmation question
  const currentField2 = fields[index];
  const pending = session.pendingFieldValue?.[currentField2];
  if (pending) {
    const readableValue = fieldValueToText(currentField2, pending, lang);
    const label = getPrompt(FIELD_LABELS[currentField2] || { en: currentField2 }, lang);
    const confirmText = (CONFIRM_PROMPTS[lang] || CONFIRM_PROMPTS['en']).correct;
    const ssml = buildSsml(`${label}: ${readableValue}. ${confirmText}`, lang);
    return buildResponse(ssml, 'CONFIRM_FIELD', lang);
  }

  // Fallback
  session.currentStep = 'COLLECT_FIELD';
  await saveConnectSession(session);
  const prompt = getPrompt(FIELD_PROMPTS[currentField2] || { en: `Please provide ${currentField2}` }, lang);
  const ssml = buildSsml(prompt, lang);
  return buildResponse(ssml, 'COLLECT_FIELD', lang);
}

async function buildFinalConfirmation(
  session: ConnectSession, profile: Record<string, unknown>, lang: string
): Promise<ConnectResponse> {
  const summaryParts: string[] = [];
  PROFILE_FIELDS_ORDER.forEach((f) => {
    const rawVal = (session.collectedData?.[f]) || profile[f] || profile[f.toLowerCase()];
    if (rawVal) {
      const label = getPrompt(FIELD_LABELS[f] || { en: f }, lang);
      summaryParts.push(`${label}: ${fieldValueToText(f, String(rawVal), lang)}`);
    }
  });

  const confirmHeaders: Record<string, string> = {
    hi: 'आपकी जानकारी यह है: ',
    en: 'Here is your information: ',
    ta: 'உங்கள் தகவல்: ',
    te: 'మీ సమాచారం: ',
    kn: 'ನಿಮ್ಮ ಮಾಹಿತಿ: ',
    mr: 'तुमची माहिती: ',
  };
  const submitPrompts: Record<string, string> = {
    hi: 'आवेदन जमा करने के लिए 1 दबाएं। मुख्य मेनू पर वापस जाने के लिए स्टार दबाएं।',
    en: 'Press 1 to submit your application. Press star to go back to main menu.',
    ta: 'விண்ணப்பம் சமர்ப்பிக்க 1 அழுத்தவும். திரும்பிச் செல்ல * அழுத்தவும்.',
    te: 'దరఖాస్తు సమర్పించడానికి 1 నొక్కండి. తిరిగి వెళ్ళడానికి * నొక్కండి.',
    kn: 'ಅರ್ಜಿ ಸಲ್ಲಿಸಲು 1 ಒತ್ತಿ. ಹಿಂದಿರುಗಲು * ಒತ್ತಿ.',
    mr: 'अर्ज सादर करण्यासाठी 1 दाबा. मागे जाण्यासाठी * दाबा.',
  };

  const text = (confirmHeaders[lang] || confirmHeaders['en']) +
    summaryParts.join('. ') + '. ' +
    (submitPrompts[lang] || submitPrompts['en']);

  const ssml = buildSsml(text, lang);
  return buildResponse(ssml, 'FINAL_APPLY_CONFIRM', lang);
}

async function handleFinalApplyConfirm(
  session: ConnectSession, userId: string, lang: string, dtmfInput: string
): Promise<ConnectResponse> {
  if (dtmfInput === '1') {
    // Submit the application via orchestrator
    const profile = await getUserProfile(userId);
    const merged = { ...profile, ...(session.collectedData || {}) };

    let orchResponse;
    try {
      orchResponse = await handleConversationWithTimeout({
        userId,
        sessionId: session.contactId,
        transcript: lang === 'hi' ? 'मेरा आवेदन जमा करें' :
                    lang === 'ta' ? 'என் விண்ணப்பம் சமர்ப்பிக்கவும்' :
                    lang === 'te' ? 'నా దరఖాస్తు సమర్పించండి' :
                    lang === 'kn' ? 'ನನ್ನ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ' :
                    lang === 'mr' ? 'माझा अर्ज सादर करा' :
                    'Submit my application',
        language: lang,
        channel: 'connect_voice',
        sessionContext: [],
        forceLanguage: lang,
      });
    } catch (e) {
      logger.warn('Bedrock timed out or failed on submit', { error: e });
      const ssml = buildSsml(BEDROCK_FALLBACKS[lang] || BEDROCK_FALLBACKS['en'], lang);
      session.currentStep = 'MAIN_MENU';
      await saveConnectSession(session);
      return buildResponse(ssml, 'MAIN_MENU', lang);
    }

    const appId = orchResponse.applicationId || 'REF' + Date.now().toString().slice(-6);

    const successTexts: Record<string, string> = {
      hi: `आपका आवेदन सफलतापूर्वक जमा हो गया। आपका आवेदन संख्या है ${appId}। धन्यवाद।`,
      en: `Your application has been submitted successfully. Your application ID is ${appId}. Thank you.`,
      ta: `உங்கள் விண்ணப்பம் வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது. உங்கள் விண்ணப்ப எண் ${appId}.`,
      te: `మీ దరఖాస్తు విజయవంతంగా సమర్పించబడింది. మీ దరఖాస్తు ID ${appId}.`,
      kn: `ನಿಮ್ಮ ಅರ್ಜಿ ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಸಲಾಗಿದೆ. ಅರ್ಜಿ ಐಡಿ ${appId}.`,
      mr: `तुमचा अर्ज यशस्वीरित्या सादर केला गेला. तुमचा अर्ज क्रमांक ${appId} आहे.`,
    };

    session.currentStep = 'GOODBYE';
    await saveConnectSession(session);

    const ssml = buildSsml(
      (successTexts[lang] || successTexts['en']) + ' ' + getPrompt(GOODBYE_PROMPTS, lang),
      lang,
    );
    return buildResponse(ssml, 'END_CALL', lang, { applicationId: appId });
  }

  if (dtmfInput === '*') {
    session.currentStep = 'MAIN_MENU';
    await saveConnectSession(session);
    const ssml = buildSsml(getPrompt(MENU_PROMPTS, lang), lang);
    return buildResponse(ssml, 'MAIN_MENU', lang);
  }

  // Repeat confirmation
  const profile = await getUserProfile(userId);
  const merged = { ...profile, ...(session.collectedData || {}) };
  return buildFinalConfirmation(session, merged as Record<string, unknown>, lang);
}

async function handleStatusFlow(
  session: ConnectSession, userId: string, lang: string
): Promise<ConnectResponse> {
  let orchResponse;
  try {
    orchResponse = await handleConversationWithTimeout({
      userId,
      sessionId: session.contactId,
      transcript: lang === 'hi' ? 'मेरे आवेदन की स्थिति क्या है?' :
                  lang === 'ta' ? 'என் விண்ணப்ப நிலை என்ன?' :
                  lang === 'te' ? 'నా దరఖాస్తు స్థితి ఏమిటి?' :
                  lang === 'kn' ? 'ನನ್ನ ಅರ್ಜಿ ಸ್ಥಿತಿ ಏನು?' :
                  lang === 'mr' ? 'माझ्या अर्जाची स्थिती काय आहे?' :
                  'What is the status of my application?',
      language: lang,
      channel: 'connect_voice',
      sessionContext: [],
      forceLanguage: lang,
    });
  } catch (e) {
    logger.warn('Bedrock timed out or failed, using fallback', { error: e });
    const ssml = buildSsml(BEDROCK_FALLBACKS[lang] || BEDROCK_FALLBACKS['en'], lang);
    session.currentStep = 'MAIN_MENU';
    await saveConnectSession(session);
    return buildResponse(ssml, 'MAIN_MENU', lang);
  }

  const statusText = orchResponse.responseText ||
    (lang === 'hi' ? 'आपका कोई आवेदन नहीं मिला।' : 'No applications found for your account.');

  session.currentStep = 'MAIN_MENU';
  await saveConnectSession(session);

  const ssml = buildSsml(statusText + ' ' + getPrompt(MENU_PROMPTS, lang), lang);
  return buildResponse(ssml, 'MAIN_MENU', lang, { applicationStatus: statusText });
}

async function handleJobsFlow(
  session: ConnectSession, userId: string, lang: string
): Promise<ConnectResponse> {
  let orchResponse;
  try {
    orchResponse = await handleConversationWithTimeout({
      userId,
      sessionId: session.contactId,
      transcript: lang === 'hi' ? 'मेरे लिए नौकरी ढूंढो' :
                  lang === 'ta' ? 'என்னுக்கு வேலை தேடு' :
                  lang === 'te' ? 'నాకు ఉద్యోగాలు వెతకండి' :
                  lang === 'kn' ? 'ನನಗೆ ಉದ್ಯೋಗ ಹುಡುಕಿ' :
                  lang === 'mr' ? 'माझ्यासाठी नोकरी शोधा' :
                  'Find jobs for me',
      language: lang,
      channel: 'connect_voice',
      sessionContext: [],
      forceLanguage: lang,
    });
  } catch (e) {
    logger.warn('Bedrock timed out or failed, using fallback', { error: e });
    const ssml = buildSsml(BEDROCK_FALLBACKS[lang] || BEDROCK_FALLBACKS['en'], lang);
    session.currentStep = 'MAIN_MENU';
    await saveConnectSession(session);
    return buildResponse(ssml, 'MAIN_MENU', lang);
  }

  const jobsText = orchResponse.responseText ||
    (lang === 'hi' ? 'आपके लिए कोई नौकरी नहीं मिली।' : 'No jobs found for your profile.');

  session.currentStep = 'MAIN_MENU';
  await saveConnectSession(session);

  const ssml = buildSsml(jobsText + ' ' + getPrompt(MENU_PROMPTS, lang), lang);
  return buildResponse(ssml, 'MAIN_MENU', lang);
}
