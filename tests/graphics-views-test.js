const H=require('./harness.js');
(async()=>{const {b,p,errs}=await H.open({q:process.argv[3]?'?q='+process.argv[3]:''});
 const tag=process.argv[2]||'v';
 await p.evaluate(()=>{const g=__game,S=g.S;g.begin(false);S.yaw=0.6;S.pitch=.2;for(let i=0;i<10;i++)g.step(.033)});
 // street at night
 await p.evaluate(()=>{const g=__game,S=g.S;S.hour=22;for(let i=0;i<20;i++)g.step(.033)});await p.waitForTimeout(500);await p.screenshot({path:tag+'_night.png'});
 // car close-up at sunset: stand next to the nearest car
 await p.evaluate(()=>{const g=__game,S=g.S;S.hour=17.6;const c=g.cars.filter(c=>!c.police).sort((a,b)=>Math.hypot(a.x-S.pos.x,a.z-S.pos.z)-Math.hypot(b.x-S.pos.x,b.z-S.pos.z))[0];c.v=0;c.driver=false;c.ai=false;
   S.pos.set(c.x+Math.cos(c.h)*3.2,.2,c.z-Math.sin(c.h)*3.2);S.yaw=Math.atan2(S.pos.x-c.x,S.pos.z-c.z)+0.5;S.pitch=.12;for(let i=0;i<40;i++)g.step(.033)});await p.waitForTimeout(500);await p.screenshot({path:tag+'_car.png'});
 // glass towers downtown, midday
 await p.evaluate(()=>{const g=__game,S=g.S;S.hour=12;S.pos.set(0,.2,-22+30);S.yaw=0;S.pitch=-.25;for(let i=0;i<40;i++)g.step(.033)});await p.waitForTimeout(500);await p.screenshot({path:tag+'_towers.png'});
 // beach and sea at sunset
 await p.evaluate(()=>{const g=__game,S=g.S;S.hour=18.6;S.pos.set(10,.2,140);S.yaw=Math.PI;S.pitch=.05;for(let i=0;i<40;i++)g.step(.033)});await p.waitForTimeout(500);await p.screenshot({path:tag+'_sea.png'});
 console.log(errs.slice(0,8));await b.close()})();
