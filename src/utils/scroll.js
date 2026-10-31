// Scrolls to an element by id, smoothly unless the user prefers reduced motion.
// If the element is focusable by script (tabindex="-1"), keyboard focus moves
// there too, so screen-reader and keyboard users land where the page scrolled.
export function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  if (el.hasAttribute('tabindex')) el.focus({ preventScroll: true })
}
