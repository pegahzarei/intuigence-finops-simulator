const C=require('./model.js'),A=require('assert');const near=(a,b,t=1)=>A(Math.abs(a-b)<=t,`${a} vs ${b}`);
const T=(o)=>({seats:0,price:30,active:0,both:0,renew:0,...o}),M=(o)=>({inM:1000,outM:100,pIn:4,pOut:20,hit:0,cached:.1,write:.25,...o});
const z={tools:[],models:[],otherUse:0,tests:0,skip:0,spare:.1,target:0,hitGoal:0,trim:0,sIn:2,sOut:10,easy:0,redo:0,wait:0,batchOff:.5,spikes:0,capStops:0,over:0,approved:0,rebound:0,cover:0,discount:0,committed:0,commitEnd:0,ready:0,oneTime:0};
// seats
let x={...z,tools:[T({seats:8333,active:5833})]},r=C.run(x);near(r.base,2999880);near(r.cut.idle,(8333-6417)*360);near(r.year,r.after);
let g=C.seatsOnly({...z,tools:[T({seats:8333})],target:2.5e6});A.equal(g.n,1389);A.equal(g.active,6312);
r=C.run({...z,tools:[T({seats:8333,active:5833,renew:6})]});near(r.year,r.base-r.saved/2);
const two=[T({seats:300,active:300}),T({seats:800,active:500,both:200})];
r=C.run({...z,tools:two});near(r.cut.idle,250*360);near(r.cut.dup,220*360);near(r.after,630*360);
near(C.run({...z,tools:two},{idle:false}).after,(300+800-220)*360);
// any number of tools; a cancelled tool goes completely, and nobody can fall back on a cancelled first tool
r=C.run({...z,tools:[...two,T({seats:1,price:1000,active:1,cancel:true})]});near(r.cut.cancel,12000);near(r.after,630*360);
r=C.run({...z,tools:[{...two[0],cancel:true},two[1]]});near(r.cut.cancel,300*360);near(r.cut.dup,0);
// a dearer seat after renewal counts only when seats are dropped: 550 seats at $33
near(C.run({...z,tools:[T({seats:800,active:500,after:33})]}).after,550*33*12);near(C.run({...z,tools:[T({seats:800,active:800,after:33})]}).after,800*360);
// usage
const u={...z,models:[M()]};near(C.run(u).base,72000);
near(C.run({...u,hitGoal:.5}).after,12*(4000*.675+2000));           // half read at 10%, the rest at 125%
near(C.run({...u,easy:.5,redo:.1}).after,72000*.8);                 // half on a model at half price, 10% redone
near(C.run({...u,wait:.4}).after,72000*.8);near(C.run({...u,cover:.6,discount:.15}).after,72000*.91);
near(C.run({...u,wait:.4,rebound:.3}).after,72000*.8*(1+.3*.2));
near(C.run({...u,spikes:10000,capStops:.8,over:10000,approved:.5}).after,72000-8000-5000);
near(C.run({...u,wait:.4,committed:72000,commitEnd:6}).year,36000+36000*.8);
near(C.run({...u,easy:.9,redo:1}).saved,0);
near(C.run({...u,tests:3000,skip:.5}).after,72000-18000);
// two models: only the dear one moves to the cheaper model, and only it gains from caching it lacks
const cheap=M({pIn:1,pOut:5,hit:.8});const both={...z,models:[M(),cheap]};
near(C.run({...both,easy:.5}).after,72000*.75+C.tokens(cheap));near(C.run({...both,hitGoal:.5}).cut.cache,72000-12*(4000*.675+2000));
// usage known only in dollars: Control cuts touch it, Optimize cuts do not
r=C.run({...u,otherUse:6000,wait:.4});near(r.base,144000);near(r.cut.batch,72000*.2);
near(C.run({...z,otherUse:6000,spikes:30000,capStops:.8}).after,72000-24000);
// published token prices with cache reads and writes
near(C.tokens({inM:100,outM:10,pIn:2,pOut:10,hit:.8,cached:.05,write:.25}),12*(8+50+100));
// daily spend
let d=C.daily('2026-10-01, 60\n2026-10-01, 60\n10/04/2026\t"$1,250.50"\nDate,Amount\n\n',100);
A.equal(d.days,4);near(d.total,1370.5,.001);near(d.above,20+1150.5,.001);A.equal(d.n,2);
d=C.daily('50\n150\n$2,000\n',100);A.equal(d.days,3);near(d.above,50+1900,.001);A.equal(C.daily('',100).days,0);
// totals always add up, switches off return the bill, nothing negative
let seed=1;const R=()=>(seed=seed*16807%2147483647)/2147483647,I=(n)=>R()*n|0;
for(let i=0;i<20000;i++){const x={...z};for(const k in x)if(!Array.isArray(x[k]))x[k]=R();
 x.tools=Array.from({length:I(5)},()=>T({seats:I(9000),active:I(9000),both:I(900),price:R()*60,renew:I(12),cancel:R()<.2}));
 x.models=Array.from({length:I(5)},()=>M({inM:R()*9e3,outM:R()*900,pIn:R()*8,pOut:R()*40,hit:R()<.3?0:R(),cached:R()*.5,write:R()*.5}));
 Object.assign(x,{otherUse:R()*5e4,tests:R()*5e4,sIn:R()*4,sOut:R()*20,spikes:R()*1e5,over:R()*1e5,rebound:R()*.5,ready:I(12),oneTime:0,committed:0,commitEnd:0});
 const q=C.run(x);near(q.base-Object.values(q.cut).reduce((a,b)=>a+b,0),q.after,.01);A(q.after>=-.01&&q.after<=q.base+.01,'after');A(q.year<=q.base+.01&&q.year>=q.after-.01,'year');
 for(const k in q.cut)A(k==='rebound'?q.cut[k]<=.01:q.cut[k]>=-.01,k);
 const off=C.run(x,Object.fromEntries(Object.keys(q.cut).map(k=>[k,false])));near(off.after,off.base,.01);
 const [lo,hi]=C.range(x);A(isFinite(lo)&&isFinite(hi));}
