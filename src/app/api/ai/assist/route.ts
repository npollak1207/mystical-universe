import { requireProfile } from "@/lib/dal";

// Signed-in writers only; runs at request time.
type Task = "headline" | "dek" | "improve" | "shorten" | "expand";

const SYSTEM =
  "You are an editor for a movies & TV publication. Be concise, specific, and punchy. " +
  "Never invent facts not present in the user's text. Output only what is asked — no preamble, no quotes.";

function buildPrompt(task: Task, title: string, body: string, text: string): string | null {
  switch (task) {
    case "headline":
      return `Write one punchy, specific headline (max 12 words) for this article. Title so far: "${title}". Body:\n\n${body.slice(0, 4000)}`;
    case "dek":
      return `Write a single standfirst/subtitle sentence (max 30 words) summarizing this article. Title: "${title}". Body:\n\n${body.slice(0, 4000)}`;
    case "improve":
      return `Tighten and clarify this passage without changing meaning or adding facts. Keep the author's voice and any markdown:\n\n${text.slice(0, 6000)}`;
    case "shorten":
      return `Make this passage noticeably shorter while keeping its meaning and the author's voice. Don't add facts. Keep any markdown:\n\n${text.slice(0, 6000)}`;
    case "expand":
      return `Expand this passage with a sentence or two more detail, staying faithful to its meaning and the author's voice. Don't invent facts. Keep any markdown:\n\n${text.slice(0, 6000)}`;
    default:
      return null;
  }
}

export async function POST(req: Request) {
  await requireProfile();
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return Response.json({ error: "AI assist isn't configured (set ANTHROPIC_API_KEY)." }, { status: 503 });
  }

  let payload: { task?: Task; title?: string; body?: string; text?: string };
  try {
    payload = await req.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const prompt = buildPrompt(payload.task as Task, payload.title ?? "", payload.body ?? "", payload.text ?? "");
  if (!prompt) return Response.json({ error: "Unknown task." }, { status: 400 });

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 600,
        system: SYSTEM,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      return Response.json({ error: `AI request failed (${res.status}).` }, { status: 502 });
    }
    const data = (await res.json()) as { content?: { text?: string }[] };
    const result = (data.content?.[0]?.text ?? "").trim();
    return Response.json({ result });
  } catch {
    return Response.json({ error: "AI request failed." }, { status: 502 });
  }
}
