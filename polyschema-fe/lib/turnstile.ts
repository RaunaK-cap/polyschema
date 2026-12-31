import { ApiError } from "./api-error";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      appearance: "interaction-only";
      callback: (token: string) => void;
      "error-callback": () => boolean;
      "timeout-callback": () => void;
    }
  ) => string;
  remove: (id: string) => void;
};

const failure = () =>
  new ApiError("I couldn't check that you're human. Turn off any blockers, reload and try again.");

let loading: Promise<Turnstile> | undefined;

function load() {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    script.onerror = () => {
      // Lets the next message try again.
      loading = undefined;
      script.remove();
      reject(failure());
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * Proves to the backend that a person sent this message. Each token works once.
 * Most people see nothing. Cloudflare shows a checkbox only when it is unsure.
 */
export async function getHumanToken(signal?: AbortSignal): Promise<string | undefined> {
  if (!SITE_KEY) return undefined;
  const turnstile = await load();
  signal?.throwIfAborted();

  const box = document.createElement("div");
  box.className = "fixed bottom-4 left-4 z-50";
  document.body.append(box);
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      id = turnstile.render(box, {
        sitekey: SITE_KEY,
        appearance: "interaction-only",
        callback: resolve,
        "error-callback": () => {
          reject(failure());
          return true;
        },
        "timeout-callback": () => reject(failure()),
      });
    });
  } finally {
    if (id) turnstile.remove(id);
    box.remove();
  }
}
