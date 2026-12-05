import type { Location } from 'react-router-dom'

/**
 * Scroll-restoration key. React Router gives the first history entry of every full
 * page load the same key ("default"), so without this, opening any page restored the
 * scroll position of the previously loaded page. Key that entry by URL instead.
 */
export const scrollKey = (l: Location) => (l.key === 'default' ? `${l.pathname}${l.search}` : l.key)
