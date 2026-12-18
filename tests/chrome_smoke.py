"""Real-browser smoke across all three biome themes with reproducible screenshots.

This validates JS startup and nonempty PNG captures in Chromium, NOT a completed
playthrough or aesthetic QA. No Python packages or screenshots from a mock.
"""
from pathlib import Path
import json
import base64
import struct
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "browser-evidence"
OUT.mkdir(exist_ok=True)
URL = (ROOT / "index.html").as_uri()

browser = next((path for name in (
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
) if (path := shutil.which(name))), None)
if not browser:
    sys.exit("FAIL: no Google Chrome or Chromium available for actual-browser smoke")

COMMON = [
    browser, "--headless=new", "--disable-gpu", "--no-sandbox",
    "--hide-scrollbars", "--window-size=1280,720", "--virtual-time-budget=1500",
    "--disable-dev-shm-usage", "--no-first-run",
]

def run(args, url):
    result = subprocess.run(
        [*COMMON, *args, url], text=True, capture_output=True,
        encoding="utf-8", errors="replace", timeout=50, check=False,
    )
    if result.returncode:
        print(result.stderr[-2000:])
        sys.exit(f"FAIL: Chrome exited with {result.returncode}")
    return result

manifest = []
for theme, label, hero in [
    ("forest", "VERDANT RUINS", "strider"),
    ("ember", "EMBER CANYONS", "skybound"),
    ("twilight", "TWILIGHT PEAKS", "bulwark"),
]:
    url = f"{URL}?theme={theme}&seed=18484&hero={hero}"
    dom = run(["--dump-dom"], url).stdout
    if not re.search(r'<p id="status"[^>]*>WORLD 1/3[^<]*' + label + r'[^<]*' + hero.capitalize(), dom):
        (OUT / f"smoke-failure-{theme}.html").write_text(dom, encoding="utf-8")
        sys.exit(f"FAIL: {theme} browser gameplay did not initialize")
    if "<canvas" not in dom or "prototype 0.9" not in dom:
        sys.exit("FAIL: canvas or version header missing from browser DOM")
    screenshot = OUT / f"platform-v09-{theme}-{hero}.png"
    run([f"--screenshot={screenshot}"], url)
    if not screenshot.is_file() or screenshot.stat().st_size < 12000:
        sys.exit(f"FAIL: {theme} screenshot missing or unusually small")
    if screenshot.read_bytes()[:8] != b"\x89PNG\r\n\x1a\n":
        sys.exit("FAIL: screenshot is not a PNG image")
    manifest.append({
        "theme": theme, "hero": hero, "seed": 18484,
        "file": screenshot.name, "bytes": screenshot.stat().st_size,
        "browser_startup": "pass",
    })
(OUT / "browser-smoke.json").write_text(
    json.dumps({"version": "0.9", "browser": browser,
                "full_playthrough_verified": False, "screenshots": manifest}, indent=2),
    encoding="utf-8")
print("PASS: actual headless Chrome gameplay startup and 3 biome PNG screenshots")

# Run synchronously before the first animation callback. Only the starting
# position is staged. All subsequent motion uses real input handlers and update().
import tempfile

