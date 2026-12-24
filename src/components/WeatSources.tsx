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

/** Whose recordings its sounds are cut from, where they are to be named (the others are anyone's to use): scripts/weat-car-engines.mjs. */
const page = (id: number) => `https://commons.wikimedia.org/wiki/Special:Redirect/page/${id}`
const soundSources = () =>
  [
    { title: 'Mazda Mazda3', author: 'Importex Cartuning & Sound', licence: 'CC BY 3.0', url: page(202319266) },
    { title: 'Nissan Sentra with Borla exhaust', author: 'Pasión B13', licence: 'CC BY 3.0', url: page(203177716) },
    { title: 'BMW X5', author: 'Jeremy Wellborn', licence: 'CC BY 3.0', url: page(202126684) },
    { title: 'Chevrolet Cruze', author: 'FLETA Media', licence: 'CC BY 3.0', url: page(202319463) },
    { title: 'Ford Bronco (1979)', author: 'LUNI Classic Cars', licence: 'CC BY 3.0', url: page(202119163) },
    { title: 'Akkuschrauber – Cordless Screwdriver', author: 'Maximilian Schönherr', licence: 'CC BY-SA 4.0', url: page(71372957) },
  ].map(({ url, ...by }) => ({ text: t('weat.settings.soundFile', by), url }))

const Links = ({ of }: { of: { text: string; url: string }[] }) => (
  <ul className="flex flex-col gap-3 py-2 text-[15px]">
    {of.map(({ text, url }) => (
      <li key={url}>
        <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {text}
        </a>
      </li>
    ))}
  </ul>
)

/**
 * The map's credits. A game may give OpenStreetMap's in a menu or another fit place
 * (https://osmfoundation.org/wiki/Licence/Attribution_Guidelines, computer games); the whole map (WeatMap.tsx) has it on it too.
 */
export const MapSources = () => <Links of={mapSources()} />

export const SoundSources = () => <Links of={soundSources()} />
