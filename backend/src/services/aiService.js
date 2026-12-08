import Anthropic from '@anthropic-ai/sdk';

// One place for every AI call. Uses Google Gemini when GEMINI_API_KEY is set, Claude when only
// ANTHROPIC_API_KEY is set, and reports "not configured" otherwise so callers can fall back.

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const CLAUDE_MODEL = 'claude-opus-5-5';
const TIMEOUT_MS = 45000;

let claude = null;

export const aiProvider = () => {
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return null;
};

export const aiIsConfigured = () => aiProvider() !== null;

// Models sometimes wrap JSON in a code fence even when asked not to
const parseJson = (text) => {
  const trimmed = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(trimmed);
};

const askGemini = async ({ system, user, schema, maxTokens }) => {
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const send = (withSchema) => fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        maxOutputTokens: maxTokens,
        temperature: 0.2,
        responseMimeType: 'application/json',
        ...(withSchema ? { responseJsonSchema: schema } : {}),
      },
    }),
  });

  let response = await send(true);
  // A model that does not take the schema field still returns JSON; the prompt describes the shape
  if (response.status === 400) response = await send(false);
  // Google answers 503 when the model is busy; it usually works a moment later
  for (const waitMs of [1500, 3000]) {
    if (response.status !== 503) break;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    response = await send(true);
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const error = new Error(detail?.error?.message || `Gemini answered ${response.status}`);
    error.status = response.status;
    throw error;
  }

  const data = await response.json();
  if (data.promptFeedback?.blockReason) throw new Error(`Gemini blocked the request (${data.promptFeedback.blockReason})`);
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') throw new Error('The AI answer was cut off');
  const text = (candidate?.content?.parts || []).map((part) => part.text || '').join('');
  if (!text.trim()) throw new Error(`The AI returned no answer (${candidate?.finishReason || 'no candidate'})`);
  return parseJson(text);
};

const askClaude = async ({ system, user, schema, maxTokens }) => {
  claude ||= new Anthropic();
  const response = await claude.beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema },
    },
    system,
    messages: [{ role: 'user', content: user }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The AI declined this request');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI answer was cut off');
  const text = response.content.find((block) => block.type === 'text')?.text;
  if (!text) throw new Error('The AI returned no answer');
  return parseJson(text);
};

/**
 * Asks the configured AI for one JSON object that follows `schema`.
 * Throws when no key is set or the call fails; callers decide what the fallback is.
 */
export const generateJson = async ({ system, user, schema, maxTokens = 8192 }) => {
  const provider = aiProvider();
  if (!provider) throw new Error('No AI key is configured');
  const fullSystem = `${system}\n\nAnswer with one JSON object and nothing else. It must follow this JSON schema:\n${JSON.stringify(schema)}`;
  return provider === 'gemini'
    ? askGemini({ system: fullSystem, user, schema, maxTokens })
    : askClaude({ system, user, schema, maxTokens: Math.max(maxTokens, 16000) });
};

// Logs why an AI call failed without ever printing a key
export const logAiError = (where, error) => {
  if (error instanceof Anthropic.AuthenticationError || error?.status === 401 || error?.status === 403) {
    console.error(`${where}: the AI key was rejected`);
  } else if (error instanceof Anthropic.RateLimitError || error?.status === 429) {
    console.error(`${where}: the AI provider is rate limiting this key`);
  } else {
    console.error(`${where}: ${error?.message || error}`);
  }
};
