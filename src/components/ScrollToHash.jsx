import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { scrollToId } from '../utils/scroll.js'

// React Router doesn't scroll for us. This makes "/#stations" links work and
// returns to the top when the user moves to a different page.
function ScrollToHash() {
  const { pathname, hash } = useLocation()
  const previousPath = useRef(pathname)

  useEffect(() => {
    if (hash) {
      scrollToId(hash.slice(1))
    } else if (previousPath.current !== pathname) {
      window.scrollTo(0, 0)
    }
    previousPath.current = pathname
  }, [pathname, hash])

  return null
}

export default ScrollToHash
