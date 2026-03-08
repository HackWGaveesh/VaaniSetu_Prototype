<div align="center">

<img src="frontend/public/favicon.svg" alt="VaaniSetu Logo" width="80" height="80" />

# VaaniSetu — वाणी सेतु

### *Voice Bridge: India's First Voice-First AI Platform for Rural Empowerment*

[![AWS](https://img.shields.io/badge/Built%20on-AWS-FF9900?logo=amazonaws&logoColor=white)](https://aws.amazon.com)
[![Bedrock](https://img.shields.io/badge/Amazon%20Bedrock-Claude%203.5-7B2D8B?logo=amazonaws)](https://aws.amazon.com/bedrock)
[![CDK](https://img.shields.io/badge/AWS%20CDK-TypeScript-0052CC?logo=amazonaws)](https://aws.amazon.com/cdk)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![License](https://img.shields.io/badge/License-Proprietary-red)](LICENSE)

**AWS AI for Bharat Hackathon 2026 · Team Lossless · Student Track · Challenge 6**

> *Bridging the digital divide for 900 million rural Indians through voice, AI, and the power of AWS.*

[Live Demo](https://d235zjdiqww8x0.cloudfront.net) · [Architecture](#architecture) · [AWS Services](#aws-services-used-15) · [Quick Start](#quick-start) · [Demo Script](docs/DEMO.md)

</div>

---

## The Problem

India faces a paradox: **98.8% mobile penetration, yet 896 million rural citizens cannot access government services.**

| Challenge | Scale |
|-----------|-------|
| Cannot communicate in English | 89% of rural Indians |
| Functionally illiterate | 287 million adults |
| Government schemes unutilized | ₹2.8 lakh crore annually |
| Miss eligible schemes | 47% of beneficiaries |
| Average fields in a government form | 42 fields, 6+ documents |
| Distance to nearest government office | 50–300 km |

Every government portal assumes you can read, type, and speak English. **VaaniSetu assumes nothing — except that you have a voice.**

---

## The Solution

VaaniSetu (वाणी सेतु — *Voice Bridge*) lets any Indian speak in their language and get real help — not just information, but **action**. Our AI agents don't just answer questions; they fill forms, track applications, verify documents, and match jobs — entirely through voice.

```
User speaks in Hindi  →  AI understands intent  →  Agents take action  →  User gets result
```

**No typing. No reading. No English. No office visit.**

---

## Key Capabilities

| Capability | Description |
|-----------|-------------|
| 🎙️ **Voice-First** | Natural conversation in Hindi, Tamil, Telugu, Marathi, Kannada + 17 more |
| 🤖 **Agentic AI** | 5 specialist AI agents that perform real actions, not just chat |
| 📋 **Scheme Discovery** | AI searches 1,000+ government schemes and checks your eligibility |
| 📄 **Document OCR** | Upload Aadhaar, PAN, passbook — AI reads and verifies them |
| ✍️ **Autonomous Form Filling** | Agents fill government forms on your behalf |
| 💼 **Job Matching** | AI matches rural workers to jobs based on skills and location |
| 📞 **Phone Call Access** | Works on basic ₹1,500 feature phones via Amazon Connect |
| 💬 **Multi-Channel** | Web, phone call, Telegram bot — one platform, every channel |
| 🔒 **Privacy-First** | DPDP-compliant, KMS-encrypted, PII masking throughout |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        USER CHANNELS                                │
│   Web (React PWA)   │   Phone Call   │   Telegram Bot   │   SMS    │
└────────┬────────────┴───────┬─────────┴────────┬─────────┴──────────┘
         │                   │                  │
         ▼                   ▼                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     AWS ENTRY LAYER                                 │
│  CloudFront CDN  │  API Gateway (REST)  │  Amazon Connect          │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   LAMBDA COMPUTE LAYER (18+ functions)              │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │              ASSISTANT ORCHESTRATOR                          │  │
│  │  ┌─────────────────────┐   ┌──────────────────────────────┐  │  │
│  │  │  Bedrock Agent Path │   │  Nova Pro Direct Path        │  │  │
│  │  │  (complex tasks)    │   │  (fast responses)            │  │  │
│  │  │  Claude 3.5 Sonnet  │   │  amazon.nova-pro-v1:0        │  │  │
│  │  └──────────┬──────────┘   └──────────────────────────────┘  │  │
│  │             │  Budget Mode (normal / guarded / strict)        │  │
│  └─────────────┼──────────────────────────────────────────────┘  │
│                │                                                   │
│  ┌─────────────▼──────────────────────────────────────────────┐  │
│  │              AGENT ACTION GROUPS                           │  │
│  │  Scheme Search │ Application Create │ Document Verify      │  │
│  │  Job Match     │ Profile Update     │ Status Check         │  │
│  └────────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────────┘
                             │
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
┌────────────────┐  ┌────────────────┐  ┌────────────────────────────┐
│  AI SERVICES   │  │  DATA LAYER    │  │  DOCUMENT PROCESSING       │
│                │  │                │  │                            │
│ Bedrock Agent  │  │ Aurora         │  │ Textract (OCR)             │
│ Knowledge Base │  │ Serverless v2  │  │ Rekognition (face/quality) │
│ Guardrails     │  │ (PostgreSQL)   │  │ Transcribe (speech→text)   │
│ Claude 3.5     │  │                │  │ Polly (text→speech)        │
│ Nova Pro       │  │ DynamoDB (6    │  │                            │
│ Titan Embed    │  │ tables)        │  │                            │
│ OpenSearch     │  │                │  │                            │
│ Serverless     │  │ S3 (3 buckets) │  │                            │
└────────────────┘  └────────────────┘  └────────────────────────────┘
         │                   │
         ▼                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   SECURITY & OPERATIONS                             │
│  Cognito (OTP auth)  │  KMS  │  Secrets Manager  │  CloudWatch     │
│  SNS (notifications) │  IAM  │  AWS Budgets       │  X-Ray         │
└─────────────────────────────────────────────────────────────────────┘
```

### How a Voice Query Flows

1. **User speaks** → Amazon Connect captures audio → Transcribe converts to text
2. **Intent detected** → Orchestrator decides: Bedrock Agent (complex) or Nova Pro (fast)
3. **Bedrock Agent** invokes Action Group Lambda → queries Aurora/DynamoDB/S3
4. **Guardrails** filter response for safety and content policy
5. **Response** → Polly converts to speech → user hears the answer in their language

---

## AWS Services Used (15+)

VaaniSetu is built **entirely on AWS** — every component, every data store, every AI model.

### 🤖 AI & Machine Learning

| Service | How We Use It |
|---------|--------------|
| **Amazon Bedrock — Claude 3.5 Sonnet** | Primary orchestrator agent; scheme search and eligibility reasoning; document analysis |
| **Amazon Bedrock — Amazon Nova Pro** | Fast, cost-efficient direct responses via Converse API; budget-mode fallback |
| **Amazon Bedrock Agents** | Multi-agent orchestration with Action Groups; performs real actions (search schemes, create applications, verify documents) |
| **Amazon Bedrock Knowledge Base** | RAG over 1,000+ government scheme documents stored in S3; OpenSearch Serverless vector store |
| **Amazon Bedrock Guardrails** | Content filtering on every voice/text query; blocks harmful content and PII leakage |
| **Amazon Titan Embeddings G1** | Embedding model for Knowledge Base semantic search |
| **Amazon Transcribe** | Speech-to-text for audio uploaded via web; fallback ASR |
| **Amazon Polly** | Text-to-speech for voice responses; multilingual Indian language support |
| **Amazon Textract** | OCR for Aadhaar, PAN, bank passbook, income certificates — extracts structured fields |
| **Amazon Rekognition** | Document image quality validation; face detection; text detection in images |

### 🏗️ Compute & API

| Service | How We Use It |
|---------|--------------|
| **AWS Lambda (18+ functions)** | All backend logic — API handlers, auth triggers, Bedrock Action Group, Connect handler; Node.js 20.x, X-Ray tracing |
| **Amazon API Gateway** | REST API with CORS, prod stage, X-Ray tracing; routes all frontend/bot requests to Lambda |
| **Amazon Connect** | Voice call handling for feature phone users; inbound contact flow; Lambda integration for real-time AI responses |

### 🗄️ Data & Storage

| Service | How We Use It |
|---------|--------------|
| **Amazon Aurora Serverless v2** | PostgreSQL 16.8 for schemes and jobs relational data; 0–2 ACUs with auto-pause; Data API for Lambda access |
| **Amazon DynamoDB (6 tables)** | `users`, `sessions`, `applications`, `documents`, `runtime-config`, `telegram-auth`; KMS-encrypted, PITR enabled |
| **Amazon S3 (3 buckets)** | `documents` (user uploads, KMS, versioned), `frontend` (static assets), `kb` (Bedrock Knowledge Base source) |
| **AWS Secrets Manager** | Aurora master password; API keys; rotated automatically |

### 🔐 Security & Identity

| Service | How We Use It |
|---------|--------------|
| **Amazon Cognito** | Phone-number-based UserPool; custom OTP challenge auth flow (no passwords); Telegram bot auth |
| **AWS KMS** | Customer-managed key with auto-rotation; encrypts S3, DynamoDB, Aurora at rest |
| **AWS IAM** | Least-privilege Lambda execution role; separate Bedrock Agent role; no wildcard permissions |

### 📡 Messaging & Delivery

| Service | How We Use It |
|---------|--------------|
| **Amazon SNS** | OTP SMS delivery via Cognito custom auth; user notifications; budget alert fan-out |
| **Amazon SES** | Email notifications for application status updates |

### 📊 Observability & Cost

| Service | How We Use It |
|---------|--------------|
| **Amazon CloudWatch** | Logs for all Lambda functions; `VaaniSetu-Operations` dashboard; Lambda error alarm |
| **AWS X-Ray** | Distributed tracing on all Lambda functions and API Gateway |
| **AWS Budgets** | $50/month budget with SNS alerts at $35, $45, and $50 forecasted spend |
| **Amazon CloudFront** | Frontend CDN with S3 origin; HTTPS redirect; SPA 404 → index.html handling |

### 🛠️ Infrastructure as Code

| Service | How We Use It |
|---------|--------------|
| **AWS CDK (TypeScript)** | Single `VaaniSetuStack` provisions all 30+ resources; reproducible, version-controlled infrastructure |

---

## The AI Agent System

VaaniSetu uses a **multi-agent architecture** where specialized agents collaborate to complete complex tasks.

```
                    ┌─────────────────────────┐
                    │   ORCHESTRATOR AGENT    │
                    │   (Claude 3.5 Sonnet)   │
                    │   Routes intent to      │
                    │   specialist agents     │
                    └────────────┬────────────┘
                                 │
        ┌────────────────────────┼────────────────────────┐
        ▼                        ▼                        ▼
┌───────────────┐      ┌─────────────────┐      ┌────────────────┐
│ SCHEME AGENT  │      │ DOCUMENT AGENT  │      │ NAVIGATOR AGENT│
│               │      │                 │      │                │
│ Searches KB   │      │ Textract OCR    │      │ Fills forms    │
│ Checks elig.  │      │ Rekognition QA  │      │ Submits apps   │
│ Explains in   │      │ Validates PAN/  │      │ Tracks status  │
│ local language│      │ Aadhaar/passbook│      │                │
└───────────────┘      └─────────────────┘      └────────────────┘
        ▼                        ▼                        ▼
┌───────────────┐      ┌─────────────────┐
│ NOTIF. AGENT  │      │  MEMORY AGENT   │
│               │      │                 │
│ SNS alerts    │      │ DynamoDB session │
│ Status updates│      │ User profile    │
│ Reminders     │      │ Conversation ctx│
└───────────────┘      └─────────────────┘
```

### State Machine

The assistant follows a finite state machine with 11 states:

`IDLE` → `DISCOVERING_SCHEMES` → `SCHEME_DISAMBIGUATION` → `APPLY_DRAFTING` → `APPLY_FIELD_CONFIRMATION` → `APPLY_DOC_COLLECTION` → `APPLY_SUBMIT_CONFIRMATION` → `TRACKING_STATUS`

Plus: `PROFILE_EDITING`, `LANGUAGE_SWITCHING`, `JOB_DISCOVERY`

### Budget Mode

A runtime-configurable cost control system stored in DynamoDB:

| Mode | Behaviour |
|------|-----------|
| `normal` | Full Bedrock Agent with Knowledge Base RAG |
| `guarded` | Nova Pro direct with local data fallback |
| `strict` | Local data only, no Bedrock calls |

Switch modes live without redeployment — just update the DynamoDB `runtime-config` table.

---

## Project Structure

```
vaanisetu/
├── frontend/               React 18 + TypeScript + Vite + Tailwind CSS
│   ├── src/
│   │   ├── pages/          11 pages (Dashboard, Schemes, Jobs, Assistant, ...)
│   │   ├── components/     30+ components (Voice widget, Eligibility calculator, ...)
│   │   ├── contexts/       AuthContext (Cognito), LanguageContext (6 languages)
│   │   ├── i18n/           translations.ts — 1,500+ lines, 6 languages
│   │   └── services/       api.ts — Axios client
│   └── public/             PWA manifest, favicon
│
├── backend/                Node.js 20 Lambda handlers
│   └── src/
│       ├── api/            18+ route handlers (voice, schemes, docs, jobs, ...)
│       ├── services/       AI orchestrators, state machine, Textract, Rekognition
│       ├── types/          TypeScript types (conversation, KYC)
│       └── utils/          Logger, PII masking, secrets, CORS
│
├── infrastructure/         AWS CDK TypeScript
│   └── lib/
│       └── vaanisetu-stack.ts   Single stack: 30+ AWS resources
│
├── data/                   Seed data
│   └── schemes/central-schemes.json   Government scheme definitions
│
├── scripts/                20 utility scripts
│   ├── setup.sh            One-command full setup
│   ├── deploy.sh           CDK deploy + frontend sync
│   ├── setup-bedrock-agent-ts.ts   Bedrock Agent provisioning
│   ├── setup-guardrails-ts.ts      Guardrails setup
│   ├── setup-connect.sh    Amazon Connect setup
│   └── seed-data.js        Aurora + DynamoDB seeding
│
├── connect/                Amazon Connect contact flows
├── docs/                   Architecture, API, Demo, Deployment, Troubleshooting
├── .github/workflows/      CI (test) + CD (deploy) pipelines
├── .env.example            All environment variables documented
└── README.md               This file
```

---

## Quick Start

### Prerequisites

- **Node.js** 20.x or higher
- **npm** 10.x or higher
- **AWS CLI** configured (`aws configure`)
- **AWS CDK** (`npm install -g aws-cdk`)
- An AWS account with Bedrock model access enabled for:
  - `anthropic.claude-3-5-sonnet-20241022-v2:0`
  - `us.amazon.nova-pro-v1:0`
  - `amazon.titan-embed-text-v1`

### 1. Clone

```bash
git clone https://github.com/YOUR_USERNAME/vaanisetu.git
cd vaanisetu
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
# Open .env and set AWS_ACCOUNT_ID and CDK_DEFAULT_ACCOUNT
```

### 4. One-command setup (recommended)

```bash
bash scripts/setup.sh
```

This will:
- Bootstrap CDK in your account
- Deploy the full `VaaniSetuStack` (30+ AWS resources)
- Set up the Bedrock Agent and Knowledge Base
- Configure Bedrock Guardrails
- Seed Aurora and DynamoDB with scheme/job data
- Build and deploy the frontend to S3 + CloudFront
- Write all CDK outputs back to your `.env`

### 5. Local development

```bash
# Terminal 1 — Frontend (http://localhost:3000)
npm run dev --workspace=frontend

# Terminal 2 — Backend dev server (http://localhost:3001)
npm run dev --workspace=backend
```

### 6. Run tests

```bash
npm run test
```

---

## Deployment

### Full deploy to AWS

```bash
bash scripts/deploy.sh
```

### Deploy only the frontend

```bash
node scripts/deploy-frontend.js
```

### Tear down

```bash
cd infrastructure
npx cdk destroy
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for detailed step-by-step instructions.

---

## Environment Variables

Copy `.env.example` to `.env`. Key variables:

| Variable | Description |
|----------|-------------|
| `AWS_REGION` | AWS region (default: `ap-south-1`) |
| `AWS_ACCOUNT_ID` | Your 12-digit AWS account ID |
| `BEDROCK_AGENT_ID` | Bedrock Agent ID (set by setup script) |
| `BEDROCK_AGENT_ALIAS_ID` | Bedrock Agent Alias ID |
| `BEDROCK_GUARDRAIL_ID` | Guardrail ID for content filtering |
| `DB_CLUSTER_ARN` | Aurora Serverless v2 cluster ARN (set by CDK) |
| `DB_SECRET_ARN` | Aurora master password secret ARN (set by CDK) |
| `DOCUMENTS_BUCKET` | S3 bucket for user document uploads |
| `NOTIFICATION_TOPIC_ARN` | SNS topic ARN for notifications |
| `CONNECT_INSTANCE_ID` | Amazon Connect instance ID |
| `BUDGET_MODE` | `normal` / `guarded` / `strict` |

All CDK-generated values are written automatically by `scripts/write-env-from-cdk.js` after deploy.

---

## Multi-Language Support

VaaniSetu supports **6 languages** in the UI, with voice support for 22+ Indian languages:

| Language | Code | Voice Support |
|----------|------|---------------|
| English | `en` | ✅ |
| हिन्दी (Hindi) | `hi` | ✅ |
| தமிழ் (Tamil) | `ta` | ✅ |
| తెలుగు (Telugu) | `te` | ✅ |
| मराठी (Marathi) | `mr` | ✅ |
| ಕನ್ನಡ (Kannada) | `kn` | ✅ |

Language is auto-detected from speech and can be switched mid-conversation.

---

## Security & Compliance

| Control | Implementation |
|---------|---------------|
| **Encryption at rest** | AWS KMS customer-managed key (auto-rotation) on S3, DynamoDB, Aurora |
| **Encryption in transit** | TLS 1.2+ enforced on all endpoints |
| **Authentication** | Cognito phone OTP — no passwords stored |
| **PII masking** | Aadhaar and PAN masked in all logs |
| **Least privilege** | IAM roles scoped to exact actions needed |
| **Content safety** | Bedrock Guardrails on every AI query |
| **DPDP compliance** | Data minimisation, purpose limitation, user consent |
| **Secrets** | All credentials in Secrets Manager, never in code |
| **Cost control** | AWS Budgets with SNS alerts; runtime budget mode |

---

## Documentation

| Document | Description |
|----------|-------------|
| [Architecture](docs/ARCHITECTURE.md) | System design, data flows, CDK stack breakdown |
| [API Reference](docs/API.md) | All 18+ endpoints with request/response schemas |
| [Demo Script](docs/DEMO.md) | Hackathon demo walkthrough with sample queries |
| [Deployment Guide](docs/DEPLOYMENT.md) | Step-by-step AWS deployment instructions |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Common issues and fixes |

---

## Impact

| Metric | Target (Year 1) |
|--------|----------------|
| Users onboarded | 5 million |
| Applications processed | 1.2 million |
| People employed / upskilled | 400,000 |
| Economic value unlocked | ₹8,400 crore |
| Government schemes made accessible | 1,000+ |
| Languages supported | 22 |

---

## Team Lossless

Built for the **AWS AI for Bharat Hackathon 2026** — Student Track, Challenge 6: *AI for Communities, Access & Public Impact.*

---

<div align="center">

*VaaniSetu — Because every Indian deserves a voice.*

**[Live Demo](https://d235zjdiqww8x0.cloudfront.net) · [Architecture](docs/ARCHITECTURE.md) · [Demo Script](docs/DEMO.md)**

</div>
