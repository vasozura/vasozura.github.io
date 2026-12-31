/** Opens controls only: the visitor still starts playback explicitly. */
export function openLinkedKaraoke(root: ParentNode, hash: string): boolean {
  if (hash !== "#karaoke") return false;
  const panel = root.querySelector<HTMLElement>("#vocal-karaoke");
  const button = panel?.querySelector<HTMLButtonElement>("[data-open-karaoke]");
  if (!panel || !button) return false;
  if (panel.dataset.mounted !== "true") button.click();
  panel.scrollIntoView({ block: "start", behavior: "auto" });
  return true;
}
