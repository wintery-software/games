import { art, pictureOfSquares } from './pixels'

// The pictures of the menu at the lower right (components/WeatMenu.tsx), of 18 by 18 squares: the player themself, the
// pack, the codex, the journal, the player with a friend, and the settings. Each has a colour of its own, to be told apart at a glance.

export const MENU_ART = {
  player: art(`
    .....kkkkkkkk.....
    ....kooooooOOk....
    ...koooOOOOOOOk...
    ...kooOOOOOOOOk...
    ...kOOaaOaaaOOk...
    ...kOaaaaaaaaOk...
    ...kOakaaaakaOk...
    ...kaakaaaakaak...
    ....kaaaaaaaok....
    ....kkaaOOaokk....
    ...kkkkaaookkkk...
    ..kbbbkoaaokbBBk..
    .kbbbbbkaakbbbBBk.
    .kbbOobbkkbbOobBk.
    .kbbOobbbbbbOoBBk.
    .kbbOobbbbbBOoBBk.
    .kbBOobbbbBBOoBBk.
    .kkkkkkkkkkkkkkkk.`),
  pack: art(`
    ......kkkkkk......
    .....kOkkkkOk.....
    ....kkOkkkkOkk....
    ...kaaaaaaaaaok...
    ..kaaoooooooooOk..
    ..kaooooooooooOk..
    ..kooooooooooOOk..
    ..kOOOOyyyYOOOOk..
    ..kkkkkylYYkkkkk..
    ..kaoookYYkoooOk..
    .kkookkkkkkkkoOkk.
    kokookaaaaaokoOkOk
    kokookaooooOkoOkOk
    kokookaooooOkoOkOk
    kOkookoOOOOOkoOkOk
    .kkooOkkkkkkOOOkk.
    ..kOOOOOOOOOOOOk..
    ...kkkkkkkkkkkk...`),
  codex: art(`
    ..................
    ..kkkkkkkkkkkkkk..
    .kRrrrrrrrrrrrrrk.
    .kRrrrrrkkrrrrrrk.
    .kRrrrrkyYkrrrrrk.
    .kRrrkkkkkkkkrrrk.
    .kRrkwwwwwwwWkrrk.
    .kRkkwkkkkkkWkkrk.
    .kRkSwkrkkrkWSkrk.
    .kRkkwkkkkkkWkkrk.
    .kRrkwwwwwwWWkrrk.
    .kRrkwkSkSkWWkrrk.
    .kRrrkkkkkkkkrrrk.
    .kRRkkkkkkkkkkkkk.
    .kRkwwwwwwwwwwwWk.
    .kRkWWWWWWWWWWWWk.
    .kRRRRRRRRRRRRRRk.
    ..kkkkkkkkkkkkkk..`),
  journal: art(`
    ....kk.kk.kk.kk...
    ...kSskSskSskSsk..
    .kkkSkkSkkSkkSkkk.
    .kwwkwwkwwkwwkwWk.
    .kwwwwwwwwwwwwwWk.
    .kwwwwwGwwwwwwwWk.
    .kwGwwGwnnnnnnwWk.
    .kwwGGwwwwwwwwwWk.
    .kwwwwwwwwwwwkkWk.
    .kwwwwwGwwwwkyYkk.
    .kwGwwGwnnnkyyYYk.
    .kwwGGwwwwkyyYYk..
    .kwwwwwwwkyyYYkWk.
    .kwwwwwwkyyYYkwWk.
    .kwrrrrwkayYkwwWk.
    .kwwwwwwkkakwwwWk.
    .kWWWWWWkkWWWWWWk.
    ..kkkkkkkkkkkkkk..`),
  social: art(`
    ..................
    ..................
    ..........kkkkk...
    ....kkkk.knnnnNk..
    ...kOOOOkknaaaNk..
    ..kOOOOOOkaaaaak..
    ..kOaaaaOkakakak..
    ..kaaaaaakaaaaok..
    ..kakaakakkaaok...
    ..kaaaaaakkkkkk...
    ...kaaaokkgggGGk..
    ...kkkkkkggggGGGk.
    ..kbbbbBBkgggGGGk.
    .kbbbbbBBBkggGGGk.
    .kbbbbbBBBkggGGGk.
    .kbbbbbBBBkggGGGk.
    .kbBBBBBBBkGGGGGk.
    .kkkkkkkkkkkkkkkk.`),
  settings: art(`
    .......kkkk.......
    ...kk.kwwsSk.kk...
    ..kwwkkwssSkkwsk..
    .kwwsswwsssssssSk.
    .kwssssssssssssSk.
    ..kssssssssssssk..
    ..kwsssSSSSsssSk..
    .kkwssSkkkkwssSkk.
    kwwssSk....kwssssk
    kwsssSk....kwsssSk
    .kkssSk....kwsSkk.
    ..kwsswkkkkssssk..
    ..kssssswwsssssk..
    .kwssssssssssssSk.
    .kssSssssssSsSSSk.
    ..kSSkkwssSkkSSk..
    ...kk.kSSSSk.kk...
    .......kkkk.......`),
}

export const MENU_ICONS = Object.fromEntries(Object.entries(MENU_ART).map(([name, rows]) => [name, pictureOfSquares(rows)])) as Record<keyof typeof MENU_ART, string>
