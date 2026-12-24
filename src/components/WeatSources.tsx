import { t } from '@/i18n'
import { LAND_URLS } from '@/weat/land'

/** Whose the map is made of, as they ask to be named; and the map itself, open as theirs is. */
const mapSources = () => [
  // (As each writes it itself.)
  { text: '© OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' },
  { text: 'U.S. Geological Survey, National Geospatial Program', url: 'https://www.usgs.gov/programs/national-geospatial-program' },
  { text: 'Overture Maps Foundation, Esri Community Maps contributors, Microsoft', url: 'https://docs.overturemaps.org/attribution/' },
  ...LAND_URLS.map((url, i) => ({ text: t('weat.settings.landFile', { n: i + 1 }), url })),
]

/**
 * The map's credits. A game may give OpenStreetMap's in a menu or another fit place
 * (https://osmfoundation.org/wiki/Licence/Attribution_Guidelines, computer games); the whole map (WeatMap.tsx) has it on it too.
 */
export const MapSources = () => (
  <ul className="flex flex-col gap-3 py-2 text-[15px]">
    {mapSources().map(({ text, url }) => (
      <li key={url}>
        <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {text}
        </a>
      </li>
    ))}
  </ul>
)
