# The baked effects of 干瞪眼

Every sheet in `src/cards/gandengyan/flipbooks` and every film in `src/cards/gandengyan/films` is made here, from nothing: no bought, downloaded or generated picture is in it.

| Effect | Scene | Opened in Blender | Baked again with |
| --- | --- | --- | --- |
| 龙卷风 (混沌漩涡) | `tornado.py` | `tornado.blend` | `python3 vfx/gandengyan/bake.py tornado` |
| 陷阱！ (`src/cards/gandengyan/trap.webp`) | `trap.py` | `trap.blend` | the command at the top of `trap.py`, then `ffmpeg … -quality 90` to webp |
| 召唤物落地的沙尘 | `dust.py` | `dust.blend` | `python3 vfx/gandengyan/film.py dust` |
| 冰冻的手牌 (冰霜新星: 结冰、碎裂) | `ice.py` | `ice.blend` | `python3 vfx/gandengyan/film.py ice --crf 26` |
| 沿桌面窜过去的霜 (冰霜新星) | `rime.py` | `rime.blend` | `python3 vfx/gandengyan/film.py rime --crf 23` |
| 冻住时的冷雾 (冰霜新星, 循环) | `chill.py` | `chill.blend` | `python3 vfx/gandengyan/film.py chill --crf 20` |
| 烧掉的牌 (献祭, 清道夫, 凡是弃置的手牌: 手里的、平放的各一段) | `burn.py` | `burn.blend` | `python3 vfx/gandengyan/film.py burn --crf 22` |
| 悖论之书 (各悖论, 万象悖论) | `paradox.py` | `paradox.blend` | `python3 vfx/gandengyan/film.py paradox` |

- Made with Blender 5.3 on Windows, started from WSL: Mantaflow simulates the air, Cycles renders it.
- The simulation's cache and the rendered pictures are not in the repository. They go to `wintery-vfx-bake\<effect>` in the Windows user's folder.
- A `.blend` opened without its cache shows the scene at rest, or no fluid: run `bake.py` or `film.py`.
- The ice's frost and cracks are pictures the script draws, kept in that folder too: run `film.py <effect> --only build,dress` to have them on another computer.
- `<effect>.py` is the source. `bake.py` writes the `.blend` again from it, over anything changed in Blender.
- How the dust looks and is lit (`look()`) can be changed without simulating again: `--only render,speed,pack`.
- A film is H.264 at 60 pictures a second, played by the game through WebCodecs (`src/cards/gandengyan/film.ts`).
- The pages of the book, how they bend, fall and lie on one another, and each grain of sand, the ice's growth, its ferns of frost and its pieces are worked out by the scripts themselves.
  The writing on the pages and the four marks were set with `paradox-pages.mjs`.
- The letters of 陷阱！ are Reggae One by the Reggae Project Authors, SIL Open Font License 1.1: `fonts/`. Every other shape is made by the scripts.
