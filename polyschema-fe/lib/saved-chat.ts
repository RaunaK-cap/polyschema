import type { ChatMessage } from "./chat";

/** Change the number when the shape of a message changes, so old chats are ignored. */
const KEY = "polyschema:chat:1";

/** Keeps the chat in this browser only, so a refresh doesn't lose the schema. */
export function saveChat(messages: ChatMessage[]) {
  try {
    if (messages.length) localStorage.setItem(KEY, JSON.stringify(messages));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is full or blocked. The chat still works until the page closes.
  }
}

export function loadChat(): ChatMessage[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
