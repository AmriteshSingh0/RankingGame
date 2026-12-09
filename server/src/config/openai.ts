import OpenAI from "openai";
import { env } from "./env.js";
import { ServiceUnavailableError } from "../utils/errors.js";

let cachedClient: OpenAI | null = null;

/**
 * Lazily instantiates the OpenAI client so non-AI endpoints work even if
 * OPENAI_API_KEY is not configured yet.
 */
export function getOpenAIClient(): OpenAI {
  if (!env.openaiApiKey) {
    throw new ServiceUnavailableError(
      "OPENAI_API_KEY is not configured on the server."
    );
  }

  if (!cachedClient) {
    cachedClient = new OpenAI({ apiKey: env.openaiApiKey });
  }

  return cachedClient;
}
