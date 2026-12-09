// shared test harness for the Three.js 0.186 build: serves the library locally, collects errors
const {chromium}=require('playwright');
exports.open=async(opts={})=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:opts.w||1280,height:opts.h||720}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join('|')));
 p.on('console',m=>{const t=m.text();if((m.type()==='error'||m.type()==='warning')&&!/404|ERR_FAILED|Failed to load|GPU stall|GL Driver|Automatic fallback/.test(t))errs.push(m.type()+' '+t.slice(0,200))});
 await p.route('https://cdn.jsdelivr.net/npm/three@0.186.1/**',r=>{const u=new URL(r.request().url());r.fulfill({path:__dirname+'/three186/package'+u.pathname.replace('/npm/three@0.186.1',''),contentType:'text/javascript'})});
 // manualFrames: the page draws only when a test asks (software GL cannot keep up with a free-running loop)
 if (opts.manualFrames) await p.addInitScript(() => { let pend = []; const raf = window.requestAnimationFrame.bind(window); let live = true;
   window.requestAnimationFrame = cb => { if (live) return raf(cb); pend.push(cb); return pend.length; };
   window.__manual = () => { live = false; };
   window.__frame = () => { const q = pend; pend = []; const t = performance.now(); for (const cb of q) cb(t); }; });
 await p.route('**/fonts.googleapis.com/**',r=>r.abort());await p.route('**/fonts.gstatic.com/**',r=>r.abort());
 await p.goto('http://localhost:8765/index.html'+(opts.q||''));
 await p.waitForFunction(()=>window.__game,null,{timeout:60000});await p.waitForTimeout(opts.wait||5000);
 return {b,p,errs};
};
