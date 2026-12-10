export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new TypeError(`Элемент #${id} не найден`);
  return element as T;
}
