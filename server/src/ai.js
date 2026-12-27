import "dotenv/config";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

async function groq(system, prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 100
      })
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function ballCommentary(ball) {
  const facts = {
    innings: ball.innings,
    over: ball.over_no + 1,
    legalBall: ball.ball_no,
    batter: ball.batter,
    bowler: ball.bowler,
    batRuns: ball.runs,
    extras: ball.extras,
    totalRuns: ball.total,
    wicket: Boolean(ball.wicket),
    legalDelivery: Boolean(ball.legal)
  };
  const generated = await groq(
    "You are a cricket commentator. Use only the supplied delivery facts. Do not invent field placements, match totals, player form, or events. One short sentence, maximum 22 words.",
    JSON.stringify(facts)
  );
  if (generated) return generated;
  if (ball.wicket) return `WICKET! ${ball.bowler} removes ${ball.batter}; a crucial breakthrough for the fielding side.`;
  if (ball.runs === 6 && ball.extras === 0) return `SIX! ${ball.batter} launches it over the rope for six.`;
  if (ball.runs === 4 && ball.extras === 0) return `FOUR! ${ball.batter} finds the boundary and adds four.`;
  if (ball.total === 0) return `${ball.bowler} keeps it tight — no runs from the delivery.`;
  return `${ball.batter} takes ${ball.total} run${ball.total === 1 ? "" : "s"} from ${ball.bowler}.`;
}

const blockedPatterns = [
  /\b(fuck|fucking|shit|bitch|asshole|bastard|cunt)\b/i,
  /\b(kill yourself|go die|i will kill you|i'll kill you)\b/i,
  /\b(n[i1]gger|f[a@]ggot)\b/i
];

export async function moderate(text) {
  // A deterministic safety floor remains active even when the LLM is unavailable.
  if (blockedPatterns.some((pattern) => pattern.test(text))) return false;
  const result = await groq(
    "You moderate a public cricket fan chat. Block targeted harassment, threats, hate speech, slurs, or encouragement of self-harm. Allow ordinary sports banter and criticism. Reply with exactly SAFE or BLOCK.",
    text
  );
  // If the provider is unavailable, the deterministic blocklist still applies;
  // the UI/README disclose that an API key is needed for LLM moderation.
  return result ? !/^BLOCK\b/i.test(result) : true;
}
