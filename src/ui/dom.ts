type Child = Node | string | false | undefined;

/** Builds an element. Children are added as nodes or text, never parsed as HTML. */
export function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Readonly<Record<string, string>> = {},
  ...children: (Child | readonly Child[])[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children.flat().filter((child) => child !== false && child !== undefined));
  return element;
}

export function button(label: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const element = h("button", { type: "button" }, label);
  element.disabled = disabled;
  element.addEventListener("click", onClick);
  return element;
}
