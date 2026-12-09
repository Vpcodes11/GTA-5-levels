// Lines up one car of each style (sedan, SUV, sport, police) beside the player and screenshots them at noon and at night.
const H=require(process.env.HARNESS||'./harness.js');
(async()=>{const {b,p,errs}=await H.open({q:process.argv[3]?'?q='+process.argv[3]:''});
 const tag=process.argv[2]||'cars';
 await p.evaluate(async()=>{const g=__game,S=g.S,C=await import('/js/cars.js');g.begin(false);
  const x0=S.pos.x,z0=S.pos.z;for(const c of [...g.cars])if(Math.hypot(c.x-x0,c.z-z0)<30)C.removeCar(c);
  const list=[['traffic',0xc8312b,false],['traffic',0x2f6db3,false],['parked',0xe6b422,true],['police',0,false]];
  let made=[];for(let i=0;i<4;i++){let c;do{if(c)C.removeCar(c);c=C.makeCar(x0+(i-1.5)*3.4,z0+9,0.35,list[i][0],list[i][1],list[i][2]);}while(i<2&&c.style!==(i?'suv':'sedan'));c.driver=false;c.ai=null;made.push(c);}
  window.__made=made;S.yaw=Math.PI;S.pitch=.18;S.hour=12;for(let i=0;i<30;i++)g.step(.033);for(const c of made){c.x=c.x;}});
 await p.waitForTimeout(400);await p.screenshot({path:tag+'_noon.png'});
 await p.evaluate(()=>{const g=__game,S=g.S;S.hour=21.5;S.yaw=Math.PI+.6;for(let i=0;i<20;i++)g.step(.033)});await p.waitForTimeout(400);await p.screenshot({path:tag+'_night.png'});
 console.log('styles',await p.evaluate(()=>__made.map(c=>c.style+':'+c.kind).join(' ')));
 console.log('errors',errs.length?errs:'none');await b.close();})();
