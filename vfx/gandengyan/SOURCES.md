# The baked effects of 干瞪眼

Every sheet in `src/cards/gandengyan/flipbooks` is made here, from nothing: no bought, downloaded or generated picture is in it.

| Effect | Scene | Opened in Blender | Baked again with |
| --- | --- | --- | --- |
| 龙卷风 (混沌漩涡) | `tornado.py` | `tornado.blend` | `python3 vfx/gandengyan/bake.py tornado` |
| 陷阱！ (`src/cards/gandengyan/trap.webp`) | `trap.py` | `trap.blend` | the command at the top of `trap.py`, then `ffmpeg … -quality 90` to webp |

- Made with Blender 5.3 on Windows, started from WSL: Mantaflow simulates the air, Cycles renders it.
- The simulation's cache and the rendered pictures are not in the repository. They go to `wintery-vfx-bake\<effect>` in the Windows user's folder.
- A `.blend` opened without its cache shows the scene and no fluid: run `bake.py`, or bake the domain in Blender.
- `<effect>.py` is the source. `bake.py` writes the `.blend` again from it, over anything changed in Blender.
- How the dust looks and is lit (`look()`) can be changed without simulating again: `--only render,speed,pack`.
- The letters of 陷阱！ are Reggae One by the Reggae Project Authors, SIL Open Font License 1.1: `fonts/`. Every other shape is made by the scripts.
