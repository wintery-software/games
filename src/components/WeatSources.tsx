import { LAND_URL } from '@/weat/land'

/** Whose the map is made of, as they ask to be named; and the map itself, open as theirs is. */
const MAP_SOURCES = [
  { text: '© OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' },
  { text: 'U.S. Geological Survey, National Geospatial Program', url: 'https://www.usgs.gov/programs/national-geospatial-program' },
  { text: '本地图文件（ODbL）', url: LAND_URL },
]

/**
 * The map's credits. A game may give OpenStreetMap's in a menu or another fit place
 * (https://osmfoundation.org/wiki/Licence/Attribution_Guidelines, computer games); the whole map (WeatMap.tsx) has it on it too.
 */
export const MapSources = () => (
  <ul className="flex flex-col gap-3 py-2 text-[15px]">
    {MAP_SOURCES.map(({ text, url }) => (
      <li key={url}>
        <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {text}
        </a>
      </li>
    ))}
  </ul>
)
