# Create Contact Flow via AWS CLI

`InvalidContactFlowException` usually means (1) the flow JSON was not loaded correctly, or (2) the flow failed validation when creating as **PUBLISHED**.

## 1. Use the correct file path

`file://contact-flow.json` is resolved from your **current directory**. If you run from `~` (home), the file must be there or use an absolute path.

```bash
# From repo (e.g. vaanisetu/connect)
cd /path/to/AI_For_Bharath/vaanisetu/connect
aws connect create-contact-flow \
  --instance-id feb06179-c91e-45d7-aff4-ca04ccd5fff4 \
  --name "VaaniSetuFlow" \
  --type CONTACT_FLOW \
  --content file://contact-flow.json \
  --status SAVED \
  --region ap-southeast-1
```

**Important:** Use `--status SAVED` so the flow is created without publish-time validation. You can open it in the console, fix any blocks, then **Publish** there.

## 2. See the full error (what’s wrong with the flow)

To get the API’s list of issues in the flow:

```bash
aws connect create-contact-flow \
  --instance-id feb06179-c91e-45d7-aff4-ca04ccd5fff4 \
  --name "VaaniSetuFlow" \
  --type CONTACT_FLOW \
  --content file://contact-flow.json \
  --region ap-southeast-1 \
  --output json 2>&1
```

Check the response for a `problems` array; it describes each validation error.

## 3. PowerShell (Windows)

From the folder that contains `contact-flow.json`:

```powershell
$content = Get-Content -Path .\contact-flow.json -Raw
aws connect create-contact-flow `
  --instance-id feb06179-c91e-45d7-aff4-ca04ccd5fff4 `
  --name "VaaniSetuFlow" `
  --type CONTACT_FLOW `
  --content $content `
  --status SAVED `
  --region ap-southeast-1
```

## 4. Try a minimal flow first

To confirm the CLI and instance work, create a flow that only plays a message and disconnects:

```bash
cd /path/to/AI_For_Bharath/vaanisetu/connect
aws connect create-contact-flow \
  --instance-id feb06179-c91e-45d7-aff4-ca04ccd5fff4 \
  --name "VaaniSetuFlowMinimal" \
  --type CONTACT_FLOW \
  --content file://contact-flow-minimal.json \
  --status SAVED \
  --region ap-southeast-1
```

If that succeeds, the full flow has a validation issue; use step 2 to see `problems` for the full flow.
