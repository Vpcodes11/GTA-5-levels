const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1280,height:720}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join('|')));p.on('console',m=>{if(m.type()==='error'&&!/404|ERR_FAILED|Failed to load/.test(m.text()))errs.push(m.text())});
 await p.route('**/three.min.js',r=>r.fulfill({path:'package/build/three.min.js',contentType:'text/javascript'}));
 await p.route('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/**',r=>{const u=new URL(r.request().url());r.fulfill({path:'package'+u.pathname.replace('/npm/three@0.128.0',''),contentType:'text/javascript'})});
 await p.route('**/fonts.googleapis.com/**',r=>r.abort());
 await p.goto('http://localhost:8765/index.html');await p.waitForTimeout(6000);
 console.log('chars',await p.evaluate(()=>window.__chars));
 await p.evaluate(()=>{const g=__game,S=g.S;g.begin(false);S.yaw=2.2;S.pitch=.15;for(let i=0;i<40;i++)g.step(.033)});
 console.log('punch', await p.evaluate(()=>{const g=__game,S=g.S;g.fire();const out=[];for(let i=0;i<14;i++){g.step(.033);const r=g.pl.rig;out.push([S.punchT.toFixed(2),r.acts.punch.time.toFixed(2),r.w.punch.toFixed(2)].join('/'))}return out.join(' ')}));
 await p.evaluate(()=>{const g=__game,S=g.S;for(let i=0;i<30;i++)g.step(.033);g.fire();for(let i=0;i<5;i++)g.step(.033)});await p.screenshot({path:'k_punch.png'});for(const k of [2,4,6,9,12]){await p.evaluate(k=>{const g=__game;for(let i=0;i<40;i++)g.step(.033);g.fire();for(let i=0;i<k;i++)g.step(.033)},k);await p.screenshot({path:'k_p'+k+'.png',clip:{x:440,y:250,width:400,height:330}})};
 await p.evaluate(()=>{const g=__game,S=g.S;for(let i=0;i<30;i++)g.step(.033);S.jumpQ=true;for(let i=0;i<6;i++){g.step(.033)}});await p.screenshot({path:'k_jump.png'});
 console.log(errs);await b.close()})();
