[![Fabric Simulator · 紐と布の試着室](docs/fitting.svg)](https://gmmsys.github.io/Fabric-Simulator/)

# 紐と布の試着室

**[ブラウザで遊ぶ](https://gmmsys.github.io/Fabric-Simulator/)**　·　[ZIP をダウンロード](https://github.com/gmmsys/Fabric-Simulator/archive/refs/heads/main.zip)　·　[English](#english)

ピンクの丸を引くと、結び目がほどけます。片方をほどいたときの布の傾きや、最後の紐を外したときの落ち方を、好きな角度から確かめられる 3D シミュレーターです。PC・スマートフォンどちらでも、ログイン不要・無料で遊べます。

![結び目を選び、丸を引いて、元に戻すまでの操作図](docs/gestures.svg)

## はじめて遊ぶとき

1. 「チュートリアル」を押すと、すべての紐が元に戻り、首の後ろから案内が始まります。
2. 光っている丸を矢印の方向に引きます。100%まで引いて紐がほどけると、次の結び目に自動で移ります（首の後ろ、背中、右腰、左腰の順です）。落ちた布に光が当たったら、矢印の先にある「元に戻す」を押すと正面の全身表示に戻ります。落ちた布を近くで見たいときは「足元」を押してください。
3. 途中で離してしまったら、同じ紐をもう一度引いてください。「お手本を見る」で動きを確認でき、お手本の途中でそのまま紐先をつかむこともできます。自由に遊びたいときは「案内を終了」を押します。
4. パネルの境目にある矢印を押すと、パネルを閉じて画面を広げられます。詳しい操作は「操作説明」で確認できます。
5. パネルの上部か「操作説明」で、表示言語を「日本語」「English」「한국어」から選べます。
6. 「スキントーン」では、薄い色から濃い色まで5段階の色見本を選べます。右端の青灰色は従来の素体の色です。「元に戻す」を押しても色は変わりません。ページを開き直すと左端の色に戻ります。

5段階の呼び方は[Unicodeの絵文字のスキントーン](https://www.unicode.org/reports/tr51/#Emoji_Modifiers)に合わせています。実際の色は試着室の照明に合わせて調整しました。

| 操作 | スマートフォン | PC |
| --- | --- | --- |
| 紐を引く | 丸に指を置いて引く | 丸を左ドラッグ |
| 回転 | 丸以外の場所を1本指でなぞる | 左ドラッグ |
| 拡大・縮小 | 2本指で広げる・閉じる | ホイール |
| 移動 | 2本指をそろえて動かす | 右ドラッグ |
| 視点を戻す | 画面下の戻る矢印 | 戻る矢印、または 0 キー |

## Web版とソース版の違い

[Web版](https://gmmsys.github.io/Fabric-Simulator/)では、最後の結び目がほどけてから布が床で止まるまでの動きを事前に計算し、記録しています（ベイク）。落下をベイクしておくと、再生時に布や紐の衝突を繰り返し計算する負荷が減るため、スマートフォンでも滑らかに動きやすくなります。

紐を引く操作や、片方だけほどいた状態の布の動きはリアルタイムです。落下時は、ほどく順番と最後につまんだ紐先に合わせた記録を再生します。記録の読み込みがまだ終わっていないときは、そのままリアルタイムで計算します。

**このリポジトリの `main` ブランチと ZIP 版では、落下もリアルタイムで計算します。** モデルや衣装、重力などを調整しても、ベイクし直す必要はありません。配信用の記録は `gh-pages` ブランチにだけ入っています。

## 手元で動かす

ZIP を展開し、中にある `index.html` をブラウザで開きます。Git でクローンした場合も同じです。

```sh
git clone https://github.com/gmmsys/Fabric-Simulator.git
cd Fabric-Simulator
```

`index.html` と同じ階層にあるフォルダも、そのまま一緒に置いてください。ビルドやパッケージのインストール、外部 API キーは不要で、静的サイトとしてそのまま公開することもできます。

WebGL 2 と `DecompressionStream` に対応した最近のブラウザで開いてください。スマートフォンでローカルのファイルを開けない場合は、[Web版](https://gmmsys.github.io/Fabric-Simulator/)から遊べます。

## English

**[Play in your browser](https://gmmsys.github.io/Fabric-Simulator/)** · [Download ZIP](https://github.com/gmmsys/Fabric-Simulator/archive/refs/heads/main.zip)

Pull a ribbon and watch how the fabric shifts while one end is still tied. Release both ties to see the cloth fall. The simulator is free to play on desktop and mobile. No sign-in is required.

- Start **Tutorial** to retie all four knots. Drag a lit dot along the arrow until the knot comes undone at 100%. The spotlight moves from the neck to the back and then to the right and left hips. When the light falls on the fabric, follow the arrow to **Reset outfit** to return to the full front view. **Feet** gives you an optional close-up.
- Let go early to retry the same knot. Choose **Watch the pull** for an example, or grab the moving tip at any time. Select **End tutorial** to leave the guide.
- On a phone, use one finger to rotate, pinch to zoom and move two fingers together to pan. With a mouse, left-drag to rotate, scroll to zoom and right-drag to pan.
- Choose Japanese (日本語), English or Korean (한국어) at the top of the panel or in **Controls**.
- Under **Skin tone**, choose **Light**, **Medium-light**, **Medium**, **Medium-dark** or **Dark**. The separate **Blue-gray** swatch on the right restores the original mannequin color. **Reset outfit** keeps your choice. Reloading the page restores **Light**.
- To run offline, extract the ZIP or clone this repository, keep the folders together and open **`index.html`** in a current browser with WebGL 2 and `DecompressionStream`. No build step or server is required.

The five tone names follow [Unicode’s emoji modifiers](https://www.unicode.org/reports/tr51/#Emoji_Modifiers). The colors are tuned for the lighting in this fitting room.

## Web demo and source version

The [web demo](https://gmmsys.github.io/Fabric-Simulator/) uses **baked drops**. Precomputing the fall from the last knot opening to the fabric coming to rest reduces collision work during playback, which can help on phones. Pulling a ribbon and releasing one fastening still run live. Release order and the last tip you pull select the recording. If it is unavailable, the live solver handles that drop.

The `main` branch and its ZIP simulate the entire fall in real time. You can change the body, garment or physics without regenerating recordings. Only the deployment branch (`gh-pages`) includes them.

## Source layout

| Path | Purpose |
| --- | --- |
| [index.html](index.html) | Browser entry point and license notices |
| [src/viewer.js](src/viewer.js) · [src/start.js](src/start.js) | Camera controls, local loading and render loop |
| [src/model.js](src/model.js) · [src/motion.js](src/motion.js) | Contact, breathing, idle pose and secondary motion |
| [src/knots.js](src/knots.js) · [src/cloth.js](src/cloth.js) | Anchor points, grip, release, collisions and settling |
| [src/tutorial.js](src/tutorial.js) · [src/locale.js](src/locale.js) | Guided steps, touch and mouse controls, Japanese, English and Korean text |
| [assets](assets) | Fitted mannequin, garment, physics and motion data. Each script contains gzip-compressed JSON in Base64. |
| [vendor](vendor) | Three.js r188 and OrbitControls, bundled locally |

The live solver advances the fabric and cords in 1/120 s steps. The vertex shader poses the swimsuit and mannequin. Read `mesh.geometry.attributes.fitMotion` for a CPU snapshot of the current offsets or `body.geometry.attributes.fitNormal` for normal corrections. Read each once per mesh when exporting a frame.

The optional WebAssembly SIMD routine in `src/cloth.js` applies the current cloth transforms. The Rust source and rebuild command are next to the embedded bytes. Browsers that cannot run the module use the JavaScript implementation. No compiler is required to play. The cloth solver releases its mapping buffers once the fabric settles.

## Optional WebGPU experiments / WebGPU の試験機能

通常の起動では WebGL と CPU を使用します。対応ブラウザで次の URL を開くと、既存の素体と水着のまま各機能を試せます。設定は保存されません。

The default page keeps WebGL and CPU physics. Append a query to the local page to try a feature for that session.

| URL | Rendering / 描画 | Self-contact and floor friction / 自己衝突と床摩擦 |
| --- | --- | --- |
| `index.html?webgpu` | WebGPU | CPU |
| `index.html?studio` | WebGPU, HDR lighting → SDR | CPU |
| `index.html?gpuContacts` | WebGL | WebGPU |
| `index.html?studio&gpuContacts` | WebGPU, HDR lighting → SDR | WebGPU |

GPU の結果を読み戻すため、画面更新が滑らかでも着地に時間がかかる場合があります。非対応の場合は従来の処理に戻ります。

GPU readback can increase time to rest even at high display frame rates. The parallel solver can produce different folds. Body contacts, tension and cords remain on the CPU. Unsupported devices use the original paths. To test with Chrome, Python Playwright and a hardware WebGPU adapter, run `python tests/optional.py`.

## Privacy and license

ブラウザには表示言語の設定だけを保存します。シミュレーションはすべて端末内で計算しており、アクセス解析やアップロード機能はありません。なお、Web版ではセキュリティのため、GitHub Pages 側でアクセス元の IP アドレスが記録されます（[GitHub Pages の説明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)）。

The app stores your language preference in your browser. Simulation runs locally. The app includes no analytics or upload feature. [GitHub Pages logs IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) for security when you visit the hosted version.

© 2027 **AiDeNier** · [MIT License](LICENSE). The original mannequin is available under CC0 1.0. See [credits and third-party licenses](THIRD_PARTY_NOTICES.md) for the model source and the software used.
