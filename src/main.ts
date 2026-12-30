import { initLocale } from "./i18n";
import { IS_DEMO } from "./config/edition";
import "./styles/game.css";
import "./styles/codex.css";
import "./styles/touch.css";
import Phaser from "phaser";
import { GameScene } from "./game/scenes/GameScene";
import { W, H } from "./game/data/constants";
import {
  getDisplayPreferences,
  subscribeDisplayPreferences,
} from "./services/DisplaySettings";

initLocale();
if (IS_DEMO) document.getElementById("stage")?.classList.add("demo-edition");

function fit() {
  const { scaleMode } = getDisplayPreferences();
  const available = Math.min(innerWidth / W, innerHeight / H);
  const scale = scaleMode === "integer" && available >= 1 ? Math.floor(available) : available;
  const stage = document.getElementById("stage");
  if (stage) {
    stage.style.width = `${W * scale}px`;
    stage.style.height = `${H * scale}px`;
    stage.dataset.scaleMode = scaleMode;
  }
}
fit();
const unsubscribeDisplay = subscribeDisplayPreferences(() => fit());
window.addEventListener("resize", fit);
await document.fonts
  .load('12px "Fusion Pixel 12px"')
  .then((loaded) => {
    if (loaded.length === 0) {
      console.warn('像素字体 "Fusion Pixel 12px" 未匹配到 @font-face，使用系统后备字体');
    }
  })
  .catch((error) => console.warn("像素字体未加载，使用系统后备字体", error));
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: W,
  height: H,
  backgroundColor: "#1a1c2c",
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  banner: false,
  scale: { mode: Phaser.Scale.NONE },
  scene: [GameScene],
  audio: { noAudio: true },
});
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    unsubscribeDisplay();
    window.removeEventListener("resize", fit);
    game.destroy(true);
  });
