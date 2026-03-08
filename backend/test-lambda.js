import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";
const client = new LambdaClient({ region: "ap-south-1" });
const tests = [
    "Pradhan Mantri Suraksha Bima Yojana\ni want to apply for this",
    "PM Awas Yojana (Gramin) i want to apply for this",
    "Pradhan Mantri Suraksha Bima Yojana i want to apply"
];
(async () => {
    for (const transcript of tests) {
        const payload = JSON.stringify({ body: JSON.stringify({ transcript, userId: "user123", sessionId: "sess" + Date.now() }) });
        const r = await client.send(new InvokeCommand({ FunctionName: "VaaniSetuStack-VoiceQueryFunctionF0D0F920-fAau8C6qP3i1", Payload: Buffer.from(payload) }));
        const raw = Buffer.from(r.Payload).toString();
        let outer = {}, body = {};
        try { outer = JSON.parse(raw); } catch (e) { console.log("RAW:", raw.slice(0, 400)); continue; }
        try { body = JSON.parse(outer.body || "{}"); } catch (e) { body = {}; }
        const d = body.data || body || {};
        console.log("===");
        console.log("INPUT:", transcript.replace("\n", " | "));
        console.log("FULL RESPONSE:", (d.responseText || d.message || JSON.stringify(d).slice(0, 300)));
    }
})().catch(console.error);
