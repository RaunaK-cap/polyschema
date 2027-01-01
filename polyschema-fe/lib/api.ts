import { ApiError } from "./api-error";
import type { CodeFile, Note, Schema } from "./schema/types";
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

/** The answer comes first. If it has a schema, the AI's files follow one by one. */
export async function askAI(body: ChatRequest, signal?: AbortSignal) {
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
  if (response.ok && response.body) {
    const lines = readLines(response.body);
    const { value } = await lines.next();
    if (value) return { answer: value as ChatResponse, files: lines as AsyncGenerator<CodeFile> };
  }
  const data = await response.json().catch(() => null);
  // A 422 carries a list of technical problems instead of a sentence.
  throw new ApiError(
    typeof data?.detail === "string"
      ? data.detail
      : "The server couldn't read that message. Try a shorter one."
  );
}

/** Reads one JSON object from each line, as soon as it arrives. */
async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
    rest = lines.pop()!;
    for (const line of lines) yield JSON.parse(line);
  }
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
