const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1280,height:720}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join('|')));p.on('console',m=>{if((m.type()==='error'||m.type()==='warning')&&!/404|ERR_FAILED|Failed to load|GPU stall|GL Driver/.test(m.text()))errs.push(m.type()+' '+m.text().slice(0,160))});
 await p.route('**/three.min.js',r=>r.fulfill({path:'package/build/three.min.js',contentType:'text/javascript'}));
 await p.route('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/**',r=>{const u=new URL(r.request().url());r.fulfill({path:'package'+u.pathname.replace('/npm/three@0.128.0',''),contentType:'text/javascript'})});
 await p.route('**/fonts.googleapis.com/**',r=>r.abort());
 await p.goto('http://localhost:8765/index.html');await p.waitForTimeout(6000);
 console.log(await p.evaluate(()=>{const g=__game;g.begin(false);for(let i=0;i<5;i++)g.step(.033);const r=g.pl.rig;let n=0,sk=new Set();r.obj.traverse(o=>{if(o.isBone)n++;if(o.isSkinnedMesh)sk.add(o.skeleton.bones[0].parent&&o.skeleton.bones[0].uuid)});return 'bones '+n+' synth '+r.synth+' tracks '+r.acts.walk.getClip().tracks.length+' bonesfound '+Object.keys(r.bones).length}));
 // close camera rig
 await p.evaluate(()=>{const g=__game,S=g.S;const base=THREE.Object3D.prototype.lookAt;window.__cam={on:true,a:0,d:2.6,h:1.2};g.camera.lookAt=function(x,y,z){const C=__cam;if(!C.on)return base.call(this,x,y,z);const F=(S.face||0)+C.a;this.position.set(S.pos.x+Math.sin(F)*C.d,S.pos.y+C.h,S.pos.z+Math.cos(F)*C.d);base.call(this,S.pos.x,S.pos.y+C.h-.25,S.pos.z)}});
 // idle over time (manual steps, 1.2 s apart)
 for(let i=0;i<5;i++){await p.evaluate(()=>{for(let k=0;k<36;k++)__game.step(.033)});await p.screenshot({path:'i_'+i+'.png',clip:{x:440,y:60,width:400,height:640}})}
 // aim close-up from the side
 await p.evaluate(()=>{const g=__game,S=g.S;S.owned[1]=true;S.weapon=1;S.ammo.pistol=10;S.aiming=true;__cam.a=Math.PI/2;__cam.d=2.2;__cam.h=1.4;for(let i=0;i<20;i++)g.step(.033)});await p.screenshot({path:'i_aim.png',clip:{x:340,y:60,width:600,height:640}});
 // rigged pedestrian knocked over
 console.log(await p.evaluate(async()=>{const P=await import('/js/people.js');const g=__game,S=g.S;S.aiming=false;S.weapon=0;const q=g.peds[0];P.upgrade(q,'player');q.state='frozen';q.x=S.pos.x+2.5;q.z=S.pos.z;q.y=.18;q.g.position.set(q.x,.18,q.z);q.g.rotation.set(0,-Math.PI/2,0);window.__q=q;P.knock(q,3,3,0,99);return 'ped ok '+!!q.rig}));
 await p.evaluate(()=>{__cam.on=true;__cam.a=-1.2;__cam.d=4.5;__cam.h=2.2;for(let i=0;i<8;i++){__game.step(.033)}});await p.screenshot({path:'f_ped1.png'});
 await p.evaluate(()=>{for(let i=0;i<50;i++)__game.step(.033)});await p.screenshot({path:'f_ped2.png'});
 // player death
 await p.evaluate(()=>{__cam.on=false;const g=__game,S=g.S;S.health=-1;g.step(.033);for(let i=0;i<10;i++)g.step(.033)});await p.screenshot({path:'d_1.png'});
 await p.evaluate(()=>{for(let i=0;i<20;i++)__game.step(.033)});await p.screenshot({path:'d_2.png'});
 console.log(await p.evaluate(()=>{const S=__game.S;const a=[S.dying.toFixed(2),S.health];for(let i=0;i<200&&S.dying>0;i++)__game.step(.033);a.push(S.dying,S.health,S.pos.x.toFixed(1),S.pos.z.toFixed(1),__game.pl.g.rotation.x.toFixed(2),__game.pl.state,document.body.className);return a.join(' ')}));
 await p.evaluate(()=>{for(let i=0;i<30;i++)__game.step(.033)});await p.waitForTimeout(1500);await p.screenshot({path:'d_3.png'});
 console.log(errs.slice(0,10));await b.close()})();