probe = r"""
<script>
(() => {
 const report = document.createElement('pre');
 report.id = 'transfer-result';
 document.body.append(report);
 const results = [];
 try {
  for (const profile of Object.keys(PlatformFactory.PROFILES)) {
   for (const theme of ['forest','ember','twilight']) {
    profileSelect.value = profile;
    themeSelect.value = theme;
    reset(18484);
    const mover = world.movingPlatforms[0];
    const start = world.platforms[mover.platformIndex];
    const goal = world.platforms[mover.platformIndex+1];
    const hp = hero.health;
    function check(ok, label) {
     if (!ok) throw Error([profile,theme,frame,label,hero.x,hero.y].join(' '));
    }
    function key(code, down) {
     window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
    }
    function step() {
     const before = frame;
     update();
     check(frame===before+1 && !deaths && hero.health===hp,'unsafe step');
    }
    hero.x = mover.x;
    hero.y = start.y-hero.h;
    step();
    check(hero.support===start,'start');
    function jumpTo(target, dash) {
     key('Space',true);
     if (dash) {key('ArrowRight',true); key('ShiftLeft',true);}
     step();
     key('Space',false);
     key('ShiftLeft',false);
     check(!hero.onGround && hero.vy<0,'takeoff');
     for(let i=0;i<100 && !hero.onGround;i++) {
      if(dash){
       const dx=target.x+target.w*0.4-hero.x;
       key("ArrowRight",dx>hero.vx*8);
       key("ArrowLeft",dx<hero.vx*8-5);
      }
      step();
     }
     key("ArrowLeft",false);
     key('ArrowRight',false);
     check(hero.onGround && hero.support===target && hero.y+hero.h===target.y,'landing');
    }
    jumpTo(mover,false);
    const board = frame, offset = hero.x-mover.x;
    let positive=0, negative=0;
    for(let i=0;i<400 && !(positive>5 && negative>5 && mover.x>mover.originX+30);i++) {
     const x = mover.x;
     step();
     check(hero.support===mover && hero.onGround &&
           Math.abs(hero.x-mover.x-offset)<1e-6,'carrier drift');
     if(mover.x>x) positive++;
     if(mover.x<x) negative++;
    }
    check(positive>5 && negative>5,'no reversal');
    const exit = frame;
    jumpTo(goal,true);
    for(let i=0;i<4;i++){step();check(hero.support===goal,'unstable exit');}
    results.push({profile,theme,board,positive,negative,exit,finish:frame});
   }
  }
  report.textContent=JSON.stringify(results);
 } catch(error) {report.textContent=String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'transfer.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    page.write_text(source.replace('</html>', probe + '</html>'), encoding='utf-8')
    dom = run(['--dump-dom'], page.as_uri()).stdout
    match = re.search(r'<pre id="transfer-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('['):
        sys.exit('FAIL: Chrome transfer: ' + (match[1] if match else 'missing result'))
    transfers = json.loads(match[1])
    if len({(t['profile'], t['theme']) for t in transfers}) != 9:
        sys.exit('FAIL: incomplete Chrome transfer matrix')
    (OUT / 'moving-transfers.json').write_text(json.dumps(transfers, indent=2))
    print('PASS: Chrome boarding, reversal and safe exit across 9 profile/biome pairs')

# Verify the exact standalone distribution in isolation, with no sibling generator.js.
subprocess.run(["node", str(ROOT / "tools/build_offline.cjs")], cwd=ROOT, check=True, timeout=30)
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / "PLAY_GAME.html"
    shutil.copyfile(ROOT / "dist/retro-platform-factory-offline.html", page)
    for theme, label, hero in [("forest", "VERDANT RUINS", "strider"),
                               ("ember", "EMBER CANYONS", "skybound"),
                               ("twilight", "TWILIGHT PEAKS", "bulwark")]:
        url = f"{page.as_uri()}?theme={theme}&seed=18484&hero={hero}"
        dom = run(["--dump-dom"], url).stdout
        if not re.search(r'<p id="status"[^>]*>WORLD 1/3[^<]*' + label + r'[^<]*' + hero.capitalize(), dom):
            sys.exit(f"FAIL: standalone file startup: {theme}")
    (OUT / "standalone-startup.json").write_text(json.dumps({"file_url": True, "external_generator": False, "themes_passed": 3}), encoding="utf-8")
    print("PASS: isolated standalone HTML startup across all three biomes")

# Actual Canvas rendering of all generated sprite poses; this gallery is
# explicitly a QA contact sheet, not a gameplay screenshot or playthrough.
animation_probe = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='animation-result';document.body.append(report);
 try {
  paused=true;camera=0;
  const classes=['strider','skybound','bulwark'];
  const variants=[['idle',{vx:0}],['run',{vx:3}],['rise',{onGround:false,vy:-6}],
   ['fall',{onGround:false,vy:6}],['land',{landTicks:5}],['dash',{dashFrames:4,dashDir:1}],['hurt',{invuln:85}]];
  const rows=[];
  draw=()=>{
   ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#191932';ctx.fillRect(0,0,W,H);
   ctx.font='bold 18px monospace';ctx.fillStyle='#e2def3';ctx.fillText('SEEDED HERO ANIMATION | QA POSE CONTACT SHEET',20,30);
   for(let r=0;r<classes.length;r++){
    const id=classes[r],style=PlatformFactory.generateHeroAnimation(18484,id);
    ctx.font='13px monospace';ctx.fillStyle='#d5cfed';ctx.fillText(id.toUpperCase(),18,82+r*145);
    for(let c=0;c<variants.length;c++){
     const [label,data]=variants[c];
     const sample={x:0,y:0,w:28,h:42,heroClass:id,maxAirJumps:PlatformFactory.HEROES[id].airJumps,
      airJumps:0,vx:0,vy:0,onGround:true,dashFrames:0,dashDir:1,invuln:0,landTicks:0,
      facing:1,gait:style.stepPixels*2,...data};
     const pose=PlatformFactory.sampleHeroPose(style,sample,20);
     if(pose.state!==label)throw Error(id+' '+label+' returned '+pose.state);
     const x=140+c*115,y=85+r*145;
     ctx.fillStyle='#292949';ctx.fillRect(x-30,y-15,103,112);
     ctx.save();ctx.translate(x,y);ctx.scale(2,2);drawHeroSprite(sample,style,20);ctx.restore();
     ctx.fillStyle='#d5cfed';ctx.font='12px monospace';ctx.fillText(label,x-8,y+96);
    }
   }
  };
  draw();
  for(let r=0;r<classes.length;r++){
   const distinct=new Set();
   for(let c=0;c<variants.length;c++){
    const x=140+c*115,y=85+r*145;
    // Analyze the actual pixels in the sprite region (not the label).
    const rgba=ctx.getImageData(x-25,y-10,94,94).data;
    let colored=0,hash=2166136261;const colors=new Set();
    for(let i=0;i<rgba.length;i+=4){
     const red=rgba[i],green=rgba[i+1],blue=rgba[i+2];
     if(red!==41||green!==41||blue!==73){colored++;colors.add((red<<16)|(green<<8)|blue);}
     hash=Math.imul(hash^red,16777619);hash=Math.imul(hash^green,16777619);hash=Math.imul(hash^blue,16777619);
    }
    if(colored<350||colors.size<4)throw Error(classes[r]+' '+variants[c][0]+' blank or incomplete sprite');
    distinct.add(hash>>>0);rows.push({hero:classes[r],state:variants[c][0],coloredPixels:colored,colors:colors.size,signature:hash>>>0});
   }
   if(distinct.size!==variants.length)throw Error(classes[r]+' repeated visual poses');
  }
  report.textContent=JSON.stringify({poses:rows,png:canvas.toDataURL('image/png').split(',')[1]});
 }catch(error){report.textContent=String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / "animation-gallery.html"
    shutil.copyfile(ROOT / "generator.js", page.parent / "generator.js")
    page.write_text((ROOT / "index.html").read_text(encoding="utf-8").replace("</html>", animation_probe+"</html>"), encoding="utf-8")
    dom = run(["--dump-dom"], page.as_uri()).stdout
    match = re.search(r'<pre id="animation-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith("{"):
        sys.exit("FAIL: animation matrix: "+(match[1] if match else "missing result"))
    result = json.loads(match[1])
    poses = result["poses"]
    if len({(p["hero"],p["state"]) for p in poses}) != 21 or any(p["coloredPixels"]<350 or p["colors"]<4 for p in poses):
        sys.exit("FAIL: incomplete character animation pixel matrix")
    for hero in ("strider","skybound","bulwark"):
        if len({p["signature"] for p in poses if p["hero"]==hero})!=7:
            sys.exit("FAIL: duplicate rendered character poses")
    # Export the exact Canvas pixels verified in this browser process. A
    # compact pixel-art PNG can be smaller than a normal gameplay screenshot.
    png=base64.b64decode(result["png"],validate=True)
    if len(png)<33 or png[:8]!=b"\x89PNG\r\n\x1a\n" or png[12:16]!=b"IHDR" or struct.unpack(">II",png[16:24])!=(960,540):
        sys.exit("FAIL: verified Canvas gallery PNG encoding/dimensions")
    (OUT / "hero-animation-gallery.png").write_bytes(png)
    (OUT / "hero-animation-matrix.json").write_text(json.dumps(poses,indent=2),encoding="utf-8")
    print(f"PASS: real Chrome Canvas pixel gallery of 21 distinct hero poses ({len(png)} bytes)")
