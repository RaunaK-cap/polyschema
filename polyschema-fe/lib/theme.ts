/** The theme lives on <html data-theme>, so CSS, React and the canvases all read one place. */
const KEY = "theme";

/** Runs before the first paint: a saved choice wins, then the device's setting. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}");if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export const isDark = () => document.documentElement.dataset.theme === "dark";

export function toggleTheme() {
  const theme = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private windows can block storage. The switch still works until a refresh.
  }
}

/** Calls back when the theme changes. Returns a function that stops it. */
export function onThemeChange(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
