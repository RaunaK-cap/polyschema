/** The theme lives on <html data-theme>, so CSS, React and the canvases all read one place. */
const KEY = "theme";

/** Runs before the first paint: light, unless dark was chosen before. */
export const THEME_SCRIPT = `(function(){try{if(localStorage.getItem("${KEY}")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}})()`;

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
