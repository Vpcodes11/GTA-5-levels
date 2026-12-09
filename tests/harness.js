// shared test harness for the Three.js 0.186 build: serves the library locally, collects errors
const {chromium}=require('playwright');
exports.open=async(opts={})=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',...(opts.args||[])]});
 const p=await b.newPage({viewport:{width:opts.w||1280,height:opts.h||720}}); p.setDefaultTimeout(+process.env.PW_TIMEOUT||120000); // software WebGL is slow: a frame of the full city can take seconds
 const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join('|')));
 p.on('console',m=>{const t=m.text();if((m.type()==='error'||m.type()==='warning')&&!/404|ERR_FAILED|Failed to load|GPU stall|GL Driver|Automatic fallback/.test(t))errs.push(m.type()+' '+t.slice(0,200))});
 // Three.js: a local copy in tests/three186/package (npm pack three@0.186.1) when there is one, else the CDN
 const fs=require('fs'),path=require('path'),ROOT=path.resolve(__dirname,'..'),THREE=process.env.THREE_DIR||path.join(__dirname,'three186','package');
 if(fs.existsSync(THREE))await p.route('https://cdn.jsdelivr.net/npm/three@0.186.1/**',r=>{const u=new URL(r.request().url());r.fulfill({path:THREE+u.pathname.replace('/npm/three@0.186.1',''),contentType:'text/javascript'})});
 // the game's own files are served straight from the checkout: no local web server needed
 const CT={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.fbx':'application/octet-stream','.json':'application/json','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav'};
 await p.route('http://localhost:8765/**',r=>{const u=new URL(r.request().url()),f=path.join(ROOT,decodeURIComponent(u.pathname));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:''});r.fulfill({path:f,contentType:CT[path.extname(f)]||'application/octet-stream'})});
 // manualFrames: the page draws only when a test asks (software GL cannot keep up with a free-running loop)
 if (opts.manualFrames) await p.addInitScript(() => { let pend = []; const raf = window.requestAnimationFrame.bind(window); let live = true;
   window.requestAnimationFrame = cb => { if (live) return raf(cb); pend.push(cb); return pend.length; };
   window.__manual = () => { live = false; };
   window.__frame = () => { const q = pend; pend = []; const t = performance.now(); for (const cb of q) cb(t); }; });
 // opts.seed: Math.random becomes a seeded sequence, so two runs see the same traffic and people
 if (opts.seed) await p.addInitScript(seed => { let s = seed >>> 0; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, opts.seed);
 // opts.block: asset paths (regexes) answered with 404, to see the game without them
 if (opts.block && opts.block.length) await p.route(u => opts.block.some(re => re.test(u.pathname)), r => r.fulfill({ status: 404, body: '' }));
 await p.route('**/fonts.googleapis.com/**',r=>r.abort());await p.route('**/fonts.gstatic.com/**',r=>r.abort());
 await p.goto('http://localhost:8765/index.html'+(opts.q||''));
 await p.waitForFunction(()=>window.__game,null,{timeout:60000});await p.waitForTimeout(opts.wait||5000);
 return {b,p,errs};
};
