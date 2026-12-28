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

# Simulate a browser's SecurityError on storage access before any game script
# runs, in the standalone file with no sibling generator. The injected getter
# is a controlled fault, not a claim about Chrome's default file URL policy.
storage_denial = r"""
<script>
window.deniedStorageAccesses=0;
Object.defineProperty(window,'localStorage',{configurable:true,get(){
 window.deniedStorageAccesses++;
 throw new DOMException('Storage denied for regression','SecurityError');
}});
</script>
"""
storage_probe = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='offline-storage-result';document.body.append(report);
 try {
  const startupAccesses=window.deniedStorageAccesses;
  if(startupAccesses<1||bestTime!==null||campaignLevel!==0||campaignCount!==3)
   throw Error('Fresh startup did not handle storage denial');
  if(resumeCampaign()!==false)throw Error('Unexpected successful resume');
  const before=elapsedFrames;
  for(let i=0;i<4;i++)update();
  if(elapsedFrames!==before+4)throw Error('Gameplay stopped without storage');
  const beforeSave=window.deniedStorageAccesses;
  saveCampaignCheckpoint();
  if(window.deniedStorageAccesses<=beforeSave)throw Error('Checkpoint fault not exercised');
  draw();
  report.textContent=JSON.stringify({startupAccesses,framesAdvanced:elapsedFrames-before,
    checkpointAccesses:window.deniedStorageAccesses-beforeSave,resume:false});
 }catch(error){report.textContent='FAIL: '+String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / "offline-storage-denied.html"
    offline = (ROOT / "dist/retro-platform-factory-offline.html").read_text(encoding="utf-8")
    page.write_text(offline.replace("<script>", storage_denial + "<script>", 1)
                    .replace("</html>", storage_probe + "</html>", 1), encoding="utf-8")
    dom = run(["--dump-dom"], page.as_uri() + "?seed=18484&theme=forest&hero=strider").stdout
    match = re.search(r'<pre id="offline-storage-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith("{"):
        (OUT / "offline-storage-failure.html").write_text(dom, encoding="utf-8")
        sys.exit("FAIL: standalone storage denied: " + (match[1][:500] if match else "missing result"))
    result = json.loads(match[1])
    if (result["startupAccesses"] < 1 or result["framesAdvanced"] != 4 or
            result["checkpointAccesses"] < 1 or result["resume"] is not False):
        sys.exit("FAIL: incomplete standalone storage fault evidence")
    (OUT / "offline-storage-denied.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print("PASS: actual Chrome standalone startup and simulation with injected storage denial")


# Verify checkpoint graphics identity using the existing standalone Chrome harness.
graphics_checkpoint_probe = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='graphics-checkpoint-result';document.body.append(report);
 try {
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  rootGraphicsSeed=987654321;
  saveCampaignCheckpoint();
  const raw=JSON.parse(localStorage.getItem(CAMPAIGN_SAVE));
  check(raw.rootGraphicsSeed===987654321,'graphics seed not persisted');
  rootGraphicsSeed=123;
  check(resumeCampaign(),'resume failed');
  check(rootGraphicsSeed===987654321,'graphics seed not restored');
  check(world.graphicsSeed===PlatformFactory.campaignStageSeed(987654321,campaignLevel),'world graphics mismatch');
  delete raw.rootGraphicsSeed;
  localStorage.setItem(CAMPAIGN_SAVE,JSON.stringify(raw));
  check(resumeCampaign(),'old checkpoint rejected');
  check(rootGraphicsSeed===((Math.imul((raw.rootSeed^0xa5a5a5a5)>>>0,1664525)+1013904223)>>>0),'legacy fallback mismatch');
  raw.rootGraphicsSeed=-1;
  localStorage.setItem(CAMPAIGN_SAVE,JSON.stringify(raw));
  check(readCampaignSave()===null,'invalid graphics seed accepted');
  report.textContent='PASS';
 }catch(error){report.textContent='FAIL: '+String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / "graphics-checkpoint.html"
    offline = (ROOT / "dist/retro-platform-factory-offline.html").read_text(encoding="utf-8")
    page.write_text(offline.replace("</html>", graphics_checkpoint_probe + "</html>", 1), encoding="utf-8")
    dom = run(["--dump-dom"], page.as_uri() + "?seed=18484&theme=forest&hero=strider").stdout
    if '<pre id="graphics-checkpoint-result">PASS</pre>' not in dom:
        (OUT / "graphics-checkpoint-failure.html").write_text(dom, encoding="utf-8")
        sys.exit("FAIL: graphics checkpoint regression")
    print("PASS: graphics checkpoint restoration, legacy fallback and invalid seed rejection")


# Check the actual standalone DOM and keyboard handlers. Programmatic focus and
# synthetic KeyboardEvent dispatch do NOT establish native Tab order, assistive
# technology compatibility, colour contrast or WCAG compliance.
keyboard_probe = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='offline-keyboard-result';document.body.append(report);
 try {
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const focusIds=['play-seed','pause','map-toggle','seed','profile'];
  const styles=[];
  for(const id of focusIds){
   const el=document.getElementById(id);el.focus();
   const style=getComputedStyle(el);
   check(document.activeElement===el,'focus failed: '+id);
   check(el.matches(':focus-visible')&&style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>=2,
     'missing visible focus outline: '+id);
   styles.push({id,outlineWidth:style.outlineWidth,outlineColor:style.outlineColor});
  }
  const key=(target,type,code)=>target.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
  const seedField=document.getElementById('seed');
  seedField.focus();
  key(seedField,'keydown','KeyP');key(seedField,'keyup','KeyP');
  key(seedField,'keydown','ArrowRight');
  check(!paused&&!keys.has('ArrowRight')&&document.activeElement===seedField,'seed input leaked gameplay keys');
  key(seedField,'keyup','ArrowRight');
  const profile=document.getElementById('profile');
  profile.focus();key(profile,'keydown','ArrowRight');
  check(!keys.has('ArrowRight')&&document.activeElement===profile,'select leaked gameplay keys');
  key(profile,'keyup','ArrowRight');
  const pauseControl=document.getElementById('pause');
  pauseControl.focus();
  check(pauseControl.matches('.toolbar button:focus-visible'),'pause button lacks keyboard focus');
  check(key(pauseControl,'keydown','Space'),'Space activation default was canceled');
  check(!keys.has('Space')&&!keyboardCodes.has('Space'),'toolbar Space leaked gameplay');
  key(pauseControl,'keyup','Space');
  key(pauseControl,'keydown','KeyP');key(pauseControl,'keyup','KeyP');
  check(paused&&pauseControl.textContent==='Resume','keyboard pause failed');
  key(pauseControl,'keydown','KeyP');key(pauseControl,'keyup','KeyP');
  check(!paused&&pauseControl.textContent==='Pause','keyboard resume failed');
  key(pauseControl,'keydown','ArrowRight');
  for(let i=0;i<4;i++)update();
  check(hero.vx>0&&keys.has('ArrowRight'),'keyboard movement failed');
  key(pauseControl,'keyup','ArrowRight');
  check(!keys.has('ArrowRight')&&!keyboardCodes.has('ArrowRight'),'keyboard release failed');
  check(document.activeElement===pauseControl,'gameplay moved DOM focus');
  const map=document.getElementById('map-toggle');
  const contrast=(a,b)=>{
   const luminance=color=>{
    const rgb=color.match(/\d+(?:\.\d+)?/g).slice(0,3).map(v=>Number(v)/255);
    const linear=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
   };
   const x=luminance(a),y=luminance(b);
   return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
  };
  const measure=()=>{const s=getComputedStyle(map);return {ratio:contrast(s.color,s.backgroundColor),shadow:s.boxShadow};};
  check(map.getAttribute('aria-pressed')==='false'&&map.textContent==='Map (M)','initial map state');
  const off=measure();
  map.focus();key(map,'keydown','KeyM');key(map,'keyup','KeyM');
  check(showMap&&map.getAttribute('aria-pressed')==='true'&&map.textContent==='Map (M)','keyboard map state');
  const on=measure();
  check(off.ratio>=4.5&&on.ratio>=4.5&&off.shadow!==on.shadow,'map state contrast or inset indicator');
  map.click();
  check(!showMap&&map.getAttribute('aria-pressed')==='false'&&map.textContent==='Map (M)','click map state');

  report.textContent=JSON.stringify({styles,seedInputIsolated:true,selectIsolated:true,
    pauseResume:true,movementRelease:true,focusRetained:true,toolbarSpaceDefault:true,mapState:true,mapContrast:{off:off.ratio,on:on.ratio},synthetic:true});
 }catch(error){report.textContent='FAIL: '+String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / "offline-keyboard.html"
    offline = (ROOT / "dist/retro-platform-factory-offline.html").read_text(encoding="utf-8")
    page.write_text(offline.replace("</html>", keyboard_probe + "</html>", 1), encoding="utf-8")
    dom = run(["--dump-dom"], page.as_uri() + "?seed=18484&theme=forest&hero=strider").stdout
    match = re.search(r'<pre id="offline-keyboard-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith("{"):
        (OUT / "offline-keyboard-failure.html").write_text(dom, encoding="utf-8")
        sys.exit("FAIL: standalone keyboard focus and operation: " + (match[1][:500] if match else "missing result"))
    result = json.loads(match[1])
    if (len(result["styles"]) != 5 or not all(result.get(field) is True for field in
            ("seedInputIsolated", "selectIsolated", "pauseResume", "movementRelease", "focusRetained", "toolbarSpaceDefault", "mapState", "synthetic"))):
        sys.exit("FAIL: incomplete keyboard focus evidence")
    (OUT / "offline-keyboard.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print("PASS: actual Chrome standalone programmatic focus and synthetic keyboard operation")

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

# Render the real enemy painter on the actual Chrome Canvas at three poses.
# Assert color-independent silhouettes, bounded sprite pixels and changing poses;
# export the exact tested canvas instead of relying on window-scroll screenshots.
enemy_gallery = r"""
<script>
(() => {
 const report = document.createElement('pre');
 report.id = 'enemy-gallery-result';
 document.body.append(report);
 try {
  camera=0;ctx.fillStyle='#192037';ctx.fillRect(0,0,W,H);
  const palette=PlatformFactory.THEMES.forest, results=[];
  for(const [row,kind] of ['runner','hopper','glider'].entries()){
   const signatures=[];
   for(let col=0;col<3;col++){
    const x=70+col*290,y=75+row*150;
    const e={kind,x,y,originY:y+(kind==='hopper'?col*17:0),phase:.35,dir:1};
    if(kind==='runner')e.x+=col*8;
    drawEnemySprite(e,palette,col*7);
    const pixels=ctx.getImageData(x-16,y-14,84,56).data;
    let painted=0,signature='';
    for(let i=0;i<pixels.length;i+=4){
     const visible=pixels[i]!==25||pixels[i+1]!==32||pixels[i+2]!==55;
     if(visible)painted++;
     signature+=visible?'1':'0';
    }
    if(painted<250||painted>2000)throw Error(kind+' invalid sprite pixels '+painted);
    signatures.push(signature);
    results.push({kind,pose:col,painted});
   }
   if(new Set(signatures).size<2)throw Error(kind+' animation did not change');
  }
  report.textContent=JSON.stringify({results,png:document.querySelector('#game').toDataURL('image/png').split(',')[1]});
 }catch(error){report.textContent=String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'enemy-gallery.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    page.write_text((ROOT / 'index.html').read_text(encoding='utf-8').replace('</html>', enemy_gallery + '</html>'), encoding='utf-8')
    dom = run(['--dump-dom'], page.as_uri()).stdout
    match = re.search(r'<pre id="enemy-gallery-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('{'):
        sys.exit('FAIL: Chrome enemy gallery: ' + (match[1][:500] if match else 'missing result'))
    gallery = json.loads(match[1])
    if len(gallery['results']) != 9:
        sys.exit('FAIL: incomplete enemy pose matrix')
    png = base64.b64decode(gallery.pop('png'), validate=True)
    if png[:8] != b'\x89PNG\r\n\x1a\n' or struct.unpack('>II', png[16:24]) != (960, 540):
        sys.exit('FAIL: enemy Canvas PNG format/dimensions')
    (OUT / 'enemy-poses.png').write_bytes(png)
    (OUT / 'enemy-poses.json').write_text(json.dumps(gallery, indent=2))
    print('PASS: Chrome Canvas enemy silhouette and motion, 9 pose samples')

# Real Chrome verifies the exact boss-art Canvas and exports its pixels.
boss_gallery = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='boss-gallery-result';document.body.append(report);
 try {
  paused=true;camera=0;ctx.globalAlpha=1;ctx.fillStyle='#192037';ctx.fillRect(0,0,W,H);
  const rows=[];
  for(const [row,variant] of ['forest','ember','twilight'].entries()){
   const signatures=new Set(), recipe=bossArtRecipe(18484,variant);
   for(const [col,state] of ['patrol','windup','release','hurt'].entries()){
    const x=85+col*225,y=65+row*155;
    const e={variant,x,y,w:56,h:58,health:3,maxHealth:3,hitCooldown:0,attackTimer:0,shots:[]};
    if(state==='windup')e.attackTimer=145;
    if(state==='release')e.shots=[{x:x-7}];
    if(state==='hurt'){e.health=2;e.hitCooldown=15;}
    if(bossVisualPose(e,20,recipe).state!==state)throw Error('wrong pose '+variant+' '+state);
    drawBossSprite(e,20,recipe);
    const rgba=ctx.getImageData(x-28,y-22,112,86).data;
    let painted=0,hash=2166136261;const colors=new Set();
    for(let i=0;i<rgba.length;i+=4){
     const red=rgba[i],green=rgba[i+1],blue=rgba[i+2];
     if(red!==25||green!==32||blue!==55){painted++;colors.add((red<<16)|(green<<8)|blue);}
     hash=Math.imul(hash^red,16777619);hash=Math.imul(hash^green,16777619);hash=Math.imul(hash^blue,16777619);
    }
    if(painted<1000||colors.size<4)throw Error('incomplete boss '+variant+' '+state);
    signatures.add(hash>>>0);rows.push({variant,state,painted,colors:colors.size,signature:hash>>>0});
   }
   if(signatures.size!==4)throw Error('boss pose repeats '+variant);
  }
  report.textContent=JSON.stringify({poses:rows,png:document.querySelector('#game').toDataURL('image/png').split(',')[1]});
 }catch(error){report.textContent=String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'boss-gallery.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    page.write_text((ROOT / 'index.html').read_text(encoding='utf-8').replace('</html>', boss_gallery + '</html>'), encoding='utf-8')
    dom = run(['--dump-dom'], page.as_uri()).stdout
    match = re.search(r'<pre id="boss-gallery-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('{'):
        sys.exit('FAIL: Chrome boss gallery: ' + (match[1][:500] if match else 'missing result'))
    gallery = json.loads(match[1])
    if len({(p['variant'],p['state']) for p in gallery['poses']}) != 12:
        sys.exit('FAIL: incomplete boss pose gallery')
    png = base64.b64decode(gallery.pop('png'), validate=True)
    if png[:8] != b'\x89PNG\r\n\x1a\n' or struct.unpack('>II', png[16:24]) != (960,540):
        sys.exit('FAIL: boss Canvas PNG format/dimensions')
    (OUT / 'boss-poses.png').write_bytes(png)
    (OUT / 'boss-poses.json').write_text(json.dumps(gallery, indent=2))
    print('PASS: Chrome Canvas gallery of 12 distinct boss poses')

# Exercise actual CSS layout in fixed-width same-origin frames rather than
# relying on headless Chrome's minimum outer-window width.
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / "narrow.html"
    offline = (ROOT / "dist/retro-platform-factory-offline.html").read_text(encoding="utf-8")
    source_js = json.dumps(offline).replace("<", "\\u003c")
    layout_probe = r"""
<!doctype html><meta charset="utf-8"><pre id="layout-result">pending</pre>
<iframe id="game-frame" style="border:0;width:320px;height:720px"></iframe>
<script>
const frame = document.querySelector('#game-frame');
frame.onload = () => {
 const result = document.querySelector('#layout-result');
 try {
  const d=frame.contentDocument, results=[];
  for(const width of [320,480]){
   frame.style.width=width+'px';
   const canvas=d.querySelector('#game'), main=d.querySelector('main');
   const bounds=()=>main.getBoundingClientRect();
   const inside=(el)=>{const a=el.getBoundingClientRect(),b=bounds();return a.width>0&&a.left>=b.left-.5&&a.right<=b.right+.5;};
   if(!inside(canvas)||d.documentElement.scrollWidth>width+1)throw Error('canvas or page overflows '+width);
   for(const selector of ['.touch-controls.legacy','.touch-controls.modern']){
    const group=d.querySelector(selector);
    // Reveal the chosen controls on a desktop headless browser, keeping all
    // responsive CSS sizing rules unchanged.
    group.style.display='flex';
    for(const child of group.children)if(!inside(child))throw Error(selector+' overflows '+width);
    group.style.display='none';
   }
   results.push(width);
  }
  result.textContent=JSON.stringify(results);
 }catch(e){result.textContent=String(e);}
};
frame.srcdoc=OFFLINE_SOURCE;
</script>
"""
    page.write_text(layout_probe.replace("OFFLINE_SOURCE", source_js), encoding="utf-8")
    dom = run(["--dump-dom"], page.as_uri()).stdout
    if '<pre id="layout-result">[320,480]</pre>' not in dom:
        (OUT / "narrow-layout-failure.html").write_text(dom, encoding="utf-8")
        sys.exit("FAIL: narrow game canvas or touch controls overflow")
    (OUT / "narrow-layout.json").write_text(json.dumps({"widths": [320,480], "layouts": ["classic","modern"]}), encoding="utf-8")
    print("PASS: actual Chrome narrow-screen canvas and touch controls at 320/480px")

# Real Chromium controlled input probe: records actual simulation jumps and
# landings on the spawn platform. These are deliberately stopped, incomplete
# stage attempts, NOT full campaign playthroughs or release-grade evidence.
attempt_probe = r"""
<script>
(() => {
 const result=document.createElement('pre');result.id='attempt-probe-result';document.body.append(result);
 try{
  const api=window.PlatformAttemptEvidence;
  if(!api)throw Error('Missing opt-in recorder');
  const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
  const step=()=>update();
  for(let attempt=0;attempt<10;attempt++){
   for(let i=0;i<8;i++)step();
   if(!hero.onGround)throw Error('Spawn did not settle');
   for(let j=0;j<3;j++){
    key('Space',true);step();key('Space',false);
    if(hero.onGround||hero.vy>=0)throw Error('No actual takeoff');
    for(let n=0;n<100&&!hero.onGround;n++)step();
    if(!hero.onGround)throw Error('No actual landing');
   }
   api.finishIncomplete();
   if(attempt<9){key('KeyT',true);key('KeyT',false);}
  }
  const snapshot=api.snapshot(),rows=snapshot.attempts;
  if(snapshot.overflow||snapshot.active||rows.length!==10||
     rows.some(row=>row.reason!=='stopped'||row.completed!==0||row.jumps!==3||row.landings!==3||
                   row.falls!==0||row.collisions!==0))throw Error('Unexpected raw attempt counters');
  draw();
  result.textContent=JSON.stringify({snapshot,csv:api.csv(rows[0].context),
                                    image:canvas.toDataURL('image/png').split(',')[1]});
 }catch(error){result.textContent=String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'attempts.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    page.write_text(source.replace('</html>', attempt_probe + '</html>'), encoding='utf-8')
    dom = run(['--dump-dom'], page.as_uri() + '?qa-evidence=1&seed=18484&theme=forest&hero=strider').stdout
    match = re.search(r'<pre id="attempt-probe-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('{'):
        (OUT / 'attempt-probe-failure.html').write_text(dom, encoding='utf-8')
        sys.exit('FAIL: real Chrome attempt recorder: ' + (match[1] if match else 'missing result'))
    evidence = json.loads(match[1])
    rows = evidence['snapshot']['attempts']
    if (len(rows) != 10 or len({row['attempt_id'] for row in rows}) != 10 or
            sum(row['jumps'] for row in rows) != 30 or sum(row['landings'] for row in rows) != 30 or
            any(row['completed'] for row in rows)):
        sys.exit('FAIL: real Chrome attempt telemetry counts')
    raw_png = base64.b64decode(evidence['image'], validate=True)
    if not raw_png.startswith(b'\x89PNG\r\n\x1a\n') or len(raw_png) < 12000:
        sys.exit('FAIL: attempt probe canvas capture')
    (OUT / 'platform-attempt-probe.png').write_bytes(raw_png)
    (OUT / 'platform-attempt-probe.csv').write_text(evidence['csv'], encoding='utf-8')
    (OUT / 'platform-attempt-probe.json').write_text(
        json.dumps({'kind': 'controlled-jump-probe', 'full_playthrough_verified': False,
                    'snapshot': evidence['snapshot']}, indent=2), encoding='utf-8')
    print('PASS: actual Chrome records ten bounded attempts, 30 jumps/landings and zero false completions')

# A separate bounded bot exercises the full stage from a fresh spawn, without
# any position, velocity, health, boss or world writes. Outcomes are retained,
# including hard seeds that the initial policy cannot yet solve.
from playtester_page import inject_before_animation

# Real DOM dispatch of synthetic PointerEvents. Because synthetic IDs do not
# represent active OS contacts, stub capture only on the tested elements.
# This exercises actual listeners/physics, not native Android capture behavior.
pointer_probe = r"""
(() => {
 const result=document.createElement('pre');result.id='pointer-cancel-result';document.body.append(result);
 try {
  const legacy=document.querySelector('[data-key="ArrowRight"]');
  for(const el of [stick,action,legacy])el.setPointerCapture=()=>{};
  const send=(el,type,id,x=40)=>el.dispatchEvent(new PointerEvent(type,{
   bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,clientX:x,clientY:40}));
  const key=(type)=>window.dispatchEvent(new KeyboardEvent(type,{code:'ArrowRight'}));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const rows=[];
  for(const type of ['pointercancel','lostpointercapture']){
   for(const first of ['stick','action']){
    clearInput();reset(18484);mobileMode.value='modern';setTouchMode();
    send(stick,'pointerdown',11);send(stick,'pointermove',11,80);
    for(let i=0;i<4;i++)update();
    check(hero.vx>0&&keys.has('ArrowRight'),'stick failed to move');
    send(action,'pointerdown',22);send(action,'pointermove',22,90);
    check(keys.has('ShiftLeft')&&pendingSwipe===1,'action gesture not owned');
    if(first==='stick'){
     send(stick,type,11);
     check(!keys.has('ArrowRight')&&keys.has('ShiftLeft'),'stick release lost action');
     send(action,type,22);
    }else{
     send(action,type,22);
     check(keys.has('ArrowRight')&&!keys.has('ShiftLeft'),'action release lost stick');
     send(stick,type,11);
    }
    check(!keys.has('ArrowRight')&&!keys.has('ShiftLeft')&&!pointerCodes.size&&
      stickPointer===null&&actionPointer===null&&pendingSwipe===0&&!pendingTap,'stale gesture');
    let frames=0;
    while(hero.vx!==0&&frames<60){update();frames++;}
    check(hero.vx===0&&hero.dashFrames===0,'movement did not settle');
    rows.push({event:type,first,settledFrames:frames});
   }
   clearInput();reset(18484);mobileMode.value='legacy';setTouchMode();
   key('keydown');send(legacy,'pointerdown',33);send(legacy,type,33);
   check(keys.has('ArrowRight')&&keyboardCodes.has('ArrowRight'),'lost keyboard ownership');
   key('keyup');check(!keys.has('ArrowRight')&&!pointerCodes.size,'legacy input stuck');
   rows.push({event:type,first:'legacy-keyboard',settledFrames:0});
  }
  result.textContent=JSON.stringify(rows);
 }catch(error){result.textContent='FAIL: '+String(error);}
})();
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'pointer-cancel.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    page.write_text(inject_before_animation(source, '', pointer_probe), encoding='utf-8')
    dom = run(['--dump-dom'], page.as_uri() + '?seed=18484&theme=forest&hero=strider').stdout
    match = re.search(r'<pre id="pointer-cancel-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('['):
        (OUT / 'pointer-cancel-failure.html').write_text(dom, encoding='utf-8')
        sys.exit('FAIL: Chrome pointer cancellation: ' + (match[1][:500] if match else 'missing result'))
    rows = json.loads(match[1])
    if len({(row['event'],row['first']) for row in rows}) != 6:
        sys.exit('FAIL: incomplete Chrome pointer cancellation cases')
    (OUT / 'pointer-cancel.json').write_text(json.dumps(rows, indent=2), encoding='utf-8')
    print('PASS: Chrome synthetic PointerEvent cancellation, motion settling and independent keyboard ownership')


bot_probe = r"""
(() => {
 const report=document.createElement('pre');report.id='playtester-result';document.body.append(report);
 try{
  const recorder=window.PlatformAttemptEvidence,bot=window.PlatformPlaytester;
  const startFrame=frame;
  const query=new URLSearchParams(location.search);
  const identity={heroClass:hero.heroClass,theme:world.theme,seed};
  if(identity.heroClass!==query.get('hero')||identity.theme!==query.get('theme')||
     identity.seed!==Number(query.get('seed')))throw Error('Incorrect loaded stage '+JSON.stringify(identity));
  if(startFrame!==0)throw Error('Fresh-spawn probe began at frame '+startFrame);
  const held=new Set();
  const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
  const result=bot.runAttempt({
   observe:()=>bot.observation(hero,world,frame,won,checkpointIndex,deaths,PlatformFactory.PROFILES[world.profile]),
   applyInputs(inputs){
    for(const code of [...held])if(!inputs.includes(code)){key(code,false);held.delete(code);}
    for(const code of inputs)if(!held.has(code)){key(code,true);held.add(code);}
   },
   step:()=>update(),finishIncomplete:()=>recorder.finishIncomplete()
  });
  const snapshot=recorder.snapshot(),rows=snapshot.attempts;
  if(hero.heroClass!==identity.heroClass||world.theme!==identity.theme||seed!==identity.seed)
     throw Error('Stage identity changed during probe');
  if(held.size||snapshot.overflow||snapshot.active||rows.length!==1||
     rows[0].completed!==Number(result.completed)||rows[0].frames!==result.steps||
     result.completed!==won||rows[0].reason!==(won?'portal':'stopped')||
     (won&&!world.boss.defeated))throw Error('Inconsistent actual gameplay evidence '+JSON.stringify({
      startFrame,endFrame:frame,held:held.size,overflow:snapshot.overflow,active:!!snapshot.active,
      rows:rows.length,rowFrames:rows[0]?.frames,rowCompleted:rows[0]?.completed,
      rowReason:rows[0]?.reason,status:result.status,steps:result.steps,won,bossDefeated:world.boss.defeated}));
  draw();
  report.textContent=JSON.stringify({identity,result,snapshot,csv:recorder.csv(rows[0].context),
    image:canvas.toDataURL('image/png').split(',')[1]});
 }catch(error){report.textContent=String(error);}
})();
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'playtester.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    policy = (ROOT / 'tools/platform_playtester.js').read_text(encoding='utf-8')
    page.write_text(inject_before_animation(source, policy, bot_probe), encoding='utf-8')
    summaries = []
    for seed, theme, hero, expected_win in [(18484, 'forest', 'strider', True), (42, 'ember', 'strider', True), (42, 'forest', 'strider', True), (1, 'forest', 'strider', True), (12345, 'ember', 'strider', True), (42, 'forest', 'skybound', True), (42, 'forest', 'bulwark', True), (42, 'twilight', 'skybound', False)]:
        label = f'{theme}-{seed}-{hero}'
        dom = run(['--dump-dom'], page.as_uri() + f'?qa-evidence=1&seed={seed}&theme={theme}&hero={hero}').stdout
        match = re.search(r'<pre id="playtester-result">([^<]+)</pre>', dom)
        if not match or not match[1].startswith('{'):
            (OUT / f'playtester-failure-{label}.html').write_text(dom, encoding='utf-8')
            sys.exit('FAIL: Chrome input-only playtester '+label+': ' + (match[1][:1000] if match else 'missing result'))
        evidence = json.loads(match[1])
        if evidence['identity'] != {'heroClass': hero, 'theme': theme, 'seed': seed}:
            sys.exit(f'FAIL: loaded stage identity mismatch for {label}')
        result = evidence['result']
        row = evidence['snapshot']['attempts'][0]
        if (result['status'] not in ('COMPLETED', 'STUCK', 'FRAME_LIMIT', 'DEATH_LIMIT') or not 1 <= result['steps'] <= 5000 or
                row['completed'] != int(result['completed'])):
            sys.exit(f'FAIL: invalid playtester outcome for {label}')
        png = base64.b64decode(evidence['image'], validate=True)
        if not png.startswith(b'\x89PNG\r\n\x1a\n') or struct.unpack('>II', png[16:24]) != (960, 540):
            sys.exit('FAIL: playtester image format/dimensions')
        (OUT / f'playtester-{label}.png').write_bytes(png)
        (OUT / f'playtester-{label}.csv').write_text(evidence['csv'], encoding='utf-8')
        summary = {'kind': 'bounded-input-only-stage-attempt', 'full_stage_verified': result['completed'],
                   'full_campaign_verified': False, 'identity': evidence['identity'], 'result': result, 'snapshot': evidence['snapshot']}
        (OUT / f'playtester-{label}.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
        summaries.append(summary)
        print(f"Chrome playtester {label}: {result['status']} in {result['steps']} simulated frames")
        if expected_win and not result['completed']:
            sys.exit(f'FAIL: previously solved stage {label} did not complete')
    (OUT / 'playtester-summary.json').write_text(json.dumps(summaries, indent=2), encoding='utf-8')
    print('PASS: Chrome bounded input-only bot with real portal completions and preserved hard-seed outcomes')


# Sequential campaign probe: the next world is entered only by the actual
# KeyN handler, retaining the original campaign root, health and totals.
campaign_probe = r"""
(() => {
 const report=document.createElement('pre');report.id='campaign-playtester-result';document.body.append(report);
 try{
  const recorder=window.PlatformAttemptEvidence,bot=window.PlatformPlaytester;
  const query=new URLSearchParams(location.search);
  const root=Number(query.get('seed')),theme=query.get('theme'),classId=query.get('hero');
  const expected=Array.from({length:3},(_,stage)=>({
   stage,seed:PlatformFactory.campaignStageSeed(root,stage),theme:PlatformFactory.campaignStageTheme(theme,stage),
   heroClass:classId,rootSeed:root,rootTheme:theme,count:3}));
  const held=new Set();
  const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
  const result=bot.runCampaign({
   stageIdentity:()=>({stage:campaignLevel,seed,theme:world.theme,heroClass:hero.heroClass,rootSeed,rootTheme,count:campaignCount}),
   observe:()=>bot.observation(hero,world,frame,won,checkpointIndex,deaths,PlatformFactory.PROFILES[world.profile]),
   applyInputs(inputs){
    for(const code of [...held])if(!inputs.includes(code)){key(code,false);held.delete(code);}
    for(const code of inputs)if(!held.has(code)){key(code,true);held.add(code);}
   },
   step:()=>update(),finishIncomplete:()=>recorder.finishIncomplete(),
   advanceStage(){
    if(held.size||!won||!world.boss.defeated||nextButton.disabled)
     throw Error('A campaign transition cannot bypass its portal');
    const before=campaignLevel,health=Math.max(2,hero.health),totals=campaignTotals();
    key('KeyN',true);key('KeyN',false);
    if(campaignLevel!==before+1||frame!==0||won||hero.health!==health||stageStartHealth!==health||
       JSON.stringify(campaignStats)!==JSON.stringify(totals))
     throw Error('Campaign transition did not carry health and totals');
   },
   campaignComplete:()=>campaignLevel===2&&campaignCount===3&&won&&world.boss.defeated&&nextButton.disabled&&
     document.getElementById('status').textContent.startsWith('CAMPAIGN CLEARED!')
  },expected);
  const snapshot=recorder.snapshot(),rows=snapshot.attempts;
  if(held.size||snapshot.active||snapshot.overflow||rows.length!==result.stages.length||
     new Set(rows.map(r=>r.attempt_id)).size!==rows.length)
   throw Error('Invalid campaign telemetry');
  for(let i=0;i<rows.length;i++){
   const row=rows[i],stage=result.stages[i],ctx=row.context,id=stage.identity;
   if(row.completed!==Number(stage.result.completed)||row.frames!==stage.result.steps||
      row.reason!==(stage.result.completed?'portal':'stopped')||ctx.seed!==id.seed||
      ctx.rootSeed!==id.rootSeed||ctx.rootTheme!==id.rootTheme||ctx.stage!==id.stage||
      ctx.theme!==id.theme||ctx.hero!==id.heroClass||ctx.mode!=='campaign')
    throw Error('Campaign stage evidence mismatch at '+i);
  }
  if(result.completed!==(rows.length===3&&rows.every(r=>r.completed===1)))
   throw Error('Inconsistent final campaign result');
  draw();
  report.textContent=JSON.stringify({result,snapshot,image:canvas.toDataURL('image/png').split(',')[1]});
 }catch(error){report.textContent=String(error);}
})();
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'campaign-playtester.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    policy = (ROOT / 'tools/platform_playtester.js').read_text(encoding='utf-8')
    page.write_text(inject_before_animation(source, policy, campaign_probe), encoding='utf-8')
    dom = run(['--dump-dom'], page.as_uri() + '?qa-evidence=1&seed=42&theme=forest&hero=strider').stdout
    match = re.search(r'<pre id="campaign-playtester-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('{'):
        (OUT / 'campaign-playtester-failure.html').write_text(dom, encoding='utf-8')
        sys.exit('FAIL: Chrome sequential campaign probe: ' + (match[1][:1000] if match else 'missing result'))
    evidence = json.loads(match[1])
    result = evidence['result']
    stages = result['stages']
    # Preserve the already-proven first stage; later stages are exploratory
    # until genuine evidence establishes a reproducible campaign completion.
    if not 1 <= len(stages) <= 3 or not stages[0]['result']['completed']:
        sys.exit('FAIL: campaign no longer completes the previously verified first stage')
    png = base64.b64decode(evidence['image'], validate=True)
    if not png.startswith(b'\x89PNG\r\n\x1a\n') or struct.unpack('>II', png[16:24]) != (960, 540):
        sys.exit('FAIL: campaign canvas image format/dimensions')
    (OUT / 'campaign-playtester-final.png').write_bytes(png)
    completed = sum(stage['result']['completed'] for stage in stages)
    report = {'kind': 'sequential-input-only-campaign-attempt', 'full_campaign_verified': result['completed'],
              'stages_completed': completed, 'result': result, 'snapshot': evidence['snapshot']}
    (OUT / 'campaign-playtester-summary.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(f"Chrome campaign forest-42-strider: {result['status']} {completed}/3 stages")
    for stage in stages:
        print(f"Campaign stage {stage['identity']['stage'] + 1} {stage['identity']['theme']} "
              f"seed {stage['identity']['seed']}: {stage['result']['status']} in {stage['result']['steps']} frames")

# Negative-path startup: deliberately omit generator.js from a temporary
# copy of the real page, without changing production files or network state.
# The independent probe runs after the startup watchdog and checks that the
# diagnostic is actually visible and the static seed control can receive focus.
missing_generator_probe = r"""
<script>
window.setTimeout(() => {
 const panel=document.getElementById('startup-diagnostic');
 const seed=document.getElementById('seed');
 const message=panel ? panel.textContent : '';
 if(seed)seed.focus();
 const report=document.createElement('pre');
 report.id='missing-generator-probe';
 report.textContent=JSON.stringify({
  diagnosticVisible:!!panel && getComputedStyle(panel).display!=='none' && panel.getBoundingClientRect().height>0,
  reportsScript:message.includes('Could not load script: generator.js'),
  reportsFactory:message.includes('PlatformFactory is unavailable'),
  actionable:message.includes('Keep index.html and generator.js together'),
  seedFocusable:!!seed && !seed.disabled && document.activeElement===seed,
  gameUnavailable:typeof window.PlatformFactory==='undefined'
 });
 document.body.append(report);
},2000);
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'index.html'
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    if source.count('</html>') != 1 or '<script src="generator.js"></script>' not in source:
        sys.exit('FAIL: missing-generator probe source assumptions changed')
    page.write_text(source.replace('</html>', missing_generator_probe + '</html>'), encoding='utf-8')
    dom = run(['--virtual-time-budget=3000', '--dump-dom'], page.as_uri()).stdout
    match = re.search(r'<pre id="missing-generator-probe">([^<]+)</pre>', dom)
    if not match:
        sys.exit('FAIL: missing-generator diagnostic probe did not run')
    report = json.loads(match[1])
    expected = {'diagnosticVisible', 'reportsScript', 'reportsFactory', 'actionable', 'seedFocusable', 'gameUnavailable'}
    if set(report) != expected or not all(value is True for value in report.values()):
        sys.exit('FAIL: missing-generator startup diagnostic: ' + json.dumps(report))
    (OUT / 'missing-generator-startup.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print('PASS: actual Chrome reports missing generator and static seed control remains focusable')

# Mobile-sized actual Chromium DOM/canvas probe with a controlled visibility
# property and RAF clock. Native OS backgrounding is deliberately not claimed.
visibility_fixture = r"""
<script>
window.qaVisibility = {hidden:false, next:0, pending:new Map()};
Object.defineProperty(document,'hidden',{configurable:true,get:()=>qaVisibility.hidden});
window.requestAnimationFrame=fn=>{
 const id=qaVisibility.next++;
 qaVisibility.pending.set(id,fn);
 return id;
};
window.cancelAnimationFrame=id=>qaVisibility.pending.delete(id);
</script>
"""
visibility_probe = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='mobile-visibility-result';document.body.append(report);
 try {
  const q=window.qaVisibility;
  const check=(ok,message)=>{if(!ok)throw Error('seed '+seed+': '+message);};
  const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
  const visibility=hidden=>{
   q.hidden=hidden;
   document.dispatchEvent(new Event('visibilitychange'));
  };
  const paint=time=>{
   check(q.pending.size===1,'expected exactly one pending frame');
   const [id,fn]=q.pending.entries().next().value;
   q.pending.delete(id);fn(time);
   check(q.pending.size===1,'frame did not schedule exactly one successor');
  };
  check(innerWidth<=520,'mobile viewport fixture not applied');
  check(q.pending.size===1,'startup has more than one animation chain');
  check(!paused,'startup unexpectedly paused');
  let time=0;
  paint(time);paint(time+=1000/60);
  const started=elapsedFrames;
  check(started>0,'startup canvas simulation not advancing');
  // Simulate three long background intervals; the exposed clock must never
  // catch up a hidden interval or apply keys held before suspension.
  for(let i=0;i<3;i++){
   key('keydown','ArrowRight');
   check(keys.has('ArrowRight'),'pre-background key not held');
   visibility(true);visibility(true);
   const frozen=elapsedFrames;
   check(paused&&q.pending.size===0&&keys.size===0,'background failed to clear/pause');
   key('keydown','ArrowRight');key('keydown','KeyP');
   check(paused&&keys.size===0&&q.pending.size===0,'hidden input affected state');
   time+=60000;
   visibility(false);visibility(false);
   check(paused&&q.pending.size===1,'return must schedule just one paused frame');
   paint(time);
   check(elapsedFrames===frozen,'paused return advanced simulation');
   document.getElementById('pause').click();
   check(!paused&&keys.size===0,'explicit resume failed or input leaked');
   paint(time+=1000/60);
   check(elapsedFrames===frozen,'first resumed frame caught up hidden time');
   paint(time+=1000/60);
   check(elapsedFrames===frozen+1,'second resumed frame did not advance once');
  }
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  check(pixels.some((value,index)=>index%4!==3&&value!==0),'canvas blank after resume');
  report.textContent=JSON.stringify({seed,cycles:3,viewport:innerWidth,framesAdvanced:elapsedFrames-started,
   singleChain:true,hiddenInputCleared:true,explicitResume:true,canvasDrawn:true,
   syntheticVisibility:true,syntheticRAF:true});
 }catch(error){report.textContent='FAIL: '+String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'mobile-visibility.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    if source.count('<script>') < 1 or source.count('</html>') != 1:
        sys.exit('FAIL: visibility probe source assumptions changed')
    page.write_text(source.replace('<script>', visibility_fixture + '<script>', 1)
                    .replace('</html>', visibility_probe + '</html>', 1), encoding='utf-8')
    dom = run(['--window-size=480,800', '--dump-dom'],
              page.as_uri() + '?seed=18484&theme=forest&hero=strider').stdout
    match = re.search(r'<pre id="mobile-visibility-result">([^<]+)</pre>', dom)
    if not match or not match[1].startswith('{'):
        (OUT / 'mobile-visibility-failure.html').write_text(dom, encoding='utf-8')
        sys.exit('FAIL: Chromium synthetic mobile visibility probe seed 18484: ' +
                 (match[1][:500] if match else 'missing result'))
    result = json.loads(match[1])
    if (result.get('seed') != 18484 or result.get('cycles') != 3 or
            result.get('framesAdvanced') != 3 or
            not all(result.get(field) is True for field in ('singleChain','hiddenInputCleared',
                     'explicitResume','canvasDrawn','syntheticVisibility','syntheticRAF'))):
        sys.exit('FAIL: incomplete mobile visibility evidence seed 18484')
    (OUT / 'mobile-visibility.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    print('PASS: Chromium mobile viewport, repeated synthetic background/resume, single frame chain and canvas draw')

# Real Chrome DOM and click wiring for the opt-in frame profile, with explicitly
# controlled timestamps. This is not a physical-device performance measurement.
profile_restart_probe = r"""
<script>
(() => {
 const report=document.createElement('pre');report.id='frame-profile-restart-result';document.body.append(report);
 try {
  const button=document.getElementById('frame-profile-restart');
  const panel=document.getElementById('frame-profile');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const visible=node=>!node.hidden&&getComputedStyle(node).display!=='none';
  const enabled=location.search.includes('qa-frame-profile=1');
  check(visible(button)===enabled&&visible(panel)===enabled,'opt-in visibility');
  if(!enabled){
   check(typeof window.PlatformFrameTimingEvidence==='undefined','unexpected profile');
   report.textContent='PASS: disabled';return;
  }
  const snapshot=()=>window.PlatformFrameTimingEvidence.snapshot();
  check(!document.hidden&&!paused&&!won,'profile not active');
  frameProfileReset(true);
  for(let i=0;i<=120;i++)frameProfileRecord(i*16);
  check(snapshot().complete&&snapshot().statistics.median_ms===16,'initial sample: '+JSON.stringify(snapshot()));
  check(panel.textContent.includes(':\n{'),'JSON not on a new line');
  const before=JSON.stringify({seed,hero,frame,elapsedFrames,paused});
  button.click();
  check(snapshot().sample_count===0&&snapshot().context===null,'click did not clear measurement');
  check(JSON.stringify({seed,hero,frame,elapsedFrames,paused})===before,'click changed gameplay');
  for(let i=0;i<=120;i++)frameProfileRecord(3000+i*32);
  check(snapshot().complete&&snapshot().sample_count===120&&snapshot().statistics.median_ms===32,'second sample');
  check(!snapshot().physical_device_verified&&!snapshot().gpu_time_verified,'false device evidence');
  report.textContent='PASS: enabled';
 }catch(error){report.textContent='FAIL: '+String(error);}
})();
</script>
"""
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'frame-profile-restart.html'
    shutil.copyfile(ROOT / 'generator.js', page.parent / 'generator.js')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    page.write_text(source.replace('<script>', visibility_fixture + '<script>', 1)
                    .replace('</html>', profile_restart_probe + '</html>', 1), encoding='utf-8')
    for enabled in (False, True):
        url = page.as_uri() + '?seed=18484&theme=forest&hero=strider'
        if enabled:
            url += '&qa-frame-profile=1'
        dom = run(['--dump-dom'], url).stdout
        expected = 'enabled' if enabled else 'disabled'
        if f'<pre id="frame-profile-restart-result">PASS: {expected}</pre>' not in dom:
            match = re.search(r'<pre id="frame-profile-restart-result">([^<]+)</pre>', dom)
            sys.exit('FAIL: Chrome frame profile restart: ' + (match[1] if match else 'missing result'))
    print('PASS: Chrome opt-in frame profile visibility, second sample and unchanged game state (synthetic timestamps)')
