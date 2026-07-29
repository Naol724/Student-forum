import { getAiApiKey, runAiChatCompletion } from "../utils/groqClient.js";
import supabase from "../DB/dbconfig.js";

function buildAiFailureMessage(error) {
  const failures = error.failures || [];

  if (failures.length === 0) {
    return error.message || "AI request failed";
  }

  const summary = failures
    .map(({ provider, error: failure }) => {
      const msg = failure.message || "Unknown error";
      return `${provider.name}: ${msg}`;
    })
    .join(" | ");

  const hasRateLimit = failures.some(
    ({ error: failure }) =>
      failure.status === 429 || /429|rate limit|quota|resource_exhausted/i.test(failure.message || "")
  );
  const hasCreditsIssue = failures.some(
    ({ error: failure }) =>
      failure.status === 403 || /credits|licenses|billing/i.test(failure.message || "")
  );
  const hasInvalidKey = failures.some(
    ({ error: failure }) =>
      failure.status === 401 || /invalid api key|unauthorized|incorrect api key/i.test(failure.message || "")
  );

  if (hasRateLimit && hasCreditsIssue) {
    return (
      "Gemini is rate-limited and xAI has no credits. Add a valid Groq key as GROQ_API_KEY (gsk_...) or wait for Gemini quota reset. " +
      `Details: ${summary}`
    );
  }

  if (hasRateLimit) {
    return `The active AI provider is rate-limited or out of quota. Details: ${summary}`;
  }

  if (hasCreditsIssue) {
    return `The active AI provider has no credits or billing access. Details: ${summary}`;
  }

  if (hasInvalidKey) {
    return `At least one AI key is invalid. Details: ${summary}`;
  }

  return summary;
}

export const getChatResponse = async (req, res) => {
  const { prompt } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: "userid and prompt are required." });
  }

  if (!getAiApiKey()) {
    return res.status(503).json({
      error:
        "AI is not configured. Add XAI_API_KEY (xai-...) or GROQ_API_KEY (gsk_...) to server/.env",
    });
  }

  const { userid } = req.user;

  try {
    const { data: history, error: historyError } = await supabase
      .from("chat_history")
      .select("role, content, chatid")
      .eq("userid", userid)
      .order("chatid", { ascending: false })
      .limit(30);

    if (historyError) throw historyError;

    const conversationContext = (history || []).reverse();

    const SYSTEM_PROMPT = {
      role: "system",
      content: "You are a direct, high-efficiency AI assistant. No fluff.",
    };

    const messages = [
      SYSTEM_PROMPT,
      ...conversationContext.map(({ role, content }) => ({ role, content })),
      { role: "user", content: prompt },
    ];

    const { completion } = await runAiChatCompletion({
      messages,
      temperature: 0.2,
      max_tokens: 1024,
    });

    const aiResponse = completion.choices[0].message.content;

    const { error: insertError } = await supabase.from("chat_history").insert([
      { userid, role: "user", content: prompt },
      { userid, role: "assistant", content: aiResponse },
    ]);

    if (insertError) throw insertError;

    res.json({ answer: aiResponse });
  } catch (error) {
    console.error("Chat Error:", error);
    const message = buildAiFailureMessage(error);
    const status =
      error.status ||
      (error.failures?.some(({ error: failure }) => failure.status === 429) ? 429 : 503);

    res.status(status).json({ error: message });
  }
};

export const getChatHistory = async (req, res) => {
  const { userid } = req.user;
  try {
    const { data: rows, error } = await supabase
      .from("chat_history")
      .select("role, content, chatid")
      .eq("userid", userid)
      .order("chatid", { ascending: false })
      .limit(20);

    if (error) throw error;

    const ordered = (rows || []).reverse();

    const formattedHistory = [];
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].role === "user") {
        formattedHistory.push({
          id: Date.now() + i,
          human: ordered[i].content,
          model:
            ordered[i + 1]?.role === "assistant" ? ordered[i + 1].content : "",
        });
        if (ordered[i + 1]?.role === "assistant") i++;
      }
    }

    res.json({ history: formattedHistory });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch history" });
  }
};

export const deleteChatHistory = async (req, res) => {
  const { userid } = req.user;

  try {
    const { error } = await supabase
      .from("chat_history")
      .delete()
      .eq("userid", userid);

    if (error) throw error;

    res.status(200).json({
      message: "Chat history cleared successfully",
    });
  } catch (error) {
    console.error("Delete Chat History Error:", error);
    res.status(500).json({
      error: "Failed to delete chat history",
    });
  }
};
