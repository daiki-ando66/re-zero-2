# cut_*.webp の作り直し方

`cut_*.webp` は、元の絵から白い背景を消したり、色を変えたり、切り分けたりした「作り済みの絵」です（v18.00〜）。
ゲームは `cut_*.webp` だけを読みます。元の絵を差し替えただけでは変わらないので、次のように作り直します。

1. `cutout-original.js` の処理（v17.11 までの `effects.js` の `Assets` の中身）をブラウザで動かし、できた絵（PNG）を取り出す
2. webp（画質90・透明度100）で、下の名前で保存する

| 作り済みの絵 | 元の絵 | 処理 |
|---|---|---|
| `cut_logo_white/red/gold/rainbow` | `rezero_logo.jpg` | `processYakumonoLogo`（横800に縮小） |
| `cut_d1`〜`cut_d8` | `zugara.jpg` | `processDigitsGrid` |
| `cut_d0` | `0.jpg` | `processSingleImage` 540・softFlame・trim |
| `cut_gold6` | `cut_d6` | 明るさをもとに金色へ置きかえ（v17.11 の `Gold6`） |
| `cut_pete0`〜`5` | `pete.jpg` | `processPeteGrid` |
| `cut_pete_idle` | `cut_pete0` | まわりに98pxの余白を足し、`contrast(1.08) saturate(1.16) drop-shadow(0 0 32.7px rgba(168,85,247,.72))` を描き込む |
| `cut_rem` / `cut_botan` / `cut_premia` | `rem_lamp.jpg` / `botan.jpg` / `premia.jpg` | `processSingleImage` 920／680、`processPremiaFrame` |
| `cut_oniRush` / `cut_oni6000` / `cut_brainRush` / `cut_brain6000` | `oni_rush.jpg` / `oni_6000.jpg` / `nougahurueru.jpg` / `hurueru6000.jpg` | `processSingleImage`（値は控えのとおり） |
| `cut_rezeroChain` / `cut_rezeroPurple` / `cut_furueru` / `cut_wedding` | `rezero bonus.jpg` / `pete rezero bonus.jpg` / `hurueru.jpg` / `wd_logo.webp` | 同上 |
| `cut_v1500` / `cut_v300` | `v1500.jpg` / `v300.jpg` | 同上 |
| `cut_niziiro` | `niziiro.jpg` | `brightness(1.14) saturate(1.185)` を描き込む |
| `cut_rim` | `cut_niziiro` | 600×672 に切り抜き、真ん中を楕円で透明にする（v18.04 画面のふちの虹） |

v18.04：`cut_v1500` / `cut_v300` は、上の処理のあとに、鎖やリボンのすき間に残った白と、まわりの青白い粒も透明にした絵です。
