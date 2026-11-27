export function requireElement<ElementType extends Element>(
  id: string,
  type: abstract new () => ElementType,
): ElementType {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`missing #${id}`);
  return element;
}

export function setIcon(container: Element, iconId: string): void {
  container.querySelector("use")?.setAttribute("href", `#${iconId}`);
}