console.log('all checks pass');
// a guessed active count widens the range: 700 of 1,000 active, a fifth either way
{const [lo,hi]=C.range({...z,tools:[T({seats:1000,active:700,guess:true})]});near(lo,616*360);near(hi,924*360);const [a,b]=C.range({...z,tools:[T({seats:1000,active:700})]});near(a,b);}
console.log('guess checks pass');
// GPUs: $20,000 a month, busy 40%, a fifth extra: 52% idle, half of it can be switched off
const gp={...z,gpuRent:20000,gpuBusy:.4,gpuSpare:.2,gpuOff:.5,gpuOwn:100000,storage:12000};
r=C.run(gp);near(r.base,352000);near(r.cut.gpu,62400);near(r.after,289600);near(C.run(gp,{gpu:false}).saved,0);
near(C.run({...gp,gpuBusy:1}).saved,0);near(C.run({...gp,gpuBusy:.9}).saved,0);near(C.run({...gp,ready:6,oneTime:1000}).year,352000-31200+1000);
near(C.recordOnly(gp).saved,0);{const [lo,hi]=C.range(gp,{});near(lo,352000-93600);near(hi,352000-31200);}
// token savings never touch the GPU part of the bill, and the GPU saving never touches tokens
r=C.run({...gp,models:[M()],wait:.4,cover:.6,discount:.15});near(r.after,289600+72000*.8*.91);
console.log('GPU checks pass');
// IntuigenceAI, against the figures printed in price book v2
const Own=(o)=>C.intui({plan:'',size:'S',products:[],users:0,active:0,used:0,renew:0,...o},.1),six=Object.keys(C.BOOK.products);
near(Own({plan:'products',products:six}).base,18500);near(Own({plan:'products',products:six}).pool,1850);near(Own({plan:'products',products:six,used:2250}).base,22500);
near(Own({plan:'products',products:['cortex']}).base,2000);near(Own({plan:'named',users:1}).base,15000);near(Own({plan:'named',users:1}).pool,2250);
[['S',150000,22500],['M',1e6,150000],['L',2.5e6,375000]].forEach(([size,p,c])=>{near(Own({plan:'site',size}).base,p);near(Own({plan:'site',size,used:c}).base,p);near(Own({plan:'site',size,used:c+100}).base,p+1000);});
near(Own({}).base,0);
// 20 users, 10 active: 11 needed, 9 given back when credits allow it
r=Own({plan:'named',users:20,active:10,used:12000});A.equal(r.drop,9);near(r.save,135000);
// heavy use: 40,000 credits need 18 users' pools, because the credits a user brings cost more than the user
r=Own({plan:'named',users:20,active:10,used:40000});A.equal(r.drop,2);near(r.save,30000);
r=Own({plan:'named',users:20,active:10,used:60000});A.equal(r.drop,0);near(r.save,0);near(r.base,300000+150000);
near(Own({plan:'named',users:20,active:10}).save,0);near(Own({plan:'named',users:20,used:12000}).save,0);
for(let i=0;i<4000;i++){const q={plan:'named',users:1+R()*60|0,active:R()*70|0,used:R()*2e5|0},a=Own(q);A(a.save>=-1e-6&&a.save<=a.base+1e-6);}
const ow={...z,spare:.1,intui:{plan:'named',users:20,active:10,used:12000,renew:6}};
r=C.run(ow);near(r.base,300000);near(r.after,165000);near(r.year,300000-67500);near(C.recordOnly(ow).saved,135000);near(C.run(ow,{iusers:false}).saved,0);
r=C.run({...ow,models:[M()],wait:.4});near(r.base,372000);near(r.after,165000+72000*.8);
console.log('IntuigenceAI checks pass');
