# The baked effects of 干瞪眼

Every film in `src/cards/gandengyan/films` is made here, from nothing: no bought, downloaded or generated picture is in it.

| Effect | Scene | Opened in Blender | Baked again with |
| --- | --- | --- | --- |
| 龙卷风 (混沌漩涡) | `tornado.py` | `tornado.blend` | `python3 vfx/gandengyan/film.py tornado --res 128 --samples 20 --crf 28` |
| 陷阱！ (`src/cards/gandengyan/trap.webp`) | `trap.py` | `trap.blend` | the command at the top of `trap.py`, then `ffmpeg … -quality 90` to webp |
| 召唤物落地的沙尘 | `dust.py` | `dust.blend` | `python3 vfx/gandengyan/film.py dust --crf 21` |
| 冰冻的手牌 (急速冷冻: 结冰、碎裂) | `ice.py` | `ice.blend` | `python3 vfx/gandengyan/film.py ice --crf 26` |
| 沿桌面窜过去的霜 (急速冷冻) | `rime.py` | `rime.blend` | `python3 vfx/gandengyan/film.py rime --crf 23` |
| 冻住时的冷雾 (急速冷冻, 循环) | `chill.py` | `chill.blend` | `python3 vfx/gandengyan/film.py chill --crf 20` |
| 全桌冰爆 (绝对零度) | `zero.py` | `zero.blend` | `python3 vfx/gandengyan/film.py zero --samples 32 --crf 28` |
| 烧掉的牌 (献祭, 清道夫, 凡是弃置的手牌: 手里的、平放的各一段) | `burn.py` | `burn.blend` | `python3 vfx/gandengyan/film.py burn --crf 22` |
| 电弧 (过载, 电磁脉冲: 桌面上的) | `arc.py` | `arc.blend` | `python3 vfx/gandengyan/film.py arc` |
| 闪电 (两点之间) | `bolt.py` | `bolt.blend` | `python3 vfx/gandengyan/film.py bolt` |
| 爆炸 (炸弹, 自爆卡车, 死刑宣告的陨石砸落) | `blast.py` | `blast.blend` | `python3 vfx/gandengyan/film.py blast --only build,dress,render,pack --samples 32 --crf 20` |
| 诅咒 (各诅咒: 烧进桌布的符印) | `curse.py` | `curse.blend` | `python3 vfx/gandengyan/film.py curse --only build,dress,render,pack --samples 32 --crf 25` |
| 钟表机芯 (时光倒流) | `clock.py` | `clock.blend` | `python3 vfx/gandengyan/film.py clock --only build,dress,render,pack --samples 32 --crf 25` |
| 护盾 (铁壁守卫, 防爆装甲, 镜像反射) | `ward.py` | `ward.blend` | `python3 vfx/gandengyan/film.py ward --only build,dress,render,pack --samples 32 --crf 20` |
| 暗影 (暗影转嫁, 传销组织, 幽影行者) | `murk.py` | `murk.blend` | `python3 vfx/gandengyan/film.py murk --only build,dress,render,pack --samples 32 --crf 26` |
| 光柱 (移形换位, 回声魔像, 致命狙击) | `shaft.py` | `shaft.blend` | `python3 vfx/gandengyan/film.py shaft --only build,dress,render,pack --samples 32 --crf 20` |
| 核磁共振 | `scan.py` | `scan.blend` | `python3 vfx/gandengyan/film.py scan --only build,dress,render,pack --samples 32 --crf 20` |
| 碎裂的规则 (零日漏洞) | `rift.py` | `rift.blend` | `python3 vfx/gandengyan/film.py rift --only build,dress,render,pack --samples 32 --crf 20` |
| 火环 (深渊领主, 死刑宣告) | `pyre.py` | `pyre.blend` | `python3 vfx/gandengyan/film.py pyre --only build,dress,render,pack --samples 32 --crf 20` |
| 飞行中的火与烟 (循环) | `trail.py` | `trail.blend` | `python3 vfx/gandengyan/film.py trail --only build,dress,render,pack --samples 32 --crf 20` |
| 陨石 (死刑宣告, 循环) | `meteor.py` | `meteor.blend` | `python3 vfx/gandengyan/film.py meteor --only build,dress,render,pack --samples 40 --crf 22` |
| 悖论之书 (各悖论, 万象悖论) | `paradox.py` | `paradox.blend` | `python3 vfx/gandengyan/film.py paradox` |
| 深渊领主现身 (召唤物出场: 从六边形里升起、挥火把、沉回) | `summon-abyssLord.py`, `summon.py` | `summon-abyssLord.blend` | `python3 vfx/gandengyan/film.py summon-abyssLord --samples 40 --crf 20` |

- Made with Blender 5.3 on Windows, started from WSL: Mantaflow simulates the air of the tornado, the dust, the burning cards and the cold fog; the fire and smoke of the rest are worked out
  by the scenes themselves, as noise carried along. Cycles renders it all. What the scenes of the casts share is in `scene.py`.
- The simulation's cache and the rendered pictures are not in the repository. They go to `wintery-vfx-bake\<effect>` in the Windows user's folder.
- A `.blend` opened without its cache shows the scene at rest, or no fluid: run `film.py`.
- The ice's frost and cracks are pictures the script draws, kept in that folder too: run `film.py <effect> --only build,dress` to have them on another computer.
- `<effect>.py` is the source. `film.py` writes the `.blend` again from it, over anything changed in Blender.
- How a thing looks and is lit (`dress()`) can be changed without simulating again: `--only render,pack`.
- A film is H.264 at 60 pictures a second, played by the game through WebCodecs (`src/cards/gandengyan/film.ts`).
- The pages of the book, how they bend, fall and lie on one another, and each grain of sand, the ice's growth, its ferns of frost and its pieces are worked out by the scripts themselves.
  The writing on the pages and the four marks were set with `paradox-pages.mjs`.
- A summon's minion is the one on its card: MakeHuman's body (CC0), shaped by its targets and moved by its own bones (`summon.py`), and
  Poly Haven's scans (CC0), both read from `wintery-vfx-bake\art\assets` in the Windows user's folder. Its torch's fire is Mantaflow's.
- The letters of 陷阱！ are Reggae One by the Reggae Project Authors, SIL Open Font License 1.1: `fonts/`. Every other shape is made by the scripts.
