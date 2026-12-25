export function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

export function button(parent: HTMLElement, className: string, text: string, onClick: () => void): HTMLButtonElement {
  const element = add(parent, 'button', className, text);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}
