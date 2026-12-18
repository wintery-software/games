# The skill cards' pictures

Each card's picture is a scene built and lit in Blender 5.3 and rendered by Cycles (`art.py <card>`), 1320 × 1152, graded,
then made into `public/cards/gandengyan/art/<card>.webp` (880 × 768) for the game (`src/cards/gandengyan/art.ts`).
`<card>.py` is the scene; what scenes share is in `kit.py`, `lib_curses.py`, `lib_minions.py` and `lib_spells.py`.
The `.blend` files are written again by `art.py` and are not kept in the repository.

Everything outside the scripts is CC0, but for the fonts (below). Poly Haven's and MakeHuman's files are kept in the
Windows user's `wintery-vfx-bake\art\assets` (`ph` Poly Haven, `mh` MakeHuman), as `art.py` finds them; the fonts are
`../fonts`, copied to `assets\fonts` there.

## Fonts

- Liberation Serif Bold and Regular (Red Hat), SIL Open Font License 1.1: the burning numbers.
- Caveat (the Caveat Project Authors), SIL Open Font License 1.1: the chalk of 奇偶悖论 and 天地大同.
- DejaVu Sans (Bitstream Vera licence): the chalk ∴ of 奇偶悖论, the signs of X光机.
- DejaVu Sans Mono (Bitstream Vera licence, as DejaVu Sans): the code on the screens of 零日漏洞, the camera's lettering on 人脸识别's.

