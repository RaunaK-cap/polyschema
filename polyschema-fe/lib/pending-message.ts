/** Carries what someone typed on the landing page over to the canvas. */
let pending: string | null = null;

export function setPendingMessage(text: string) {
  pending = text;
}

export function takePendingMessage() {
  const text = pending;
  pending = null;
  return text;
}
