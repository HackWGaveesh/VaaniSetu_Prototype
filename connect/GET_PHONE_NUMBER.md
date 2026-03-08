# Get Your VaaniSetu Call Number

**Amazon Connect is not available in Mumbai (ap-south-1).** The Connect stack is deployed in **Singapore (ap-southeast-1)**. Use the Singapore console and create your instance there.

To **get a phone number** and make the call feature work, follow these steps in the **AWS Console**. The number is chosen by you when you claim it in Amazon Connect.

---

## 1. Open Amazon Connect (Singapore)

- **Console:** https://ap-southeast-1.console.aws.amazon.com/connect/home?region=ap-southeast-1#/
- Or: AWS Console → switch region to **Asia Pacific (Singapore)** → Services → Amazon Connect

---

## 2. Create an instance (if you don’t have one)

1. Click **Add instance**.
2. Choose **Create a new instance**.
3. **Instance alias:** e.g. `vaanisetu`.
4. **Identity management:** Store users within Connect (or use existing directory).
5. Create an **admin** user (email + password).
6. Finish creation (this can take a few minutes).

---

## 3. Add the Lambda to Connect

1. In the left menu, open your instance (e.g. **vaanisetu**).
2. Go to **Channels** → **Phone numbers** (or **Overview** → **Let’s get you started**).
3. First add the Lambda so the contact flow can use it:
   - Go to **Integration** (or **Data storage** / **AWS Lambda**) in the instance menu.
   - **Add Lambda function** and paste this ARN (Singapore):

   ```
   arn:aws:lambda:ap-southeast-1:254652354366:function:vaanisetu
   ```

4. Save.

---

## 4. Import the contact flow

1. In the left menu: **Contact flows** (under **Routing**).
2. Click **Create contact flow** (or **Import** if available).
3. **Import flow:**
   - Open the file: `vaanisetu/connect/contact-flow.json` from this repo.
   - In Connect: **Additional options** (⋮) → **Import flow** → choose that file (or copy-paste its contents if the UI allows).
4. After import, open the flow in the **visual editor**.
5. Check every **Invoke AWS Lambda function** block and confirm the Lambda ARN is set to:
   `arn:aws:lambda:ap-southeast-1:254652354366:function:vaanisetu`  
   (Connect sometimes drops the ARN on import.)
6. **Save** the flow and **Publish** it.

---

## 5. Claim a phone number (this is your VaaniSetu number)

1. Go to **Phone numbers** (under **Channels**).
2. Click **Claim phone number**.
3. **Country:** e.g. India (+91), United States, or your country (depending on what Singapore offers).
4. Choose **DID (Direct Inward Dialing)**.
5. Pick a number from the list and click **Next**.
6. **Description:** e.g. `VaaniSetu IVR`.
7. Under **Contact flow / IVR**, select the contact flow you imported (e.g. the one from `contact-flow.json`).
8. **Claim**.

The number you see there is **your VaaniSetu call number**. Call it from your phone to test.

---

## 6. Test the call

1. Call the number you claimed.
2. You should hear the language prompt (e.g. press 1 for Hindi, 2 for English, etc.).
3. After choosing a language, you should hear the main menu (apply for scheme, check status, find jobs).
4. Use the keypad (DTMF) to navigate. For speech, you’d need a Lex bot configured (see main Connect docs).

---

## Quick reference

| Item | Value |
|------|--------|
| **Connect region** | ap-southeast-1 (Singapore) — Connect is not in Mumbai |
| **Connect Lambda ARN** | `arn:aws:lambda:ap-southeast-1:254652354366:function:vaanisetu` |
| **Contact flow file** | `vaanisetu/connect/contact-flow.json` (ARN above is already in the file) |
| **Your number** | Whatever you claim in step 5 in the Connect console |

You will only see and get the actual phone number inside the Amazon Connect console when you complete **Claim phone number** (step 5). There is no separate “number given” by the app; the number is the one you claim there.

**Note:** If you previously deployed the Connect stack in Mumbai (ap-south-1), that stack is unused (Connect is not in Mumbai). You can delete it: AWS Console → ap-south-1 → CloudFormation → VaaniSetuConnectStack → Delete.