## From the minions scenes

    Outside assets used in the minion pictures (wraith, ironGuard, stalker, echoGolem, scavenger, shadowWalker, selfDestructMech, cursedPuppet).
    All CC0. Kept in %USERPROFILE%\wintery-vfx-bake\art\assets\ (ph = Poly Haven, mh = MakeHuman).
    
    MakeHuman base mesh, default skeleton and weights, shape targets (macrodetails, face, expression units) - https://github.com/makehumancommunity/makehuman (assets: CC0, see https://static.makehumancommunity.org/makehuman/faq/license.html) - CC0
      used for the bodies of: wraith, cursedPuppet, shadowWalker, stalker, scavenger, ironGuard, echoGolem (proportions and bones)
    
    Poly Haven (https://polyhaven.com, licence: https://polyhaven.com/license) - CC0
      textures:
        rough_linen        https://polyhaven.com/a/rough_linen        (wraith rags, puppet linen, stalker face wrap, scavenger canvas)
        velour_velvet      https://polyhaven.com/a/velour_velvet      (puppet stage curtain)
        wood_planks_grey   https://polyhaven.com/a/wood_planks_grey   (puppet control bar and stage, scavenger floor and table, the desk of 零日漏洞)
        damaged_concrete_floor https://polyhaven.com/a/damaged_concrete_floor (shadowWalker floor, stalker ground)
        fabric_leather_02  https://polyhaven.com/a/fabric_leather_02  (stalker leathers)
        caban              https://polyhaven.com/a/caban              (stalker cloak and hood, scavenger coat and hood)
        brown_leather      https://polyhaven.com/a/brown_leather      (scavenger boots, ironGuard gloves and arming coat, soulSwap and absoluteZero table rail)
        hessian_230        https://polyhaven.com/a/hessian_230        (scavenger sack)
        quarry_wall        https://polyhaven.com/a/quarry_wall        (echoGolem stone)
        monastery_stone_floor https://polyhaven.com/a/monastery_stone_floor (ironGuard, echoGolem floors)
        rock_wall_08       https://polyhaven.com/a/rock_wall_08       (ironGuard castle wall)
        large_sandstone_blocks https://polyhaven.com/a/large_sandstone_blocks (echoGolem hall wall)
        asphalt_02         https://polyhaven.com/a/asphalt_02         (selfDestructMech street)
      models:
        ornate_medieval_dagger https://polyhaven.com/a/ornate_medieval_dagger (stalker's blade)
        old_gas_mask       https://polyhaven.com/a/old_gas_mask       (scavenger's mask)
        kite_shield        https://polyhaven.com/a/kite_shield        (ironGuard's shield; by Ulan Cabanilla)
      HDRIs:
        approaching_storm  https://polyhaven.com/a/approaching_storm  (ironGuard sky light, seen only in the steel)
    
    The game's own card prints (assets/prints, made by prints.mjs from src/cards/art.ts) - the scavenger's cards.
    
    Fonts: none (the mech's clock is built of 7-segment bars; the golem's runes are strokes of the Elder Futhark, drawn in the scene).

## From the curses scenes

    Outside assets used by the curse and trap scenes (evenCurse, singleCurse, doubleCurse, primeCurse, compositeCurse, royalCurse,
    runCurse, snipe, absoluteDefense, mirror, deathTrap). All CC0. Scenes: vfx/gandengyan/art/<key>.py and lib_curses.py.
    
    Poly Haven (https://polyhaven.com, licence CC0 1.0, https://polyhaven.com/license)
      Models
        ornate_medieval_dagger      https://polyhaven.com/a/ornate_medieval_dagger        singleCurse
        ornate_mirror_01            https://polyhaven.com/a/ornate_mirror_01              mirror
      Textures
        old_planks_02               https://polyhaven.com/a/old_planks_02                 singleCurse floor, overload floor
        rusty_metal_02              https://polyhaven.com/a/rusty_metal_02                chains, padlock, trap, cage (lib_curses.iron)
        rough_linen                 https://polyhaven.com/a/rough_linen                   cloaks
        hessian_230                 https://polyhaven.com/a/hessian_230                   doubleCurse dolls
        velour_velvet               https://polyhaven.com/a/velour_velvet                 cursedPuppet
        forest_ground_04            https://polyhaven.com/a/forest_ground_04              doubleCurse ground
        mud_cracked_dry_03          https://polyhaven.com/a/mud_cracked_dry_03            evenCurse ground (lib_curses.mud)
        brown_mud_03                https://polyhaven.com/a/brown_mud_03                  evenCurse ground (lib_curses.mud)
        burned_ground_01            https://polyhaven.com/a/burned_ground_01              primeCurse ground
        monastery_stone_floor       https://polyhaven.com/a/monastery_stone_floor         compositeCurse, mirror floors
        concrete_floor_damaged_01   https://polyhaven.com/a/concrete_floor_damaged_01     snipe roof, absoluteDefense street, shadowShift wall, overload wall
        rock_face_03                https://polyhaven.com/a/rock_face_03                  evenCurse gravestones, mirror pillars
        rock_boulder_cracked        https://polyhaven.com/a/rock_boulder_cracked          absoluteDefense rubble
        bark_willow_02              https://polyhaven.com/a/bark_willow_02                primeCurse trees
        (downloaded, not used: slate_floor, rusty_metal_03)
      HDRIs
        cobblestone_street_night    https://polyhaven.com/a/cobblestone_street_night      snipe
    
    MakeHuman (https://github.com/makehumancommunity/makehuman, base mesh, default rig and weights, targets: CC0 1.0)
      bodies of the witch (primeCurse), the hooded man (snipe), the corpse and
      the dead hands (evenCurse), the mask (compositeCurse).
    
    The game's own card prints (vfx/gandengyan/art/prints.mjs): runCurse, singleCurse, royalCurse (on its screen), deathTrap.
    Everything else (candle, blood, chains, padlock, dolls, cage, crown, beams, fire) is built in the scene files.

## From the spells scenes

    Outside assets in the 16 spell cards (overload, shadowShift, rewind, frostNova, absoluteZero, lawBreak, arcaneBlast,
    trueSight, sacrifice, doomsday, soulSwap, parityParadox, countParadox, orderParadox, causeParadox, allParadox).
    Scene files: vfx/gandengyan/art/<key>.py with shared helpers in vfx/gandengyan/art/lib_spells.py.
    Everything is CC0 unless a line says otherwise. Fetched with a generic User-Agent (asset-fetch/1.0).
    
    PEOPLE (MakeHuman, CC0)
    - MakeHuman base body, eyes (high-poly proxy, brown_eye texture), already in the harness (assets/mh).
      https://github.com/makehumancommunity/makehuman  (base mesh and system assets CC0)
    - MakeHuman system assets, CC0 pack: https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
      (extracted to assets/mhsys). Used from it:
      clothes: male_casualsuit01, male_casualsuit03, male_casualsuit05, male_worksuit01, male_elegantsuit01 (also the base of
               the scientist's lab coat), female_elegantsuit01, shoes01-05
      hair: short01-04, bob01, bob02, ponytail01, long01; eyebrows: eyebrow001, eyebrow007; eyelashes01
      skins: young_caucasian_male/female, middleage_caucasian_male, young_african_male, middleage_african_male,
             middleage_asian_male, young_asian_male/female
    
    MODELS (Poly Haven, CC0) https://polyhaven.com/a/<name>
    - vintage_pocket_watch (rewind, causeParadox, allParadox)
    - vintage_suitcase (trueSight)
    - hanging_industrial_lamp (soulSwap, absoluteZero), vintage_lighter, cigarette_pack (soulSwap)
    - round_spectacles (the scientist)
    - brass_candleholders (sacrifice)
    - chemistry_set, vintage_microscope (countParadox)
    - plastic_monobloc_chair_01 (stalker), dining_chair_02 (shadowShift)
    
    TEXTURES (Poly Haven, CC0) https://polyhaven.com/a/<name>
    - asphalt_02 (deathTrap), snow_02 (frostNova), slate_floor (sacrifice,
      causeParadox), concrete_floor_worn_001 (arcaneBlast, lawBreak, shadowShift, parityParadox), castle_brick_07 (sacrifice, deathTrap, arcaneBlast),
      large_sandstone_blocks (orderParadox, allParadox), marble_01 (causeParadox, allParadox), dark_wood (doomsday, soulSwap, parityParadox, allParadox, absoluteZero, royalCurse), granite_tile (trueSight)
    - already in the harness, also Poly Haven CC0: rock_boulder_cracked (sacrifice), rusty_metal_02 (sacrifice), rough_linen (robes, the bag of X光机), scuba_suede (the felt of soulSwap and absoluteZero)
    
    HDRIs (Poly Haven, CC0) https://polyhaven.com/a/<name>
    - snowy_field (frostNova), vintage_measuring_lab (parityParadox, countParadox)
    
    CARD FACES
    - assets/prints (playing-card faces), already in the harness.
    
    Fonts: see "Fonts" at the top (Liberation Serif, Caveat, DejaVu Sans), in place of the Windows fonts first used.
    
    Everything else (lightning, fire, ice, robes, the stone tablet, the trap, the Penrose stairs and triangle, clouds, haze)
    is modelled procedurally in the scene files.

