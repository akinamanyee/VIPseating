/** Official precedence list. The user opens it in a new tab. The app never fetches it. */
export const PRECEDENCE_URL = "https://www.protocol.gov.hk/en/precedence.html";

export function openPrecedencePage(): boolean {
  const opened = window.open(PRECEDENCE_URL, "_blank");
  if (!opened) return false;
  opened.opener = null;
  return true;
}
