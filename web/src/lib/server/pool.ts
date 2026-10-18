// The app's shared free AIs (keys in the server's environment, never the students'): Groq, Cerebras, OpenRouter.
// They take text-only work (buddy chat, hints, schedule) so each student's Gemini limit is kept for reading pages,
// making questions and grading. Any of them may be missing; then Gemini does the work as before.

type Provider = { name: string; url: string; key: string | undefined; model: string };

function providers(): Provider[] {
  return [
    { name: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile" },
    { name: "cerebras", url: "https://api.cerebras.ai/v1/chat/completions", key: process.env.CEREBRAS_API_KEY, model: process.env.CEREBRAS_MODEL ?? "gpt-oss-120b" },
    { name: "openrouter", url: "https://openrouter.ai/api/v1/chat/completions", key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL ?? "deepseek/deepseek-chat-v3.1:free" },
  ].filter((p) => !!p.key);
}

export function poolReady(): boolean {
  return providers().length > 0;
}

/** Ask the shared AIs in turn for JSON matching `schema`; null when none is set up or none answered. */
export async function poolJson<T>(opts: { system: string; prompt: string; schema: unknown }): Promise<T | null> {
  for (const p of providers()) {
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { authorization: `Bearer ${p.key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: p.model,
          messages: [
            { role: "system", content: `${opts.system}\n\n답은 한국어로, 아래 JSON 스키마에 맞는 JSON 하나만 써.\n${JSON.stringify(opts.schema)}` },
            { role: "user", content: opts.prompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.6,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) continue; // limit hit or model busy: next one
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = body.choices?.[0]?.message?.content;
      if (!text) continue;
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as T;
    } catch {
      // timeout or bad JSON: next one
    }
  }
  return null;
}
