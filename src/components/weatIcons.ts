import {
  Add01Icon,
  Apple01Icon,
  ArrowDown01Icon,
  ArrowExpand01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowShrink02Icon,
  ArrowUp01Icon,
  ArrowUpDoubleIcon,
  BaseballBatIcon,
  BicycleIcon,
  BubbleChatIcon,
  BulletIcon,
  Cancel01Icon,
  ComputerIcon,
  CopyrightIcon,
  ClapperboardIcon,
  Cursor01Icon,
  DashboardSquare01Icon,
  DragDropIcon,
  FirstAidKitIcon,
  GameController03Icon,
  Gps01Icon,
  GunIcon,
  HeartPulseIcon,
  HospitalBed01Icon,
  LanguageSquareIcon,
  Loading03Icon,
  Location01Icon,
  Logout01Icon,
  Logout03Icon,
  MapsIcon,
  MessageQuestionIcon,
  MouseRightClick03Icon,
  MinusSignIcon,
  NutIcon,
  PlayCircleIcon,
  PlusSignIcon,
  PunchIcon,
  Refresh01Icon,
  ReloadIcon,
  Robot01Icon,
  RotateCcwIcon,
  RotateCwIcon,
  Search01Icon,
  Settings01Icon,
  StopIcon,
  Touch05Icon,
  TShirtIcon,
  UserIcon,
  UserMultipleIcon,
  VolumeHighIcon,
  WalkingIcon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'

import type { SquareIcon } from '@/components/Icon'
import { PIXELARTICONS } from '@/components/pixelarticons'
import { art } from '@/weat/pixels'

// The icons of Weat's screens, each in squares under the Hugeicon it stands for (Icon.tsx). A new icon on a screen of
// Weat's gets its picture here (test/weatIcons.test.ts): pixelarticons' own wherever the library has it, and only else one
// drawn here, `#` its colour, `o` a second one, `.` nothing.

export const WEAT_ICONS: ReadonlyMap<IconSvgElement, SquareIcon> = new Map<IconSvgElement, SquareIcon>([
  [ArrowLeft01Icon, PIXELARTICONS.chevronLeft],
  [ArrowRight01Icon, PIXELARTICONS.chevronRight],
  [ArrowUp01Icon, PIXELARTICONS.chevronUp],
  [ArrowDown01Icon, PIXELARTICONS.chevronDown],
  [Cancel01Icon, PIXELARTICONS.close],
  [PlusSignIcon, PIXELARTICONS.plus],
  [MinusSignIcon, PIXELARTICONS.minus],
  [DragDropIcon, PIXELARTICONS.move],
  [ArrowExpand01Icon, PIXELARTICONS.expand],
  [ArrowShrink02Icon, PIXELARTICONS.collapse],
  [RotateCcwIcon, PIXELARTICONS.undo],
  [RotateCwIcon, PIXELARTICONS.redo],
  [Refresh01Icon, PIXELARTICONS.reload],
  [ReloadIcon, PIXELARTICONS.reload],
  [Logout01Icon, PIXELARTICONS.logout],
  [Logout03Icon, PIXELARTICONS.logout],
  [Search01Icon, PIXELARTICONS.search],
  [Settings01Icon, PIXELARTICONS.settingsCog],
  [Loading03Icon, PIXELARTICONS.loader],
  [DashboardSquare01Icon, PIXELARTICONS.layout],
  [BubbleChatIcon, PIXELARTICONS.messageText],
  [StopIcon, PIXELARTICONS.stop],
  [HospitalBed01Icon, PIXELARTICONS.hotelBed],
  [Gps01Icon, PIXELARTICONS.gps],
  [Location01Icon, PIXELARTICONS.mapPin],
  [VolumeHighIcon, PIXELARTICONS.volume3],
  [ComputerIcon, PIXELARTICONS.monitor],
  [CopyrightIcon, PIXELARTICONS.letterCCircle],
  [LanguageSquareIcon, PIXELARTICONS.languages],
  [GameController03Icon, PIXELARTICONS.gamepad],
  [PlayCircleIcon, PIXELARTICONS.play],
  [ClapperboardIcon, PIXELARTICONS.clapperboard],
  [MapsIcon, PIXELARTICONS.map],
  [UserIcon, PIXELARTICONS.user],
  [MessageQuestionIcon, PIXELARTICONS.circleQuestion],
  [Robot01Icon, PIXELARTICONS.robot],
  [Apple01Icon, PIXELARTICONS.apple],
  [TShirtIcon, PIXELARTICONS.shirt],

  // Drawn for Weat, as the library has none: 12 squares by 12.
  [
    ArrowUpDoubleIcon,
    art(`
      ............
      .....##.....
      ....####....
      ...##..##...
      ..##....##..
      .##..##..##.
      ....####....
      ...##..##...
      ..##....##..
      .##......##.
      ............
      ............`),
  ],
  [
    PunchIcon,
    art(`
      ............
      ..########..
      .#..#..#..#.
      .#..#..#..#.
      .#..#..#..#.
      .#######..#.
      .#......#.#.
      .#.######.#.
      .#........#.
      ..#......#..
      ..#......#..
      ..########..`),
  ],
  [
    GunIcon,
    art(`
      ............
      ###########.
      #.........##
      #.........##
      ####.######.
      .##.##.#....
      .#..####....
      ##..#.......
      #...#.......
      #...#.......
      #####.......
      ............`),
  ],
  [
    BulletIcon,
    art(`
      .....##.....
      ....####....
      ...######...
      ...######...
      ...######...
      ............
      ...######...
      ...######...
      ...######...
      ...######...
      ............
      ...######...`),
  ],
  [
    BicycleIcon,
    art(`
      ............
      ..###..###..
      ...#.....#..
      ...######...
      ...#...##...
      .###..#.###.
      #..##.##..##
      #.#.##.#.#.#
      #..####..#.#
      #...#..#...#
      .###....###.
      ............`),
  ],
  [
    BaseballBatIcon,
    art(`
      ..........##
      ........##.#
      .......#...#
      ......#...#.
      .....#...#..
      ....#...#...
      ...#...#....
      ..#..##.....
      ..###.......
      .##...###...
      ##....#.#...
      #.....###...`),
  ],
  [
    FirstAidKitIcon,
    art(`
      ............
      ....####....
      ....#..#....
      .##########.
      .#........#.
      .#...##...#.
      .#.######.#.
      .#.######.#.
      .#...##...#.
      .#........#.
      .##########.
      ............`),
  ],
  [
    NutIcon,
    art(`
      ............
      ...######...
      ..#......#..
      .#........#.
      #....##....#
      #...#..#...#
      #...#..#...#
      #....##....#
      .#........#.
      ..#......#..
      ...######...
      ............`),
  ],
  [
    HeartPulseIcon,
    art(`
      ............
      ..###..###..
      .#...##...#.
      #..........#
      #....#.....#
      ####.##.####
      ....#..#....
      .#..........
      ..#......#..
      ...#....#...
      ....#..#....
      .....##.....`),
  ],
  [
    WalkingIcon,
    art(`
      .....##.....
      .....##.....
      ............
      ...#####....
      ..#.##.##...
      ..#.##...#..
      ....###.....
      ....#.##....
      ...##..#....
      ...#...##...
      ..##....#...
      ..#.....##..`),
  ],

  // Smaller than the library draws any: on a corner, or in a line of text.
  [
    Add01Icon,
    art(`
      ..##..
      ..##..
      ######
      ######
      ..##..
      ..##..`),
  ],
  [
    UserMultipleIcon,
    art(`
      ..##..#.
      .####..#
      .####..#
      ..##..#.
      ........
      .####.#.
      ######.#
      ######.#`),
  ],
  [
    MouseRightClick03Icon,
    art(`
      ..###..
      .#.###.
      #..####
      #..####
      #######
      #.....#
      #.....#
      .#...#.
      ..###..`),
  ],

  // What points at something in a lesson: a line round it, and its fill.
  [
    Cursor01Icon,
    art(`
      #.........
      ##........
      #o#.......
      #oo#......
      #ooo#.....
      #oooo#....
      #ooooo#...
      #oooooo#..
      #ooooooo#.
      #ooooo####
      #oo#oo#...
      ##..#oo#..
      .....##...`),
  ],
  [
    Touch05Icon,
    art(`
      ....##.......
      ...#oo#......
      ...#oo#......
      ...#oo#......
      ...#oo###....
      ...#oo#oo##..
      .###oo#oo#o#.
      #oo#oo#oo#oo#
      #ooooooooooo#
      .#oooooooooo#
      ..#ooooooooo#
      ..#oooooooo#.
      ...#ooooooo#.
      ...#########.`),
  ],
])
