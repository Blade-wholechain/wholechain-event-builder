# Wholechain Event Builder

A chat interface for converting uploaded business documents into Wholechain event payloads. Claude analyzes documents, looks up your account's products and locations, proposes matches with confidence scores, and only submits or deletes events when you explicitly approve.

## Modes

### Free chat
Upload any document — Claude infers the event type and walks you through matching, confirmation, and submission.

### Workflows
Build named event pipelines (e.g. `Commission → Receive → Ship`) and reuse them:

- **Manual builder** — drag-and-drop stage pipeline with all 7 event types
- **AI suggest** — upload sample documents; Claude proposes a workflow you can edit and save
- **Run** — flexible stage navigation; uploads apply to the active stage and Claude receives stage-aware context (skips event-type guessing)

Workflows are stored in browser localStorage (`wholechain-workflows`).

## Supported event types

| `$type` | Typical use |
|---------|-------------|
| `receive` | Inbound goods from a supplier |
| `ship` | Outbound shipment between locations |
| `commission` | New inventory created at a location |
| `decommission` | Inventory removed or destroyed |
| `transform` | Input products converted to output products |
| `aggregation` | Products packed into a container |
| `disaggregation` | Container broken apart |

## Features

- **Document upload** — PDF, images (JPEG/PNG/GIF/WebP), CSV, and plain text
- **Workflow builder** — save, edit, duplicate, and run reusable pipelines
- **Claude integration** — Analyze → match master data → confirm values → submit/delete
- **Wholechain API tools**
  - `get_products` — GET `/Integration/Products`
  - `get_locations` — GET `/Integration/Locations`
  - `lookup_event_details` — GET `/epcis/Events/details` (by PO/lot or list all)
  - `create_product` — POST `/Integration/Products` (with user approval)
  - `create_location` — POST `/Integration/Locations` (with user approval)
  - `submit_events` — POST `/Integration/Events` (with user approval)
  - `delete_event` — DELETE `/Integration/Events/{eventId}` (with user approval)
- **Safety gates** — No raw JSON in chat; no POST/DELETE without explicit approval

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy environment variables:

```bash
cp .env.example .env.local
```

3. Add your Anthropic API key to `.env.local`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

4. Start the dev server:

```bash
npm run dev
```

5. Open [http://localhost:3000](http://localhost:3000) and configure Wholechain credentials in **Settings**.

## Credentials

| Credential | Purpose |
|------------|---------|
| `ANTHROPIC_API_KEY` | Server-side Claude API (required) |
| API Key (X-API-KEY) | All Wholechain Connect Integration calls |

Credentials entered in the UI are stored in browser local storage and sent to your Next.js server only when you send a chat message. You can also set `WHOLECHAIN_API_KEY` in `.env.local`.

## Usage

### Free chat
1. Upload a document or describe the event you need
2. Claude determines the event type and extracts fields
3. Review product/location match proposals
4. Reply **confirmed** (or provide corrections)
5. Say **submit it** to post to Wholechain

### Workflows
1. Open the **Workflows** tab
2. Create manually or use **Suggest from docs**
3. Name and save the pipeline
4. Click **Run**, select stages flexibly, upload documents per stage
5. Confirm values and submit events stage by stage

## Tech stack

- Next.js 15 (App Router)
- React 19 + Tailwind CSS
- Anthropic Claude (tool use)
- @dnd-kit (workflow stage reordering)
- Wholechain Connect Integration API

## API endpoints used

All requests use the Connect Integration API with `X-API-KEY`:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `connect.wholechain.com/Integration/Products` | GET / POST | Product lookup / create |
| `connect.wholechain.com/Integration/Locations` | GET / POST | Location lookup / create |
| `connect.wholechain.com/epcis/Events/details` | GET | Event lookup by PO and/or lot |
| `connect.wholechain.com/Integration/Events` | POST | Submit events |
| `connect.wholechain.com/Integration/Events/{id}` | DELETE | Delete an event |

Sandbox uses `connect-sandbox.wholechain.com` when environment is set to **sandbox**.

Internal API routes: `POST /api/chat`, `POST /api/workflow/suggest`.
