const numberFormatter = new Intl.NumberFormat('sv-SE');

export function getElement(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: #${id}`);
  return element;
}

export function formatScore(score) {
  return numberFormatter.format(score);
}

export function setTeamColor(element, color) {
  element.style.setProperty('--team', color);
}

export function setPressed(element, pressed, activeClass = 'active') {
  element.classList.toggle(activeClass, pressed);
  element.setAttribute('aria-pressed', String(pressed));
}

export function appendText(parent, tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}
