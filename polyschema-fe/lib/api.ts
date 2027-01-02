import axios, { isAxiosError } from "axios";
import { ApiError } from "./api-error";
import type { CodeFile, Note, Schema } from "./schema/types";
import { getHumanToken } from "./turnstile";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
});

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
  try {
    const { data } = await api.post<ReadableStream<Uint8Array>>(
      "/chat",
      { ...body, humanToken },
      // Only this adapter can read the answer while it is still arriving.
      { signal, adapter: "fetch", responseType: "stream" }
    );
    const lines = readLines(data);
    const { value } = await lines.next();
    if (!value) throw new ApiError("The server sent an empty answer. Try again.");
    return { answer: value as ChatResponse, files: lines as AsyncGenerator<CodeFile> };
  } catch (error) {
    if (signal?.aborted || !isAxiosError(error)) throw error;
    if (!error.response) throw new ApiError("I can't reach the server right now. Try again soon.");
    // The error is a stream too. A 422 carries a list of technical problems instead of a sentence.
    const problem = await new Response(error.response.data).json().catch(() => null);
    throw new ApiError(
      typeof problem?.detail === "string"
        ? problem.detail
        : "The server couldn't read that message. Try a shorter one."
    );
  }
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
    const { data } = await api.get<Usage>("/usage");
    return data;
  } catch {
    return null;
  }
}
