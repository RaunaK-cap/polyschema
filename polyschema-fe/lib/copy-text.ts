/**
 * Browsers only offer navigator.clipboard on https and localhost. The older
 * method covers a phone opening the dev server by its IP address.
 */
export async function copyText(value: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(value);

  const field = document.createElement("textarea");
  field.value = value;
  field.readOnly = true;
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Copy failed");
}
