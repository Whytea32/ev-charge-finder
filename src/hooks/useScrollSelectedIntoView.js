import { useEffect } from 'react'

// When a station is selected on the map, bring its row into view inside the
// station list. Only acts when the list is its own scrolling panel (the desktop
// split view); on tablet and phone the list is part of the page and is left alone,
// so selecting a marker never scrolls the map out of view.
export function useScrollSelectedIntoView(listRef, selectedId, renderedCount) {
  useEffect(() => {
    const list = listRef.current
    if (!list || selectedId === null) return
    if (list.scrollHeight <= list.clientHeight + 1) return

    const row = [...list.querySelectorAll('[data-station-id]')].find((element) => element.dataset.stationId === String(selectedId))
    if (!row) return

    const top = row.offsetTop
    const bottom = top + row.offsetHeight
    if (top < list.scrollTop) {
      list.scrollTo({ top: top - 8 })
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: bottom - list.clientHeight + 8 })
    }
  }, [listRef, selectedId, renderedCount])
}
