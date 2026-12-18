import Anycube from '@/components/Anycube'
import { go } from '@/components/nav'
import { ANYCUBE, MIRAGE } from '@/puzzles/anycube/courses'
import { isAllPassed } from '@/puzzles/anycube/levels'

// Anycube Mirage: anycube's game on its own levels, the ways the view makes. Open once anycube's hundred are passed
// (on a dev build, always).

export default function AnycubeMirage() {
  if (!import.meta.env.DEV && !isAllPassed(ANYCUBE)) {
    go('/puzzles/')
    return null
  }
  return <Anycube course={MIRAGE} />
}
