// Renders App Store marketing images with headless Chrome.
// usage: node build.mjs <screenshotsDir> <iconPath> <outDir>
import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { color } from "../../../packages/core/src/design/tokens.ts";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";

const [SHOTS, ICON, OUT] = process.argv.slice(2).map((p) => resolve(p));
const WORK = resolve(OUT, "..", "html");
mkdirSync(OUT, { recursive: true });
mkdirSync(WORK, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "store-render-"));
const CHROME = process.env.CHROME_PATH ?? (process.platform === "win32"
  ? join(process.env.ProgramFiles ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe")
  : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");


const base = `*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}
h1,p{text-wrap:balance}
body{font-family:-apple-system,"SF Pro Display",system-ui,sans-serif;-webkit-font-smoothing:antialiased;color:#fff;
background:radial-gradient(120% 70% at 50% 0%, ${color.primary[600]} 0%, ${color.primary[800]} 45%, ${color.primary[900]} 100%)}
.phone{position:relative;background:${color.neutral[900]};border-radius:150px;padding:26px;box-shadow:0 60px 120px rgba(0,0,0,.45),0 0 0 3px rgba(255,255,255,.08) inset}
.phone img{display:block;width:100%;border-radius:124px}
.phone::after{content:"";position:absolute;top:58px;left:50%;transform:translateX(-50%);width:250px;height:72px;background:#000;border-radius:40px}`;

// Display photos: headline + phone, 1206x2622
const slides = [
  { shot: "02-results.png", kicker: "ADULT HEIGHT PREDICTION", title: "How tall will<br>your child grow?", sub: "A machine-learning estimate with an 80% likely range." },
  { shot: "03-results-more.png", kicker: "GROWTH CURVE", title: "See the path<br>to adulthood", sub: "Follow the projected growth curve and likely range." },
  { shot: "04-baby.png", kicker: "BEFORE BIRTH", title: "Expecting?<br>Start early", sub: "An estimate from both parents' heights, compared with adults." },
  { shot: "01-form.png", kicker: "QUICK & SIMPLE", title: "Done in<br>under a minute", sub: "Age, height and weight. Parents' heights are optional." },
];

const screenshotWidth = 1206;
const screenshotHeight = 2622;
const designWidth = 1320;
const files = [];
slides.forEach((s, i) => {
  const name = `display-${i + 1}`;
  writeFileSync(join(WORK, name + ".html"), `<!doctype html><meta charset="utf-8"><style>${base}
  .wrap{width:${designWidth}px;height:2868px;zoom:${screenshotWidth / designWidth};display:flex;flex-direction:column;align-items:center;padding-top:190px}
  .kicker{font-size:40px;font-weight:700;letter-spacing:.16em;color:${color.highlight[300]}}
  h1{margin-top:34px;font-size:128px;line-height:1.04;font-weight:800;letter-spacing:-.025em;text-align:center}
  p{margin-top:44px;font-size:52px;line-height:1.3;color:rgba(255,255,255,.82);text-align:center;max-width:1060px}
  .phone{margin-top:120px;width:1080px}
  </style><div class="wrap"><div class="kicker">${s.kicker}</div><h1>${s.title}</h1><p>${s.sub}</p>
  <div class="phone"><img src="${pathToFileURL(join(SHOTS, s.shot)).href}"></div></div>`);
  files.push([name, screenshotWidth, screenshotHeight]);
});

// Cover photo: 1920x1080 banner
writeFileSync(join(WORK, "cover.html"), `<!doctype html><meta charset="utf-8"><style>${base}
.left{position:absolute;left:130px;top:0;bottom:0;width:820px;display:flex;flex-direction:column;justify-content:center}
.brand{display:flex;align-items:center;gap:34px}
.brand img{width:150px;height:150px;border-radius:34px;box-shadow:0 20px 50px rgba(0,0,0,.35)}
.brand span{font-size:54px;font-weight:700;letter-spacing:-.01em}
h1{margin-top:70px;font-size:104px;line-height:1.04;font-weight:800;letter-spacing:-.025em}
p{margin-top:40px;font-size:40px;line-height:1.35;color:rgba(255,255,255,.82)}
.phone{position:absolute;width:560px;border-radius:80px;padding:14px}
.phone img{border-radius:67px}.phone::after{top:30px;width:135px;height:38px;border-radius:22px}
.p1{left:960px;top:140px;transform:rotate(-6deg)}
.p2{left:1300px;top:290px;transform:rotate(5deg)}
</style>
<div class="left"><div class="brand"><img src="${pathToFileURL(ICON).href}"><span>Heightmaxxing AI</span></div>
<h1>Predict your child's adult height</h1>
<p>Machine learning, growth curves and percentiles, from a single measurement.</p></div>
<div class="phone p1"><img src="${pathToFileURL(join(SHOTS, "02-results.png")).href}"></div>
<div class="phone p2"><img src="${pathToFileURL(join(SHOTS, "03-results-more.png")).href}"></div>`);
files.push(["cover", 1920, 1080]);

for (const [name, w, h] of files) {
  const r = spawnSync(CHROME, ["--headless=new", "--user-data-dir=" + profile, ...(process.env.CHROME_NO_SANDBOX === "1" ? ["--no-sandbox"] : []), "--hide-scrollbars", "--allow-file-access-from-files",
    "--force-device-scale-factor=1", `--window-size=${w},${h}`, `--screenshot=${join(OUT, name + ".png")}`,
    `${pathToFileURL(join(WORK, name + ".html")).href}`], { encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(r.stderr);
  console.log("wrote", name + ".png");
}
