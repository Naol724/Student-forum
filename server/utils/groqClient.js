import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

function buildProvider(name, apiKey, baseURL, model) {
  if (!apiKey) return null;
  return { name, apiKey: String(apiKey).trim(), baseURL, model };
}

export function getAiProviders() {
  const sharedModel = process.env.AI_MODEL;
  const groqRaw = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY;

  if (groqRaw && String(groqRaw).startsWith("xai-")) {
    console.warn(
      "Warning: GROQ_API_KEY looks like an xAI key (xai-...). Use a Groq key (gsk_...) from console.groq.com instead."
    );
  }

  const providers = [
    buildProvider(
      "groq",
      groqRaw?.startsWith("gsk_") ? groqRaw : null,
      "https://api.groq.com/openai/v1",
      sharedModel || "llama-3.3-70b-versatile"
    ),
    buildProvider(
      "gemini",
      process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
      "https://generativelanguage.googleapis.com/v1beta/openai/",
      sharedModel || "gemini-2.0-flash"
    ),
    buildProvider(
      "xai",
      process.env.XAI_API_KEY?.startsWith("xai-")
        ? process.env.XAI_API_KEY
        : null,
      "https://api.x.ai/v1",
      sharedModel || "grok-3-mini"
    ),
  ].filter(Boolean);

  return providers;
}

export function getPrimaryAiProvider() {
  return (
    getAiProviders()[0] || {
      name: "none",
      apiKey: null,
      baseURL: "https://api.groq.com/openai/v1",
      model: "llama-3.3-70b-versatile",
    }
  );
}

export function createAiClient(provider = getPrimaryAiProvider()) {
  return new OpenAI({
    apiKey: provider.apiKey || "missing",
    baseURL: provider.baseURL,
  });
}

export async function runAiChatCompletion(payload) {
  const providers = getAiProviders();

  if (providers.length === 0) {
    const error = new Error(
      "AI is not configured. Add GROQ_API_KEY (gsk_...) or GEMINI_API_KEY to server/.env"
    );
    error.status = 503;
    throw error;
  }

  const failures = [];

  for (const provider of providers) {
    const client = createAiClient(provider);

    try {
      const completion = await client.chat.completions.create({
        ...payload,
        model: provider.model,
      });
      return { completion, provider };
    } catch (error) {
      failures.push({ provider, error });
    }
  }

  const aggregateError = new Error("All AI providers failed");
  aggregateError.failures = failures;
  throw aggregateError;
}

const primaryProvider = getPrimaryAiProvider();

if (!primaryProvider.apiKey) {
  console.warn(
    "Warning: No AI key found. Set GROQ_API_KEY (gsk_...) or GEMINI_API_KEY in server/.env"
  );
} else {
  console.log(
    `Primary AI provider: ${primaryProvider.name} | model: ${primaryProvider.model}`
  );
}

export function getAiApiKey() {
  return primaryProvider.apiKey;
}

export function getAiModel() {
  return primaryProvider.model;
}

export function getAiProviderName() {
  return primaryProvider.name;
}

export function getGroqApiKey() {
  return primaryProvider.apiKey;
}

export default createAiClient(primaryProvider);
