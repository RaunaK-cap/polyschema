import { ApiError } from "./api-error";
import type { Note, Schema } from "./schema/types";
import { getHumanToken } from "./turnstile";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** These match models/chat.py in the backend. */
export type ChatRequest = {
  message: string;
  history: { role: "user" | "assistant"; text: string }[];
  currentSchema?: Schema;
  selected?: string;
};
export type ChatResponse = { reply: string; schema?: Schema; notes: Note[] };
export type Usage = { limit: number; used: number; left: number };

/** The backend's limits. A longer request would be refused. */
export const MAX_MESSAGE = 30_000;
export const MAX_HISTORY = 10;
export const MAX_HISTORY_TEXT = 4_000;

export async function askAI(body: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
  const humanToken = await getHumanToken(signal);
  let response: Response;
  try {
    response = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, humanToken }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("I can't reach the server right now. Try again soon.");
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  // A 422 carries a list of technical problems instead of a sentence.
  throw new ApiError(
    typeof data?.detail === "string"
      ? data.detail
      : "The server couldn't read that message. Try a shorter one."
  );
}

/** Null when the server can't be reached. */
export async function getUsage(): Promise<Usage | null> {
  try {
    const response = await fetch(`${API_URL}/usage`);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
