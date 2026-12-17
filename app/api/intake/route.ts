import { MAX_INPUT, PROMPT, parseIntake } from "../../../src/intake";

// In-memory limits: reset on restart and are per server instance.
const hits = new Map<string, number>();
let day = "";
let total = 0;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; total = 0; hits.clear(); }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const used = hits.get(ip) ?? 0;
  if (used >= 10 || total >= 200) return fail(429, "Daily AI limit reached. Please use the form below.");

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_INPUT) return fail(400, `Enter 1 to ${MAX_INPUT} characters.`);
  hits.set(ip, used + 1);
  total++;

  try {
    const model = process.env.GEMINI_MODEL ?? "gemini-4-hydrogen";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT }] },
        contents: [{ parts: [{ text }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2000 },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}`);
    const data = await res.json();
    const lines = parseIntake(data.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
    if (!lines) throw new Error("Invalid model output");
    return Response.json({ lines });
  } catch (e) {
    console.error(e);
    return fail(502, "AI could not read that. Please use the form below.");
  }
}
