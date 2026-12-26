/*
 * SA BÀN — chạy robot vừa lắp ở Xưởng: lập trình bằng khối lệnh kiểu VEXcode GO (Blockly),
 * mô phỏng motor, trục, bánh răng, bánh xe, cơ cấu quay, Eye, LED Bumper, nam châm điện trên sa bàn lưới ô.
 * Được xuong.js tải khi bấm "Chạy thử trên sa bàn". Cần THREE, OrbitControls, Blockly (+ window.javascript).
 * Đơn vị: mm, độ. Trục Z hướng lên. Heading kiểu VEX: 0° = hướng ban đầu, tăng khi rẽ phải.
 */
(function(){
'use strict';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), Z=V(0,0,1), RAD=Math.PI/180;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let XN=null, daTao=false;
const MAU={red:0xE53935,green:0x2EAD4B,blue:0x1E6FE0,yellow:0xF6C700,black:0x222222};
const TEN_MAU={red:'đỏ',green:'xanh lá',blue:'xanh dương',yellow:'vàng',black:'đen'};
const VMAX=720;   // độ/giây ở 100% (≈ 120 vòng/phút)

// =====================================================================================
// 1. ĐỌC ROBOT TỪ XƯỞNG
// =====================================================================================
const LA_TRUC=/^(Trục|Thanh sắt|Chốt vuông)/;
const RANG={'Bánh răng đỏ':8,'Bánh răng xanh lá':16,'Bánh răng xanh dương':24,'Bánh răng xanh':24,'Bánh răng hồng':24};
const LA_BANH=/^(Bánh xe|Lốp|Vành bánh)/;
const BUOC_RANG=0.7875;   // bán kính vòng chia ≈ 0,7875 mm × số răng (bánh 24 răng Ø41)

// thiết bị có dây cáp (Motor, LED Bumper, Mắt, Nam châm điện): dây cáp trong lưới không được tính là thân (không chống robot lên khỏi sàn)
const THIET_BI=/^(Motor|LED Bumper|Mắt|Nam châm điện|Pin|Brain)/, THAN_TB=new Map();
function thanCucBo(o){ const pn=o.userData.pn; if(THAN_TB.has(pn)) return THAN_TB.get(pn);
  { const l=window.DayDien&&window.DayDien.loai(XN.ten(o)); if(l&&o.children[0]){ const t=l.than, B=new THREE.Box3(V(t[0],t[1],t[2]),V(t[3],t[4],t[5])); o.children[0].updateMatrix(); B.applyMatrix4(o.children[0].matrix); THAN_TB.set(pn,B); return B; } }   // hộp thân đo sẵn (day-dien.js)
  o.updateMatrixWorld(true); const inv=new THREE.Matrix4().copy(o.matrixWorld).invert(), P=[];
  o.traverse(m=>{ if(!m.isMesh||m.userData.anChon||!m.geometry||!m.geometry.attributes.position) return; const pa=m.geometry.attributes.position, M=new THREE.Matrix4().multiplyMatrices(inv,m.matrixWorld);
    for(let i=0;i<pa.count;i++) P.push(V(pa.getX(i),pa.getY(i),pa.getZ(i)).applyMatrix4(M)); });
  const B=new THREE.Box3().setFromPoints(P);
  if(P.length) for(let a=0;a<3;a++){ const k=['x','y','z'][a], o1=['y','z','x'][a], o2=['z','x','y'][a], lo=B.min[k], n=Math.ceil((B.max[k]-lo)/2)+1;
    const mn1=new Array(n).fill(1e9), mx1=new Array(n).fill(-1e9), mn2=new Array(n).fill(1e9), mx2=new Array(n).fill(-1e9);
    P.forEach(p=>{ const i=Math.min(n-1,Math.floor((p[k]-lo)/2)); mn1[i]=Math.min(mn1[i],p[o1]); mx1[i]=Math.max(mx1[i],p[o1]); mn2[i]=Math.min(mn2[i],p[o2]); mx2[i]=Math.max(mx2[i],p[o2]); });
    let best=null, cur=null; for(let i=0;i<n;i++){ const than=mx1[i]-mn1[i]>=12&&mx2[i]-mn2[i]>=12; if(than){ if(!cur) cur=[i,i]; else cur[1]=i; if(!best||cur[1]-cur[0]>best[1]-best[0]) best=cur.slice(); } else cur=null; }
    if(best){ B.min[k]=Math.max(B.min[k],lo+best[0]*2-.5); B.max[k]=Math.min(B.max[k],lo+(best[1]+1)*2+.5); } }
  THAN_TB.set(pn,B); return B; }
const laTB=o=>THIET_BI.test(XN.ten(o));
function hop(o){ if(!laTB(o)) return XN.hopTG(o); o.updateMatrixWorld(true); return thanCucBo(o).clone().applyMatrix4(o.matrixWorld); }
function tam(o){ return hop(o).getCenter(V()); }

// ---- DÂY (Rope / dây kéo cờ / dây đen): sợi dây có 2 đầu; vật chỉ nối với robot qua dây (giỏ treo, con trượt mang cờ / nam châm)
// là TẢI: không phải đồ vật rời, không làm chân đứng của robot, đi lên / xuống theo tời (trục motor cuốn dây, ròng rọc)
const LA_TRUOT=/^Đầu trượt/, LA_RAY=/^Thanh trượt/;
// con trượt không dính thanh ray: bỏ cạnh con trượt – ray, và con trượt – chốt cắm ray (chốt giữ ray chạm vào lỗ con trượt)
function catTruot(ke,a,b){ const t=o=>XN.ten(o); if(LA_TRUOT.test(t(b))) [a,b]=[b,a]; if(!LA_TRUOT.test(t(a))) return false;
  if(LA_RAY.test(t(b))) return true; return XN.laChot(b)&&[...ke.get(b)].some(y=>LA_RAY.test(t(y))); }
function dsDay(){ const m=new Map(); XN.tatCa().forEach(o=>{ const d=o.userData.day; if(!d) return; if(!m.has(d.id)) m.set(d.id,[]); m.get(d.id).push(o); });
  return [...m.values()].filter(a=>a.length===2).map(a=>{ a.sort((x,y)=>x.userData.day.dau-y.userData.day.dau); a.forEach(o=>o.updateMatrixWorld(true));
    return {o:a, A:XN.toWorld(a[0],V(7.3,0,0)), B:XN.toWorld(a[1],V(7.3,0,0))}; }); }
function phanTichDay(tat){   // tat: mọi chi tiết không phải dây (toạ độ hiện tại)
  const day=dsDay(), out={day,tai:new Set(),cum:new Map(),chinh:null,gan:[]};
  if(!day.length) return out;
  const chots=tat.filter(XN.laChot), khois=tat.filter(o=>!XN.laChot(o));
  const ke=XN.keNoi(tat,chots,khois,new Map(chots.map(c=>[c,XN.trucChot(c)])),new Map(khois.map(k=>[k,XN.loTG(k)])),true);
  const ten=o=>XN.ten(o), cat=(a,b)=>catTruot(ke,a,b);
  const C=[]; tat.forEach(o=>{ if(out.cum.has(o)) return; const c=[], st=[o]; out.cum.set(o,c); while(st.length){ const x=st.pop(); c.push(x); ke.get(x).forEach(y=>{ if(!out.cum.has(y)&&!cat(x,y)){ out.cum.set(y,c); st.push(y); } }); } C.push(c); });
  const brain=tat.find(o=>ten(o)==='Brain'); out.chinh=(brain&&out.cum.get(brain))||C.slice().sort((a,b)=>b.length-a.length)[0];
  // mỗi đầu dây: các chi tiết sát đầu dây (≤ 6 mm), gần nhất trước
  const sat=E=>tat.map(o=>({o,d:hop(o).distanceToPoint(E)})).filter(x=>x.d<=6).sort((a,b)=>a.d-b.d).map(x=>x.o);
  day.forEach(d=>{ d.ga=sat(d.A); d.gb=sat(d.B); });
  // đầu dây hở nằm gần đầu một sợi khác (≤ 40 mm): hai sợi buộc vào nhau (móc treo giỏ)
  let cumDau=(d,i)=>{ const g=i?d.gb:d.ga; if(!g.length) return null; const k=g.map(o=>out.cum.get(o)).find(c=>c!==out.chinh); return k||out.cum.get(g[0]); };   // đầu dây buộc vào vật treo / con trượt được ưu tiên
  day.forEach(d=>[0,1].forEach(i=>{ if((i?d.gb:d.ga).length) return; const E=i?d.B:d.A; let best=null;
    day.forEach(e=>{ if(e===d) return; [0,1].forEach(j=>{ const F=j?e.B:e.A, g=j?e.gb:e.ga, k=F.distanceTo(E); if(g.length&&k<=40&&(!best||k<best.k)) best={k,g}; }); });
    if(best){ if(i) d.gb=best.g.slice(0,1); else d.ga=best.g.slice(0,1); } }));
  // đầu dây hở mà sợi dây vắt ngang một ròng rọc (vành bánh) của robot: coi như buộc vào robot qua ròng rọc
  const vanhs=tat.filter(o=>/^Vành bánh/.test(ten(o))&&out.cum.get(o)===out.chinh).map(tam);
  const quaVanh=(A,B)=>vanhs.some(c=>{ const ab=B.clone().sub(A), t=Math.max(0,Math.min(1,c.clone().sub(A).dot(ab)/(ab.lengthSq()||1))); return A.clone().addScaledVector(ab,t).distanceTo(c)<=60; });
  day.forEach(d=>{ if(!d.ga.length&&d.gb.length&&quaVanh(d.A,d.B)) d.mo0=true; if(!d.gb.length&&d.ga.length&&quaVanh(d.A,d.B)) d.mo1=true; });
  const cumDau0=cumDau; cumDau=(d,i)=>cumDau0(d,i)||((i?d.mo1:d.mo0)?out.chinh:null);
  // cụm nối với cụm chính chỉ qua dây → tải
  const den=new Set([out.chinh]), hang=[out.chinh];
  while(hang.length){ const c=hang.pop(); day.forEach(d=>{ const a=cumDau(d,0), b=cumDau(d,1); if(!a||!b) return; [[a,b],[b,a]].forEach(([x,y])=>{ if(x===c&&!den.has(y)){ den.add(y); hang.push(y); out.tai.add(y); } }); }); }
  out.taiCum=[...out.tai]; out.tai=new Set(out.taiCum.flat());
  return out; }

// cụm chi tiết không nối với robot và nằm cách xa (> 15 mm), vd con côn trùng làm mồi: là đồ vật, không đi theo robot
function timDoVat(){ if((window.__congBai||{}).ghep) return new Set(); const tat=XN.tatCa(); const chots=tat.filter(XN.laChot), khois=tat.filter(o=>!XN.laChot(o));
  const taiDay=phanTichDay(tat.filter(o=>!o.userData.day)).tai;
  const ke=XN.keNoi(tat,chots,khois,new Map(chots.map(c=>[c,XN.trucChot(c)])),new Map(khois.map(k=>[k,XN.loTG(k)])));
  const seen=new Set(), C=[]; tat.forEach(o=>{ if(seen.has(o)) return; const st=[o], c=[]; seen.add(o); while(st.length){ const x=st.pop(); c.push(x); ke.get(x).forEach(y=>{ if(!seen.has(y)){ seen.add(y); st.push(y); } }); } C.push(c); });
  if(C.length<2) return new Set();
  const brain=tat.find(o=>XN.ten(o)==='Brain'); C.sort((a,b)=>b.length-a.length); const chinh=(brain&&C.find(c=>c.includes(brain)))||C[0];
  const hb=c=>{ const B=new THREE.Box3(); c.forEach(o=>B.union(hop(o))); return B; }, M=hb(chinh), out=new Set();
  C.forEach(c=>{ if(c===chinh||c.some(o=>taiDay.has(o))) return; const B=hb(c); const d=Math.hypot(Math.max(0,M.min.x-B.max.x,B.min.x-M.max.x),Math.max(0,M.min.y-B.max.y,B.min.y-M.max.y),Math.max(0,M.min.z-B.max.z,B.min.z-M.max.z));
    if(d>15) c.forEach(o=>out.add(o)); });
  return out; }
// bài có bản CAD đặt chốt lệch nửa lỗ (sa-ban.json: cong.ghep = tên chi tiết khoá cứng trên trục): các chi tiết rời được ghép vào cụm nó áp sát nhiều nhất,
// không nối cụm khoá trên trục với phần thân quay quanh trục đó
function ghepCum(tat,ten,ke,cumCua,cums,re,laTruc){
  const nhan=new Map(), truc=tat.filter(laTruc);
  truc.forEach((s,i)=>cums.forEach(c=>{ if(c.some(m=>re.test(ten(m))&&ke.get(s).has(m))) nhan.set(c,'t'+i); }));
  const than=cums.filter(c=>!nhan.has(c)&&c.some(m=>ten(m)==='Motor')).sort((a,b)=>b.length-a.length)[0]; if(!than) return; nhan.set(than,'than'); cums.forEach(c=>{ if(!nhan.has(c)&&c.some(m=>/^(Motor|Brain)$/.test(ten(m)))) nhan.set(c,'than'); });
  const mau=o=>{ if(XN.laChot(o)){ const t=XN.trucChot(o), P=[]; for(let i=-4;i<=4;i++) P.push(t.c.clone().addScaledVector(t.d,t.h*i/4.3)); return P; } return XN.tt(o.userData.pn).vox.mau.filter((_,i)=>i%3===0).map(p=>XN.toWorld(o,p)); };
  const M=new Map(tat.map(o=>[o,mau(o)])), H=new Map(tat.map(o=>[o,hop(o).clone().expandByScalar(1.6)])), LE=[[0,0,0],[2,0,0],[-2,0,0],[0,2,0],[0,-2,0],[0,0,2],[0,0,-2]].map(a=>V(...a));
  const cham1=(a,b)=>{ if(!H.get(a).intersectsBox(H.get(b))||XN.laChot(b)) return 0; let n=0; const B=H.get(b), o1=XN.laChot(a); for(const p of M.get(a)){ if(!B.containsPoint(p)) continue; if(LE.some(l=>XN.trongVat(b,p.clone().add(l)))) n+=o1?6:1; } return n; };
  const cham=(c,d)=>{ let n=0; c.forEach(a=>d.forEach(b=>{ n+=cham1(a,b)+cham1(b,a); })); return n; };
  let roi=cums.filter(c=>!nhan.has(c)); const nhom={}; nhan.forEach((k,c)=>{ (nhom[k]=nhom[k]||[]).push(...c); });
  while(roi.length){ let best=null; roi.forEach(c=>Object.keys(nhom).forEach(k=>{ c._n=c._n||{}; if(c._n[k]===undefined) c._n[k]=cham(c,nhom[k]); const v=c._n[k]/Math.sqrt(c.length); if(v>0&&(!best||v>best.v)) best={c,k,v}; }));
    if(!best){ roi.forEach(c=>nhom.than.push(...c)); break; } nhom[best.k].push(...best.c); roi=roi.filter(c=>c!==best.c); roi.forEach(c=>{ if(c._n) c._n[best.k]+=cham(c,best.c); }); }
  cums.length=0; Object.values(nhom).forEach(c=>{ cums.push(c); c.forEach(o=>cumCua.set(o,c)); }); }
// CƠ CẤU KHỚP (sa-ban.json: cong.khop) — cần nâng hình bình hành, tay quay – con trượt, thanh răng ghép bằng bánh răng:
// hai chi tiết giữ nhau bằng ≥ 2 chốt khác trục thì cứng, đúng 1 chốt thì là khớp quay. Từ trục / bánh răng có motor lần theo khớp ra các thân chuyển động;
// giaKhop() giải vị trí các thân theo góc motor. khop.truot = tên chi tiết nằm trên thân chỉ trượt thẳng đứng; khop.rang = {r: mm mỗi rad, chieu} (thanh răng)
function timKhop({tat,ten,ke,truc,nhom,nhomCua,motors,laTruc,laRang,banh}){
  const KH=window.__congBai.khop, khois=tat.filter(o=>!XN.laChot(o)), chots=tat.filter(XN.laChot);
  const cha=new Map(khois.map(o=>[o,o])), f=o=>{ while(cha.get(o)!==o) o=cha.get(o); return o; }, gop=(a,b)=>{ a=f(a); b=f(b); if(a!==b) cha.set(a,b); };
  const re=x=>x?new RegExp(x):null, reTruot=re(KH.truot), reKhoa=re(KH.khoa), quay=o=>laRang(o)||LA_BANH.test(ten(o))||/Collar|Spacer/.test(ten(o));
  khois.forEach(o=>ke.get(o).forEach(k=>{ if(!XN.laChot(k)&&!quay(o)&&!quay(k)) gop(o,k); }));
  const canh=()=>{ const E=new Map(); chots.forEach(c=>{ const ds=[...new Set([...ke.get(c)].filter(k=>!XN.laChot(k)&&!quay(k)).map(f))]; for(let i=0;i<ds.length;i++) for(let j=i+1;j<ds.length;j++){ const [a,b]=[ds[i],ds[j]].sort((x,y)=>x.id-y.id), k=a.id+'-'+b.id; if(!E.has(k)) E.set(k,{a,b,cs:[]}); E.get(k).cs.push(c); } }); return E; };
  const khacTruc=cs=>{ const ax=[]; cs.forEach(c=>{ const t=truc.get(c); if(!ax.some(x=>Math.abs(x.d.dot(t.d))>.98&&t.c.clone().sub(x.c).cross(x.d).length()<2.5)) ax.push(t); }); return ax; };
  for(let doi=true;doi;){ doi=false; canh().forEach(e=>{ if(f(e.a)!==f(e.b)&&khacTruc(e.cs).length>1){ gop(e.a,e.b); doi=true; } }); }
  const than=new Map(); khois.forEach(o=>{ const g=f(o); if(!than.has(g)) than.set(g,{goc:g,phan:[],khop:[]}); than.get(g).phan.push(o); });
  const cua=o=>than.get(f(o)), brain=khois.find(o=>ten(o)==='Brain'), kq=[];
  motors.forEach(m=>{ const gs=nhom.filter(g=>g.motor===m&&g.k!==undefined&&!g.khoa&&!banh.some(b=>b.g===g)); if(!gs.length||nhom.some(g=>g.motor===m&&banh.some(b=>b.g===g))) return;
    const dat=new Set([cua(m.o),brain&&cua(brain)]), dong=new Map(), K=[], d=gs[0].d.clone(), hang=[];
    const them=b=>{ if(!dat.has(b)&&!dong.has(b)){ dong.set(b,{b,phan:b.phan.slice(),lai:null}); hang.push(b); } return dong.get(b); };
    if(KH.rang){ khois.filter(o=>reTruot.test(ten(o))&&!dat.has(cua(o))).forEach(o=>them(cua(o))); if(!dong.size) return;
      for(let i=0;i<hang.length;i++) canh().forEach(e=>{ const a=than.get(f(e.a)), b=than.get(f(e.b)); if(a===hang[i]) them(b); if(b===hang[i]) them(a); });
      const x=[...dong.values()], phan=x.flatMap(y=>y.phan); chots.forEach(c=>{ const n=[...ke.get(c)].filter(k=>!XN.laChot(k)&&!quay(k)); if(n.length&&n.every(k=>phan.includes(k))) phan.push(c); });
      khois.filter(quay).forEach(o=>{ const g=nhomCua.get(o); if((!g||g.k===undefined)&&[...ke.get(o)].some(c=>phan.includes(c))) phan.push(o); });
      kq.push({m,rang:KH.rang,than:[{phan}]}); return; }
    // thân khoá trên trục có motor
    gs.forEach(g=>{ if(g.truc&&reKhoa) [...ke.get(g.truc)].filter(o=>!XN.laChot(o)&&reKhoa.test(ten(o))).forEach(o=>{ const t=them(cua(o)); if(t&&!t.lai){ t.lai=g; K.push({p:g.c,a:cua(o),b:null}); } }); });
    // chốt lệch tâm trên bánh răng = tay quay
    gs.forEach(g=>g.phan.filter(laRang).forEach(r=>{ [...ke.get(r)].filter(c=>XN.laChot(c)&&c!==g.truc).forEach(c=>{ const t=truc.get(c), w=t.c.clone().sub(g.c); w.addScaledVector(g.d,-w.dot(g.d)); if(w.length()<5) return;
      [...ke.get(c)].filter(o=>!XN.laChot(o)&&!quay(o)&&!dat.has(cua(o))).forEach(o=>{ them(cua(o)); K.push({p:t.c.clone(),a:cua(o),g}); }); }); }));
    if(!dong.size) return;
    for(let i=0;i<hang.length;i++) canh().forEach(e=>{ const a=than.get(f(e.a)), b=than.get(f(e.b)); if(a!==hang[i]&&b!==hang[i]) return; const c=khacTruc(e.cs)[0]; if(Math.abs(c.d.dot(d))<.97) return;
      const tr=x=>reTruot&&!dat.has(x)&&x.phan.some(o=>reTruot.test(ten(o))), o=a===hang[i]?b:a; if((tr(a)&&dat.has(b))||(tr(b)&&dat.has(a))) return; if(e.da) return;
      them(o); const k=a.goc.id+'-'+b.goc.id; if(K.some(x=>x.k===k)) return; if([a,b].some(x=>dong.has(x)&&dong.get(x).lai&&[a,b].some(y=>dat.has(y))&&K.some(z=>z.a===x&&z.b===null))) return; K.push({k,p:c.c.clone(),a:dat.has(a)?b:a,b:dat.has(a)?null:dat.has(b)?null:b}); });
    const ds=[...dong.values()]; ds.forEach(x=>{ x.truot=!!(reTruot&&x.phan.some(o=>reTruot.test(ten(o)))); });
    const o2=new Map(); ds.forEach(x=>x.phan.forEach(o=>o2.set(o,x)));
    chots.forEach(c=>{ if(nhomCua.has(c)&&nhomCua.get(c).k!==undefined) return; const n=[...ke.get(c)].filter(k=>!XN.laChot(k)&&!quay(k)); const x=n.map(k=>o2.get(k)); if(x.length&&x.every(Boolean)) x[0].phan.push(c); });
    K.forEach(k=>{ k.a=ds.findIndex(x=>x.b===k.a); k.b=k.b?ds.findIndex(x=>x.b===k.b):-1; });
    kq.push({m,d,than:ds,K:K.filter(k=>k.a>=0)}); });
  return kq.length?kq:null; }
function giaKhop(L,pos){   // → true nếu lắp được ở góc này (cập nhật L.x), false nếu cơ cấu hết tầm
  const n=L.than.length; if(L.rang){ const z=L.rang.r*(L.rang.chieu||1)*pos*RAD; if(z>L.rang.len+.01||z<-L.rang.xuong-.01) return false; L.x=[0,z,0]; return true; }
  const x=L.x.slice(), q=(i,p)=>{ const t=L.than[i], c=Math.cos(x[i*3+2]), s=Math.sin(x[i*3+2]), a=p[0]-t.c[0], b=p[1]-t.c[1]; return [t.c[0]+x[i*3]+c*a-s*b,t.c[1]+x[i*3+1]+s*a+c*b]; };
  const sai=()=>{ const r=[]; L.K.forEach(k=>{ const A=q(k.a,k.p); let B=k.p; if(k.g){ const th=k.g.k*k.dau*pos*RAD, c=Math.cos(th), s=Math.sin(th), a=k.p[0]-k.gc[0], b=k.p[1]-k.gc[1]; B=[k.gc[0]+c*a-s*b,k.gc[1]+s*a+c*b]; } else if(k.b>=0) B=q(k.b,k.p); r.push(A[0]-B[0],A[1]-B[1]); });
    L.than.forEach((t,i)=>{ if(t.lai) r.push(60*(x[i*3+2]-t.lai.k*t.dau*pos*RAD)); if(t.truot) r.push(60*x[i*3+2],x[i*3+(L.dung?0:1)]); }); return r; };
  for(let v=0;v<14;v++){ const r=sai(), N=n*3; if(Math.hypot(...r)<.02) break; const J=[]; for(let j=0;j<N;j++){ const h=j%3===2?1e-4:1e-2; x[j]+=h; const r2=sai(); x[j]-=h; J.push(r2.map((v2,i)=>(v2-r[i])/h)); }
    const A=[], b=[]; for(let i=0;i<N;i++){ A.push([]); for(let j=0;j<N;j++){ let t=0; for(let k=0;k<r.length;k++) t+=J[i][k]*J[j][k]; A[i].push(t+(i===j?1e-5*(i%3===2?1e4:1):0)); } let t=0; for(let k=0;k<r.length;k++) t-=J[i][k]*r[k]; b.push(t); }
    for(let i=0;i<N;i++){ let m=i; for(let k=i+1;k<N;k++) if(Math.abs(A[k][i])>Math.abs(A[m][i])) m=k; [A[i],A[m]]=[A[m],A[i]]; [b[i],b[m]]=[b[m],b[i]]; for(let k=i+1;k<N;k++){ const z=A[k][i]/A[i][i]; for(let j=i;j<N;j++) A[k][j]-=z*A[i][j]; b[k]-=z*b[i]; } }
    const dx=new Array(N); for(let i=N-1;i>=0;i--){ let t=b[i]; for(let j=i+1;j<N;j++) t-=A[i][j]*dx[j]; dx[i]=t/A[i][i]; } for(let i=0;i<N;i++) x[i]+=dx[i]; }
  if(!(Math.hypot(...sai())<1.2)) return false; L.x=x; return true; }
function datKhop(L){ if(L.rang){ L.than[0].G.position.set(0,0,L.x[1]); L.than[0].G.updateMatrixWorld(true); return; }
  L.than.forEach((t,i)=>{ t.G.position.copy(L.u).multiplyScalar(t.c[0]+L.x[i*3]).addScaledVector(L.v,t.c[1]+L.x[i*3+1]).addScaledVector(L.d,t.sau); t.G.quaternion.setFromAxisAngle(L.d,L.x[i*3+2]); t.G.updateMatrixWorld(true); }); }
function thapKhop(L){ let z=1e9; const v=V(); L.than.forEach(t=>t.goc8.forEach(p=>{ v.copy(p); if(L.rang) v.z+=L.x[1]; else v.applyMatrix4(t.G.matrix); if(v.z<z) z=v.z; })); return z; }
function docRobot(){
  const tat=XN.tatCa().filter(o=>!o.userData.day&&!(ST&&ST.doVat&&ST.doVat.has(o)));   // dây mềm, đồ vật rời không tham gia
  if(!tat.length) throw new Error('Xưởng chưa có chi tiết nào.');
  const ten=o=>XN.ten(o);
  const chots=tat.filter(XN.laChot), khois=tat.filter(o=>!XN.laChot(o));
  const truc=new Map(chots.map(c=>[c,XN.trucChot(c)])), loCua=new Map(khois.map(k=>[k,XN.loTG(k)]));
  const ke=XN.keNoi(tat,chots,khois,truc,loCua,true);
  ((window.__congBai||{}).cat||[]).forEach(([x,y])=>ke.forEach((st,o)=>{ if(ten(o)===x||ten(o)===y) [...st].forEach(k=>{ if(ten(o)!==ten(k)&&(ten(k)===x||ten(k)===y)) st.delete(k); }); }));   // chi tiết chạm nhau trong CAD nhưng không khoá nhau
  const PT=phanTichDay(tat), tai=PT.tai;
  const laTruc=o=>XN.laChot(o)&&LA_TRUC.test(ten(o));
  const laRang=o=>RANG[ten(o)]!==undefined;
  const laQuay=o=>laRang(o)||LA_BANH.test(ten(o));
  // khung cứng: bỏ trục quay, bỏ cạnh bánh răng – chốt (bánh răng cắm chốt tròn thì quay tự do), bánh răng hồng lỗ tròn
  const cung=new Map(tat.map(o=>[o,new Set()]));
  ke.forEach((s,a)=>s.forEach(b=>{ if(laTruc(a)||laTruc(b)) return;
    // bánh xe / vành / lốp / bánh răng: cắm chốt đúng tâm (làm trục) hay chỉ chạm khung thì quay tự do;
    // chốt lệch tâm (gắn thanh lên bánh răng) thì nối cứng
    const qa=laQuay(a), qb=laQuay(b);
    if((qa||qb)&&!(qa&&qb)){ const q=qa?a:b, k=qa?b:a; if(!XN.laChot(k)) return;
      const t=truc.get(k), w=tam(q).sub(t.c); w.addScaledVector(t.d.clone().normalize(),-w.dot(t.d.clone().normalize())); if(w.length()<3) return; }
    if(ten(a)==='Bánh răng hồng'||ten(b)==='Bánh răng hồng') return;
    if((tai.has(a)||tai.has(b))&&catTruot(ke,a,b)) return;   // con trượt kéo bằng dây không dính thanh ray
    cung.get(a).add(b); }));
  const cumCua=new Map(), cums=[];
  tat.forEach(o=>{ if(laTruc(o)||cumCua.has(o)) return; const c=[], st=[o]; cumCua.set(o,c);
    while(st.length){ const x=st.pop(); c.push(x); cung.get(x).forEach(y=>{ if(!cumCua.has(y)&&!laTruc(y)){ cumCua.set(y,c); st.push(y); } }); } cums.push(c); });
  if((window.__congBai||{}).ghep) ghepCum(tat,ten,ke,cumCua,cums,new RegExp(window.__congBai.ghep),laTruc);
  const brain=tat.find(o=>ten(o)==='Brain');
  const than=brain?cumCua.get(brain):cums.slice().sort((a,b)=>b.length-a.length)[0];
  const laTai=c=>c.some(o=>tai.has(o));   // cụm treo / trượt theo dây: không thành nhóm quay
  const nhom=[], nhomCua=new Map();
  const trenTruc=(m,t)=>{ const c=tam(m), w=c.clone().sub(t.c), x=w.dot(t.d); w.addScaledVector(t.d,-x);
    return w.length()<2.5&&Math.abs(x)<=t.h+14&&(LA_BANH.test(ten(m))||laRang(m)||/Chốt su|Chốt tròn xám|Thanh nam châm/.test(ten(m))||!!((window.__congBai||{}).ghep&&new RegExp(window.__congBai.ghep).test(ten(m)))); };
  // nhóm quay quanh trục: trục + các cụm cắm cứng trên trục
  const reKhoa=(window.__congBai||{}).ghep||(window.__congBai||{}).khoa?new RegExp((window.__congBai||{}).ghep||window.__congBai.khoa):null;
  const khoaVao=m=>(reKhoa&&reKhoa.test(ten(m)))||laQuay(m)||/^(Chốt su|Chốt tròn xám|Thanh nam châm)/.test(ten(m));
  const trucDs=chots.filter(laTruc);
  trucDs.forEach(s=>{ const t=truc.get(s), g={truc:s,c:t.c.clone(),d:t.d.clone().normalize(),phan:[s],khoa:false,tu:false};
    cums.forEach(c=>{ if(c===than||laTai(c)) return; if(c.length===1&&ten(c[0])==='Bánh răng hồng') return;
      // bánh răng / bánh xe / chốt su… khoá vào trục
      if(!c.some(m=>(ke.get(s).has(m)||trenTruc(m,t))&&khoaVao(m))) return;
      if(nhomCua.has(c[0])){ const g0=nhomCua.get(c[0]);
        // hai trục thẳng hàng đối đầu (vd hộp số trái / phải): cụm thuộc trục thực sự xuyên qua nó, chỉ kẹt khi cả hai cùng xuyên
        const vuot=tt=>Math.min(...c.filter(khoaVao).map(m=>{ const w=tam(m).sub(tt.c); return Math.max(0,Math.abs(w.dot(tt.d))-tt.h); }));
        const e0=g0.truc?vuot(truc.get(g0.truc)):0, e1=vuot(t);
        if(e0+2<e1) return;
        if(e1+2<e0){ c.forEach(m=>{ const i=g0.phan.indexOf(m); if(i>=0) g0.phan.splice(i,1); g.phan.push(m); nhomCua.set(m,g); }); return; }
        g0.khoa=true; g.khoa=true; return; }
      c.forEach(m=>{ g.phan.push(m); nhomCua.set(m,g); }); });
    nhom.push(g); nhomCua.set(s,g); });
  // cụm chỉ xỏ trục qua lỗ tròn (ổ đỡ) của đúng MỘT trục, không dính thân: đi theo trục đó; xỏ ≥ 2 trục thì để yên
  cums.forEach(c=>{ if(c===than||laTai(c)||nhomCua.has(c[0])) return; const gs=nhom.filter(g=>c.some(m=>ke.get(g.truc).has(m)));
    if(gs.length===1) c.forEach(m=>{ gs[0].phan.push(m); nhomCua.set(m,gs[0]); }); });
  // bánh răng quay tự do (cắm chốt tròn, hoặc bánh răng hồng trên trục): nhóm riêng, quay theo bánh ăn khớp
  cums.forEach(c=>{ if(c===than||laTai(c)||nhomCua.has(c[0])||!c.some(laQuay)) return;
    const r=c.find(laQuay); let ax=null;
    for(const m of c) for(const y of ke.get(m)) if(XN.laChot(y)){ const t=truc.get(y); ax={c:t.c.clone(),d:t.d.clone().normalize()}; break; }
    if(!ax){ const t=chots.filter(laTruc).map(s=>truc.get(s)).find(t=>trenTruc(r,t)); if(t) ax={c:t.c.clone(),d:t.d.clone().normalize()}; }
    if(!ax) return; const g={truc:null,c:ax.c,d:ax.d,phan:c.slice(),khoa:false,tu:true}; c.forEach(m=>nhomCua.set(m,g)); nhom.push(g); });
  // motor: lỗ ra trục = lỗ của motor mà một trục xuyên qua (thẳng hàng)
  const loRa=o=>{ const a=XN.loTG(o), r=a.filter(l=>{ const p=l.h.p, x=Math.abs(p.x!==undefined?p.x:p[0]), z=Math.abs(p.z!==undefined?p.z:p[2]); return x>84&&x<93&&z<2; }); if(r.length) return r; if(!a.length&&!o.children[0]) return a; o.updateMatrixWorld(true); const M=o.children[0].matrixWorld; return a.concat([{p:V(0,26,0).applyMatrix4(M),a:V(0,1,0).transformDirection(M),h:{depth:16},o}]); };   // motor chỉ truyền lực qua lỗ ra trục (lỗ vuông ở hàng giữa, cuối mặt motor); trục xỏ lỗ khác thì quay tự do
  const motors=tat.filter(o=>ten(o)==='Motor').map(o=>({o,ls:loRa(o),ra:null,u:XN.dirWorld(o,V(0,1,0)).normalize()}));
  motors.forEach(m=>{ nhom.forEach(g=>{ if(!g.truc||g.khoa) return; const t=truc.get(g.truc);
      for(const l of m.ls){ const w=l.p.clone().sub(t.c), x=w.dot(t.d); w.addScaledVector(t.d,-x);
        if(w.length()<2.2&&Math.abs(l.a.dot(t.d))>.98&&Math.abs(x)<t.h+l.h.depth/2+2){
          if(!m.ra){ m.ra=l; m.u=l.a.clone(); }
          if(g.motor&&g.motor!==m) g.khoa=true; g.motor=m; g.tt=true; g.k=Math.sign(g.d.dot(m.u))||1; break; } } }); });
  // bánh răng ăn khớp
  const rangCua=g=>g.phan.filter(laRang).map(o=>({o,T:RANG[ten(o)],c:tam(o)}));
  const khop=[];
  for(let i=0;i<nhom.length;i++) for(let j=i+1;j<nhom.length;j++){ const A=nhom[i], B=nhom[j];
    if(Math.abs(A.d.dot(B.d))<.1){ // hai bánh răng vuông góc (ăn khớp kiểu vương miện)
      rangCua(A).forEach(a=>rangCua(B).forEach(b=>{ const w=b.c.clone().sub(a.c), Ra=BUOC_RANG*a.T, Rb=BUOC_RANG*b.T;
        const wa=Math.abs(w.dot(A.d)), wb=Math.abs(w.dot(B.d)), wc=Math.abs(w.dot(A.d.clone().cross(B.d)));
        if(wc<6&&wa>Rb-4&&wa<Rb+7&&wb>Ra-4&&wb<Ra+7){ const rA=w.clone().addScaledVector(A.d,-w.dot(A.d)).normalize().multiplyScalar(Ra), P=a.c.clone().add(rA), rB=P.clone().sub(b.c);
          const vA=A.d.clone().cross(rA), vB=B.d.clone().cross(rB); const sg=Math.sign(vA.dot(vB))||1; khop.push({A,B,ti:sg*(a.T/b.T)}); } }));
      continue; }
    if(Math.abs(A.d.dot(B.d))<.99) continue;
    rangCua(A).forEach(a=>rangCua(B).forEach(b=>{ const w=b.c.clone().sub(a.c), x=w.dot(A.d); w.addScaledVector(A.d,-x);
      if(Math.abs(x)<3.5&&Math.abs(w.length()-BUOC_RANG*(a.T+b.T))<2.6) khop.push({A,B,ti:-(a.T/b.T)*Math.sign(A.d.dot(B.d))}); })); }
  // dây thun / dây Rope quấn qua hai pulley (bản lắp không vẽ dây): đúng hai nhóm có vành bánh không lốp, trục song song, không chạm đất
  { const zDay=Math.min(...tat.map(o=>hop(o).min.z));
    const vanh=g=>g.phan.filter(o=>/^Vành bánh/.test(ten(o))&&hop(o).min.z-zDay>3);
    const pl=nhom.filter(g=>!g.khoa&&!g.phan.some(o=>/^(Lốp|Bánh xe)/.test(ten(o)))&&vanh(g).length);
    if(!PT.day.length&&pl.length===2&&Math.abs(pl[0].d.dot(pl[1].d))>.99&&!khop.some(e=>pl.includes(e.A)&&pl.includes(e.B))){
      const [A,B]=pl, a=vanh(A)[0], b=vanh(B)[0], ban=(o,d)=>{ const h=hop(o), s=h.getSize(V()); return (s.x+s.y+s.z-Math.abs(s.dot(d)))/4; };
      const w=tam(b).clone().sub(tam(a)); w.addScaledVector(A.d,-w.dot(A.d)); const rA=ban(a,A.d), rB=ban(b,B.d);
      if(w.length()>rA+rB+4) khop.push({A,B,ti:(rA/rB)*Math.sign(A.d.dot(B.d)),day:true}); } }
  // lan truyền tốc độ từ motor qua bánh răng (chạy lại sau khi thêm khớp dây)
  const lanTruyen=()=>{ nhom.forEach(g=>{ if(!g.tt){ g.k=undefined; if(!g.khoaRang) g.khoa=false; g.motor=undefined; } });
    nhom.filter(g=>g.motor&&!g.khoa).forEach(g0=>{ const st=[g0]; while(st.length){ const g=st.pop();
      khop.forEach(e=>{ let h=null,k=null; if(e.A===g){ h=e.B; k=g.k*e.ti; } else if(e.B===g){ h=e.A; k=g.k/e.ti; } if(!h||h.khoa) return;
        if(h.k===undefined){ h.k=k; h.motor=g0.motor; st.push(h); } else if(Math.abs(h.k-k)>1e-6||h.motor!==g0.motor) h.khoa=true; }); } }); };
  nhom.forEach(g=>{ if(g.khoa) g.khoaRang=true; });
  lanTruyen();
  // mặt đất của robot (không tính giỏ treo / con trượt theo dây)
  const z0=Math.min(...tat.filter(o=>!tai.has(o)).map(o=>hop(o).min.z));
  const coDay=coCauDay(PT,{tat,ten,nhom,nhomCua,khop,z0,lanTruyen});
  // bánh xe chạm đất
  const zRang=Math.min(1e9,...nhom.filter(g=>g.motor).flatMap(g=>g.phan).filter(laRang).map(o=>hop(o).min.z));   // xe chạy bằng bánh răng (cong.banhRang): bánh răng gắn motor
  const banh=[];
  nhom.forEach(g=>{ g.phan.filter(o=>(LA_BANH.test(ten(o))||((window.__congBai||{}).banhRang&&g.motor&&laRang(o)))&&!tai.has(o)).forEach(o=>{ const b=hop(o); if(b.min.z-(LA_BANH.test(ten(o))?z0:zRang)>2) return;
      const c=tam(o), R=(c.z-b.min.z); if(banh.some(x=>x.g===g&&x.c.distanceTo(c)<3)) return;
      banh.push({g,o,c,R}); }); });
  const thietBi={brain, eye:tat.filter(o=>ten(o)==='Mắt (Eye)'), bumper:tat.filter(o=>ten(o)==='LED Bumper'), magnet:tat.filter(o=>ten(o)==='Nam châm điện (Electromagnet)')};
  const lk=(window.__congBai||{}).khop?timKhop({tat,ten,ke,truc,nhom,nhomCua,motors,laTruc,laRang,banh}):null;
  return {tat,ten,than,nhom,nhomCua,motors,khop,banh,z0,thietBi,tai,day:coDay,lk};
}

// Cơ cấu dây: (1) dây nối hai nhóm quay (bánh 24 ↔ ròng rọc) → quay theo nhau như dây đai;
// (2) dây treo tải / kéo con trượt qua ròng rọc: ròng rọc quay → tải đi dọc dây (hoặc dọc thanh ray) một đoạn = bán kính × góc;
// ròng rọc không có dây nối về motor trong bản lắp → dây cuốn quanh trục motor gần nhất (cùng phương, ≤ 90 mm) — bản lắp không vẽ đoạn này.
function coCauDay(PT,R){ const {ten,nhom,nhomCua,khop,z0,lanTruyen}=R, kq={co:[],ve:[]};
  if(!PT.day.length) return kq;
  const nhomCuaDau=ds=>{ for(const o of ds){ const g=nhomCua.get(o); if(g&&(LA_BANH.test(ten(o))||RANG[ten(o)]!==undefined||/^Chốt/.test(ten(o)))) return g; } return null; };
  // các phần của tải nối nhau bằng dây (móc + 4 dây + giỏ) gộp thành một tải đi cùng nhau
  const goc=new Map(PT.taiCum.map(c=>[c,c])), re=c=>{ while(goc.get(c)!==c) c=goc.get(c); return c; };
  const cumTai=ds=>{ for(const o of ds) if(PT.tai.has(o)) return PT.taiCum.find(c=>c.includes(o)); return null; };
  PT.day.forEach(d=>{ const a=cumTai(d.ga), b=cumTai(d.gb); if(a&&b) goc.set(re(a),re(b)); });
  const gop=new Map(); PT.taiCum.forEach(c=>{ const r=re(c); if(!gop.has(r)) gop.set(r,[]); gop.get(r).push(...c); });
  const taiCua=ds=>{ const c=cumTai(ds); return c?gop.get(re(c)):null; };
  const rTruc=(g,E)=>{ const w=E.clone().sub(g.c); w.addScaledVector(g.d,-w.dot(g.d)); return w.length(); };
  const vanh=g=>g.phan.find(o=>/^Vành bánh/.test(ten(o)));
  const banKinh=g=>{ const o=vanh(g)||g.phan.find(o=>RANG[ten(o)]!==undefined); if(!o) return 5; const s=hop(o).getSize(V()); return (s.x+s.y+s.z-Math.abs(s.dot(g.d)))/4; };
  const tamVanh=g=>{ const o=vanh(g); return o?tam(o):g.c.clone(); };
  const tuDo=g=>!g.tt&&g.k===undefined&&!!vanh(g)&&!g.phan.some(o=>/^(Lốp|Bánh xe)/.test(ten(o)));
  const gan=(A,B,g)=>{ const ab=B.clone().sub(A), t=Math.max(0,Math.min(1,g.clone().sub(A).dot(ab)/(ab.lengthSq()||1))); return A.clone().addScaledVector(ab,t); };
  const rongRocGan=(A,B,tru)=>{ let best=null; nhom.forEach(g=>{ if(g===tru||!vanh(g)) return; const c=tamVanh(g), k=gan(A,B,c).distanceTo(c); if(k<=60&&(!best||k<best.k)) best={k,g}; }); return best&&best.g; };
  const quayTheo=(g,ds,E)=>(ds[0]&&/^Chốt/.test(ten(ds[0]))&&rTruc(g,E)>3)?g:null;   // đầu dây buộc chốt lệch tâm: quay cùng bánh; dây quấn vành: điểm tiếp xúc đứng yên
  const daiDuoc=(D,g)=>khop.push({A:D,B:g,ti:Math.sign(D.d.dot(g.d))||1,day:true});
  const dsTai=[];
  PT.day.forEach(d=>{ const ga=nhomCuaDau(d.ga), gb=nhomCuaDau(d.gb), ta=taiCua(d.ga), tb=taiCua(d.gb);
    if(ta&&tb){ kq.ve.push({a:{tai:ta,p:d.A},b:{tai:tb,p:d.B}}); return; }   // dây treo giữa hai phần của tải (4 dây giỏ)
    if(ga&&gb&&ga!==gb){ const rA=Math.max(4,rTruc(ga,d.A)), rB=Math.max(4,rTruc(gb,d.B)); khop.push({A:ga,B:gb,ti:(rA/rB)*(Math.sign(ga.d.dot(gb.d))||1),day:true});
      kq.ve.push({a:{g:quayTheo(ga,d.ga,d.A),p:d.A},b:{g:quayTheo(gb,d.gb,d.B),p:d.B}}); return; }
    if(ta||tb){ const T=ta||tb, EL=ta?d.A:d.B, EK=ta?d.B:d.A, gK=ta?gb:ga; let p=gK||rongRocGan(EL,EK,null);
      if(!p){ kq.ve.push({a:{tai:T,p:EL},b:{p:EK}}); return; }
      dsTai.push({T,EL,EK,p,coDau:!!gK}); return; }
    if(ga||gb){ const g=ga||gb, E=ga?d.A:d.B, F=ga?d.B:d.A, p=rongRocGan(E,F,g);   // dây buộc chốt trên bánh răng, đầu kia vắt qua ròng rọc
      if(p){ const rA=Math.max(4,rTruc(g,E)), rB=banKinh(p); khop.push({A:g,B:p,ti:(rA/rB)*(Math.sign(g.d.dot(p.d))||1),day:true}); kq.ve.push({a:{g:quayTheo(g,ga?d.ga:d.gb,E),p:E},b:{p:gan(E,F,tamVanh(p)).clone().sub(tamVanh(p)).setLength(rB).add(tamVanh(p))}}); return; }
      kq.ve.push({a:{g:quayTheo(g,ga?d.ga:d.gb,E),p:E},b:{p:F}}); return; }
    kq.ve.push({a:{p:d.A},b:{p:d.B}}); });
  lanTruyen();
  // ròng rọc tải chưa có motor kéo: dây cuốn vào trục motor gần nhất cùng phương
  dsTai.forEach(t=>{ if(!tuDo(t.p)) return; const c=tamVanh(t.p); let best=null;
    nhom.forEach(D=>{ if(D===t.p||D.k===undefined||D.khoa||Math.abs(D.d.dot(t.p.d))<.98) return; const w=D.c.clone().sub(c); w.addScaledVector(t.p.d,-w.dot(t.p.d)); const k=w.length(); if(k<=90&&(!best||k<best.k)) best={k,D}; });
    if(best){ daiDuoc(best.D,t.p); t.cuon=best.D; } });
  lanTruyen();
  // tải: hướng đi, bán kính cuốn, chiều, giới hạn
  dsTai.forEach(t=>{ const p=t.p, c=tamVanh(p), r=t.coDau?Math.max(4,rTruc(p,t.EK)):banKinh(p), cd=t.coDau?t.EK:gan(t.EL,t.EK,c);
    const truot=t.T.find(o=>LA_TRUOT.test(ten(o))); let w, lo, hi;
    const ray=truot?R.tat.filter(o=>LA_RAY.test(ten(o))&&!PT.tai.has(o)&&hop(o).distanceToPoint(tam(truot))<12):[];
    for(let them=true;them&&ray.length;){ them=false; R.tat.forEach(o=>{ if(LA_RAY.test(ten(o))&&!PT.tai.has(o)&&!ray.includes(o)&&ray.some(x=>hop(x).clone().expandByScalar(3).intersectsBox(hop(o)))){ ray.push(o); them=true; } }); }   // các thanh ray nối dài
    const hb=ds=>{ const B=new THREE.Box3(); ds.forEach(o=>B.union(hop(o))); return B; }, BT=hb(t.T);
    if(ray.length){ const BR=hb(ray), s=BR.getSize(V()), k=s.x>=s.y&&s.x>=s.z?'x':s.y>=s.z?'y':'z'; w=V(); w[k]=1; if(cd.clone().sub(t.EL).dot(w)<0) w.negate();
      const pr=B=>[Math.min(B.min.dot(w),B.max.dot(w)),Math.max(B.min.dot(w),B.max.dot(w))], [r0,r1]=pr(BR), [s0,s1]=pr(hop(truot));
      lo=r0-s0; hi=Math.min(r1-s1, cd.clone().sub(t.EL).dot(w)-8); }
    else { w=cd.clone().sub(t.EL); const L=w.length(); w.normalize(); lo=w.z>.2?-(BT.min.z-z0)/w.z:-150; hi=L-15; }
    { const H=truot?hop(truot):new THREE.Box3(t.EL,t.EL), dinh=Math.max(...[0,1,2,3,4,5,6,7].map(i=>V(i&1?H.max.x:H.min.x,i&2?H.max.y:H.min.y,i&4?H.max.z:H.min.z).dot(w)));   // chỗ buộc dây (con trượt) không vượt quá mép dưới ròng rọc
      hi=Math.min(hi,c.dot(w)-r-dinh-3); }
    hi=Math.max(0,hi); lo=Math.min(0,lo);
    const n=p.d.clone().cross(w).normalize(), sd=Math.sign(t.EL.clone().sub(c).dot(n))||1, P=c.clone().addScaledVector(n,sd*r);
    const s=(Math.sign(p.k)||1)*(hi>=-lo?1:-1);   // quy ước: motor quay TIẾN (forward) đưa tải về phía còn nhiều chỗ đi (tải đang ở dưới → kéo lên; đang ở trên → thả xuống)
    kq.co.push({tai:t.T,p,r,s,w,lo,hi});
    kq.ve.push({a:{tai:t.T,p:t.EL},b:{p:P}});
    if(t.cuon){ const D=t.cuon, w2=c.clone().sub(D.c); w2.addScaledVector(D.d,-w2.dot(D.d)); const P2=c.clone().addScaledVector(n,-sd*r);
      kq.ve.push({a:{p:P2},b:{p:D.c.clone().addScaledVector(D.d,c.clone().sub(D.c).dot(D.d))}}); } });
  return kq; }


// tư thế nằm yên: robot chỉ chạm đất ở 1–2 điểm thì ngả theo trọng tâm cho tới khi đứng vững
const KHOI_LUONG={'Brain':45,'Pin':25,'Motor':30,'Mắt (Eye)':8,'LED Bumper':8,'Nam châm điện (Electromagnet)':12};   // gam, ước lượng
function tuTheNam(tat){
  const pts=[], com=V(); let mTong=0;
  tat.forEach(o=>{ o.updateMatrixWorld(true); const n=XN.ten(o); const b=hop(o), sz=b.getSize(V());
    let m=KHOI_LUONG[n]; for(const k in KHOI_LUONG) if(m===undefined&&n.startsWith(k)) m=KHOI_LUONG[k]; if(m===undefined) m=Math.min(15,sz.x*sz.y*sz.z*.25*1.05e-3);
    com.addScaledVector(b.getCenter(V()),m); mTong+=m;
    const tb=laTB(o), Bc=tb?thanCucBo(o).clone().expandByScalar(1):null, inv=tb?new THREE.Matrix4().copy(o.matrixWorld).invert():null;
    o.traverse(me=>{ if(!me.isMesh||me.userData.anChon||!me.geometry||!me.geometry.attributes.position) return; const pa=me.geometry.attributes.position, st=Math.max(1,Math.floor(pa.count/160));
      for(let i=0;i<pa.count;i+=st){ const w=V(pa.getX(i),pa.getY(i),pa.getZ(i)).applyMatrix4(me.matrixWorld); if(tb&&!Bc.containsPoint(w.clone().applyMatrix4(inv))) continue; pts.push(w); } }); });
  com.multiplyScalar(1/mTong);
  const Q=new THREE.Quaternion(), tr=V();
  const apDung=(q,piv)=>{ pts.forEach(p=>p.sub(piv).applyQuaternion(q).add(piv)); com.sub(piv).applyQuaternion(q).add(piv);
    Q.premultiply(q); tr.sub(piv).applyQuaternion(q).add(piv); };
  const haThap=()=>{ const z=Math.min(...pts.map(p=>p.z)); pts.forEach(p=>p.z-=z); com.z-=z; tr.z-=z; };
  haThap();
  for(let vong=0;vong<4;vong++){
    const S=pts.filter(p=>p.z<.6); if(!S.length) break;
    // bao lồi các điểm chạm (2D)
    const P2=S.map(p=>[p.x,p.y]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
    const lo=[],up=[]; P2.forEach(p=>{ while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0) lo.pop(); lo.push(p); });
    P2.slice().reverse().forEach(p=>{ while(up.length>1&&cr(up[up.length-2],up[up.length-1],p)<=0) up.pop(); up.push(p); });
    const H=lo.slice(0,-1).concat(up.slice(0,-1)); const c=[com.x,com.y];
    let trong=H.length>=3; if(trong) for(let i=0;i<H.length;i++){ if(cr(H[i],H[(i+1)%H.length],c)<-1){ trong=false; break; } }
    if(trong) break;
    // điểm gần trọng tâm nhất trên bao lồi → trục ngả
    let best=null; const segs=H.length===1?[[H[0],H[0]]]:H.map((a,i)=>[a,H[(i+1)%H.length]]);
    segs.forEach(([a,b])=>{ const dx=b[0]-a[0], dy=b[1]-a[1], L2=dx*dx+dy*dy; const t=L2?Math.max(0,Math.min(1,((c[0]-a[0])*dx+(c[1]-a[1])*dy)/L2)):0;
      const q=[a[0]+t*dx,a[1]+t*dy], d=Math.hypot(c[0]-q[0],c[1]-q[1]); if(!best||d<best.d) best={d,q,a,b,t}; });
    // khối lượng chi tiết chỉ là ước lượng: chân đế có diện tích (≥3 điểm không thẳng hàng) thì trọng tâm lệch ra ngoài dưới 15 mm vẫn coi là đứng vững
    let dt2=0; for(let i=0;i<H.length;i++){ const a=H[i], b=H[(i+1)%H.length]; dt2+=a[0]*b[1]-a[1]*b[0]; }
    if(!best||best.d<(Math.abs(dt2)/2>400?15:3)) break;
    const n=V(c[0]-best.q[0],c[1]-best.q[1],0).normalize(), piv=V(best.q[0],best.q[1],0);
    let ax=(best.t>0&&best.t<1)?V(best.b[0]-best.a[0],best.b[1]-best.a[1],0).normalize():Z.clone().cross(n).normalize();
    if(ax.clone().cross(n).z>0) ax.negate();   // quay để phía trọng tâm hạ xuống
    const nn=Z.clone().cross(ax).negate();       // hướng ngang phía trọng tâm, vuông góc trục
    let th=Math.PI/2; pts.forEach(p=>{ const w=p.clone().sub(piv), r=w.dot(nn); if(r>.5&&p.z>.6){ const g=Math.atan2(p.z,r); if(g<th) th=g; } });
    apDung(new THREE.Quaternion().setFromAxisAngle(ax,th),piv); haThap();
  }
  return {Q,tr};
}
function voiTuThe(tat,T,f){ const cu=tat.map(o=>[o.position.clone(),o.quaternion.clone()]);
  tat.forEach(o=>{ o.position.applyQuaternion(T.Q).add(T.tr); o.quaternion.premultiply(T.Q); o.updateMatrixWorld(true); });
  try{ return f(); } finally{ tat.forEach((o,i)=>{ o.position.copy(cu[i][0]); o.quaternion.copy(cu[i][1]); o.updateMatrixWorld(true); }); } }

// =====================================================================================
// 2. KHUNG ROBOT, ĐỘNG HỌC
// =====================================================================================
function giai3(A,b){ // giải A x = b (3x3) bằng Cramer, có điều chỉnh nhỏ
  const a=A.map(r=>r.slice()); for(let i=0;i<3;i++) a[i][i]+=1e-6;
  const d=m=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  const D=d(a); if(Math.abs(D)<1e-12) return [0,0,0];
  return [0,1,2].map(k=>{ const m=a.map((r,i)=>r.map((v,j)=>j===k?b[i]:v)); return d(m)/D; }); }

function dungRobot(P,daoDau){
  // trục robot: tiến F vuông góc trục bánh xe (nằm ngang); gốc = tâm các điểm chạm đất của bánh có motor
  const banhMotor=P.banh.filter(b=>b.g.motor&&b.g.k!==undefined&&!b.g.khoa);
  let F=null;
  const bx=(banhMotor[0]||P.banh[0]);
  if(bx){ const a=bx.g.d.clone(); a.z=0; if(a.length()>.3){ a.normalize(); F=V(-a.y,a.x,0); } }
  if(!F) F=V(1,0,0);
  const bThan=new THREE.Box3(); P.tat.forEach(o=>bThan.union(hop(o)));
  let O=banhMotor.length?banhMotor.reduce((s,b)=>s.add(V(b.c.x,b.c.y,0)),V()).multiplyScalar(1/banhMotor.length):bThan.getCenter(V()).setZ(0);
  // đầu xe về phía Eye (nếu Eye nhìn ngang) hoặc phía có Brain lệch ra; cho phép đảo tay
  const eye=P.thietBi.eye[0];
  if(eye){ const d=tam(eye).sub(O); if(Math.abs(d.dot(F))>5&&d.dot(F)<0) F.negate(); }
  else { const d=bThan.getCenter(V()).sub(O); if(d.dot(F)<0) F.negate(); }   // không có Eye: đầu xe về phía thân robot
  if(daoDau) F.negate();
  O.z=P.z0;
  const L=Z.clone().cross(F);
  const M=new THREE.Matrix4().makeBasis(F,L,Z).setPosition(O), Mi=M.clone().invert();
  const vaoL=p=>p.clone().applyMatrix4(Mi), huongL=d=>d.clone().transformDirection(Mi);
  // bánh xe trong khung robot
  const banh=P.banh.map(b=>{ const c=vaoL(b.c), a=huongL(b.g.d); const t=a.clone().cross(Z); const n=t.length();
    return {g:b.g,r:[c.x,c.y],R:b.R,t:n>1e-6?[t.x/n,t.y/n]:[0,0],sin:n,an:[a.x,a.y].map(v=>v/(Math.hypot(a.x,a.y)||1)),motor:b.g.motor||null,k:b.g.k}; });
  return {M,Mi,vaoL,huongL,F,L,O,banh};
}

// vận tốc robot (khung robot) từ tốc độ góc các nhóm: wNhom(g) rad/s
function vanToc(K,wNhom){
  const A=[[0,0,0],[0,0,0],[0,0,0]], b=[0,0,0];
  const them=(row,val,w)=>{ for(let i=0;i<3;i++){ for(let j=0;j<3;j++) A[i][j]+=w*row[i]*row[j]; b[i]+=w*row[i]*val; } };
  let co=false;
  K.banh.forEach(B=>{ const [x,y]=B.r, [tx,ty]=B.t, [ax,ay]=B.an;
    const w=wNhom(B.g);
    them([ax,ay,-y*ax+x*ay],0,w===null?.03:1);   // không trượt ngang (bánh tự do trượt được một chút)
    if(w===null) return; co=true;
    them([tx,ty,-y*tx+x*ty],w*B.R*B.sin,1); });
  if(!co) return [0,0,0];
  return giai3(A,b);
}

// =====================================================================================
// 3. SA BÀN (đề mẫu + tự vẽ)
// =====================================================================================
const DE={
  de1:{ten:'Đề 1 · Thu gom & nâng hàng (6 × 4 ô)',o:300,c:6,h:4,start:{c:1,r:4,huong:0},
    omau:[{c:6,r:4,m:'blue'},{c:6,r:1,m:'green'},{c:1,r:1,m:'yellow'}],
    tuong:[{x1:1,y1:2,x2:1,y2:4},{x1:4,y1:0,x2:4,y2:3}],
    vach:[], vat:[{loai:'kien',c:1,r:1,m:'red'}],
    ghi:'START ô (1,4) quay lên KHO HÀNG ô vàng (1,1). Chở kiện tới ô XANH DƯƠNG (6,4), không chạm tường, rồi về START. Ô 300 mm.'},
  de2:{ten:'Đề 2 · Đường đua tốc độ (8 × 3 ô)',o:300,c:8,h:3,start:{c:1,r:2,huong:90},
    omau:[{c:1,r:1,m:'green'},{c:1,r:2,m:'green'},{c:1,r:3,m:'green'}],
    tuong:[], vach:[{x1:7,y1:0,x2:7,y2:3,m:'red'}], vat:[],
    ghi:'Robot đứng trên vạch xanh lá, Eye ở mũi xe nhìn xuống sàn. Thấy xanh lá thì chạy, thấy vạch đỏ thì dừng, in thời gian. Ô 300 mm.'},
  bayct:{ten:'Đề · Bẫy côn trùng (3 × 3 ô)',bai:'rob12-bai01',o:300,c:3,h:3,omau:[{c:2,r:2,m:'green'}],tuong:[],vach:[],vat:[],
    moi:{lich:[2,7,12,17,22],giu:1.5,dat:4},
    ghi:'Côn trùng sẽ bay tới đậu lên LED Bumper 5 lần. Nó đậu là nút bị bấm: khép càng (Motor3) thật nhanh để bắt, bật đèn ĐỎ; rồi mở càng ra, bật đèn XANH chờ con tiếp theo. Càng đang khép thì côn trùng không đậu. Bắt được ≥ 4/5 con là đạt.'},
  trong:{ten:'Sa bàn trống (4 × 4 ô)',o:300,c:4,h:4,start:{c:1,r:4,huong:0},omau:[],tuong:[],vach:[],vat:[],ghi:'Sa bàn trống — bấm ✏️ Sửa sa bàn để tự vẽ.'}
};
// sa bàn riêng của bài: btvn/<bài>/sa-ban.json = {de:[{ten,o,c,h,start,omau,tuong,vach,vat,ghi}, …]} (mohinh/sa-ban-bai.py sinh)
// nạp một lần trước khi mở sa bàn; các đề của bài đứng đầu danh sách, đề chung (Đề 1, Đề 2, Sa bàn trống) vẫn giữ phía sau
let napDeBai=null;
function taiDeBai(){
  if(!napDeBai) napDeBai=fetch('sa-ban.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(j=>{
    if(j&&j.cong) window.__congBai=j.cong; if(!j||!Array.isArray(j.de)||!j.de.length) return;
    const cu=Object.entries(DE); Object.keys(DE).forEach(k=>{ delete DE[k]; });
    j.de.forEach((d,i)=>{ DE['bai'+(i+1)]={...d,rieng:1}; });
    cu.forEach(([k,v])=>{ DE[k]=v; });
  }).catch(()=>{});
  return napDeBai;
}
// chương trình, tên dự án, sa bàn tự vẽ lưu trên máy theo từng bài và từng em (window.__em do xuong.js đặt trong trang làm bài của LMS).
// v1 = khoá chung cũ của cả máy: chỉ đọc khi mở ngoài LMS, vì không biết của em nào.
const EM=window.__em||'', BAI_LUU=location.pathname.replace(/^.*?\/btvn\//,'/')+EM;
const KHOA_SB='zero1.saban.tuve.v1'+EM, KHOA_KHOI='zero1.saban.khoi.v2:'+BAI_LUU, KHOA_TEN='zero1.saban.ten.v2:'+BAI_LUU, KHOA_KHOI_CU=EM?'':'zero1.saban.khoi.v1';
const doc=k=>{ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } };
const ghiLS=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
const sao=o=>JSON.parse(JSON.stringify(o));

// =====================================================================================
// 4. GIAO DIỆN — bố cục quen thuộc như VEXcode GO
// =====================================================================================
let NN=(()=>{ try{ return localStorage.getItem('zero1.saban.nn')||'en'; }catch(e){ return 'en'; } })();
const CHU={
  en:{file:'File',moi:'New',moTep:'Open',luuTep:'Save to your device',undo:'UNDO',redo:'REDO',start:'START',step:'STEP',stop:'STOP',devices:'Devices',monitor:'Monitor',sensors:'Sensors',vars:'Variables',console:'Console',clear:'CLEAR',copy:'COPY TO CLIPBOARD',errors:'Errors',code:'Code',field:'Playground',duAn:'My Project',daLuu:'Saved',help:'Help',ve:'Workshop',khongCho:'and don\'t wait',xuongHang:'and set cursor to next row',taoBien:'Make a Variable',tenBien:'New variable name:',suKienMoi:'New event',tenSuKien:'New event name:',
    tb:'Devices are found automatically from the robot you built.',daoDau:'↻ Swap robot front',chuaCo:'The robot has no Motor, Eye, LED Bumper or Electromagnet yet.',canhBao:'block(s) not attached to an Events block',khongLoi:'No errors',luuOK:'Project saved to your device.',moOK:'Project opened.',moLoi:'This file is not a project.'},
  vi:{file:'Tài liệu',moi:'Mới',moTep:'Mở',luuTep:'Lưu về máy',undo:'HOÀN TÁC',redo:'LÀM LẠI',start:'BẮT ĐẦU',step:'BƯỚC CHÂN',stop:'DỪNG LẠI',devices:'Thiết bị',monitor:'Giám sát',sensors:'Cảm biến',vars:'Biến số',console:'Bảng điều khiển',clear:'XÓA',copy:'SAO CHÉP',errors:'Lỗi',code:'Mã số',field:'Sa bàn',duAn:'Dự án của em',daLuu:'Đã lưu',help:'Trợ giúp',ve:'Xưởng',khongCho:'và không chờ',xuongHang:'và đặt con trỏ đến hàng tiếp theo',taoBien:'Tạo một biến',tenBien:'Tên biến mới:',suKienMoi:'Sự kiện mới',tenSuKien:'Tên sự kiện mới:',
    tb:'Sa bàn tự nhận thiết bị từ robot em lắp.',daoDau:'↻ Đổi đầu xe',chuaCo:'Robot chưa có Motor, Mắt, LED Bumper hay Nam châm điện.',canhBao:'khối chưa gắn vào khối Sự kiện',khongLoi:'Không có lỗi',luuOK:'Đã lưu dự án về máy.',moOK:'Đã mở dự án.',moLoi:'Tệp này không phải dự án.'}
};
const T=k=>(CHU[NN]&&CHU[NN][k])||CHU.en[k]||k;
const svg=(p,vb='0 0 24 24')=>`<svg viewBox="${vb}" aria-hidden="true">${p}</svg>`;
const IC={
  undo:svg('<path d="M9 6L4 11l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 11h10a5 5 0 010 10h-3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  redo:svg('<path d="M15 6l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 11H10a5 5 0 000 10h3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  play:svg('<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor"/>'),
  step:svg('<path d="M4 4.5l11 7.5-11 7.5z" fill="currentColor"/><rect x="16.5" y="4.5" width="3.2" height="15" fill="currentColor"/>'),
  stop:svg('<rect x="5" y="5" width="14" height="14" rx="1.5" fill="currentColor"/>'),
  brain:svg('<rect x="4" y="3" width="16" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7" y="12" width="2.4" height="5" fill="currentColor"/><rect x="10.8" y="12" width="2.4" height="5" fill="currentColor"/><rect x="14.6" y="12" width="2.4" height="5" fill="currentColor"/><circle cx="12" cy="7.5" r="1.6" fill="currentColor"/>'),
  gauge:svg('<path d="M3.5 17a8.5 8.5 0 0117 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M12 17l4-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17" r="1.8" fill="currentColor"/>'),
  help:svg('<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.3 9.4a2.8 2.8 0 115 1.7c-.9.7-1.8 1.2-1.8 2.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12.5" cy="17" r="1.2" fill="currentColor"/>'),
  globe:svg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
  khoi:svg('<rect x="2" y="4" width="13" height="7" rx="2" fill="currentColor"/><rect x="5" y="13" width="17" height="7" rx="2" fill="currentColor" opacity=".75"/>'),
  sanb:svg('<rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="currentColor" stroke-width="1.3"/>'),
  ve:svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  dong:svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>')
};
const CSS=`
#sb[hidden],#sb [hidden]{display:none!important}
#sb{position:fixed;inset:0;z-index:50;background:#fff;display:flex;flex-direction:column;font-family:Roboto,'Open Sans',Arial,sans-serif;color:#1F2020}
#sb .vx-top svg,#sb .vx-mh svg,#sb .vx-tbi svg{width:20px;height:20px;display:block}
#sb .vx-top{height:50px;flex:none;display:flex;align-items:stretch;background:#0875E2;color:#fff;user-select:none;overflow:hidden}
#sb .vx-ve{background:#065fba;border:0;color:#fff;display:flex;align-items:center;gap:4px;padding:0 12px 0 6px;font:700 15px 'Barlow Condensed',Roboto,Arial;letter-spacing:.3px;cursor:pointer;white-space:nowrap}
#sb .vx-ve b{font:400 17px 'Paytone One',Arial;letter-spacing:.4px;margin-left:4px}
#sb .vx-nn{position:relative;display:flex;align-items:center;gap:3px;padding:0 8px;cursor:pointer;background:none;border:0;color:#fff;font:12px Roboto}
#sb .vx-menu{background:none;border:0;color:#fff;font:13px Roboto,Arial;padding:0 10px;cursor:pointer}
#sb .vx-menu:hover,#sb .vx-nut:not(:disabled):hover,#sb .vx-nn:hover{background:rgba(255,255,255,.14)}
#sb .vx-nut{background:none;border:0;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:0 8px;font:700 9px Roboto,Arial;letter-spacing:.2px;cursor:pointer;min-width:52px;white-space:nowrap}
#sb .vx-nut:disabled{opacity:.4;cursor:default}
#sb .vx-gach{width:1px;background:rgba(255,255,255,.25);margin:8px 4px}
#sb .vx-ten{align-self:center;display:flex;align-items:center;gap:8px;background:#2585ee;border-radius:5px;padding:0 10px;height:34px;margin-left:6px}
#sb .vx-ten input{background:none;border:0;color:#fff;font:14px Roboto,Arial;width:150px;outline:none}
#sb .vx-ten i{width:12px;height:12px;background:#fff;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
#sb .vx-luu{align-self:center;font-size:13px;opacity:.85;margin:0 12px;white-space:nowrap}
#sb .vx-sp{flex:1}
#sb .vx-dd{position:absolute;z-index:60;background:#fff;color:#1F2020;border-radius:6px;box-shadow:0 6px 24px rgba(0,0,0,.25);padding:6px 0;min-width:180px;font:14px Roboto,Arial}
#sb .vx-dd button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 16px;font:inherit;cursor:pointer;color:inherit}
#sb .vx-dd button:hover{background:#e7f1fd}
#sb .vx-dd button.on{color:#0875E2;font-weight:700}
#sb .vx-body{flex:1;display:flex;min-height:0;position:relative}
#sb .vx-trai{flex:1 1 56%;display:flex;flex-direction:column;min-width:0}
#sb .vx-tabs{height:44px;flex:none;display:flex;align-items:flex-end;gap:3px;padding:0 4px;background:#cfe3fa}
#sb .vx-tab{display:flex;align-items:center;gap:7px;padding:0 14px;height:38px;border-radius:9px 9px 0 0;background:#8ec2f7;color:#fff;font:15px Roboto,Arial;cursor:pointer;border:0}
#sb .vx-tab.on{background:#fff;color:#1c74d8}
#sb .vx-tab svg{width:24px;height:24px}
#sb .vx-code{flex:1;display:flex;min-height:0;position:relative}
#sb .vx-cat{width:64px;flex:none;background:#fff;border-right:1px solid #e1e5eb;overflow-y:auto;overflow-x:hidden;scrollbar-width:none}
#sb .vx-cat button{display:flex;flex-direction:column;align-items:center;width:100%;background:none;border:0;padding:6px 1px 5px;font:11px/1.15 Roboto,Arial;color:#575E75;cursor:pointer;gap:3px;text-align:center}
#sb .vx-cat button i{width:20px;height:20px;border-radius:50%;display:block;border:1px solid rgba(0,0,0,.18);flex:none}
#sb .vx-cat button.on{background:#e2edfb}
#sb #sbKhoi{flex:1;position:relative;min-width:0}
#sb .vx-icons{position:absolute;right:14px;top:10px;display:flex;gap:10px;z-index:4}
#sb .vx-ico{width:36px;height:36px;border-radius:6px;background:#3a8de9;border:0;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.2)}
#sb .vx-ico.on{background:#fff;color:#1c74d8;box-shadow:0 0 0 2px #3a8de9}
#sb .vx-ico svg{width:24px;height:24px}
#sb .vx-phai{flex:0 0 44%;display:flex;flex-direction:column;border-left:1px solid #c9d6e8;min-width:0;position:relative;background:#eef3f9}
#sb.mo-rong .vx-phai{display:none}
#sb .vx-sbbar{display:flex;gap:6px;align-items:center;padding:6px 8px;background:#0e4ea6;color:#fff;flex-wrap:wrap;flex:none}
#sb .vx-sbbar b{font:500 15px Roboto,Arial;margin-right:4px}
#sb .vx-sbbar button,#sb .vx-sbbar select{font:13px Roboto,Arial;border-radius:5px;border:0;background:#fff;color:#0e4ea6;padding:5px 9px;cursor:pointer;max-width:230px}
#sb .vx-sbbar button.stop{background:#E53935;color:#fff}
#sb .vx-sanw{flex:1;position:relative;min-height:0}
#sb #sbC{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#sb .sb-tt{position:absolute;left:8px;top:8px;max-width:62%;background:rgba(255,255,255,.93);border:1px solid #c8d6ea;border-radius:8px;padding:6px 9px;font-size:12px;line-height:1.45}
#sb .sb-tt.thu .tt-ghi{display:none}
#sb .sb-tt:has(.tt-cham){max-height:60%;overflow:auto}#sb .sb-tt .tt-bai{margin:4px 0}#sb .sb-tt .tt-cham{margin-top:6px;border-top:1px solid #dbe6f3;padding-top:4px}#sb .sb-tt .tt-khoi{margin:5px 0;line-height:1.7}#sb .sb-tt .tt-khoi code{display:inline-block;white-space:nowrap;line-height:1.5;background:#eaf4ff;border-radius:5px;padding:1px 6px;font:600 11px 'Open Sans',sans-serif;color:#0C2756}#sb .sb-tt .tt-cham ul{margin:3px 0 0;padding-left:2px;list-style:none}#sb .sb-tt .tt-cham li{margin:1px 0}#sb .sb-tt .tt-d{color:#6b7a90;font-size:11px}#sb .sb-tt .tt-dat{color:#1a8a3a}#sb .sb-tt .tt-chua{color:#c62828}#sb .sb-tt .tt-da{display:inline-block;margin-top:6px;padding:5px 10px;border-radius:8px;background:#0C2756;color:#fff;font-weight:700;cursor:pointer;min-height:32px;box-sizing:border-box;line-height:22px}
#sb .sb-tt .tt-nut{color:#0875E2;cursor:pointer;font-size:11.5px;margin-left:6px;white-space:nowrap}
#sb .sb-tt .vx-moi{margin-top:5px;padding:4px 7px;border-radius:6px;background:#fff4e5;border:1px solid #ffd19a;font-size:12.5px}
#sb .sb-sua{position:absolute;left:8px;bottom:8px;right:8px;background:#fff;border:1px solid #c8d6ea;border-radius:10px;padding:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px}
#sb .sb-sua button{font:12px Roboto,Arial;border:1px solid #c8d6ea;background:#fff;border-radius:6px;padding:5px 8px;cursor:pointer}
#sb .sb-sua button.on{background:#0875E2;color:#fff;border-color:#0875E2}
#sb .sb-sua input,#sb .sb-sua select{width:56px;padding:4px;border:1px solid #c8d6ea;border-radius:6px}
#sb .sb-sua select{width:auto}
#sb .sb-tb{position:absolute;left:50%;transform:translateX(-50%);bottom:12px;background:#0e4ea6;color:#fff;padding:7px 14px;border-radius:20px;font-size:13px;max-width:86%;text-align:center;pointer-events:none;opacity:0;transition:opacity .3s;z-index:7}
#sb .sb-tb.hien{opacity:1}
#sb .vx-mon{flex:0 0 40%;display:flex;flex-direction:column;background:#1559b4;min-height:0}
#sb .vx-mon.thu{flex-basis:auto}
#sb .vx-mh{display:flex;align-items:center;gap:8px;padding:7px 12px;color:#fff;font:15px Roboto,Arial;background:#0e4ea6;cursor:pointer;flex:none}
#sb .vx-mh span{flex:1}
#sb .vx-mon.thu .vx-mbody{display:none}
#sb .vx-mbody{flex:1;overflow:auto;padding:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px;align-content:start}
#sb .vx-card{background:#fff;border-radius:6px;overflow:hidden;min-width:0}
#sb .vx-card.rong{grid-column:1/-1}
#sb .vx-card>h4{margin:0;padding:7px 10px;font:500 14px Roboto,Arial;background:#8cbcff;color:#13243a}
#sb .vx-card.bien>h4{background:#ffb86b}
#sb .vx-card.con>h4{background:#fff;border-bottom:1px solid #e3e7ee}
#sb .vx-card table{width:100%;border-collapse:collapse;font:12.5px Roboto,Arial}
#sb .vx-card td{border-top:1px solid #e6eaf0;padding:4px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sb .vx-card td:first-child{border-right:1px solid #e6eaf0;width:48%;color:#3c4a5e}
#sb .vx-in{margin:8px;border:1px solid #cfd6df;border-radius:4px;min-height:70px;max-height:150px;overflow:auto;font:13px/1.45 Consolas,'Courier New',monospace;padding:5px 7px;white-space:pre-wrap;color:#000}
#sb .vx-in .red{color:#E53935}#sb .vx-in .green{color:#14a33a}#sb .vx-in .blue{color:#1c64d8}
#sb .vx-cnut{display:flex;gap:8px;padding:0 8px 8px}
#sb .vx-cnut button{border:0;border-radius:18px;background:#1c6fd1;color:#fff;font:500 12px Roboto,Arial;padding:7px 14px;cursor:pointer}
#sb .vx-pan{position:absolute;inset:0;background:#1559b4;z-index:6;display:flex;flex-direction:column}
#sb .vx-pan .vx-mh{cursor:default}
#sb .vx-pan .vx-mh button{background:none;border:0;color:#fff;cursor:pointer;padding:2px}
#sb .vx-pb{flex:1;overflow:auto;padding:6px 0}
#sb .vx-tbi{background:#e8edf4;border-radius:6px;margin:8px 10px;display:flex;align-items:center;gap:12px;padding:9px 12px;color:#1c6fd1;font:17px Roboto,Arial}
#sb .vx-tbi small{display:block;color:#4d5b70;font-size:12px;margin-top:2px}
#sb .vx-tbi .ic{width:44px;height:40px;border-radius:7px;background:#fff;border:2px solid #8ab6f0;display:flex;align-items:center;justify-content:center;color:#1c6fd1;flex:none}
#sb .vx-cong{margin-left:auto;display:flex;gap:6px}
#sb .vx-cong b{background:#1c6fd1;color:#fff;font:700 15px Roboto,Arial;border-radius:3px;padding:3px 8px}
#sb .vx-pghi{color:#dce9ff;font-size:13px;margin:8px 12px;line-height:1.5}
#sb .vx-pghi button{border:0;border-radius:18px;background:#fff;color:#1c6fd1;font:500 13px Roboto,Arial;padding:7px 14px;cursor:pointer;margin-top:6px}
#sb .vx-day{height:26px;flex:none;background:#5aa7f3;color:#0b2c55;display:flex;align-items:center;gap:10px;padding:0 10px;font:14px Roboto,Arial;cursor:pointer;user-select:none}
#sb .vx-day i{font-style:normal;display:flex;align-items:center;gap:3px}
#sb .vx-day .w{color:#7a5a00}#sb .vx-day .e{color:#9b1c1c}
#sb .vx-loi{position:absolute;left:0;right:0;bottom:26px;max-height:40%;overflow:auto;background:#fff;border-top:2px solid #5aa7f3;z-index:8;font:13px Roboto,Arial;padding:6px 12px;box-shadow:0 -4px 14px rgba(0,0,0,.12)}
#sb .vx-loi p{margin:4px 0}
#sb .blocklyMainBackground{fill:#fff!important;stroke:none!important}
#sb .blocklyFlyoutBackground{fill:#f9f9f9!important;fill-opacity:1!important}
#sb .blocklyText,#sb .blocklyDropdownText{fill:#000!important}
#sb .blocklyFlyoutLabelText{fill:#1d2733!important;font:400 20px Roboto,Arial!important}
#sb .vxH1 .blocklyFlyoutLabelText{font:700 21px Roboto,Arial!important}
#sb .blocklyToolboxDiv{display:none!important}
#sb .blocklyHighlightedConnectionPath{stroke:#0875E2}
#sb .blocklyPathSelected,#sb .blocklySelected>.blocklyPath{stroke:#ffbf00!important;stroke-width:3px!important}
#sb .blocklyHighlighted>.blocklyPath{stroke:#ffbf00!important;stroke-width:4px!important;filter:drop-shadow(0 0 4px #ffd84d)}
@media (max-width:900px){
  #sb .vx-phai{position:absolute;inset:44px 0 0 0;flex:none;display:none;z-index:40;border-left:0}
  #sb.xem-sb .vx-phai{display:flex}
  #sb .vx-luu,#sb .vx-ten{display:none}
  #sb .vx-nut{min-width:44px;padding:0 5px}
}
`;

let UI={}, scene, camera, renderer, controls, ws=null;
let ST=null;   // trạng thái mô phỏng

function taoGiaoDien(){
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  const d=document.createElement('div'); d.id='sb'; document.body.appendChild(d); UI={g:d}; window.__saBanMo=true;
  veGiaoDien();
  // 3D
  renderer=new THREE.WebGLRenderer({canvas:UI.sbC,antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.outputColorSpace=THREE.SRGBColorSpace;
  scene=new THREE.Scene(); scene.background=new THREE.Color(0xeef3f9);
  camera=new THREE.PerspectiveCamera(38,1,5,20000); camera.up.set(0,0,1);
  controls=new OrbitControls(camera,UI.sbC); controls.enableDamping=true; controls.dampingFactor=.12;
  scene.add(new THREE.HemisphereLight(0xffffff,0xb8c4d6,1.6));
  const d1=new THREE.DirectionalLight(0xffffff,1.5); d1.position.set(600,-900,1400); scene.add(d1);
  const d2=new THREE.DirectionalLight(0xffffff,.5); d2.position.set(-700,500,500); scene.add(d2);
  UI.sbC.addEventListener('pointerdown',nhanChuot); window.addEventListener('pointerup',thaChuot);
  taoKhoi();
  requestAnimationFrame(vong);
}
// phần HTML (vẽ lại được khi đổi ngôn ngữ; canvas sa bàn giữ nguyên)
function veGiaoDien(){
  const d=UI.g, cu=UI.sbC||null, cuKhoi=UI.sbKhoi||null;
  d.innerHTML=`<div class="vx-top">
    <button class="vx-ve" id="sbVe" title="${NN==='vi'?'Quay lại Xưởng để lắp tiếp':'Back to the Workshop'}">${IC.ve}${esc(T('ve'))}<b>SA BÀN</b></button>
    <button class="vx-nn" id="sbNN" title="Language / Ngôn ngữ">${IC.globe}▾</button>
    <button class="vx-menu" id="sbFile">${esc(T('file'))}</button>
    <span class="vx-gach"></span>
    <button class="vx-nut" id="sbUndo">${IC.undo}${esc(T('undo'))}</button>
    <button class="vx-nut" id="sbRedo">${IC.redo}${esc(T('redo'))}</button>
    <label class="vx-ten"><i></i><input id="sbTen" maxlength="40" spellcheck="false"></label>
    <span class="vx-luu" id="sbLuu">${esc(T('daLuu'))}</span>
    <span class="vx-sp"></span>
    <button class="vx-nut" id="sbChay">${IC.play}${esc(T('start'))}</button>
    <button class="vx-nut" id="sbBuoc">${IC.step}${esc(T('step'))}</button>
    <button class="vx-nut" id="sbDung" disabled>${IC.stop}${esc(T('stop'))}</button>
    ${window.__nopBai?'<button class="vx-nut" id="sbNop" title="Gửi ảnh robot và chương trình cho thầy cô">📤 Nộp bài</button>':''}
  </div>
  <div class="vx-body">
    <div class="vx-trai">
      <div class="vx-tabs"><button class="vx-tab on" id="sbTabMa">${IC.khoi}${esc(T('code'))}</button><button class="vx-tab" id="sbTabSB">${IC.sanb}${esc(T('field'))}</button></div>
      <div class="vx-code"><div class="vx-cat" id="sbCat"></div><div id="sbKhoi"></div>
        <div class="vx-icons"><button class="vx-ico" id="sbTB" title="${esc(T('devices'))}">${IC.brain}</button><button class="vx-ico" id="sbMonBtn" title="${esc(T('monitor'))}">${IC.gauge}</button><button class="vx-ico" id="sbHelp" title="${esc(T('help'))}">${IC.help}</button></div></div>
    </div>
    <div class="vx-phai" id="sbPhai">
      <div class="vx-sbbar"><b>${esc(T('field'))}</b><select id="sbDe" title="Chọn sa bàn"></select>
        <button id="sbSua" title="Tự vẽ sa bàn: ô màu, tường, vạch, START, vật">✏️ Sửa sa bàn</button>
        <button id="sbNhin" title="Đổi góc nhìn">⌖ Góc nhìn</button>
        <button id="sbLai" title="Đưa robot và vật về chỗ ban đầu">↺ Đặt lại</button></div>
      <div class="vx-sanw" id="sbWrap"><canvas id="sbC"></canvas><div class="sb-tt" id="sbTT"></div>
        <div class="sb-sua" id="sbSuaBar" hidden></div><div class="sb-tb" id="sbTb"></div></div>
      <div class="vx-mon" id="sbMon"><div class="vx-mh" id="sbMonH">${IC.gauge}<span>${esc(T('monitor'))}</span><b id="sbMonT">▾</b></div>
        <div class="vx-mbody"><div class="vx-card"><h4>${esc(T('sensors'))}</h4><table id="sbSens"></table></div>
          <div class="vx-card bien"><h4>${esc(T('vars'))}</h4><table id="sbVars"></table></div>
          <div class="vx-card con rong"><h4>${esc(T('console'))} ▾</h4><div class="vx-in" id="sbIn"></div>
            <div class="vx-cnut"><button id="sbXoaIn">${esc(T('clear'))}</button><button id="sbChep">${esc(T('copy'))}</button></div></div></div></div>
    </div>
  </div>
  <div class="vx-day" id="sbDay">▶ <span>${esc(T('errors'))}</span><i class="w">⚠ <b id="sbSoW">0</b></i><i class="e">⊗ <b id="sbSoE">0</b></i></div>`;
  ['sbVe','sbNN','sbFile','sbUndo','sbRedo','sbTen','sbLuu','sbChay','sbBuoc','sbDung','sbTabMa','sbTabSB','sbCat','sbKhoi','sbTB','sbMonBtn','sbHelp','sbPhai','sbDe','sbSua','sbNhin','sbLai','sbWrap','sbC','sbTT','sbSuaBar','sbTb','sbMon','sbMonH','sbMonT','sbSens','sbVars','sbIn','sbXoaIn','sbChep','sbDay','sbSoW','sbSoE'].forEach(k=>UI[k]=d.querySelector('#'+k));
  if(cu){ UI.sbC.replaceWith(cu); UI.sbC=cu; }
  if(cuKhoi){ UI.sbKhoi.replaceWith(cuKhoi); UI.sbKhoi=cuKhoi; }
  UI.sbVe.onclick=dong; UI.sbChay.onclick=()=>chay(false); UI.sbBuoc.onclick=buocNut; UI.sbDung.onclick=()=>{ if(ST) ST.moiChay=false; dungChuongTrinh('Đã dừng.'); };
  UI.sbLai.onclick=()=>{ dungChuongTrinh(); datLai(); };
  UI.sbNhin.onclick=()=>{ gocNhin=(gocNhin+1)%3; datCam(); };
  UI.sbSua.onclick=batSua; UI.sbTB.onclick=()=>moPanel('tb'); UI.sbHelp.onclick=()=>moPanel('help');
  UI.sbMonBtn.onclick=()=>{ UI.sbMon.classList.toggle('thu'); capNutMon(); }; UI.sbMonH.onclick=UI.sbMonBtn.onclick;
  UI.sbDe.onchange=()=>{ chonDe(UI.sbDe.value); };
  UI.sbTT.onclick=e=>{ const c=e.target.classList; if(!c) return; if(c.contains('tt-nut')){ UI.sbTT.classList.toggle('thu'); veTT(); } else if(c.contains('tt-da')) doiDapAn(); };
  UI.sbUndo.onclick=()=>ws&&ws.undo(false); UI.sbRedo.onclick=()=>ws&&ws.undo(true);
  UI.sbNN.onclick=e=>menu(e.currentTarget,[['English','en'],['Tiếng Việt','vi']].map(([t,k])=>[t,()=>doiNgonNgu(k),NN===k]));
  UI.sbFile.onclick=e=>menu(e.currentTarget,[[T('moi'),moiDuAn],[T('moTep'),moTep],[T('luuTep'),luuTep]]);
  // bản Zero1 (trong khung Zero1 Homework): nộp thẳng ảnh robot + chương trình — hàm nopBai ở xuong.js
  const nop=d.querySelector('#sbNop');
  if(nop) nop.onclick=()=>{ luuKhoi(); window.__nopBai().then(t=>{ if(t) bao('📤 Đã gửi bài cho thầy cô ✓',4000); },e=>bao('⛔ Chưa gửi được bài ('+esc(e.message)+')',5000)); };
  UI.sbTabMa.onclick=()=>{ UI.g.classList.remove('xem-sb'); UI.g.classList.remove('mo-rong'); capTab(); };
  UI.sbTabSB.onclick=()=>{ if(innerWidth<=900){ UI.g.classList.add('xem-sb'); } else UI.g.classList.toggle('mo-rong'); capTab(); setTimeout(()=>{ coKhung(); ws&&Blockly.svgResize(ws); },30); };
  UI.sbTen.value=tenDuAn(); UI.sbTen.onchange=()=>{ ghiLS(KHOA_TEN,UI.sbTen.value.trim()||T('duAn')); };
  UI.sbXoaIn.onclick=()=>inRa(null); UI.sbChep.onclick=()=>{ try{ navigator.clipboard.writeText(UI.sbIn.innerText); bao('✓'); }catch(e){} };
  UI.sbDay.onclick=hienLoi;
  capTab(); capNutMon(); if(window.ResizeObserver) new ResizeObserver(()=>coKhung()).observe(UI.sbWrap);
}
function capTab(){ const sb=UI.g.classList.contains('xem-sb')||(innerWidth>900&&!UI.g.classList.contains('mo-rong')); UI.sbTabMa.classList.toggle('on',!UI.g.classList.contains('xem-sb')); UI.sbTabSB.classList.toggle('on',sb&&innerWidth<=900||UI.g.classList.contains('mo-rong')); }
function capNutMon(){ const thu=UI.sbMon.classList.contains('thu'); UI.sbMonBtn.classList.toggle('on',!thu); UI.sbMonT.textContent=thu?'▴':'▾'; setTimeout(coKhung,20); }
const tenDuAn=()=>{ const t=doc(KHOA_TEN); return typeof t==='string'&&t?t:T('duAn'); };
function menu(nut,ds){ dongMenu(); const r=nut.getBoundingClientRect(), g=UI.g.getBoundingClientRect(); const m=document.createElement('div'); m.className='vx-dd';
  m.style.left=(r.left-g.left)+'px'; m.style.top=(r.bottom-g.top)+'px';
  ds.forEach(([t,f,on])=>{ const b=document.createElement('button'); b.textContent=t; if(on) b.className='on'; b.onclick=()=>{ dongMenu(); f(); }; m.appendChild(b); });
  UI.g.appendChild(m); UI.menu=m; setTimeout(()=>document.addEventListener('pointerdown',dongMenuNgoai),0); }
function dongMenuNgoai(e){ if(UI.menu&&!UI.menu.contains(e.target)) dongMenu(); }
function dongMenu(){ if(UI.menu){ UI.menu.remove(); UI.menu=null; } document.removeEventListener('pointerdown',dongMenuNgoai); }
function doiNgonNgu(k){ if(k===NN) return; luuKhoi(); NN=k; try{ localStorage.setItem('zero1.saban.nn',k); }catch(e){}
  const deCu=UI.sbDe.value; dungChuongTrinh(); if(ws){ ws.dispose(); ws=null; } veGiaoDien(); dienDe(deCu); taoKhoi(); chonDe(deCu||'de1',true); capToolbox(); setTimeout(()=>{ coKhung(); ws&&Blockly.svgResize(ws); },30); }
function coKhung(){ if(!UI.sbWrap||!renderer) return; const r=UI.sbWrap.getBoundingClientRect(); if(!r.width||!r.height) return; renderer.setSize(r.width,r.height,false); camera.aspect=r.width/r.height; camera.updateProjectionMatrix(); if(ws) Blockly.svgResize(ws); }
let tbHen=0;
function bao(t,ms=2600){ UI.sbTb.innerHTML=t; UI.sbTb.classList.add('hien'); clearTimeout(tbHen); tbHen=setTimeout(()=>UI.sbTb.classList.remove('hien'),ms); }
const deCuaBai=v=>!v.bai||location.pathname.includes(v.bai);
function dienDe(chon){ const de=doc(KHOA_SB), coRieng=Object.values(DE).some(v=>v.rieng); UI.sbDe.innerHTML=Object.entries(DE).filter(([k,v])=>coRieng?v.rieng:deCuaBai(v)).map(([k,v])=>`<option value="${k}">${esc(v.ten)}</option>`).join('')+`<option value="tuve">Sa bàn của em${de?'':' (chưa vẽ)'}</option>`; if(chon) UI.sbDe.value=chon; }

function mo(xn){
  XN=xn; if(!daTao){ taoGiaoDien(); daTao=true; }
  UI.g.hidden=false; window.__saBanMo=true;
  let P; try{ ST=ST||{}; ST.doVat=timDoVat(); const tat=XN.tatCa().filter(o=>!ST.doVat.has(o)); const coBanh=tat.some(o=>/^(Bánh xe|Lốp|Vành)/.test(XN.ten(o))); const T_=coBanh?tuTheNam((tai=>tat.filter(o=>!o.userData.day&&!tai.has(o)))(phanTichDay(tat.filter(o=>!o.userData.day)).tai)):{Q:new THREE.Quaternion(),tr:V()}; P=voiTuThe(tat,T_,docRobot); P.T=new THREE.Matrix4().compose(T_.tr,T_.Q,V(1,1,1)); }catch(e){ bao('⛔ '+e.message); return; }
  ST=ST||{}; ST.P=P; ST.daoDau=ST.daoDau===undefined?!!(window.__congBai||{}).daoDau:ST.daoDau;
  dienDe();
  chonDe(ST.deDangChon&&DE[ST.deDangChon]?ST.deDangChon:window.__deXem&&DE[window.__deXem]?window.__deXem:(Object.entries(DE).find(([k,v])=>v.rieng||v.bai&&deCuaBai(v))||['de1'])[0],true);
  napDaLuu(); capToolbox(); if(ws&&ws._canMau){ ws._canMau=false; ws.clear(); khoiMau(); }
  setTimeout(()=>{ coKhung(); if(ws) Blockly.svgResize(ws); },30);
}
function dong(){ if(ST) ST.moiChay=false; dungChuongTrinh(); luuKhoi(); UI.g.hidden=true; window.__saBanMo=false; tatSua(); }

// --- tệp dự án ---
function moiDuAn(){ if(!ws) return; ws.clear(); khoiMau(); bao(T('moi')+' ✓'); }
function luuTep(){ const du={zero1SaBan:1,ten:UI.sbTen.value,khoi:Blockly.serialization.workspaces.save(ws)};
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(du)],{type:'application/json'})); a.download=(UI.sbTen.value||'du-an').replace(/[\\/:*?"<>|]+/g,'-')+'.sabanz1.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); bao(T('luuOK')); }
function moTep(){ const i=document.createElement('input'); i.type='file'; i.accept='.json,application/json';
  i.onchange=async()=>{ const f=i.files[0]; if(!f) return; try{ const du=JSON.parse(await f.text()); if(!du||!du.khoi) throw 0; ws.clear(); Blockly.serialization.workspaces.load(chuanTB(du.khoi),ws); if(du.ten){ UI.sbTen.value=du.ten; ghiLS(KHOA_TEN,du.ten); } luuKhoi(); bao(T('moOK')); }catch(e){ bao('⛔ '+T('moLoi')); } };
  i.click(); }

// --- bảng Thiết bị / Trợ giúp (trượt ra như VEXcode) ---
function moPanel(loai){
  const cu=UI.sbPhai.querySelector('.vx-pan'); if(cu){ const k=cu.dataset.k; cu.remove(); UI.sbTB.classList.remove('on'); UI.sbHelp.classList.remove('on'); if(k===loai) return; }
  if(innerWidth<=900){ UI.g.classList.add('xem-sb'); capTab(); }
  const p=document.createElement('div'); p.className='vx-pan'; p.dataset.k=loai;
  p.innerHTML=`<div class="vx-mh">${loai==='tb'?IC.brain:IC.help}<span>${esc(loai==='tb'?T('devices'):T('help'))}</span><button title="Đóng">${IC.dong}</button></div><div class="vx-pb"></div>`;
  p.querySelector('button').onclick=()=>moPanel(loai);
  UI.sbPhai.appendChild(p); (loai==='tb'?UI.sbTB:UI.sbHelp).classList.add('on');
  if(loai==='tb') veThietBi(p.querySelector('.vx-pb')); else veTroGiup(p.querySelector('.vx-pb'));
}

// =====================================================================================
// 5. DỰNG SA BÀN 3D
// =====================================================================================
const GOC_SB=((document.currentScript||{}).src||'').replace(/sa-ban\.js.*$/,'');
let SB=null, sanG=null, vatG=null, robotG=null, gocNhin=0;
function chonDe(k,giuCam){
  ST.deDangChon=k; UI.sbDe.value=k;
  SB=sao(k==='tuve'?(doc(KHOA_SB)||{...DE.trong,ten:'Sa bàn của em'}):DE[k]);
  dungSan(); dungRobot3D(); datLai(); if(!giuCam||!ST.daCam){ datCam(); ST.daCam=true; }
  veTT();
}
const toaDo=(c,r)=>[ (c-.5)*SB.o, (SB.h-r+.5)*SB.o ];   // tâm ô (cột c, hàng r; hàng 1 ở trên)
const luoi=(x,y)=>[ x*SB.o, (SB.h-y)*SB.o ];            // nút lưới (x: 0..c từ trái, y: 0..h từ trên)
function mauSan(x,y){   // màu sàn tại điểm (mm) — dùng cho Eye
  if(!SB) return null; const W=SB.c*SB.o, H=SB.h*SB.o; if(x<0||y<0||x>W||y>H) return null;
  for(const v of SB.vach||[]){ const [ax,ay]=luoi(v.x1,v.y1), [bx,by]=luoi(v.x2,v.y2); const dx=bx-ax, dy=by-ay, L2=dx*dx+dy*dy||1;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/L2)); if(Math.hypot(x-ax-t*dx,y-ay-t*dy)<=12.5) return v.m; }
  const c=Math.floor(x/SB.o)+1, r=SB.h-Math.floor(y/SB.o); const o=(SB.omau||[]).find(q=>q.c===c&&q.r===r); return o?o.m:null;
}
function veSan(){
  const s=0.5, W=SB.c*SB.o, H=SB.h*SB.o, cv=document.createElement('canvas'); cv.width=Math.round(W*s); cv.height=Math.round(H*s);
  const g=cv.getContext('2d'), hex=m=>'#'+MAU[m].toString(16).padStart(6,'0');
  g.fillStyle='#dfe3ea'; g.fillRect(0,0,cv.width,cv.height);
  (SB.omau||[]).forEach(q=>{ g.fillStyle=hex(q.m); g.fillRect((q.c-1)*SB.o*s,(q.r-1)*SB.o*s,SB.o*s,SB.o*s); });
  g.strokeStyle='#8f9bb0'; g.lineWidth=2;
  for(let i=0;i<=SB.c;i++){ g.beginPath(); g.moveTo(i*SB.o*s,0); g.lineTo(i*SB.o*s,cv.height); g.stroke(); }
  for(let j=0;j<=SB.h;j++){ g.beginPath(); g.moveTo(0,j*SB.o*s); g.lineTo(cv.width,j*SB.o*s); g.stroke(); }
  (SB.vach||[]).forEach(v=>{ g.strokeStyle=hex(v.m); g.lineWidth=25*s; g.beginPath(); g.moveTo(v.x1*SB.o*s,v.y1*SB.o*s); g.lineTo(v.x2*SB.o*s,v.y2*SB.o*s); g.stroke(); });
  const S=SB.start; if(S){ const cx=(S.c-.5)*SB.o*s, cy=(S.r-.5)*SB.o*s; g.save(); g.translate(cx,cy); g.rotate(S.huong*RAD);
    g.strokeStyle='#0C2756'; g.lineWidth=5; g.strokeRect(-SB.o*s*.42,-SB.o*s*.42,SB.o*s*.84,SB.o*s*.84);
    g.fillStyle='#0C2756'; g.beginPath(); g.moveTo(0,-SB.o*s*.38); g.lineTo(18,-SB.o*s*.26); g.lineTo(-18,-SB.o*s*.26); g.fill(); g.restore();
    g.fillStyle='#0C2756'; g.font=`bold ${Math.round(SB.o*s*.13)}px Arial`; g.textAlign='center'; g.fillText('START',cx,cy+SB.o*s*.36); }
  g.fillStyle='rgba(12,39,86,.55)'; g.font=`${Math.round(SB.o*s*.08)}px Arial`; g.textAlign='left';
  for(let i=1;i<=SB.c;i++) for(let j=1;j<=SB.h;j++) g.fillText(i+','+j,(i-1)*SB.o*s+6,(j-1)*SB.o*s+SB.o*s*.1);
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4; return tex;
}
function dungSan(){
  if(sanG){ scene.remove(sanG); sanG.traverse(m=>{ if(m.geometry) m.geometry.dispose(); }); }
  sanG=new THREE.Group(); scene.add(sanG);
  const W=SB.c*SB.o, H=SB.h*SB.o;
  const san=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshStandardMaterial({map:veSan(),roughness:.95}));
  san.position.set(W/2,H/2,0); san.userData.san=true; sanG.add(san);
  const de=new THREE.Mesh(new THREE.BoxGeometry(W+240,H+240,10),new THREE.MeshStandardMaterial({color:0xc7d1de,roughness:1})); de.position.set(W/2,H/2,-5.2); sanG.add(de);
  ST.tuong=[]; const matT=new THREE.MeshStandardMaterial({color:0xf4f6fa,roughness:.8}), matB=new THREE.MeshStandardMaterial({color:0x9aa8bd,roughness:.8});
  const tuong=(ax,ay,bx,by,vien)=>{ const L=Math.hypot(bx-ax,by-ay); if(L<1) return; const m=new THREE.Mesh(new THREE.BoxGeometry(L+12,12,60),vien?matB:matT);
    m.position.set((ax+bx)/2,(ay+by)/2,30); m.rotation.z=Math.atan2(by-ay,bx-ax); m.userData.tuong=true; sanG.add(m);
    ST.tuong.push({cx:(ax+bx)/2,cy:(ay+by)/2,a:Math.atan2(by-ay,bx-ax),hx:(L+12)/2,hy:6,h:60,m}); };
  tuong(0,0,W,0,1); tuong(W,0,W,H,1); tuong(W,H,0,H,1); tuong(0,H,0,0,1);
  (SB.tuong||[]).forEach(t=>{ const [ax,ay]=luoi(t.x1,t.y1), [bx,by]=luoi(t.x2,t.y2); tuong(ax,ay,bx,by,0); });
}
function taoVat(v){
  let m;
  if(v.loai==='dia'){ m=new THREE.Mesh(new THREE.CylinderGeometry(17.5,17.5,8,28),new THREE.MeshStandardMaterial({color:MAU[v.m]||MAU.red,roughness:.5,metalness:.1})); m.rotation.x=Math.PI/2; m.userData.kt={hx:17.5,hy:17.5,h:8}; }
  else { const s=v.loai==='khoi'?30:50, h=Math.max(20,Math.min(200,+v.cao||s)); m=new THREE.Mesh(new THREE.BoxGeometry(s,s,h),new THREE.MeshStandardMaterial({color:MAU[v.m]||0xC98B4B,roughness:.7})); m.userData.kt={hx:s/2,hy:s/2,h}; }   // v.cao: kiện cao hơn (vd đặt dưới Eye của máy phân loại)
  const g=new THREE.Group(); g.add(m); m.position.z=m.userData.kt.h/2; g.userData.vat=v; g.userData.kt=m.userData.kt; return g;
}
function datVat(){
  if(vatG){ scene.remove(vatG); } vatG=new THREE.Group(); scene.add(vatG); ST.vat=[];
  (SB.vat||[]).forEach(v=>{ const g=taoVat(v), [x,y]=toaDo(v.c,v.r); g.position.set(x+(v.dx||0),y+(v.dy||0),v.z||0); g.rotation.z=(v.goc||0)*RAD; vatG.add(g);
    ST.vat.push({g,v,kt:g.userData.kt,tren:null,hut:null}); });
  loatVat(0);
}
// v.eye: vật được đưa ngay trước mặt kính của Mắt · v.nc: đĩa nằm sẵn dưới đầu nam châm (đặt theo robot, tính lại mỗi lần Đặt lại)
function datTheoTB(){ ST.vat.forEach(V0=>{ const v=V0.v, tb=v.eye?ST.mat[0]:v.nc?ST.namcham[0]:null; if(!tb) return; tb.p.cl.updateWorldMatrix(true,true); const M=GOC(tb.p), o=V(0,v.eye?19.2:32,0).applyMatrix4(M), n=V(0,1,0).transformDirection(M).normalize(), k=V0.kt;
    const nua=Math.abs(n.x)*k.hx+Math.abs(n.y)*k.hy+Math.abs(n.z)*k.h/2, c=o.addScaledVector(n,nua+(v.eye?12:2)); V0.g.position.set(c.x,c.y,Math.max(0,c.z-k.h/2)); V0.g.rotation.z=ST.pose.th; V0.cho=V0.g.position.clone(); }); }
// hàng tới lần lượt (v.mau = các màu, v.nhip = số giây mỗi món): giây cuối mỗi nhịp món cũ được lấy đi, rồi món kế tiếp đặt vào đúng chỗ
function loatVat(t){ ST.vat.forEach(V0=>{ const v=V0.v; if(!v.mau) return; const n=v.nhip||6, i=Math.floor(t/n), hien=i<v.mau.length&&t-i*n<n-1.2; if(V0.g.visible!==hien) V0.g.visible=hien;
    if(hien&&V0.iMau!==i){ V0.iMau=i; v.m=v.mau[i]; V0.g.traverse(m=>{ if(m.isMesh) m.material.color.set(MAU[v.m]||0xC98B4B); }); V0.daRoi=0; if(V0.cho) V0.g.position.copy(V0.cho); } }); }
function datCam(){ coKhung();
  const W=SB.c*SB.o, H=SB.h*SB.o, D=Math.max(W,H);
  if(gocNhin===0&&SB.moi&&ST.pose){ const p=ST.pose; camera.position.set(p.x-250,p.y-620,380); controls.target.set(p.x+80,p.y,200); controls.update(); return; }   // đề Bẫy côn trùng: nhìn gần robot
  if(gocNhin<2){ const vf=camera.fov*RAD/2, hf=Math.atan(Math.tan(vf)*camera.aspect), huong=gocNhin===0?V(0,-.62,1).normalize():V(0,-.001,1);
    const d=Math.max(W*.58/Math.tan(hf),H*(gocNhin===0?.5:.56)/Math.tan(vf))+(gocNhin===0?60:20);
    camera.position.set(W/2,H/2,0).addScaledVector(huong,d); }
  else { const p=ST.pose||{x:W/2,y:H/2}; camera.position.set(p.x-320,p.y-420,360); controls.target.set(p.x,p.y,30); controls.update(); return; }
  controls.target.set(W/2,H/2,0); controls.update();
}

// =====================================================================================
// 6. ROBOT 3D + MÔ PHỎNG
// =====================================================================================
function dungRobot3D(){
  if(robotG){ scene.remove(robotG); }
  const P=ST.P, K=dungRobot(P,ST.daoDau); ST.K=K;
  robotG=new THREE.Group(); scene.add(robotG);
  const tinh=new THREE.Group(); robotG.add(tinh);
  const mat=new THREE.Matrix4();
  const clone=o=>{ const c=XN.taoChiTiet(o.userData.pn); o.updateMatrixWorld(true); c.matrixAutoUpdate=false; c.userData.goc=o; return c; };
  ST.phan=[]; ST.nhom=[];
  // nhóm quay: trục pivot
  P.nhom.forEach(g=>{ const piv=new THREE.Group(); const c=K.vaoL(g.c), d=K.huongL(g.d).normalize(); piv.position.copy(c); robotG.add(piv);
    const N={g,piv,d,goc:0,phan:[]}; ST.nhom.push(N);
    g.phan.forEach(o=>{ const cl=clone(o); mat.copy(K.Mi).multiply(P.T).multiply(o.matrixWorld); cl.matrix.copy(new THREE.Matrix4().makeTranslation(-c.x,-c.y,-c.z).multiply(mat)); piv.add(cl); N.phan.push(cl); ST.phan.push({cl,o,N}); }); });
  // thân chuyển động theo khớp: mỗi thân một nhóm; nhóm quay nằm trên thân (vd bánh răng tay gắp) đi theo thân
  ST.lk=[]; const trongKhop=new Set(); (P.lk||[]).forEach(l=>{ const L={m:l.m,rang:l.rang,than:[]}; ST.lk.push(L);
    if(!l.rang){ L.d=K.huongL(l.d).normalize(); L.u=Math.abs(L.d.z)>.9?V(1,0,0):V(0,0,1).cross(L.d).normalize(); L.v=L.d.clone().cross(L.u).normalize(); L.dung=Math.abs(L.v.z)>.5; }
    const phang=q=>[q.dot(L.u),q.dot(L.v)];
    l.than.forEach(t=>{ const G=new THREE.Group(); robotG.add(G); const T={G,lai:t.lai,truot:t.truot,goc8:[]}; const B0=new THREE.Box3(); t.phan.forEach(o=>B0.expandByPoint(K.vaoL(tam(o)))); const c=l.rang?V():B0.getCenter(V()); if(!l.rang){ T.c=phang(c); T.sau=c.dot(L.d); if(t.lai) T.dau=Math.sign(K.huongL(t.lai.d).dot(L.d))||1; }
      const di=new Set(t.phan); P.nhom.forEach(g=>{ if(g.motor===l.m) return; if(g.truc&&g.motor&&t.phan.includes(g.motor.o)) g.phan.forEach(o=>{ const p=ST.phan.find(x=>x.o===o); if(p&&p.N&&p.N.piv.parent===robotG){ G.add(p.N.piv); p.N.piv.position.sub(c); } }); });
      di.forEach(o=>{ if(ST.phan.some(p=>p.o===o)){ const p=ST.phan.find(x=>x.o===o); if(p.N&&p.N.g.k!==undefined&&!l.rang) return; p.N&&p.N.phan.splice(p.N.phan.indexOf(p.cl),1); p.cl.parent&&p.cl.parent.remove(p.cl); ST.phan.splice(ST.phan.indexOf(p),1); }
        trongKhop.add(o); const cl=clone(o); cl.matrix.copy(new THREE.Matrix4().makeTranslation(-c.x,-c.y,-c.z).multiply(new THREE.Matrix4().copy(K.Mi).multiply(P.T).multiply(o.matrixWorld))); G.add(cl); ST.phan.push({cl,o,N:null,tr:G});
        const b=(laTB(o)?thanCucBo(o).clone():(()=>{ const q=o.quaternion.clone(), p=o.position.clone(); o.position.set(0,0,0); o.quaternion.identity(); const r=XN.hopTG(o).clone(); o.position.copy(p); o.quaternion.copy(q); o.updateMatrixWorld(true); return r; })());
        [b.min.x,b.max.x].forEach(x=>[b.min.y,b.max.y].forEach(y=>[b.min.z,b.max.z].forEach(z=>T.goc8.push(V(x,y,z).applyMatrix4(cl.matrix))))); });
      L.than.push(T); });
    if(l.rang) L.x=[0,0,0]; else { L.K=l.K.map(k=>({a:k.a,b:k.b,g:k.g,p:phang(K.vaoL(k.p)),...(k.g?{gc:phang(K.vaoL(k.g.c)),dau:Math.sign(K.huongL(k.g.d).dot(L.d))||1}:{})})); L.x=new Array(L.than.length*3).fill(0); }
    datKhop(L); robotG.updateMatrixWorld(true); L.z0=thapKhop(L); });
  const trongNhom=new Set(P.nhom.flatMap(g=>g.phan).concat([...trongKhop]));
  // tải theo dây: mỗi tải một nhóm tịnh tiến
  ST.truot=[]; const taiG=new Map();
  (P.day?P.day.co:[]).forEach(C=>{ const G=new THREE.Group(); robotG.add(G); const N=ST.nhom.find(n=>n.g===C.p); const T={C,G,N,w:K.huongL(C.w).normalize(),x:0}; ST.truot.push(T);
    C.tai.forEach(o=>{ if(trongNhom.has(o)||taiG.has(o)) return; taiG.set(o,T); const cl=clone(o); cl.matrix.copy(K.Mi).multiply(P.T).multiply(o.matrixWorld); G.add(cl); ST.phan.push({cl,o,N:null,tr:G}); }); });
  P.tat.forEach(o=>{ if(trongNhom.has(o)||taiG.has(o)) return; const cl=clone(o); mat.copy(K.Mi).multiply(P.T).multiply(o.matrixWorld); cl.matrix.copy(mat); tinh.add(cl); ST.phan.push({cl,o,N:null}); });
  tinhHop();
  // thân dây: ống mảnh giữa hai điểm neo (điểm theo nhóm quay / theo tải / đứng yên), cập nhật mỗi bước
  ST.soiDay=[]; const matD=new THREE.MeshStandardMaterial({color:0x1d2025,roughness:.85}), ong=new THREE.CylinderGeometry(1.1,1.1,1,6); ong.translate(0,.5,0);
  const neo=e=>{ const L=K.vaoL(e.p); if(e.g){ const N=ST.nhom.find(n=>n.g===e.g); if(N) return {obj:N.piv,l:L.sub(N.piv.position)}; }
    if(e.tai){ const T=ST.truot.find(t=>t.C.tai===e.tai)||ST.truot.find(t=>e.tai.some(o=>t.C.tai.includes(o))); if(T) return {obj:T.G,l:L}; }
    return {obj:robotG,l:L}; };
  (P.day?P.day.ve:[]).forEach(v=>{ const m=new THREE.Mesh(ong,matD); robotG.add(m); ST.soiDay.push({m,a:neo(v.a),b:neo(v.b)}); });
  veSoiDay();
  // đồ vật rời (con côn trùng mồi…): đặt xuống sàn cạnh robot, đứng yên
  if(ST.doVatG) scene.remove(ST.doVatG); ST.doVatG=null; ST.doVatDs=[];
  if(ST.doVat&&ST.doVat.size){ ST.doVatG=new THREE.Group(); scene.add(ST.doVatG); ST.doVat.forEach(o=>{ const cl=clone(o); cl.matrix.copy(K.Mi).multiply(P.T).multiply(o.matrixWorld); ST.doVatDs.push(cl); ST.doVatG.add(cl); }); }
  // thiết bị
  const tim=o=>ST.phan.find(p=>p.o===o);
  ST.mat=P.thietBi.eye.map(o=>({p:tim(o)}));
  ST.den=P.thietBi.bumper.map(o=>({p:tim(o),mau:'none',bam:false,bamTay:false}));
  ST.namcham=P.thietBi.magnet.map(o=>({p:tim(o),bat:false,vat:null}));
  ST.den.forEach(B=>{ B.meshes=[]; B.p.cl.traverse(m=>{ if(m.isMesh&&m.material&&m.material.emissive) B.meshes.push(m); }); });
  cauHinhThietBi(); timDe(); veDien();
}
function veSoiDay(){ if(!ST.soiDay||!ST.soiDay.length) return; robotG.updateMatrixWorld(true); const Ri=new THREE.Matrix4().copy(robotG.matrixWorld).invert(), Y=V(0,1,0);
  ST.soiDay.forEach(s=>{ const A=s.a.obj.localToWorld(s.a.l.clone()).applyMatrix4(Ri), B=s.b.obj.localToWorld(s.b.l.clone()).applyMatrix4(Ri), d=B.clone().sub(A), L=d.length();
    s.m.position.copy(A); s.m.scale.set(1,Math.max(.01,L),1); s.m.quaternion.setFromUnitVectors(Y,L>1e-6?d.multiplyScalar(1/L):Y); }); }
// tải theo dây: đoạn dây đã cuốn = chiều × bán kính × góc ròng rọc, giới hạn trong [lo, hi] (chùng dây khi thả quá, chạm ròng rọc / hết ray thì motor kẹt)
const viTriTai=(T,goc)=>T.C.s*T.C.r*goc;
// robot không bánh xe có đế quay (trục đứng): trong mô phỏng thân có Brain đứng yên thì đế lại xoay — xoay ngược cả robot để đế nằm yên trên sàn
function timDe(){ ST.de=null; if(ST.K.banh.length) return; const z0=Math.min(...ST.phan.map(p=>p.hop?p.hop.min.z:1e9)); const thap=N=>Math.min(...ST.phan.filter(p=>p.N===N).map(p=>p.hop?p.hop.min.z:1e9));
  const N=ST.nhom.find(n=>Math.abs(n.d.z)>.98&&n.g.motor&&n.g.k!==undefined&&!n.g.khoa&&thap(n)<z0+2); if(N&&thap(null)>z0+3) ST.de=N; }
function datDe(){ const N=ST.de; if(!N||!ST.pose) return; const g=-N.goc*Math.sign(N.d.z), th=ST.pose.th+g, c=N.piv.position, q=a=>[Math.cos(a)*c.x-Math.sin(a)*c.y,Math.sin(a)*c.x+Math.cos(a)*c.y], A=q(ST.pose.th), B=q(th);
  robotG.position.set(ST.pose.x+A[0]-B[0],ST.pose.y+A[1]-B[1],0); robotG.rotation.set(0,0,th); robotG.updateMatrixWorld(true); }
function capNhatTai(){ datDe();  if(!ST.truot||!ST.truot.length) return; ST.truot.forEach(T=>{ const goc=T.N?T.N.goc:0, x=Math.max(T.C.lo,Math.min(T.C.hi,viTriTai(T,goc))); T.x=x; T.G.position.copy(T.w).multiplyScalar(x); }); veSoiDay(); }
// hộp bao (theo khung robot) của mỗi chi tiết ở tư thế hiện tại — 8 góc của hộp lưới gốc
function tinhHop(){
  robotG.updateMatrixWorld(true);
  const Ri=new THREE.Matrix4().copy(robotG.matrixWorld).invert();
  ST.phan.forEach(p=>{ if(!p.N&&!p.tr&&p.hop) return; if(laTB(p.o)){ p.cl.updateMatrixWorld(true); p.hop=thanCucBo(p.o).clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(Ri,p.cl.matrixWorld)); return; } const b=new THREE.Box3(); p.cl.traverse(m=>{ if(!m.isMesh||m.userData.anChon) return; if(!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(Ri,m.matrixWorld))); }); p.hop=b; });
}

// dây điện gọn: từ thiết bị tới cổng Brain; thiết bị trên cần nâng / cánh tay thì đầu dây chạy theo
function veDien(){ const DD=window.DayDien; if(!DD||!robotG) return; DD.huy(ST.dien); ST.dien=null;
  const luu=[robotG.position.clone(),robotG.rotation.z]; robotG.position.set(0,0,0); robotG.rotation.set(0,0,0); robotG.updateMatrixWorld(true);
  const mt=cl=>cl.children[0].matrixWorld.clone(), tim=o=>ST.phan.find(p=>p.o===o), tb=[];
  ST.motor.forEach(m=>{ const p=tim(m.o); if(p) tb.push({p,cong:m.cong}); }); ST.den.concat(ST.namcham).forEach(d=>d.p&&tb.push({p:d.p,cong:d.cong}));
  ST.phan.forEach(p=>{ if(/^(Mắt|Pin)/.test(XN.ten(p.o))) tb.push({p}); }); const br=ST.phan.find(p=>DD.laBrain(XN.ten(p.o)));
  tb.forEach(t=>{ t.l=DD.loai(XN.ten(t.p.o)); t.M=mt(t.p.cl); });
  const vat=[]; ST.phan.forEach(p=>p.cl.traverse(m=>{ if(m.isMesh&&!m.userData.anChon) vat.push({geo:m.geometry,M:m.matrixWorld,quay:DD.LA_QUAY.test(XN.ten(p.o))||!!p.N}); }));
  if(tb.length){ ST.dien=DD.ve(tb,br?mt(br.cl):null,vat,0); robotG.add(ST.dien.g); ST.dien.tb=tb; ST.dien.dong=tb.map(t=>!!(t.p.N||t.p.tr)); ST.dien.br=br; }
  robotG.position.copy(luu[0]); robotG.rotation.set(0,0,luu[1]); robotG.updateMatrixWorld(true); }
function keoDien(){ const D=ST.dien; if(!D||!D.dong.some(Boolean)) return; let Ri=null;
  D.soi.forEach((s,i)=>{ if(!D.dong[i]) return; const cl=D.tb[i].p.cl; if(!Ri){ robotG.updateMatrixWorld(true); Ri=new THREE.Matrix4().copy(robotG.matrixWorld).invert(); }
    const M=new THREE.Matrix4().multiplyMatrices(Ri,cl.children[0].matrixWorld); if(s.noi) window.DayDien.keoTheo(s,M); else { s.g.matrixAutoUpdate=false; s.g.matrix.multiplyMatrices(M,D.tb[i].M.clone().invert()); s.g.matrixWorldNeedsUpdate=true; } }); }
function cauHinhThietBi(tuDong){
  const P=ST.P; ST.motor=[];
  P.motors.forEach(m=>ST.motor.push({m,o:m.o,pos:0,vel:50,cmd:null,stopMode:'brake',u:0,cong:0,ten:'',xe:0}));
  // vai trò: motor kéo bánh chạm đất → drivetrain
  const K=ST.K;
  const jac=mm=>vanToc(K,g=>g.motor&&g.k!==undefined&&!g.khoa?(g.motor===mm.m?g.k*RAD:0):null);
  ST.motor.forEach(mm=>{ const r=jac(mm); mm.J=r; mm.xe=(Math.abs(r[0])>1e-6||Math.abs(r[2])>1e-6)?1:0; mm.sF=Math.sign(r[0])||1; mm.trai=mm.xe&&(mm.sF*r[2]<0); });
  let xe=ST.motor.filter(m=>m.xe);
  // Drivetrain chỉ khi có motor bánh cả hai bên; một motor kéo cả trục bánh thì là motor thường (khối spin), xe vẫn chạy theo
  if(!(xe.some(m=>m.trai)&&xe.some(m=>!m.trai))){ xe.forEach(m=>{ m.xe=0; m.keoBanh=1; }); xe=[]; }
  // cổng: phải 1, trái 4 (Code Base), LED Bumper 2, nam châm / motor khác 3
  const dung=new Set(), lay=(ui)=>{ for(const c of ui) if(!dung.has(c)){ dung.add(c); return c; } return 0; };
  const cu=ST.congCu||window.__congBai||{};
  const gan=(obj,khoa,ui)=>{ const c=cu[khoa]&&!dung.has(cu[khoa])?cu[khoa]:lay(ui); dung.add(c); obj.cong=c; };
  xe.filter(m=>!m.trai).forEach((m,i)=>gan(m,'xeP'+i,[1,4,3,2]));
  xe.filter(m=>m.trai).forEach((m,i)=>gan(m,'xeT'+i,[4,1,3,2]));
  if(cu.rieng&&xe.length){ xe.forEach(m=>{ m.xe=0; m.keoBanh=1; if(m.sF<0){ ST.nhom.forEach(N=>{ if(N.g.motor===m.m&&N.g.k!==undefined) N.g.k*=-1; }); m.J=jac(m); m.sF=1; } }); }   // bài lập trình từng motor bánh riêng (không dùng Drivetrain); quay tới = xe tới
  ST.den.forEach((d,i)=>gan(d,'den'+i,[2,3,4,1]));
  ST.namcham.forEach((n,i)=>gan(n,'nc'+i,[3,2,4,1]));
  ST.motor.filter(m=>!m.xe&&!m.cong).forEach((m,i)=>gan(m,'m'+i,[3,1,4,2]));
  ST.motor.forEach(m=>m.ten=m.xe?(m.trai?'LeftMotor':'RightMotor'):'Motor'+m.cong);
  ST.den.forEach(d=>d.ten='LEDBumper'+d.cong); ST.namcham.forEach(n=>n.ten='Magnet'+n.cong); ST.mat.forEach((e,i)=>e.ten=i?'Eye'+(i+1):'Eye');
  // giáo án cấu hình motor "đảo chiều" (Devices → Reverse) để quay tới = nâng / hạ đúng như đề
  ST.motor.filter(m=>!m.xe).forEach((m,i)=>{ if((window.__congBai||{}).dao&&window.__congBai.dao.includes('m'+i)&&!m.m.daoRoi){ m.m.daoRoi=true; ST.nhom.forEach(N=>{ if(N.g.motor===m.m&&N.g.k!==undefined) N.g.k*=-1; }); } });
  if(cu.rieng) xe=[];
  ST.coXe=xe.length>0; ST.xeT=xe.filter(m=>m.trai); ST.xeP=xe.filter(m=>!m.trai);
  // ma trận J của hai bên: (vF, w) theo tốc độ "tiến" của mỗi bên (độ/giây)
  const cot=ms=>ms.reduce((s,m)=>[s[0]+m.sF*m.J[0],s[1]+m.sF*m.J[2]],[0,0]);
  ST.Jt=cot(ST.xeT); ST.Jp=cot(ST.xeP);
  if(Blockly&&ws) ws.refreshToolboxSelection&&ws.refreshToolboxSelection();
}

// --- vòng mô phỏng ---
let tCu=0;
function vong(now){
  requestAnimationFrame(vong); if(UI.g.hidden) return;
  const dt=Math.min(.05,(now-(tCu||now))/1000)*(window.__tocSim||1); tCu=now;
  if(ST&&ST.K){ const n=Math.max(1,Math.ceil(dt/(1/120))); for(let i=0;i<n;i++){ buoc(dt/n); ghiBuoc(); } capNhatMon(); }
  if(UI.sbCat&&now-(capCat.t||0)>350){ capCat.t=now; capCat(); }
  keoDien(); controls.update(); renderer.render(scene,camera);
  const ch=ST&&ST.cho; if(ch&&ch.length){ ST.cho=[]; ch.forEach(f=>f()); }
}

function datLai(){
  if(!ST.K) return;
  const S=SB.start||{c:1,r:SB.h,huong:0}, dungYen=!ST.K.banh.length, [x,y]=dungYen?toaDo((SB.c+1)/2,(SB.h+1)/2):toaDo(S.c,S.r);
  ST.pose={x,y,th:(90-S.huong)*RAD}; ST.th0=ST.pose.th; ST.headingBu=0;
  if(ST.doVatG){ ST.doVatG.position.set(x,y,0); ST.doVatG.rotation.set(0,0,ST.pose.th); ST.doVatG.updateMatrixWorld(true); const B=new THREE.Box3().setFromObject(ST.doVatG); ST.doVatG.position.z-=B.min.z; ST.doVatG.updateMatrixWorld(true); }
  ST.motor.forEach(m=>{ m.pos=0; m.bu=0; m.u=0; m.cmd=null; m.vel=50; m.stopMode='brake'; m.giu=null; });
  ST.xe={mode:null,vel:50,tvel:50}; ST.nhom.forEach(N=>{ N.goc=0; N.piv.quaternion.identity(); }); (ST.lk||[]).forEach(L=>{ L.x=L.x.map(()=>0); datKhop(L); L.than.forEach(t=>t.G.updateMatrix()); }); capNhatTai(); ST.rotTich=0; ST.rotBu=0; ST.vaChamT=-9; ST.vXe=0; ST.wXe=0; ST.aXe=[0,0];
  ST.motor.forEach(m=>{ m.momen=100; m.hetGio=0; m.ket=false; });
  ST.den.forEach(d=>{ d.mau='none'; d.sang=100; d.bam=false; to(d); }); ST.mat.forEach(e=>{ e.den=true; e.tam=40; e.cs=50; });
  ST.namcham.forEach(n=>{ n.bat=false; n.vat=null; });
  datVat(); datPose(); datTheoTB(); ST.phan.forEach(p=>{ if(p.N||p.tr) p.hop=null; }); tinhHop(); ST.xam=xamNhap(); ST.tSim=0; ST.tg0=0;
  datMoi();
  inRa(null);
}
function datPose(){ if(ST.de) return datDe(); robotG.position.set(ST.pose.x,ST.pose.y,0); robotG.rotation.set(0,0,ST.pose.th); robotG.updateMatrixWorld(true); }
function to(d){ const c=d.mau==='none'?0x000000:MAU[d.mau]; d.meshes&&d.meshes.forEach(m=>{ m.material.emissive.setHex(c); m.material.emissiveIntensity=d.mau==='none'?0:.85*(d.sang??100)/100; }); }

// tốc độ góc (rad/s) của nhóm theo motor
function wNhom(g){ if(g.k===undefined||g.khoa||!g.motor) return null; const m=ST.motor.find(x=>x.m===g.motor); return m?g.k*m.u*RAD:null; }

function buoc(dt){ ST.tSim=(ST.tSim||0)+dt;
  const xe=ST.xe;
  // 1) lệnh drivetrain → tốc độ hai bên
  if(xe.mode){ capNhatXe(dt); }
  // 2) motor
  ST.motor.forEach(m=>{
    let u=0; const c=m.cmd, vmax=Math.abs(m.vel)/100*VMAX;
    if(c){ if(c.kieu==='quay') u=c.huong*vmax;
      else if(c.kieu==='den'){ const con=c.dich-m.pos; if(Math.abs(con)<.5||(m.hetGio&&ST.tSim-(c.t0??ST.tSim)>m.hetGio)){ if(Math.abs(con)<.5) m.pos=c.dich; m.cmd=null; m.giu=m.pos; c.xong&&c.xong(); } else u=Math.sign(con)*Math.min(vmax,Math.abs(con)/dt); }
      else if(c.kieu==='tocdo') u=c.u; }
    else if(m.stopMode==='coast') u=m.u*Math.max(0,1-dt*6);
    m.u=u; });
  // hai cơ cấu cùng motor va nhau (càng kẹp khép kín) → motor kẹt
  ST.motor.forEach(m=>{ if(m.xe||Math.abs(m.u)<1e-9) return; if(m.gh===undefined){ try{ m.gh=gioiHanMotor(m); }catch(e){ m.gh=null; } } const G=m.gh; if(!G) return;
    const thu=m.pos+m.u*dt; if(!((thu>G.hi&&m.u>0)||(thu<G.lo&&m.u<0))) return;
    m.pos=Math.max(G.lo,Math.min(G.hi,m.pos)); m.u=0; m.ket=true;
    if(m.cmd&&m.cmd.kieu==='den'){ m.cmd.ket=(m.cmd.ket||0)+dt; if(m.cmd.ket>.6){ const x=m.cmd.xong; m.cmd=null; m.giu=m.pos; x&&x(); } } });
  // cơ cấu khớp hết tầm hoặc chạm sàn → motor kẹt
  (ST.lk||[]).forEach(L=>{ const m=ST.motor.find(x=>x.m===L.m); if(!m||Math.abs(m.u)<1e-9) return; const cu=L.x, z=thapKhop(L); let ok=giaKhop(L,m.pos+m.u*dt); if(ok){ datKhop(L); L.than.forEach(t=>t.G.updateMatrix()); const z2=thapKhop(L); if(z2<Math.min(-.5,L.z0-.5)&&z2<z-1e-6) ok=false; }
    if(!ok){ L.x=cu; datKhop(L); L.than.forEach(t=>t.G.updateMatrix()); m.u=0; m.ket=true; if(m.cmd&&m.cmd.kieu==='den'){ m.cmd.ket=(m.cmd.ket||0)+dt; if(m.cmd.ket>.6){ const x=m.cmd.xong; m.cmd=null; m.giu=m.pos; x&&x(); } } } });
  // tải theo dây chạm ròng rọc / hết thanh ray → motor kẹt
  (ST.truot||[]).forEach(T=>{ if(!T.N) return; const g=T.N.g, m=g.motor&&ST.motor.find(x=>x.m===g.motor); if(!m||g.k===undefined||g.khoa||Math.abs(m.u)<1e-9) return;
    const thu=viTriTai(T,g.k*(m.pos+m.u*dt)*RAD), nay=viTriTai(T,g.k*m.pos*RAD); if(!(thu>T.C.hi+.5&&thu>nay)) return;
    m.u=0; m.ket=true; if(m.cmd&&m.cmd.kieu==='den'){ m.cmd.ket=(m.cmd.ket||0)+dt; if(m.cmd.ket>.6){ const x=m.cmd.xong; m.cmd=null; m.giu=m.pos; x&&x(); } } });
  // chặn cơ cấu chạm đất (motor kẹt)
  ST.nhom.forEach(N=>{ const w=wNhom(N.g); if(w===null||Math.abs(w)<1e-9) return; if(ST.K.banh.some(b=>b.g===N.g)) return;
    const thu=N.goc+w*dt; if(thapNhat(N,thu)<-0.5&&thapNhat(N,thu)<thapNhat(N,N.goc)){ const m=ST.motor.find(x=>x.m===N.g.motor); if(m){ m.u=0; m.ket=true; if(m.cmd&&m.cmd.kieu==='den'){ m.cmd.ket=(m.cmd.ket||0)+dt; if(m.cmd.ket>.6){ const x=m.cmd.xong; m.cmd=null; x&&x(); } } } } });
  ST.motor.forEach(m=>{ if(Math.abs(m.u)>1) m.ket=false; m.pos+=m.u*dt; });
  // 3) nhóm quay
  ST.nhom.forEach(N=>{ const m=N.g.motor&&ST.motor.find(x=>x.m===N.g.motor); if(!m||N.g.k===undefined||N.g.khoa) return; N.goc=N.g.k*m.pos*RAD; N.piv.quaternion.setFromAxisAngle(N.d,N.goc); });
  capNhatTai();
  // 4) robot chạy
  const [vx,vy,w]=vanToc(ST.K,wNhom);
  const P0={...ST.pose}; const c=Math.cos(P0.th), s=Math.sin(P0.th);
  const moi={x:P0.x+(c*vx-s*vy)*dt,y:P0.y+(s*vx+c*vy)*dt,th:P0.th+w*dt};
  ST.pose=moi; datPose(); tinhHop();
  const xam=xamNhap();
  if(xam>(ST.xam||0)+.05||!dayVat(P0)){ ST.pose=P0; datPose(); tinhHop(); ST.ket=(ST.ket||0)+dt; } else { ST.ket=0; ST.xam=xam; }
  if(ST.ket>0&&(Math.abs(vx)>5||Math.abs(w)>.05)) ST.vaChamT=ST.tSim;
  { const vNew=Math.hypot(ST.pose.x-P0.x,ST.pose.y-P0.y)/dt*Math.sign(vx||1); ST.aXe=[(vNew-(ST.vXe||0))/dt,0]; ST.vXe=vNew; ST.wXe=(ST.pose.th-P0.th)/dt; }
  if(xe.mode) xe.diDuoc=(xe.diDuoc||0)+Math.hypot(ST.pose.x-P0.x,ST.pose.y-P0.y)*Math.sign(c*(ST.pose.x-P0.x)+s*(ST.pose.y-P0.y)||1);
  ST.rotTich=(ST.rotTich||0)+(ST.pose.th-P0.th);
  // 5) vật: chở, nam châm
  if(dangChay) loatVat(ST.tSim);
  capNhatVat(P0);
  // 6) LED Bumper bị bấm khi chạm
  ST.den.forEach(d=>{ d.bam=d.bamTay||!!d.moi||chamTruoc(d); });
  // 7) côn trùng mồi (đề Bẫy côn trùng)
  if(SB&&SB.moi&&ST.moiChay) capNhatMoi(dt);   // chương trình chạy xong côn trùng vẫn tới — chỉ dừng khi bấm DỪNG / Đặt lại
}
// --- đề Bẫy côn trùng: côn trùng bay tới đậu lên LED Bumper theo lịch, robot phải khép càng bắt ---

// =====================================================================================
// CHẤM TỰ ĐỘNG + ĐÁP ÁN — đề riêng của bài (btvn/<bài>/sa-ban.json, mohinh/sa-ban-bai.py sinh)
//   SB.cham = [{t:'tiêu chí', d:điểm, k:{loại kiểm…}}]  (k=null: giáo viên tự chấm)
//   SB.dapan = chương trình đáp án viết gọn (dapanKhoi dựng thành khối VEXcode GO theo tên thiết bị của robot)
// Ghi lại trong lúc chạy: ô robot đi qua, màu LED, chỗ motor dừng, tốc độ đã dùng, chữ in ra, va chạm. Chấm khi chương trình dừng.
//   k:'cho' (thời gian chờ đề yêu cầu): mỗi số giây trong ds phải có một khối wait riêng mang đúng số đó, nằm trong chương trình (nối dưới khối mũ)
// =====================================================================================
let GHI=null, KQ=null, dapAnCu=null;
const GV=()=>!!window.__xemBai||!!window.__gv||/[?&]gv(=|&|$)/.test(location.search);
function oCua(x,y){ return [Math.floor(x/SB.o)+1, SB.h-Math.floor(y/SB.o)]; }
function batDauGhi(){ KQ=null; if(!SB||!SB.cham){ GHI=null; return; }
  GHI={o:[oCua(ST.pose.x,ST.pose.y)], den:[], mp:(ST.motor||[]).map(m=>({pos:m.pos,t:0,ghi:false})), dung:(ST.motor||[]).map(()=>[]), vel:(ST.motor||[]).map(()=>new Set()), velXe:new Set(), inra:[]}; }
function ghiBuoc(){ if(!GHI||!dangChay||!ST.pose) return; const c=oCua(ST.pose.x,ST.pose.y), L=GHI.o[GHI.o.length-1]; if(L[0]!==c[0]||L[1]!==c[1]) GHI.o.push(c);
  const d=ST.den[0]; if(d&&GHI.den[GHI.den.length-1]!==d.mau) GHI.den.push(d.mau);
  if(ST.xe&&ST.xe.mode) GHI.velXe.add(Math.round(ST.xe.vel));
  ST.motor.forEach((m,i)=>{ if(m.xe) return; const g=GHI.mp[i];
    const ghiVT=p=>{ const ds=GHI.dung[i]; p=Math.round(p); if(!ds.length||Math.abs(ds[ds.length-1]-p)>3) ds.push(p); };
    if(Math.abs(m.pos-g.pos)>.5){ const h=Math.sign(m.pos-g.pos); if(g.h&&h!==g.h) ghiVT(g.pos); g.h=h; g.pos=m.pos; g.t=ST.tSim; g.ghi=false; GHI.vel[i].add(Math.round(m.vel)); }   // đổi chiều quay = một điểm dừng
    else if(!g.ghi&&ST.tSim-g.t>.25){ g.ghi=true; g.h=0; ghiVT(m.pos); } }); }
const laDay=(ds,mau,bang)=>{ let j=0; for(const x of ds){ if(j<mau.length&&bang(x,mau[j])) j++; } return j===mau.length; };
function timMotorCham(t){ return (ST.motor||[]).findIndex(m=>m.ten===t&&!m.xe)>=0?(ST.motor||[]).findIndex(m=>m.ten===t&&!m.xe):(ST.motor||[]).findIndex(m=>!m.xe); }
function demKhoi(){ return ws?ws.getAllBlocks(false).filter(b=>!b.isShadow()&&b.isEnabled()&&!/^go_events_when_started$/.test(b.type)).length:0; }
function kiem1(k){ if(!k) return null; const P=ST.pose, c=oCua(P.x,P.y);
  switch(k.k){
    case 'o': return c[0]===k.c&&c[1]===k.r;
    case 'gan': { const [x,y]=luoi(k.x,k.y); return Math.hypot(P.x-x,P.y-y)<=k.r*SB.o; }
    case 'qua': return laDay(GHI.o,k.o,(a,b)=>a[0]===b[0]&&a[1]===b[1]);
    case 've': { const S=SB.start||{c:1,r:SB.h,huong:0}; let da=((P.th-(90-S.huong)*RAD)/RAD)%360; da=(da+540)%360-180; return c[0]===S.c&&c[1]===S.r&&Math.abs(da)<=30; }
    case 'khongCham': return !(ST.vaChamT>=0);
    case 'vat': { const v=ST.vat[k.i]; if(!v) return false; const q=oCua(v.g.position.x,v.g.position.y); const cs=k.cs||[[k.c,k.r]]; return cs.some(x=>x[0]===q[0]&&x[1]===q[1])&&(!k.tha||!v.hut); }
    case 'motor': { const i=timMotorCham(k.m); return i>=0&&laDay(GHI.dung[i],k.ds,(a,b)=>Math.abs(a-b)<=(k.sai||8)); }
    case 'motorCuoi': { const i=timMotorCham(k.m); return i>=0&&Math.abs(ST.motor[i].pos-k.g)<=(k.sai||8); }
    case 'toc': { const i=timMotorCham(k.m); return i>=0&&k.ds.every(v=>GHI.vel[i].has(v)); }
    case 'tocXe': return k.ds.every(v=>GHI.velXe.has(v));
    case 'den': return laDay(GHI.den,k.ds,(a,b)=>a===b);
    case 'in': return GHI.inra.join(' ').toLowerCase().includes(String(k.s).toLowerCase());
    case 'coKhoi': return !!ws&&ws.getAllBlocks(false).some(b=>b.isEnabled()&&k.ds.includes(b.type));
    case 'moi': return !!ST.moi&&ST.moi.bat>=k.dat;
    case 'soKhoi': return !!ws&&ws.getAllBlocks(false).filter(b=>b.isEnabled()&&k.ds.includes(b.type)).length>=k.min;
    case 'huongXe': { let da=((P.th-(90-k.g)*RAD)/RAD)%360; da=(da+540)%360-180; return Math.abs(da)<=(k.sai||12); }
    case 'khoi': return demKhoi()<=k.max;
    case 'cho': return khopCho(k.ds);
    case 'va': return k.ds.every(kiem1);
  } return false; }
// thời gian chờ: khối wait (go_control_wait, ô DURATION là số) nằm trong một chuỗi có khối mũ — khối thả rời không tính. Các khối wait liền nhau
// (bỏ qua khối đã tắt) cộng thành một lần chờ: "chờ 0,5 + chờ 0,5" = "chờ 1". Mỗi giá trị đề yêu cầu ghép với một lần chờ riêng
// (đề có hai lần chờ 2 giây thì cần hai lần chờ 2 giây)
function khopCho(can){ if(!ws) return false;
  const laCho=b=>!!b&&b.isEnabled()&&b.type==='go_control_wait', sau=b=>{ let x=b.getNextBlock(); while(x&&!x.isEnabled()) x=x.getNextBlock(); return x; };
  const truoc=b=>{ let x=b.getPreviousBlock(); while(x&&x.getNextBlock()===b&&!x.isEnabled()){ b=x; x=x.getPreviousBlock(); } return x&&x.getNextBlock()===b?x:null; };
  const giay=b=>{ const t=b.getInputTargetBlock('DURATION'); return t&&t.type==='math_number'?Number(String(t.getFieldValue('NUM')).replace(',','.')):NaN; };
  const co=ws.getAllBlocks(false).filter(b=>{ if(!laCho(b)||laCho(truoc(b))) return false; const g=b.getRootBlock(); return !g.previousConnection&&!g.outputConnection; })
    .map(b=>{ let t=0; for(let x=b;laCho(x);x=sau(x)) t+=giay(x); return t; });
  return can.every(v=>{ const i=co.findIndex(x=>Math.abs(x-v)<1e-6); if(i<0) return false; co.splice(i,1); return true; }); }
function chamDiem(){ if(GHI) ST.motor.forEach((m,i)=>{ if(m.xe) return; const d=GHI.dung[i], p=Math.round(m.pos); if(!d.length||Math.abs(d[d.length-1]-p)>3) d.push(p); });
  const ds=(SB.cham||[]).map(c=>{ let ok=null; try{ ok=kiem1(c.k); }catch(e){ ok=false; } return {t:c.t,d:c.d,ok}; });
  const tu=ds.filter(x=>x.ok!==null), diem=tu.reduce((s,x)=>s+(x.ok?x.d:0),0), toiDa=tu.reduce((s,x)=>s+x.d,0);
  const kq={de:SB.ten,ds,diem,toiDa,gv:ds.filter(x=>x.ok===null).reduce((s,x)=>s+x.d,0)}; window.__ketQuaSaBan=kq; return kq; }
function veTTCham(){ const thu=UI.sbTT.classList.contains('thu');
  let h='<b>'+esc(SB.ten)+'</b> <span class="tt-nut">'+(thu?'▸ xem đề':'▾ thu gọn')+'</span>';
  h+='<div class="tt-ghi"><div class="tt-bai"><b>Bài chính.</b> '+esc(SB.ghi||'')+(SB.khoi?'<div class="tt-khoi"><b>Khối lệnh của bài:</b> '+SB.khoi.map(x=>'<code>'+esc(x)+'</code>').join(' ')+'</div>':'')+'</div>';
  h+='<div class="tt-cham"><b>Chấm '+SB.cham.reduce((s,c)=>s+c.d,0)+' điểm</b>'+(KQ?' — tự chấm: <b class="'+(KQ.diem===KQ.toiDa?'tt-dat':'tt-chua')+'">'+KQ.diem+'/'+KQ.toiDa+'</b>'+(KQ.gv?' (+'+KQ.gv+' điểm thầy cô chấm)':''):' <i>(chạy chương trình để tự chấm)</i>')+'<ul>';
  SB.cham.forEach((c,i)=>{ const r=KQ&&KQ.ds[i]; const dau=!r?'•':r.ok===null?'👀':r.ok?'✅':'❌'; h+='<li>'+dau+' '+esc(c.t)+' <span class="tt-d">('+c.d+'đ'+(c.k?'':', thầy cô chấm')+')</span></li>'; });
  h+='</ul></div>';
  if(GV()&&SB.dapan) h+='<span class="tt-da">'+(dapAnCu?'↩ Trả lại chương trình học sinh':'🔑 Nạp đáp án')+'</span>';
  h+='</div>'; UI.sbTT.innerHTML=h; }
// đáp án viết gọn → khối Blockly (JSON) — tên motor / đèn / nam châm lấy theo robot đang mở
function khoiDapAn(ds){
  const ten=k=>{ if(k==='den') return (ST.den[0]||{}).ten||'_'; if(k==='nc') return (ST.namcham[0]||{}).ten||'_'; const i=timMotorCham(k); return i>=0?ST.motor[i].ten:'_'; };
  const bien=new Map(), tin=new Set(), bV=t=>{ bien.set(t,1); return {id:'v_'+t}; };
  const bl=(type,fields,inputs)=>{ const o={type}; if(fields) o.fields=fields; if(inputs){ for(const k in inputs) if(inputs[k]===undefined) delete inputs[k]; o.inputs=inputs; } return o; };
  // số: con số | ['bien',tên] | ['muc',i,ds] | ['ts',tên] | ['viTri',motor] | ['gio'] · điều kiện: ['mat',màu] ['thay'] ['bam'] ['khong',đk] ['va'|'hoac',đk,đk] ['ss',số,'<',số] ['dung',biến] ['xongXe']
  const GT=x=>{ if(!Array.isArray(x)) return {shadow:{type:typeof x==='number'?'math_number':'text',fields:typeof x==='number'?{NUM:x}:{TEXT:x}}}; const [l,a,b,c]=x; let k;
    if(l==='bien') k=bl('go_variables_variable',{VARIABLE:bV(a)}); else if(l==='muc') k=bl('go_list_item',{LIST:bV(b)},{INDEX:GT(a)}); else if(l==='ts') k=bl('go_myblock_param',{TS:a}); else if(l==='viTri') k=bl('go_sensing_motor_position',{MOTOR:ten(a),UNITS:'deg'}); else if(l==='gio') k=bl('go_sensing_timer_value'); else if(l==='huong') k=bl('go_sensing_drive_heading');
    else if(l==='tinh') k=bl('go_operator_math',{MATH:b},{NUM1:GT(a),NUM2:GT(c)}); return {shadow:{type:'math_number',fields:{NUM:0}},block:k}; };
  const DK=x=>{ if(typeof x==='string') x=[x]; const [l,a,b,c]=x; let k;
    if(l==='mat') k=bl('go_sensing_eye_detect',{COLORS:a}); else if(l==='thay') k=bl('go_sensing_eye_found_object'); else if(l==='bam') k=bl('go_sensing_bumper',{BUMPER:ten('den')}); else if(l==='khong') k=bl('go_operator_not',null,{OPERAND:DK(a)});
    else if(l==='va'||l==='hoac') k=bl('go_operator_and_or',{CHECK:l==='va'?'and':'or'},{OPERAND1:DK(a),OPERAND2:DK(b)}); else if(l==='ss') k=bl('go_operator_comparison',{COMPARISON:b},{NUM1:GT(a),NUM2:GT(c)}); else if(l==='dung') k=bl('go_variables_boolean',{VARIABLE:bV(a)}); else if(l==='true'||l==='false') return {shadow:{type:'go_variables_true_false',fields:{GT:l}}}; else k=bl('go_sensing_drive_is_done'); return {block:k}; };
  const huong=v=>v<0?'rev':'fwd';
  const mot=op=>{ const [l,a,b,c,d,e]=op; switch(l){
    case 'chay': return bl('go_drivetrain_drive_for',{DIRECTION:Array.isArray(a)?(b||'fwd'):huong(a),UNITS:'mm'},{AMOUNT:GT(Array.isArray(a)?a:Math.abs(a))});
    case 're': return bl('go_drivetrain_turn_for',{TURNDIRECTION:a},{AMOUNT:GT(b)});
    case 'huong': return bl('go_drivetrain_turn_to_heading',null,{HEADING:GT(a)});
    case 'datHuong': return bl('go_drivetrain_set_drive_heading',null,{HEADING:GT(a)});
    case 'tocXe': return bl('go_drivetrain_set_drive_velocity',null,{VELOCITY:GT(a)});
    case 'tocRe': return bl('go_drivetrain_set_turn_velocity',null,{VELOCITY:GT(a)});
    case 'xeChay': return bl('go_drivetrain_drive',{DIRECTION:a||'fwd'});
    case 'xeToi': return bl('go_drivetrain_drive_until',{DIRECTION:'fwd',OBSTACLES:a||'object'});
    case 'xeDung': return bl('go_drivetrain_stop_driving');
    case 'quay': case 'quayV': return bl('go_motion_spin_for',{MOTOR:ten(a),DIRECTION:Array.isArray(b)?(c||'fwd'):huong(b),UNITS:l==='quayV'?'rev':'deg'},{AMOUNT:GT(Array.isArray(b)?b:Math.abs(b))});
    case 'vitri': return bl('go_motion_spin_to_position',{MOTOR:ten(a),UNITS:'deg'},{AMOUNT:GT(b)});
    case 'vitriV': return bl('go_motion_spin_to_position',{MOTOR:ten(a),UNITS:'rev'},{AMOUNT:GT(b)});
    case 'tocM': return bl('go_motion_set_motor_velocity',{MOTOR:ten(a)},{VELOCITY:GT(b)});
    case 'datVT': return bl('go_motion_set_motor_position',{MOTOR:ten(a),UNITS:'deg'},{DEGS:GT(b)});
    case 'kieuDung': return bl('go_motion_set_motor_stopping',{MOTOR:ten(a),MODE:b});
    case 'momen': return bl('go_motion_set_motor_torque',{MOTOR:ten(a)},{TORQUE:GT(b)});
    case 'hetGio': return bl('go_motion_set_motor_timeout',{MOTOR:ten(a)},{TIMEOUT:GT(b)});
    case 'mChay': return bl('go_motion_spin',{MOTOR:ten(a),DIRECTION:b||'fwd'});
    case 'mDung': return bl('go_motion_stop_motor',{MOTOR:ten(a)});
    case 'den': return bl('go_looks_set_bumper_color',{BUMPER:ten('den'),COLORS:a});
    case 'nc': return bl('go_magnet_energize',{MAGNET:ten('nc'),ACTION:a});
    case 'denMat': return bl('go_sensing_eye_set_light_on',{MODE:a||'on'});
    case 'tamMat': return bl('go_sensing_eye_set_range',{MODE:a});
    case 'cho': return bl('go_control_wait',null,{DURATION:GT(a)});
    case 'choDK': return bl('go_control_wait_until',null,{CONDITION:DK(a)});
    case 'choMat': return bl('go_control_wait_until',null,{CONDITION:DK(['mat',a])});
    case 'choBam': return bl('go_control_wait_until',null,{CONDITION:DK('bam')});
    case 'choNha': return bl('go_control_wait_until',null,{CONDITION:DK(['khong','bam'])});
    case 'in': return bl('go_looks_print',null,{DATA:GT(a)});
    case 'xoaIn': return bl('go_looks_clear_all_rows');
    case 'datGio': return bl('go_sensing_reset_timer');
    case 'dat': return bl('go_variables_set_variable',{VARIABLE:bV(a)},{VALUE:GT(b)});
    case 'doi': return bl('go_variables_change_variable',{VARIABLE:bV(a)},{VALUE:GT(b)});
    case 'datDung': return bl('go_variables_set_boolean',{VARIABLE:bV(a)},{VALUE:DK(b)});
    case 'ds': return bl('go_list_set',{LIST:bV(a)},{I1:GT(b[0]),I2:GT(b[1]),I3:GT(b[2])});
    case 'goi': return b===undefined?bl('go_myblock_call',{TEN:a}):bl('go_myblock_call_n',{TEN:a},{ARG:GT(b)});
    case 'phat': tin.add(a); return bl(b?'go_events_broadcast_and_wait':'go_events_broadcast',{BROADCAST_OPTION:a});
    case 'kc': return {...mot(a),extraState:{tat:true}};   // and don't wait
    case 'lap': return bl('go_control_repeat',null,{TIMES:GT(a),SUBSTACK:chuoi(b)});
    case 'maiMai': return bl('go_control_forever',null,{SUBSTACK:chuoi(a)});
    case 'neu': return c?bl('go_control_if_then_else',null,{CONDITION:DK(a),SUBSTACK:chuoi(b),SUBSTACK2:chuoi(c)}):bl('go_control_if_then',null,{CONDITION:DK(a),SUBSTACK:chuoi(b)});
    case 'neu3': return bl('go_control_if_elseif_else',null,{CONDITION1:DK(a),SUBSTACK1:chuoi(b),CONDITION2:DK(c),SUBSTACK2:chuoi(d),SUBSTACK_ELSE:chuoi(e||[])});
    case 'neuMat': return bl('go_control_if_then_else',null,{CONDITION:DK(['mat',a]),SUBSTACK:chuoi(b),SUBSTACK2:chuoi(c||[])});
  } throw new Error('đáp án: lệnh lạ '+l); };
  const chuoi=ops=>{ if(!ops||!ops.length) return undefined; const bs=ops.map(mot); for(let i=bs.length-2;i>=0;i--) bs[i].next={block:bs[i+1]}; return {block:bs[0]}; };
  const P=Array.isArray(ds)?{chinh:ds}:ds, blocks=[], them=(goc,ops)=>{ const c=chuoi(ops); if(c) goc.next=c; blocks.push(goc); };
  them({type:'go_events_when_started',x:30,y:30},P.chinh);
  let y=30; Object.entries(P.khoi||{}).forEach(([t,o])=>{ them({type:o.ts?'go_myblock_define_n':'go_myblock_define',x:470,y,fields:o.ts?{TEN:t,TS:o.ts}:{TEN:t}},o.lam); y+=70+48*JSON.stringify(o.lam).split('["').length; });
  Object.entries(P.nhan||{}).forEach(([t,o])=>{ tin.add(t); them({type:'go_events_when_broadcasted',x:470,y,fields:{BROADCAST_OPTION:t}},o); y+=70+48*JSON.stringify(o).split('["').length; });
  return {blocks:{languageVersion:0,blocks},variables:[...[...bien.keys()].map(t=>({name:t,id:'v_'+t})),...[...tin].map(t=>({name:t,id:'t_'+t,type:'broadcast_msg'}))]};
}
function napDapAn(){ if(!ws||!SB.dapan) return; dapAnCu=dapAnCu||Blockly.serialization.workspaces.save(ws);
  ws.clear(); Blockly.serialization.workspaces.load(khoiDapAn(SB.dapan),ws); veTT(); bao('🔑 Đã nạp đáp án — bấm ▶ để chạy và xem tự chấm.',3500); }
function doiDapAn(){ if(dapAnCu){ ws.clear(); Blockly.serialization.workspaces.load(dapAnCu,ws); dapAnCu=null; veTT(); bao('↩ Đã trả lại chương trình trước đó.'); } else napDapAn(); }
function veTT(){ if(!UI.sbTT||!SB) return; if(SB.cham) return veTTCham(); let h='<b>'+esc(SB.ten||'Sa bàn của em')+'</b>'+(SB.moi?' <span class="tt-nut">'+(UI.sbTT.classList.contains('thu')?'▸ xem đề':'▾ thu gọn')+'</span>':'')+'<div class="tt-ghi">'+esc(SB.ghi||'')+'</div>';
  const M=ST&&ST.moi; if(SB.moi&&M){ const n=SB.moi.lich.length; h+=`<div class="vx-moi">🪲 Bắt được <b>${M.bat}/${n}</b> · 💨 Thoát <b>${M.thoat}</b> · 🔴 Đèn đỏ khi bắt <b>${M.denDo}/${M.bat}</b>${M.xong?(M.bat>=SB.moi.dat?' · <b style="color:#1a8a3a">✅ ĐẠT</b>':' · <b style="color:#c62828">Chưa đạt — thử lại nhé!</b>'):''}</div>`; }
  UI.sbTT.innerHTML=h; }
function canMoi(){ return (ST.motor||[]).find(m=>{ if(m.xe) return false; if(m.gh===undefined){ try{ m.gh=gioiHanMotor(m); }catch(e){ m.gh=null; } } return m.gh&&m.gh.dong; }); }
function bayDangMo(){ const m=canMoi(); if(!m) return 'mo'; const d=Math.abs(m.pos-m.gh[m.gh.dong]); return d<=6?'dong':d>=16?'mo':'giua'; }
function taoConMoi(){ const g=new THREE.Group(), mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.5});
  const than=new THREE.Mesh(new THREE.SphereGeometry(14,20,14),mat(0xE53935)); than.scale.set(1.25,1,.75); than.position.z=11; g.add(than);
  const dau=new THREE.Mesh(new THREE.SphereGeometry(7,14,10),mat(0x222222)); dau.position.set(18,0,12); g.add(dau);
  [-1,1].forEach(s=>{ const c=new THREE.Mesh(new THREE.CircleGeometry(12,18),new THREE.MeshStandardMaterial({color:0xddeeff,transparent:true,opacity:.6,side:THREE.DoubleSide})); c.position.set(-2,s*12,22); c.rotation.x=s*.5; g.add(c); });
  return g; }
function datMoi(){
  ST.moiChay=false;
  if(ST.moiTam){ scene.remove(ST.moiTam); ST.moiTam=null; }
  ST.den.forEach(d=>{ d.moi=false; });
  if(!SB||!SB.moi){ ST.moi=null; return; }
  let g=ST.doVatG; if(!g){ g=taoConMoi(); const [x,y]=toaDo((SB.c+1)/2,(SB.h+1)/2); g.position.set(x-170,y-60,0); scene.add(g); ST.moiTam=g; }
  g.visible=true; g.scale.setScalar(1); g.updateMatrixWorld(true);
  const B=new THREE.Box3().setFromObject(g), c=B.getCenter(V());
  ST.moi={g,i:0,pha:'cho',t0:0,bat:0,thoat:0,denDo:0,xong:false,p0:g.position.clone(),c0:c,h0:(B.max.z-B.min.z)/2,lech:c.clone().sub(g.position)};
  veTT(); }
function diemDau(){ const d=ST.den[0]; if(!d) return null; d.p.cl.updateMatrixWorld(true); const b=thanCucBo(d.p.o).clone().applyMatrix4(d.p.cl.matrixWorld); return V((b.min.x+b.max.x)/2,(b.min.y+b.max.y)/2,b.max.z); }
function dichMoi(u,tu,den,s0,s1){ const M=ST.moi, s=s0+(s1-s0)*u; const c=tu.clone().lerp(den,u); c.z+=Math.sin(Math.PI*u)*90;
  M.g.scale.setScalar(s); M.g.position.copy(c).addScaledVector(M.lech,-s); }
function capNhatMoi(dt){
  const M=ST.moi; if(!M||M.xong) return; const t=ST.tSim, L=SB.moi, d=ST.den[0], SC=.55;
  const dich=()=>{ const p=diemDau(); return p?p.add(V(0,0,M.h0*SC)):M.c0.clone().add(V(0,0,150)); };
  const xongLuot=()=>{ if(M.i>=L.lich.length){ M.xong=true; bao(M.bat>=L.dat?`✅ Bắt được ${M.bat}/${L.lich.length} con — ĐẠT!`:`Bắt được ${M.bat}/${L.lich.length} con — cần ≥ ${L.dat}. Thử lại nhé!`,5000); } veTT(); };
  if(M.pha==='cho'){ if(M.i<L.lich.length&&t>=L.lich[M.i]){ M.pha='bay'; M.t0=t; M.i++; } return; }
  if(M.pha==='bay'){ const u=Math.min(1,(t-M.t0)/1.2); dichMoi(u,M.c0,dich(),1,SC);
    if(u>=1){ if(bayDangMo()==='mo'){ M.pha='dau'; M.t0=t; if(d) d.moi=true; bao('🪲 Côn trùng đậu lên nút!',1400); }
      else { M.pha='ve'; M.t0=t; M.thoat++; bao('Càng đang khép — côn trùng bay đi mất!',1800); veTT(); } } return; }
  if(M.pha==='dau'){ dichMoi(1,M.c0,dich(),1,SC);
    if(bayDangMo()==='dong'){ M.pha='bat'; M.t0=t; M.daDo=false; bao('🎯 Bắt được!',1400); M.bat++; veTT(); }
    else if(t-M.t0>L.giu){ M.pha='ve'; M.t0=t; M.thoat++; if(d) d.moi=false; bao('💨 Côn trùng thoát rồi!',1600); veTT(); } return; }
  if(M.pha==='bat'){ dichMoi(1,M.c0,dich(),1,SC);
    if(!M.daDo&&t-M.t0<=1.5&&d&&d.mau==='red'){ M.daDo=true; M.denDo++; veTT(); }
    if(bayDangMo()!=='dong'){ M.pha='an'; M.t0=t; M.g.visible=false; if(d) d.moi=false; return; }
    // càng cứ khép mãi: con đã bắt coi như ăn xong, lượt sau vẫn tới (và sẽ không đậu được)
    if(M.i<L.lich.length&&t>=L.lich[M.i]){ if(d) d.moi=false; M.pha='bay'; M.t0=t; M.i++; dichMoi(0,M.c0,M.c0,1,1); return; }
    if(M.i>=L.lich.length&&t-M.t0>3){ if(d) d.moi=false; dichMoi(0,M.c0,M.c0,1,1); M.pha='cho'; xongLuot(); } return; }
  if(M.pha==='an'){ if(t-M.t0>.6){ M.g.visible=true; dichMoi(0,M.c0,M.c0,1,1); M.pha='cho'; xongLuot(); } return; }
  if(M.pha==='ve'){ const u=Math.min(1,(t-M.t0)/1.2); dichMoi(u,dich(),M.c0,SC,1); if(u>=1){ M.pha='cho'; xongLuot(); } return; }
}
// --- hai cơ cấu cùng một motor va vào nhau (hai càng kẹp khép lại): tìm khoảng góc motor quay được ---
function gioiHanMotor(m){
  const ds=ST.nhom.filter(N=>N.g.motor===m.m&&N.g.k!==undefined&&!N.g.khoa&&N.phan.length&&!ST.K.banh.some(b=>b.g===N.g));
  if(!ds.length) return null;
  { const i=ST.motor.filter(x=>!x.xe).indexOf(m), g=((window.__congBai||{}).gh||{})['m'+i]; if(g) return {lo:g[0],hi:g[1],dong:null}; }
  const gocNhom=ds[0].piv.parent;   // cơ cấu nằm trên thân chuyển động: chỉ xét va với chi tiết của chính thân đó
  const phanCua=cl=>{ const p=ST.phan.find(x=>x.cl===cl); if(!p.hop0) p.hop0=hopTrongPiv(cl,p.o); return p; };
  // điểm mẫu (khung pivot) và hộp chi tiết (khung riêng của chi tiết, lấy từ chính các điểm mẫu)
  const rang=p=>RANG[XN.ten(p.o)]!==undefined;   // bánh răng ăn khớp nhau là chuyện bình thường, không tính là va
  const D=ds.map(N=>{ const pts=[], ptr=[], hops=[]; N.phan.forEach(cl=>{ const p=phanCua(cl), r=rang(p); const Ci=new THREE.Matrix4().copy(cl.matrix).invert(), b=new THREE.Box3();
      p.hop0.goc.forEach(v=>{ (r?ptr:pts).push(v.x,v.y,v.z); b.expandByPoint(v.clone().applyMatrix4(Ci)); }); if(!b.isEmpty()) hops.push({Ci,b:b.expandByScalar(-1.2),r}); });
    return {N,pts:new Float32Array(pts),ptr:new Float32Array(ptr),hops}; });
  // thân đứng yên: chỉ cần hộp (vật bị va), không cần điểm
  const dangQuay=new Set(ds.flatMap(N=>N.phan)), than={N:null,pts:new Float32Array(0),ptr:new Float32Array(0),hops:[]};
  tinhHop(); const hopQuay=ds.map(N=>ST.phan.filter(p=>p.N===N&&p.hop&&!p.hop.isEmpty()).map(p=>p.hop.clone().expandByScalar(3)));
  ST.phan.forEach(p=>{ if(p.N||dangQuay.has(p.cl)||XN.laChot(p.o)||(p.tr||robotG)!==gocNhom&&(p.tr&&(ST.lk||[]).some(L=>L.than.some(t=>t.G===p.tr))||gocNhom!==robotG)) return; const gan=new Set(); if(p.hop) hopQuay.forEach((hs,i)=>{ if(hs.some(h=>h.intersectsBox(p.hop))) gan.add(ds[i]); });   // chi tiết thân sát cơ cấu (giá đỡ, ổ trục) bỏ qua — chỉ tính va vào phần thân ở xa
    const b=new THREE.Box3(), Ci=new THREE.Matrix4().copy(p.cl.matrix).invert(), h=hopTrongPiv(p.cl,p.o);
    h.goc.forEach(v=>b.expandByPoint(v.clone().applyMatrix4(Ci))); if(!b.isEmpty()) than.hops.push({Ci,b:b.expandByScalar(-1.2),r:rang(p),gan}); });
  D.push(than);
  const M=new THREE.Matrix4(), RA=new THREE.Matrix4(), RB=new THREE.Matrix4(), T=new THREE.Matrix4();
  let nCang=0; const dem=a=>{ let n=0; nCang=0; for(const A of D) for(const B of D){ if(A===B||!A.N) continue; const n0=n;
      RA.makeRotationAxis(A.N.d,A.N.g.k*a*RAD).setPosition(A.N.piv.position); if(B.N){ RB.makeRotationAxis(B.N.d,B.N.g.k*a*RAD).setPosition(B.N.piv.position); RB.invert(); } else RB.identity();
      for(const H of B.hops){ if(H.gan&&H.gan.has(A.N)) continue; M.copy(H.Ci).multiply(RB).multiply(RA); const e=M.elements, b=H.b;
        for(const P of H.r?[A.pts]:[A.pts,A.ptr]) for(let i=0;i<P.length;i+=3){ const x=P[i], y=P[i+1], z=P[i+2];
          const X=e[0]*x+e[4]*y+e[8]*z+e[12]; if(X<b.min.x||X>b.max.x) continue; const Y=e[1]*x+e[5]*y+e[9]*z+e[13]; if(Y<b.min.y||Y>b.max.y) continue;
          const Z=e[2]*x+e[6]*y+e[10]*z+e[14]; if(Z<b.min.z||Z>b.max.z) continue; n++; } }
      if(B.N) nCang+=n-n0; } return n; };
  const c0=dem(0), k0=nCang, BUOC=2; let hi=null, lo=null, dong=null;
  for(let a=BUOC;a<=360;a+=BUOC) if(dem(a)>c0+3){ hi=a-BUOC; if(nCang>k0+3) dong='hi'; break; }
  for(let a=-BUOC;a>=-360;a-=BUOC) if(dem(a)>c0+3){ lo=a+BUOC; if(nCang>k0+3&&!dong) dong='lo'; break; }
  if(hi===null&&lo===null) return null;
  return {lo:lo===null?-Infinity:lo, hi:hi===null?Infinity:hi, dong};   // dong: phía hai càng khép vào nhau
}
function thapNhat(N,goc){ const q=new THREE.Quaternion().setFromAxisAngle(N.d,goc); let z=1e9;
  N.phan.forEach(cl=>{ const p=ST.phan.find(x=>x.cl===cl); if(!p||!p.hop0) { if(p) p.hop0=hopTrongPiv(cl,p.o); else return; }
    p.hop0.goc.forEach(v=>{ const w=v.clone().applyQuaternion(q).add(N.piv.position); if(N.piv.parent!==robotG) w.applyMatrix4(N.piv.parent.matrix); if(w.z<z) z=w.z; }); }); return z; }
function hopTrongPiv(cl,o){ const b=new THREE.Box3(), g=[]; const Bc=o&&laTB(o)?thanCucBo(o).clone().expandByScalar(1):null, Ci=Bc?new THREE.Matrix4().copy(cl.matrix).invert():null; cl.traverse(m=>{ if(!m.isMesh||m.userData.anChon) return; if(!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const M=new THREE.Matrix4(); let x=m; const ds=[]; while(x&&x!==cl){ ds.push(x); x=x.parent; } M.copy(cl.matrix); for(let i=ds.length-1;i>=0;i--) M.multiply(ds[i].matrix);
    b.union(m.geometry.boundingBox.clone().applyMatrix4(M));
    // điểm mẫu trên lưới thật (bánh răng, bánh xe quay tròn không bị coi là chạm đất như hộp bao)
    const pa=m.geometry.attributes.position; if(pa){ const st=Math.max(1,Math.floor(pa.count/140)); for(let i=0;i<pa.count;i+=st){ const w=V(pa.getX(i),pa.getY(i),pa.getZ(i)).applyMatrix4(M); if(Bc&&!Bc.containsPoint(w.clone().applyMatrix4(Ci))) continue; g.push(w); } } });
  return {b,goc:g}; }

// --- va chạm 2D (hộp có hướng) ---
function obbRobot(p){ // hộp của chi tiết trong toạ độ sa bàn: tâm, trục, nửa cạnh, z
  const P=ST.de?{x:robotG.position.x,y:robotG.position.y,th:robotG.rotation.z}:ST.pose, b=p.hop, c=Math.cos(P.th), s=Math.sin(P.th);   // đế quay: thân robot xoay trên đế
  const cx=(b.min.x+b.max.x)/2, cy=(b.min.y+b.max.y)/2;
  return {cx:P.x+c*cx-s*cy,cy:P.y+s*cx+c*cy,a:P.th,hx:(b.max.x-b.min.x)/2,hy:(b.max.y-b.min.y)/2,z0:b.min.z,z1:b.max.z}; }
function chongOBB(A,B){ const ax=[[Math.cos(A.a),Math.sin(A.a)],[-Math.sin(A.a),Math.cos(A.a)],[Math.cos(B.a),Math.sin(B.a)],[-Math.sin(B.a),Math.cos(B.a)]];
  let min=1e9, tr=null; const d=[B.cx-A.cx,B.cy-A.cy];
  for(const [ux,uy] of ax){ const pA=A.hx*Math.abs(Math.cos(A.a)*ux+Math.sin(A.a)*uy)+A.hy*Math.abs(-Math.sin(A.a)*ux+Math.cos(A.a)*uy);
    const pB=B.hx*Math.abs(Math.cos(B.a)*ux+Math.sin(B.a)*uy)+B.hy*Math.abs(-Math.sin(B.a)*ux+Math.cos(B.a)*uy);
    const dd=d[0]*ux+d[1]*uy, o=pA+pB-Math.abs(dd); if(o<=0) return null; if(o<min){ min=o; tr=[ux*Math.sign(dd||1),uy*Math.sign(dd||1)]; } }
  return {sau:min,huong:tr}; }
function xamNhap(){ let s=0; for(const p of ST.phan){ if(!p.hop||p.hop.isEmpty()) continue; const A=obbRobot(p); if(A.z0>58) continue;
    for(const t of ST.tuong){ const c=chongOBB(A,t); if(c) s+=c.sau; } } return s; }
function obbVat(V0){ const g=V0.g; return {cx:g.position.x,cy:g.position.y,a:g.rotation.z,hx:V0.kt.hx,hy:V0.kt.hy,z0:g.position.z,z1:g.position.z+V0.kt.h}; }
function dayVat(P0){   // robot đẩy vật; vật kẹt tường thì robot đứng lại
  for(const V0 of ST.vat){ if(V0.tren||V0.hut||V0.v.eye||!V0.g.visible) continue; let B=obbVat(V0);
    for(const p of ST.phan){ if(!p.hop||p.hop.isEmpty()) continue; const A=obbRobot(p); if(A.z1<B.z0+.5||A.z0>B.z1-.5) continue;
      if(A.z1<=B.z0+7) continue;   // càng mỏng luồn dưới vật
      if(V0.v.loai==='dia'&&/^Nam châm điện/.test(XN.ten(p.o))) continue;   // nam châm hạ xuống mặt đĩa: chạm từ trên, không hất đĩa đi
      const ch=chongOBB(A,B); if(!ch) continue;
      V0.g.position.x+=ch.huong[0]*(ch.sau+.2); V0.g.position.y+=ch.huong[1]*(ch.sau+.2); B=obbVat(V0);
      if(ST.tuong.some(t=>chongOBB(B,t))){ V0.g.position.x-=ch.huong[0]*(ch.sau+.2); V0.g.position.y-=ch.huong[1]*(ch.sau+.2); return false; } } }
  return true; }
function capNhatVat(P0){
  const dTh=ST.pose.th-P0.th, c0=Math.cos(dTh), s0=Math.sin(dTh);
  ST.vat.forEach(V0=>{ const g=V0.g;
    if(V0.hut){ const M=GOC(V0.hut.p); const p=V(0,36,0).applyMatrix4(M); g.position.set(p.x,p.y,Math.max(0,p.z-V0.kt.h/2)); return; }
    if(V0.v.roi&&ST.motor[0]&&Math.abs(ST.motor[0].pos)>20) V0.daRoi=Math.sign(ST.motor[0].pos);   // mâm nghiêng: hàng trượt khỏi mâm về phía mâm hạ xuống
    if(V0.daRoi&&g.position.z>0){ g.position.z=Math.max(0,g.position.z-3); const N=ST.nhom.find(n=>n.g.motor===ST.motor[0].m); if(N&&V0.cho){ const d=N.d.clone().transformDirection(robotG.matrixWorld), h=V(0,0,1).cross(d).normalize().multiplyScalar(Math.sign(N.g.k||1)*V0.daRoi*2.2); g.position.x+=h.x; g.position.y+=h.y; } }
    if(V0.v.eye||V0.v.nc&&!V0.daHut){ return; }   // vật người đưa trước Mắt / đĩa chờ dưới nam châm: không rơi, không bị đẩy
    // đỡ bởi chi tiết robot: mặt trên chi tiết nằm dưới đáy vật, chồng trong mặt bằng
    const B=obbVat(V0); let do_=0, boi=null;
    ST.phan.forEach(p=>{ if(!p.hop||p.hop.isEmpty()) return; const A=obbRobot(p); if(A.z1>B.z0+4||A.z1<1) return; if(!chongOBB({...A,hx:A.hx-1,hy:A.hy-1},B)) return; if(A.z1>do_){ do_=A.z1; boi=p; } });
    if(boi&&(do_>g.position.z-4)){ if(!V0.tren){ V0.tren=true; }
      // đi theo robot
      const dx=g.position.x-P0.x, dy=g.position.y-P0.y; g.position.x=ST.pose.x+c0*dx-s0*dy; g.position.y=ST.pose.y+s0*dx+c0*dy; g.rotation.z+=dTh; g.position.z=do_; }
    else { V0.tren=false; g.position.z=Math.max(0,g.position.z-6); } });
}
function chamTruoc(d){ // mặt nút của LED Bumper chạm tường / vật
  const M=GOC(d.p), o=V(0,14,0).applyMatrix4(M), n=V(0,1,0).transformDirection(M);
  const thu=o.clone().addScaledVector(n,2.5); if(thu.z>62) return false;
  for(const t of ST.tuong){ if(chongOBB({cx:thu.x,cy:thu.y,a:0,hx:6,hy:6},t)) return true; }
  for(const V0 of ST.vat){ const B=obbVat(V0); if(thu.z>B.z1) continue; if(chongOBB({cx:thu.x,cy:thu.y,a:0,hx:6,hy:6},B)) return true; }
  return false; }

// --- Eye ---
const RC=new THREE.Raycaster();
// hệ trục gốc của thiết bị trong CAD (giống nhau ở mọi bài): mặt kính của Mắt, mặt nút LED Bumper, đầu Nam châm đều quay về +Y
const GOC=p=>p.cl.children[0].matrixWorld;
function nhinMat(e){
  e.p.cl.updateWorldMatrix(true,false); vatG.updateMatrixWorld(true);   // ngay sau khi đặt lại sa bàn (chưa vẽ khung nào) ma trận còn cũ
  const M=GOC(e.p), o=V(0,19.2,0).applyMatrix4(M), n=V(0,1,0).transformDirection(M).normalize();
  RC.set(o,n); RC.far=60; const ms=[]; vatG.children.forEach(g=>{ if(g.visible) g.traverse(m=>{ if(m.isMesh) ms.push(m); }); }); sanG.traverse(m=>{ if(m.isMesh&&m.userData.tuong) ms.push(m); });
  let best=null; RC.intersectObjects(ms,false).forEach(h=>{ if(!best||h.distance<best.distance) best=h; });
  let kq={xa:null,mau:null};
  if(best){ let x=best.object; while(x&&!x.userData.vat&&x.parent) x=x.parent; kq={xa:best.distance,mau:x&&x.userData.vat?x.userData.vat.m:null}; }
  if(n.z<-1e-3){ const t=-o.z/n.z; if(t>0&&t<60&&(!best||t<best.distance)){ const p=o.clone().addScaledVector(n,t); kq={xa:t,mau:mauSan(p.x,p.y)}; } }
  return kq; }

// --- drivetrain ---
function tocDoBen(vF,w){ // (tiến mm/s, quay rad/s) → tốc độ "tiến" hai bên (độ/giây)
  const a=ST.Jt[0], b=ST.Jp[0], c=ST.Jt[1], d=ST.Jp[1], D=a*d-b*c;
  if(Math.abs(D)<1e-9){ const k=(a+b)||1; return [vF/k,vF/k]; }
  return [(vF*d-b*w)/D,(a*w-c*vF)/D]; }
function datBen(uT,uP){ ST.xeT.forEach(m=>{ m.cmd={kieu:'tocdo',u:m.sF*uT}; }); ST.xeP.forEach(m=>{ m.cmd={kieu:'tocdo',u:m.sF*uP}; }); }
function capNhatXe(dt){
  const xe=ST.xe; let [uT,uP]=[0,0];
  const lam=(vF,w,phan)=>{ let [a,b]=tocDoBen(vF,w); const m=Math.max(Math.abs(a),Math.abs(b))||1, lim=phan/100*VMAX; return [a/m*lim,b/m*lim]; };
  if((xe.mode==='chayDen'||xe.mode==='reDen'||xe.mode==='chayToi')&&xe.hetGio&&ST.tSim-(xe.t0??ST.tSim)>xe.hetGio){ xeXong(); return; }
  if(xe.mode==='chayToi'&&((xe.vc==='object'&&R.thayVat())||(xe.vc==='crash'&&R.vaCham()))){ xeXong(); return; }
  if(xe.mode==='chay'||xe.mode==='chayDen'||xe.mode==='chayToi'){ [uT,uP]=lam(xe.huong,0,xe.vel); }
  if(xe.mode==='re'||xe.mode==='reDen'){ [uT,uP]=lam(0,-xe.huong,xe.tvel); }
  if(xe.mode==='chayDen'){ const con=xe.dich-Math.abs(xe.diDuoc||0); if(con<=0.5){ xeXong(); return; }
    const k=Math.min(1,con/Math.max(1,Math.abs(vF1(uT,uP))*dt)); uT*=k; uP*=k; if(ST.ket>1.5){ xeXong(); return; } }
  if(xe.mode==='reDen'){ const da=(ST.pose.th-xe.th0)/RAD*(-xe.huong); const con=xe.dich-da; if(con<=.15){ xeXong(); return; }
    const w=Math.abs(wQuay(uT,uP))/RAD*dt, k=Math.min(1,con/Math.max(1e-6,w)); uT*=k; uP*=k; if(ST.ket>1.5){ xeXong(); return; } }
  datBen(uT,uP);
}
const vF1=(a,b)=>ST.Jt[0]*a+ST.Jp[0]*b, wQuay=(a,b)=>ST.Jt[1]*a+ST.Jp[1]*b;
function xeXong(){ const x=ST.xe, f=x.xong; x.mode=null; dungXe(); f&&f(); }
function dungXe(){ [...ST.xeT,...ST.xeP].forEach(m=>{ m.cmd=null; m.giu=m.pos; }); }
function heading(){ let h=-(ST.pose.th-ST.th0)/RAD+ST.headingBu; h=((h%360)+360)%360; return h; }

// =====================================================================================
// 7. CHẠY CHƯƠNG TRÌNH
// =====================================================================================
let dangChay=false, phien=0, cheDoBuoc=false, choBuoc=null;
const DUNG={dung:1};
function nhip(){ const p=phien; return new Promise((ok,loi)=>{ ST.cho=ST.cho||[]; ST.cho.push(()=>p===phien&&dangChay?ok():loi(DUNG)); }); }
function choDen(dk){ return new Promise((ok,loi)=>{ const p=phien; const f=()=>{ if(p!==phien||!dangChay) return loi(DUNG); if(dk()) ok(); else ST.cho.push(f); }; ST.cho=ST.cho||[]; ST.cho.push(f); }); }
const timMotor=t=>ST.motor.find(m=>m.ten===t);
const timDen=t=>ST.den.find(d=>d.ten===t)||(ST.den.length===1?ST.den[0]:null), timMat=t=>(t?ST.mat.find(e=>e.ten===t):null)||ST.mat[0], timNC=t=>ST.namcham.find(n=>n.ten===t)||(ST.namcham.length===1?ST.namcham[0]:null);
function canXe(){ if(!ST.coXe) throw new Error(NN==='vi'?'Robot chưa có Drivetrain (motor bánh trái + phải) — khối Hệ thống truyền động không chạy được.':'This robot has no Drivetrain (left + right wheel motors).'); }
function canMotor(t){ const m=timMotor(t); if(!m) throw new Error((NN==='vi'?'Không có thiết bị "':'No device "')+t+'".'); return m; }
const huongXe=h=>(h==='rev'||h==='reverse')?-1:1, huongRe=h=>h==='left'?-1:1;
const choXong=(dat,cho)=>new Promise((ok,loi)=>{ const p=phien; dat(()=>p===phien?ok():loi(DUNG)); if(!cho) ok(); });
const DON={deg:1,degrees:1,rev:360,turns:360};
function mu(v){ return Math.max(0,Math.min(100,+v||0)); }
const R={
  nhip, cho:s=>{ const t=ST.tSim+(+s||0); return choDen(()=>ST.tSim>=t); },
  choDen,
  // highlight + chạy từng bước
  hl:async id=>{ if(!dangChay) throw DUNG; if(ws) ws.highlightBlock(id); R._id=id;
    if(cheDoBuoc){ await new Promise((ok,loi)=>{ const p=phien; choBuoc=()=>p===phien?ok():loi(DUNG); }); } },
  // drivetrain
  chay:async(h)=>{ canXe(); Object.assign(ST.xe,{mode:'chay',huong:huongXe(h),diDuoc:0,t0:ST.tSim}); await nhip(); },
  chayDoan:async(h,d,dv,cho=true)=>{ canXe(); d=+d||0; d=Math.abs(d)*(dv==='in'||dv==='inches'?25.4:1)*Math.sign(d||1); const hg=huongXe(h)*Math.sign(d||1);
    await choXong(xong=>Object.assign(ST.xe,{mode:'chayDen',huong:hg,dich:Math.abs(d),diDuoc:0,t0:ST.tSim,xong}),cho); },
  chayToi:async(h,vc,cho=true)=>{ canXe(); await choXong(xong=>Object.assign(ST.xe,{mode:'chayToi',huong:huongXe(h),vc,diDuoc:0,t0:ST.tSim,xong}),cho); },
  re:async(h)=>{ canXe(); Object.assign(ST.xe,{mode:'re',huong:huongRe(h),t0:ST.tSim}); await nhip(); },
  reGoc:async(h,g,cho=true)=>{ canXe(); g=+g||0; const hg=huongRe(h)*Math.sign(g||1); await choXong(xong=>Object.assign(ST.xe,{mode:'reDen',huong:hg,dich:Math.abs(g),th0:ST.pose.th,t0:ST.tSim,xong}),cho); },
  reHuong:async(g,cho=true)=>{ canXe(); let d=((+g-heading())%360+540)%360-180; if(Math.abs(d)<.2) return; await R.reGoc(d>0?'right':'left',Math.abs(d),cho); },
  reXoay:async(g,cho=true)=>{ canXe(); const d=(+g||0)-R.xoayTich(); if(Math.abs(d)<.2) return; await R.reGoc(d>0?'right':'left',Math.abs(d),cho); },
  dungXe:async()=>{ ST.xe.mode=null; dungXe(); await nhip(); },
  tocXe:async(v)=>{ ST.xe.vel=mu(v); await nhip(); },
  tocRe:async(v)=>{ ST.xe.tvel=mu(v); await nhip(); },
  kieuDungXe:async(k)=>{ ST.xe.dung=k; [...ST.xeT,...ST.xeP].forEach(m=>m.stopMode=k); await nhip(); },
  hetGioXe:async(s)=>{ ST.xe.hetGio=Math.max(0,+s||0); await nhip(); },
  datHuong:async(g)=>{ ST.headingBu+= (+g||0)-heading(); await nhip(); },
  datXoay:async(g)=>{ ST.rotBu=(+g||0)+(ST.rotTich||0)/RAD; await nhip(); },
  huong:()=>Math.round(heading()*100)/100,
  xoayTich:()=>Math.round((-(ST.rotTich||0)/RAD+(ST.rotBu||0))*100)/100,
  xeXong:()=>!ST.xe.mode||ST.xe.mode==='chay'||ST.xe.mode==='re',
  xeDangChay:()=>Math.hypot(ST.vXe||0)>1||Math.abs(ST.wXe||0)>.02,
  tocDoXe:()=>Math.round(Math.min(100,Math.abs(ST.vXe||0)/(Math.abs(ST.Jt[0]+ST.Jp[0])/2*VMAX||1)*100)),
  vaCham:()=>ST.tSim-(ST.vaChamT??-9)<.15,
  giaToc:k=>{ const a=ST.aXe||[0,0]; return k==='z'?-1:Math.round((k==='x'?a[0]:a[1])/9810*100)/100; },
  // motor
  quay:async(t,h)=>{ const m=canMotor(t); m.cmd={kieu:'quay',huong:huongXe(h)}; await nhip(); },
  quayDoan:async(t,h,n,dv,cho=true)=>{ const m=canMotor(t); const goc=(+n||0)*(DON[dv]||1)*huongXe(h); await choXong(xong=>{ m.cmd={kieu:'den',dich:m.pos+goc,t0:ST.tSim,xong}; },cho); },
  quayDen:async(t,g,dv,cho=true)=>{ const m=canMotor(t); if(typeof dv==='boolean'){ cho=dv; dv='deg'; } await choXong(xong=>{ m.cmd={kieu:'den',dich:(+g||0)*(DON[dv]||1)+(m.bu||0),t0:ST.tSim,xong}; },cho); },
  dungMotor:async(t)=>{ const m=canMotor(t); m.cmd=null; m.giu=m.pos; await nhip(); },
  tocMotor:async(t,v)=>{ canMotor(t).vel=mu(v); await nhip(); },
  kieuDung:async(t,k)=>{ canMotor(t).stopMode=k; await nhip(); },
  momen:async(t,v)=>{ canMotor(t).momen=mu(v); await nhip(); },
  hetGioMo:async(t,s)=>{ canMotor(t).hetGio=Math.max(0,+s||0); await nhip(); },
  datViTri:async(t,g,dv)=>{ const m=canMotor(t); m.bu=m.pos-(+g||0)*(DON[dv]||1); await nhip(); },
  viTri:(t,dv)=>{ const m=canMotor(t); return Math.round((m.pos-(m.bu||0))/(DON[dv]||1)*100)/100; },
  motorXong:t=>{ const m=canMotor(t); return !m.cmd||m.cmd.kieu!=='den'; },
  dangQuay:t=>Math.abs(canMotor(t).u)>1,
  vanTocMo:t=>{ const m=canMotor(t); return Math.round(m.u/VMAX*100); },
  dongDien:t=>{ const m=canMotor(t); return m.ket?100:(Math.abs(m.u)>1?Math.round(20+Math.abs(m.u)/VMAX*30):0); },
  // nam châm
  namCham:async(t,k)=>{ const n=timNC(t); if(!n) throw new Error((NN==='vi'?'Không có "':'No "')+t+'".'); if(k==='boost'){ n.bat=true; hutDia(n); } else { if(n.vat){ n.vat.hut=null; n.vat=null; } n.bat=false; } await nhip(); },
  // LED Bumper
  mauDen:async(t,c)=>{ const d=timDen(t); if(!d) throw new Error((NN==='vi'?'Không có "':'No "')+t+'".'); d.mau=(c==='off'||c==='none')?'none':c; to(d); await nhip(); },
  doSangDen:async(t,v)=>{ const d=timDen(t); if(d){ d.sang=mu(v); to(d); } await nhip(); },
  bam:t=>{ const d=timDen(t); return !!(d&&d.bam); },
  // Eye
  denMat:async(on)=>{ const e=timMat(); if(e) e.den=on==='on'; await nhip(); },
  tamMat:async(k)=>{ const e=timMat(); if(e) e.tam=k==='near'?18:40; await nhip(); },
  congSuatMat:async(v)=>{ const e=timMat(); if(e) e.cs=mu(v); await nhip(); },
  thayVat:()=>{ const e=timMat(); if(!e) return false; const k=nhinMat(e); return k.xa!==null&&k.xa<=(e.tam||40); },
  thayMau:(c)=>{ const e=timMat(); if(!e) return false; const k=nhinMat(e); return k.xa!==null&&k.xa<=(e.tam||40)&&k.mau===c; },
  doSang:()=>{ const e=timMat(); if(!e) return 0; const k=nhinMat(e); return k.xa===null?0:Math.round(Math.max(0,100-k.xa*1.6)); },
  sacDo:()=>{ const e=timMat(); if(!e) return 0; const k=nhinMat(e); return k.xa!==null&&k.xa<=(e.tam||40)?({red:0,green:120,blue:230,yellow:55,black:0}[k.mau]||0):0; },
  // console
  inRa:async(x,xuong)=>{ inRa(x); if(xuong) inRa('\n'); await nhip(); }, xuongDong:async()=>{ inRa('\n'); await nhip(); }, xoaIn:async()=>{ inRa(null); await nhip(); },
  doChinhXac:async(p)=>{ CON.so=+p; await nhip(); }, mauIn:async(c)=>{ CON.mau=c; await nhip(); },
  // timer
  gio:()=>Math.round((ST.tSim-ST.tg0)*100)/100, datLaiGio:async()=>{ ST.tg0=ST.tSim; await nhip(); },
  // My Blocks
  _khoi:{}, goi:async(ten,x)=>{ const f=R._khoi[ten]; if(!f) throw new Error((NN==='vi'?'Chưa định nghĩa khối "':'No definition for "')+ten+'".'); await f(x); await nhip(); },
  // sự kiện
  phat:async(ten)=>{ const ds=(R._nhan[ten]||[]).map(f=>R._chayLuong(f)); await nhip(); return ds; },
  phatCho:async(ten)=>{ await Promise.all((R._nhan[ten]||[]).map(f=>R._chayLuong(f))); },
  dungDuAn:async()=>{ dungChuongTrinh(NN==='vi'?'Dự án đã dừng.':'Project stopped.'); throw DUNG; },
  // toán tử
  khoang:(a,o1,b,o2,c)=>{ const s=(x,o,y)=>o==='<'?x<y:o==='<='?x<=y:o==='>'?x>y:x>=y; return s(+a,o1,+b)&&s(+b,o2,+c); },
  ngauNhien:(a,b)=>{ a=+a; b=+b; if(a>b) [a,b]=[b,a]; return (Number.isInteger(a)&&Number.isInteger(b))?Math.floor(a+Math.random()*(b-a+1)):a+Math.random()*(b-a); },
  lamTron:(n,d)=>{ const k=Math.pow(10,Math.max(0,Math.round(+d||0))); return Math.round((+n||0)*k)/k; },
  ham:(op,n)=>{ n=+n||0; const r=Math.PI/180; return ({abs:Math.abs(n),floor:Math.floor(n),ceiling:Math.ceil(n),sqrt:Math.sqrt(n),sin:Math.sin(n*r),cos:Math.cos(n*r),tan:Math.tan(n*r),asin:Math.asin(n)/r,acos:Math.acos(n)/r,atan:Math.atan(n)/r,ln:Math.log(n),log:Math.log10(n),'e ^':Math.exp(n),'10 ^':Math.pow(10,n),negate:-n})[op]; },
  du:(a,b)=>{ a=+a; b=+b; return b?((a%b)+b)%b:0; },
  chuCai:(i,s)=>{ s=String(s); i=Math.floor(+i||0); return i>=1&&i<=s.length?s[i-1]:''; },
  doi:(x,k)=>k==='NUMBER'?(+x||0):String(x),
  v:{}
};
function hutDia(n){ const M=GOC(n.p), mat=V(0,32,0).applyMatrix4(M);
  // đĩa ngay dưới mặt nam châm (lệch ngang < 26 mm) và cách mặt đĩa không quá 60 mm thì bị hút lên
  let gan=null, xa=26; ST.vat.forEach(V0=>{ if(V0.v.loai!=='dia'||V0.hut) return; const c=V0.g.position.clone(); c.z+=V0.kt.h; const cao=mat.z-c.z, d=Math.hypot(c.x-mat.x,c.y-mat.y); if(cao>=-10&&cao<=60&&d<xa){ xa=d; gan=V0; } });
  if(gan){ gan.hut=n; gan.daHut=true; n.vat=gan; } }
// Console như VEXcode: in cùng hàng, xuống hàng khi được bảo; độ chính xác & màu
const CON={so:6,mau:'black'};
function dinhDang(x){ if(typeof x==='boolean') return x?'True':'False'; if(typeof x==='number'&&isFinite(x)){ if(CON.so===6) return String(Math.round(x*1e6)/1e6); return x.toFixed(CON.so); } return String(x); }
function inRa(x){ if(!UI.sbIn) return; if(x===null){ UI.sbIn.textContent=''; CON.so=6; CON.mau='black'; return; }
  if(x==='\n'){ UI.sbIn.appendChild(document.createTextNode('\n')); }
  else { const s=document.createElement('span'); if(CON.mau!=='black') s.className=CON.mau; s.textContent=dinhDang(x); UI.sbIn.appendChild(s); if(GHI) GHI.inra.push(s.textContent); }
  UI.sbIn.scrollTop=1e9; }

let loiChay=[];
async function chay(buoc){
  if(dangChay) dungChuongTrinh();
  datLai(); batDauGhi(); ST.moiChay=true; phien++; dangChay=true; cheDoBuoc=!!buoc; loiChay=[]; capLoi();
  UI.sbChay.disabled=true; UI.sbDung.disabled=false; if(ws) ws.highlightBlock(null);
  if(innerWidth<=900){ UI.g.classList.add('xem-sb'); capTab(); }
  let code; try{ code=sinhMa(); }catch(e){ baoLoi(e.message); dungChuongTrinh(); return; }
  if(!code.ds){ bao(NN==='vi'?'Chưa có khối <b>khi bắt đầu</b> — kéo khối này (nhóm Sự kiện) vào trước.':'Add a <b>when started</b> block (Events) first.',4000); dungChuongTrinh(); return; }
  luuKhoi();
  const bd=[], gio=[]; R._nhan={}; R.v={}; (ws?ws.getAllVariables():[]).forEach(x=>R.v[x.name]=0);
  R.batDau=f=>bd.push(f); R.khiGio=(n,f)=>gio.push({n:+n||0,f,da:false}); R.khiNhan=(t,f)=>(R._nhan[t]=R._nhan[t]||[]).push(f);
  const p=phien, luong=[];
  R._chayLuong=f=>{ const pr=f().catch(e=>{ if(e!==DUNG&&p===phien){ baoLoi(e&&e.message||String(e)); dungChuongTrinh(); } }); luong.push(pr); return pr; };
  try{ const AF=Object.getPrototypeOf(async function(){}).constructor; await new AF('R',code.ma)(R); }
  catch(e){ baoLoi(e.message); dungChuongTrinh(); return; }
  bd.forEach(f=>R._chayLuong(f));
  if(gio.length) (async()=>{ try{ while(p===phien&&dangChay){ gio.forEach(g=>{ if(!g.da&&R.gio()>g.n){ g.da=true; R._chayLuong(g.f); } }); await nhip(); } }catch(e){} })();
  // xong khi mọi luồng xong (sự kiện hẹn giờ / nhận tin còn chờ thì vẫn chạy)
  (async()=>{ let n=-1; while(p===phien&&dangChay&&n!==luong.length){ n=luong.length; await Promise.allSettled(luong.slice()); }
    if(p===phien&&dangChay&&!gio.some(g=>!g.da)) dungChuongTrinh(); })();
}
function buocNut(){ if(dangChay&&cheDoBuoc){ const f=choBuoc; choBuoc=null; f&&f(); return; } chay(true); }
function baoLoi(m){ loiChay.push(m); capLoi(); bao('⛔ '+esc(m),5000); }
function dungChuongTrinh(tb){ const dang=dangChay; dangChay=false; if(dang&&GHI&&SB&&SB.cham){ KQ=chamDiem(); window.__ghiCuoi=GHI; GHI=null; veTT(); } phien++; cheDoBuoc=false; const cb=choBuoc; choBuoc=null; cb&&cb();
  if(ST){ if(ST.xe) ST.xe.mode=null; (ST.motor||[]).forEach(m=>{ m.cmd=null; m.giu=m.pos; }); const ch=ST.cho||[]; ST.cho=[]; ch.forEach(f=>{ try{f();}catch(e){} }); }
  if(ws) ws.highlightBlock(null);
  if(UI.sbChay){ UI.sbChay.disabled=false; UI.sbDung.disabled=true; } if(tb&&dang) bao(tb); }

// --- thanh Lỗi ---
function demCanhBao(){ if(!ws) return []; const HAT=/^go_events_when_/; return ws.getTopBlocks(false).filter(b=>!HAT.test(b.type)&&!b.isShadow()&&b.isEnabled()); }
function capLoi(){ if(!UI.sbSoW) return; UI.sbSoW.textContent=demCanhBao().length; UI.sbSoE.textContent=loiChay.length; if(UI.loiBox) hienLoi(true); }
function hienLoi(giu){ if(UI.loiBox&&!giu){ UI.loiBox.remove(); UI.loiBox=null; return; } if(!UI.loiBox){ UI.loiBox=document.createElement('div'); UI.loiBox.className='vx-loi'; UI.g.querySelector('.vx-body').appendChild(UI.loiBox); }
  const w=demCanhBao().length; const ds=[...loiChay.map(m=>'<p>⊗ '+esc(m)+'</p>'), ...(w?['<p>⚠ '+w+' '+esc(T('canhBao'))+'</p>']:[])];
  UI.loiBox.innerHTML=ds.join('')||'<p>'+esc(T('khongLoi'))+'</p>'; }

// --- Giám sát (Monitor) ---
let monT=0;
function capNhatMon(){ const t=performance.now(); if(t-monT<150||!UI.sbSens||UI.sbMon.classList.contains('thu')) return; monT=t;
  const L=[], dong=(a,b)=>L.push(`<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`), vi=NN==='vi';
  if(ST.coXe){ dong(vi?'Truyền động · hướng':'Drivetrain heading',heading().toFixed(1)+'°'); dong(vi?'Truyền động · quay':'Drivetrain rotation',R.xoayTich().toFixed(1)+'°'); }
  ST.motor.filter(m=>!m.xe).forEach(m=>dong(m.ten+(vi?' · vị trí':' position'),(m.pos-(m.bu||0)).toFixed(0)+'°'));
  ST.den.forEach(d=>dong(d.ten,(d.bam?(vi?'đang bấm':'pressed'):(vi?'không bấm':'released'))+' · '+(d.mau==='none'?(vi?'tắt':'off'):(vi?TEN_MAU[d.mau]:d.mau))));
  ST.mat.forEach(e=>{ const k=nhinMat(e), thay=k.xa!==null&&k.xa<=(e.tam||40); dong(vi?'Mắt':'Eye',thay?((vi?'thấy vật ':'object ')+k.xa.toFixed(0)+' mm'+(k.mau?' · '+(vi?TEN_MAU[k.mau]:k.mau):'')):(vi?'không thấy':'none')); });
  ST.namcham.forEach(n=>dong(n.ten,n.vat?(vi?'đang hút đĩa':'holding disk'):(n.bat?'boost':'—')));
  dong(vi?'Bộ đếm thời gian':'Timer',(ST.tSim-ST.tg0).toFixed(2)+' s');
  UI.sbSens.innerHTML=L.join('');
  const vs=ws?ws.getAllVariables():[]; UI.sbVars.innerHTML=vs.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(dinhDang(R.v[x.name]??0))}</td></tr>`).join('')||'<tr><td colspan=2 style="color:#8592a6">—</td></tr>'; }

// --- bấm LED Bumper bằng chuột / ngón tay ---
let bamDen=null;
function nhanChuot(e){ if(suaBat) return suaChuot(e); const r=UI.sbC.getBoundingClientRect(); const m=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  RC.setFromCamera(m,camera); RC.far=1e5; const ms=[]; ST.den.forEach(d=>d.p.cl.traverse(x=>{ if(x.isMesh) ms.push(x); }));
  const h=RC.intersectObjects(ms,false)[0]; if(h){ const d=ST.den.find(d=>{ let x=h.object; while(x){ if(x===d.p.cl) return true; x=x.parent; } return false; }); if(d){ d.bamTay=true; bamDen=d; controls.enabled=false; } } }
function thaChuot(){ if(bamDen){ bamDen.bamTay=false; bamDen=null; controls.enabled=true; } }

// =====================================================================================
// 8. THIẾT BỊ & TRỢ GIÚP
// =====================================================================================
const IC_TB={
  motor:svg('<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/>'),
  den:svg('<rect x="3" y="4" width="18" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><rect x="6" y="8" width="12" height="4" rx="2" fill="currentColor"/>'),
  mat:svg('<rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  nc:svg('<path d="M6 4v8a6 6 0 0012 0V4h-4v8a2 2 0 01-4 0V4z" fill="none" stroke="currentColor" stroke-width="2"/>'),
  xe:svg('<rect x="7" y="5" width="10" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2" y="7" width="4" height="10" rx="1.5" fill="currentColor"/><rect x="18" y="7" width="4" height="10" rx="1.5" fill="currentColor"/>')
};
function veThietBi(box){
  const vi=NN==='vi', ds=[], the=(ic,ten,mo,cong)=>ds.push(`<div class="vx-tbi"><span class="ic">${ic}</span><div>${esc(ten)}<small>${esc(mo)}</small></div><span class="vx-cong">${cong.map(c=>`<b>${esc(c)}</b>`).join('')}</span></div>`);
  if(ST.coXe) the(IC_TB.xe,'Drivetrain',vi?'Motor bánh trái + phải':'Left + right wheel motors',[...ST.xeT.map(m=>m.cong),...ST.xeP.map(m=>m.cong)]);
  ST.motor.filter(m=>!m.xe).forEach(m=>the(IC_TB.motor,m.ten,m.keoBanh?(vi?'Kéo bánh xe (dùng khối Cử động)':'Drives the wheels (use Motion blocks)'):(ST.nhom.some(N=>N.g.motor===m.m&&N.phan.length>1)?(vi?'Quay cơ cấu ':'Turns a mechanism of ')+ST.nhom.filter(N=>N.g.motor===m.m).reduce((s,N)=>s+N.phan.length,0)+(vi?' chi tiết':' parts'):(vi?'Chưa nối trục nào':'Not connected to a shaft')),[m.cong]));
  ST.den.forEach(d=>the(IC_TB.den,d.ten,vi?'Đèn + nút bấm — bấm vào nó trên sa bàn để bấm':'Light + button — click it on the playground to press',[d.cong]));
  ST.mat.forEach(e=>the(IC_TB.mat,e.ten,vi?'Nhận vật & màu trong ~40 mm':'Detects objects & colors within ~40 mm',['👁']));
  ST.namcham.forEach(n=>the(IC_TB.nc,n.ten,vi?'Hút đĩa màu':'Picks up colored disks',[n.cong]));
  const khoa=ST.P.nhom.filter(g=>g.khoa).length;
  box.innerHTML=(ds.join('')||`<p class="vx-pghi">${esc(T('chuaCo'))}</p>`)+`<div class="vx-pghi">${esc(T('tb'))} ${vi?'Bánh xe chạm đất':'Wheels on the ground'}: <b>${ST.K.banh.length}</b>${khoa?` · <b style="color:#ffd2d2">${khoa} ${vi?'trục bị kẹt':'jammed shaft(s)'}</b>`:''}<br><button id="sbDao">${esc(T('daoDau'))}</button></div>`;
  box.querySelector('#sbDao').onclick=()=>{ ST.daoDau=!ST.daoDau; dungRobot3D(); capToolbox(); datLai(); veThietBi(box); bao(NN==='vi'?'Đã đổi đầu xe.':'Robot front swapped.'); };
}
function veTroGiup(box){
  const vi=NN==='vi';
  box.innerHTML=`<div class="vx-pghi">${vi?`<b>Cách dùng</b><br>1. Kéo khối từ cột bên trái vào vùng lập trình, gắn dưới khối <b>khi bắt đầu</b>.<br>2. Bấm <b>BẮT ĐẦU</b> để robot chạy trên sa bàn; <b>DỪNG LẠI</b> để dừng; <b>BƯỚC CHÂN</b> để chạy từng khối một.<br>3. Bấm ▶ ở cuối khối <i>lái xe … cho</i>, <i>quay … cho</i> để bật <i>và không chờ</i>.<br>4. Kéo khối ngược về cột khối để xoá.<br>5. Bấm vào LED Bumper trên sa bàn để giả lập bấm nút.<br>6. <b>Tài liệu → Lưu về máy</b> để giữ bài, <b>Mở</b> để mở lại.<br><br>Tên khối, màu và cách sắp xếp giống VEXcode GO để em làm quen; robot ngoài đời có thể chạy hơi khác (ma sát, pin).`
  :`<b>How to use</b><br>1. Drag blocks from the left into the workspace, under <b>when started</b>.<br>2. Press <b>START</b> to run on the playground, <b>STOP</b> to stop, <b>STEP</b> to run one block at a time.<br>3. Click ▶ at the end of <i>drive … for</i>, <i>turn … for</i> for <i>and don't wait</i>.<br>4. Drag a block back to the block list to delete it.<br>5. Click the LED Bumper on the playground to press it.<br>6. <b>File → Save to your device</b> to keep your project.<br><br>Blocks look like VEXcode GO; a real robot may move a little differently (friction, battery).`}</div>`;
}

// =====================================================================================
// 9. SỬA SA BÀN
// =====================================================================================
let suaBat=false, cong='o_mau';
function batSua(){ if(suaBat){ tatSua(); return; } suaBat=true; UI.sbSua.classList.add('stop');
  if(ST.deDangChon!=='tuve'){ ghiLS(KHOA_SB,{...sao(SB),ten:'Sa bàn của em'}); chonDe('tuve',true); }
  const b=UI.sbSuaBar; b.hidden=false;
  const nut=(k,t)=>`<button data-k="${k}" class="${cong===k?'on':''}">${t}</button>`;
  b.innerHTML=`<b>Vẽ:</b>${nut('o_mau','🟥 Ô màu')}${nut('tuong','▬ Tường')}${nut('vach','┃ Vạch màu')}${nut('start','🚩 START')}${nut('kien','📦 Kiện hàng')}${nut('dia','● Đĩa màu')}${nut('xoa','🧽 Xoá')}
   <span>Màu: <select id="sbMau">${Object.keys(MAU).map(m=>`<option value="${m}">${TEN_MAU[m]}</option>`).join('')}</select></span>
   <span>Cột <input id="sbCot" type="number" min="1" max="16" value="${SB.c}"> Hàng <input id="sbHang" type="number" min="1" max="16" value="${SB.h}"> Ô <input id="sbO" type="number" min="100" max="600" step="10" value="${SB.o}"> mm</span>
   <button id="sbXong">✔ Xong</button><span style="flex-basis:100%;color:#5b6b86">Bấm vào ô để tô / đặt; bấm gần cạnh ô để thêm hoặc bỏ tường, vạch. START: bấm lần nữa để xoay hướng.</span>`;
  b.querySelectorAll('button[data-k]').forEach(x=>x.onclick=()=>{ cong=x.dataset.k; b.querySelectorAll('button[data-k]').forEach(y=>y.classList.toggle('on',y===x)); });
  b.querySelector('#sbMau').value=ST.mauVe||'red'; b.querySelector('#sbMau').onchange=e=>ST.mauVe=e.target.value;
  const kt=()=>{ SB.c=Math.max(1,Math.min(16,+b.querySelector('#sbCot').value||SB.c)); SB.h=Math.max(1,Math.min(16,+b.querySelector('#sbHang').value||SB.h)); SB.o=Math.max(100,Math.min(600,+b.querySelector('#sbO').value||SB.o)); luuSua(true); };
  ['sbCot','sbHang','sbO'].forEach(k=>b.querySelector('#'+k).onchange=kt);
  b.querySelector('#sbXong').onclick=tatSua; bao('✏️ Đang sửa sa bàn — tự lưu vào "Sa bàn của em".');
}
function tatSua(){ suaBat=false; if(UI.sbSua) UI.sbSua.classList.remove('stop'); if(UI.sbSuaBar) UI.sbSuaBar.hidden=true; }
function luuSua(datCamLai){ ghiLS(KHOA_SB,SB); const op=UI.sbDe&&UI.sbDe.querySelector('option[value=tuve]'); if(op) op.textContent='Sa bàn của em'; dungSan(); datLai(); if(datCamLai) datCam(); UI.sbTT.innerHTML='<b>Sa bàn của em</b><br>'+esc(SB.ghi||''); }
function suaChuot(e){
  const r=UI.sbC.getBoundingClientRect(); const m=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  RC.setFromCamera(m,camera); RC.far=1e5; const p=V(); if(!RC.ray.intersectPlane(new THREE.Plane(Z,0),p)) return;
  const gx=p.x/SB.o, gy=SB.h-p.y/SB.o; if(gx<0||gy<0||gx>SB.c||gy>SB.h) return;
  const c=Math.floor(gx)+1, rr=Math.floor(gy)+1, mau=ST.mauVe||'red';
  const fx=gx-Math.floor(gx), fy=gy-Math.floor(gy), canh=Math.min(fx,1-fx,fy,1-fy)<.18;
  let doan=null; if(canh){ const dmin=Math.min(fx,1-fx,fy,1-fy);
    if(dmin===fx||dmin===1-fx){ const x=dmin===fx?Math.floor(gx):Math.floor(gx)+1; doan={x1:x,y1:rr-1,x2:x,y2:rr}; }
    else { const y=dmin===fy?Math.floor(gy):Math.floor(gy)+1; doan={x1:c-1,y1:y,x2:c,y2:y}; } }
  const cung=(a,b)=>(a.x1===b.x1&&a.y1===b.y1&&a.x2===b.x2&&a.y2===b.y2);
  const boDoan=(ds,d)=>{ // tách đoạn dài chứa d
    const out=[]; let bo=false; ds.forEach(t=>{ const dung=t.x1===t.x2, cot=dung&&d.x1===d.x2&&t.x1===d.x1, hang=!dung&&d.y1===d.y2&&t.y1===d.y1;
      if(cot){ const a=Math.min(t.y1,t.y2), b=Math.max(t.y1,t.y2); if(d.y1>=a&&d.y2<=b){ bo=true; if(d.y1>a) out.push({...t,y1:a,y2:d.y1}); if(b>d.y2) out.push({...t,y1:d.y2,y2:b}); return; } }
      if(hang){ const a=Math.min(t.x1,t.x2), b=Math.max(t.x1,t.x2); if(d.x1>=a&&d.x2<=b){ bo=true; if(d.x1>a) out.push({...t,x1:a,x2:d.x1}); if(b>d.x2) out.push({...t,x1:d.x2,x2:b}); return; } }
      out.push(t); }); return {out,bo}; };
  if(cong==='o_mau'){ const i=SB.omau.findIndex(q=>q.c===c&&q.r===rr); if(i>=0&&SB.omau[i].m===mau) SB.omau.splice(i,1); else { if(i>=0) SB.omau.splice(i,1); SB.omau.push({c,r:rr,m:mau}); } }
  else if(cong==='tuong'||cong==='vach'){ if(!doan) return bao('Bấm gần cạnh ô để đặt '+(cong==='tuong'?'tường':'vạch')+'.');
    const k=cong==='tuong'?'tuong':'vach'; const {out,bo}=boDoan(SB[k],doan); SB[k]=out; if(!bo) SB[k].push(cong==='vach'?{...doan,m:mau}:doan); }
  else if(cong==='start'){ if(SB.start&&SB.start.c===c&&SB.start.r===rr) SB.start.huong=(SB.start.huong+90)%360; else SB.start={c,r:rr,huong:0}; }
  else if(cong==='kien'||cong==='dia'){ const i=SB.vat.findIndex(v=>v.c===c&&v.r===rr); if(i>=0) SB.vat.splice(i,1); else SB.vat.push({loai:cong,c,r:rr,m:mau}); }
  else if(cong==='xoa'){ SB.omau=SB.omau.filter(q=>!(q.c===c&&q.r===rr)); SB.vat=SB.vat.filter(v=>!(v.c===c&&v.r===rr)); if(doan){ SB.tuong=boDoan(SB.tuong,doan).out; SB.vach=boDoan(SB.vach,doan).out; } }
  luuSua(false);
}

// =====================================================================================
// 10. KHỐI LỆNH — cùng tên khối, cùng màu, cùng chữ (Anh / Việt) như VEXcode GO
// =====================================================================================
const KIEU={ drive:['#77b2ff','#A1C2FD','#5a85bb'], motion:['#a8bcf6','#cad6f8','#7d8cb5'], leds:['#f18d8d','#FC9292','#b36a6b'],
  sensing:['#73c7ca','#CCF1FB','#589395'], console:['#b3adf2','#cfcdf5','#8482b1'], control:['#f1ae34','#F8CE8E','#b38136'],
  event:['#F2CD16','#FFE046','#b4982e'], operators:['#4AD367','#95ECA8','#3e9c53'], data:['#F2A579','#FB9C57','#b37b5e'], khoi:['#FF8FB1','#FFB3C9','#c25f80'], so:['#FFFFFF','#FFFFFF','#c6c6c6'] };
const O_={ H_XE:[['forward','phía trước','fwd'],['reverse','đảo ngược','rev']], H_RE:[['left','bên trái','left'],['right','Phải','right']],
  DAI:[['mm','mm','mm'],['inches','inch','in']], VC:[['object','sự vật','object'],['crash','tai nạn','crash']], DUNG:[['brake','phanh','brake'],['coast','bờ biển','coast'],['hold','giữ','hold']],
  GOC:[['degrees','độ','deg'],['turns','lượt','rev']], NC:[['boost','tăng','boost'],['drop','làm rơi','drop']], DEN:[['red','màu đỏ','red'],['green','màu xanh lá','green'],['off','tắt','off']],
  BAT:[['on','TRÊN','on'],['off','tắt','off']], TAM:[['near','gần','near'],['far','xa','far']], MAT:[['red','đỏ','red'],['green','xanh lá','green'],['blue','xanh da trời','blue']],
  CX:[['1','1','0'],['0.1','0.1','1'],['0.01','0.01','2'],['0.001','0.001','3'],['All Digits','Tất cả các chữ số','6']],
  IN:[['black','đen','black'],['red','màu đỏ','red'],['green','màu xanh lá','green'],['blue','màu xanh da trời','blue']], TRUC:[['x','x','x'],['y','y','y'],['z','z','z']],
  PT:[['+','+','+'],['-','-','-'],['*','*','*'],['/','/','/']], SS:[['=','=','='],['<','<','<'],['≤','≤','<='],['>','>','>'],['≥','≥','>=']], SS2:[['<','<','<'],['≤','≤','<='],['>','>','>'],['≥','≥','>=']],
  VA:[['and','Và','and'],['or','hoặc','or']], HAM:['abs','floor','ceiling','sqrt','sin','cos','tan','asin','acos','atan','ln','log','e ^','10 ^','negate'].map(x=>[x,x,x]),
  DS:[['true','đúng','true'],['false','sai','false']], DOI:[['text','chữ','TEXT'],['number','con số','NUMBER']] };
const MUI=c=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="14" viewBox="0 0 12 14"><path d="${c?'M10 1L2 7l8 6z':'M2 1l8 6-8 6z'}" fill="#000"/></svg>`);
const MUI_DD='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="12.71" height="8.79" viewBox="0 0 12.71 8.79"><path d="M1 1.2l5.35 5.6 5.36-5.6" fill="#000" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>');
// [type, kiểu màu, dạng, EN, VI, đối số, {cho / hang}]
function bangKhoi(){
  const dd=(n,o)=>({type:'field_dropdown',name:n,options:O_[o].map(x=>[NN==='vi'?x[1]:x[0],x[2]])});
  const tb=(n,k)=>({type:'field_dropdown',name:n,options:()=>dsTB(k)});
  const n=x=>({type:'input_value',name:x,check:['Number','String']}), b=x=>({type:'input_value',name:x,check:'Boolean'}), a=x=>({type:'input_value',name:x}), st=x=>({type:'input_statement',name:x}), dm={type:'input_dummy'};
  const bien=x=>({type:'field_variable',name:x,variable:NN==='vi'?'biến':'myVariable'});
  const tin=x=>({type:'field_dropdown',name:x,options:dsTin});
  return [
  ['go_drivetrain_drive','drive','stmt','drive %1','lái xe %1',[dd('DIRECTION','H_XE')]],
  ['go_drivetrain_drive_for','drive','stmt','drive %1 for %2 %3','lái xe %1 cho %2 %3',[dd('DIRECTION','H_XE'),n('AMOUNT'),dd('UNITS','DAI')],{cho:1}],
  ['go_drivetrain_drive_until','drive','stmt','drive %1 until %2','lái xe từ %1 đến %2',[dd('DIRECTION','H_XE'),dd('OBSTACLES','VC')],{cho:1}],
  ['go_drivetrain_turn','drive','stmt','turn %1','lượt %1',[dd('TURNDIRECTION','H_RE')]],
  ['go_drivetrain_turn_for','drive','stmt','turn %1 for %2 degrees','quay %1 cho %2 độ',[dd('TURNDIRECTION','H_RE'),n('AMOUNT')],{cho:1}],
  ['go_drivetrain_turn_to_heading','drive','stmt','turn to heading %1 degrees','quay về hướng %1 độ',[n('HEADING')],{cho:1}],
  ['go_drivetrain_turn_to_rotation','drive','stmt','turn to rotation %1 degrees','quay sang quay %1 độ',[n('ROTATION')],{cho:1}],
  ['go_drivetrain_stop_driving','drive','stmt','stop driving','dừng lái xe',[]],
  ['go_drivetrain_set_drive_velocity','drive','stmt','set drive velocity to %1 %%','đặt tốc độ ổ đĩa ở mức %1 %%',[n('VELOCITY')]],
  ['go_drivetrain_set_turn_velocity','drive','stmt','set turn velocity to %1 %%','đặt tốc độ quay về %1 %%',[n('VELOCITY')]],
  ['go_drivetrain_set_drive_stopping','drive','stmt','set drive stopping to %1','thiết lập ổ đĩa dừng lại ở %1',[dd('MODE','DUNG')]],
  ['go_drivetrain_set_drive_timeout','drive','stmt','set drive timeout to %1 seconds','đặt thời gian chờ ổ đĩa là %1 giây',[n('TIMEOUT')]],
  ['go_drivetrain_set_drive_heading','drive','stmt','set drive heading to %1 degrees','đặt hướng lái xe về %1 độ',[n('HEADING')]],
  ['go_drivetrain_set_drive_rotation','drive','stmt','set drive rotation to %1 degrees','đặt ổ đĩa quay ở mức %1 độ',[n('ROTATION')]],
  ['go_sensing_drive_is_done','drive','bool','drive is done?','lái xe xong chưa?',[]],
  ['go_sensing_drive_is_moving','drive','bool','drive is moving?','ổ đĩa đang di chuyển?',[]],
  ['go_sensing_drive_heading','drive','num','drive heading in degrees','hướng lái xe theo độ',[]],
  ['go_sensing_drive_rotation','drive','num','drive rotation in degrees','ổ đĩa quay theo độ',[]],
  ['go_sensing_drive_velocity','drive','num','drive velocity in %%','tốc độ lái xe theo %%',[]],
  ['go_sensing_crash','sensing','bool','detected crash?','phát hiện sự cố?',[]],
  ['go_sensing_acceleration','sensing','num','acceleration of %1 axis in g','gia tốc của trục %1 tính bằng g',[dd('DIRECTIONS','TRUC')]],
  ['go_sensing_set_gyro_heading','sensing','stmt','set heading to %1 degrees','đặt hướng về %1 độ',[n('VALUE')]],
  ['go_sensing_gyro_heading','sensing','num','heading in degrees','hướng theo độ',[]],
  ['go_sensing_gyro_rotation','sensing','num','rotation in degrees','sự quay vòng theo độ',[]],
  ['go_motion_spin','motion','stmt','spin %1 %2','quay %1 %2',[tb('MOTOR','motor'),dd('DIRECTION','H_XE')]],
  ['go_motion_spin_for','motion','stmt','spin %1 %2 for %3 %4','quay %1 %2 cho %3 %4',[tb('MOTOR','motor'),dd('DIRECTION','H_XE'),n('AMOUNT'),dd('UNITS','GOC')],{cho:1}],
  ['go_motion_spin_to_position','motion','stmt','spin %1 to position %2 %3','quay %1 đến vị trí %2 %3',[tb('MOTOR','motor'),n('AMOUNT'),dd('UNITS','GOC')],{cho:1}],
  ['go_motion_stop_motor','motion','stmt','stop %1','dừng %1',[tb('MOTOR','motor')]],
  ['go_motion_set_motor_position','motion','stmt','set %1 position to %2 %3','đặt vị trí %1 thành %2 %3',[tb('MOTOR','motor'),n('DEGS'),dd('UNITS','GOC')]],
  ['go_motion_set_motor_velocity','motion','stmt','set %1 velocity to %2 %%','đặt tốc độ %1 thành %2 %%',[tb('MOTOR','motor'),n('VELOCITY')]],
  ['go_motion_set_motor_stopping','motion','stmt','set %1 stopping to %2','đặt %1 dừng lại ở %2',[tb('MOTOR','motor'),dd('MODE','DUNG')]],
  ['go_motion_set_motor_torque','motion','stmt','set %1 max torque to %2 %%','đặt mô-men xoắn tối đa %1 thành %2 %%',[tb('MOTOR','motor'),n('TORQUE')]],
  ['go_motion_set_motor_timeout','motion','stmt','set %1 timeout to %2 seconds','đặt thời gian chờ %1 thành %2 giây',[tb('MOTOR','motor'),n('TIMEOUT')]],
  ['go_sensing_motor_is_done','motion','bool','%1 is done?','%1 đã xong?',[tb('MOTOR','motor')]],
  ['go_sensing_motor_is_spinning','motion','bool','%1 is spinning?','%1 đang quay?',[tb('MOTOR','motor')]],
  ['go_sensing_motor_position','motion','num','%1 position in %2','%1 vị trí trong %2',[tb('MOTOR','motor'),dd('UNITS','GOC')]],
  ['go_sensing_motor_velocity','motion','num','%1 velocity in %%','%1 vận tốc trong %%',[tb('MOTOR','motor')]],
  ['go_sensing_motor_current','motion','num','%1 current in %%','%1 hiện tại trong %%',[tb('MOTOR','motor')]],
  ['go_magnet_energize','motion','stmt','energize %1 to %2','nạp năng lượng %1 đến %2',[tb('MAGNET','nc'),dd('ACTION','NC')]],
  ['go_looks_set_bumper_color','leds','stmt','set %1 to %2','đặt %1 đến %2',[tb('BUMPER','den'),dd('COLORS','DEN')]],
  ['go_looks_set_bumper_brightness','leds','stmt','set %1 brightness to %2 %%','đặt độ sáng %1 thành %2 %%',[tb('BUMPER','den'),n('AMOUNT')]],
  ['go_sensing_bumper','leds','bool','%1 pressed?','%1 người nhấn nút không?',[tb('BUMPER','den')]],
  ['go_sensing_eye_set_light_on','sensing','stmt','set eye light %1','thiết lập ánh sáng mắt %1',[dd('MODE','BAT')]],
  ['go_sensing_eye_set_range','sensing','stmt','set eye to %1 range','đặt mắt ở phạm vi %1',[dd('MODE','TAM')]],
  ['go_sensing_eye_set_light_power','sensing','stmt','set eye light power to %1 %%','đặt công suất đèn mắt thành %1 %%',[n('POWER')]],
  ['go_sensing_eye_found_object','sensing','bool','eye found an object?','mắt tìm thấy vật gì?',[]],
  ['go_sensing_eye_detect','sensing','bool','eye detects %1 ?','mắt phát hiện màu %1 ?',[dd('COLORS','MAT')]],
  ['go_sensing_eye_brightness','sensing','num','eye brightness in %%','độ sáng của mắt theo %%',[]],
  ['go_sensing_eye_hue','sensing','num','eye hue in degrees','màu mắt theo độ',[]],
  ['go_looks_print','console','stmt','print %1','in %1',[a('DATA')],{hang:1}],
  ['go_looks_set_print_precision','console','stmt','set print precision to %1','đặt độ chính xác in thành %1',[dd('PRECISION','CX')]],
  ['go_looks_clear_all_rows','console','stmt','clear all rows','xóa tất cả các hàng',[]],
  ['go_looks_next_row','console','stmt','set cursor to next row','đặt con trỏ đến hàng tiếp theo',[]],
  ['go_looks_set_print_color','console','stmt','set print color %1','thiết lập màu in %1',[dd('COLORS','IN')]],
  ['go_control_wait','control','stmt','wait %1 seconds','chờ %1 giây',[n('DURATION')]],
  ['go_control_wait_until','control','stmt','wait until %1','chờ cho đến khi %1',[b('CONDITION')]],
  ['go_control_repeat','control','stmt','repeat %1 %2 %3','lặp lại %1 %2 %3',[n('TIMES'),dm,st('SUBSTACK')]],
  ['go_control_forever','control','end','forever %1 %2','mãi mãi %1 %2',[dm,st('SUBSTACK')]],
  ['go_control_repeat_until','control','stmt','repeat until %1 %2 %3','lặp lại cho đến khi %1 %2 %3',[b('CONDITION'),dm,st('SUBSTACK')]],
  ['go_control_while','control','stmt','while %1 %2 %3','trong khi %1 %2 %3',[b('CONDITION'),dm,st('SUBSTACK')]],
  ['go_control_if_then','control','stmt','if %1 then %2 %3','nếu %1 thì %2 %3',[b('CONDITION'),dm,st('SUBSTACK')]],
  ['go_control_if_then_else','control','stmt','if %1 then %2 %3 else %4 %5','nếu %1 thì %2 %3 khác %4 %5',[b('CONDITION'),dm,st('SUBSTACK'),dm,st('SUBSTACK2')]],
  ['go_control_if_elseif_else','control','stmt','if %1 then %2 %3 else if %4 then %5 %6 else %7 %8','nếu %1 thì %2 %3 nếu không thì nếu %4 %5 %6 khác %7 %8',[b('CONDITION1'),dm,st('SUBSTACK1'),b('CONDITION2'),dm,st('SUBSTACK2'),dm,st('SUBSTACK_ELSE')]],
  ['go_control_break','control','end','break','phá vỡ',[]],
  ['go_control_stop_project','control','end','stop project','dừng dự án',[]],
  ['go_sensing_reset_timer','sensing','stmt','reset timer','thiết lập lại bộ đếm thời gian',[]],
  ['go_sensing_timer_value','sensing','num','timer in seconds','hẹn giờ tính bằng giây',[]],
  ['go_events_when_timer','event','hat','when timer > %1 seconds','khi bộ đếm thời gian > %1 giây',[n('AMOUNT')]],
  ['go_events_when_started','event','hat','when started','khi bắt đầu',[]],
  ['go_events_when_broadcasted','event','hat','when I receive %1','khi tôi nhận được %1',[tin('BROADCAST_OPTION')]],
  ['go_events_broadcast','event','stmt','broadcast %1','phát sóng %1',[tin('BROADCAST_OPTION')]],
  ['go_events_broadcast_and_wait','event','stmt','broadcast %1 and wait','phát %1 và chờ',[tin('BROADCAST_OPTION')]],
  ['go_operator_math','operators','num','%1 %2 %3','%1 %2 %3',[n('NUM1'),dd('MATH','PT'),n('NUM2')]],
  ['go_operator_comparison','operators','bool','%1 %2 %3','%1 %2 %3',[n('NUM1'),dd('COMPARISON','SS'),n('NUM2')]],
  ['go_operator_and_or','operators','bool','%1 %2 %3','%1 %2 %3',[b('OPERAND1'),dd('CHECK','VA'),b('OPERAND2')]],
  ['go_operator_not','operators','bool','not %1','không phải %1',[b('OPERAND')]],
  ['go_operator_range','operators','bool','%1 %2 %3 %4 %5','%1 %2 %3 %4 %5',[n('NUM1'),dd('COMPARISON1','SS2'),n('NUM2'),dd('COMPARISON2','SS2'),n('NUM3')]],
  ['go_operator_random','operators','num','pick random %1 to %2','chọn ngẫu nhiên %1 đến %2',[n('FROM'),n('TO')]],
  ['go_operator_round','operators','num','round %1 to %2 decimal places','làm tròn từ %1 đến %2 chữ số thập phân',[n('NUM'),n('DECIMAL')]],
  ['go_operator_function','operators','num','%1 of %2','%1 trong số %2',[dd('OPERATOR','HAM'),n('NUM')]],
  ['go_operator_remainder','operators','num','remainder of %1 / %2','phần còn lại của %1 / %2',[n('NUM1'),n('NUM2')]],
  ['go_operator_join','operators','str','join %1 %2','tham gia %1 %2',[a('STRING1'),a('STRING2')]],
  ['go_operator_find','operators','str','letter %1 of %2','chữ cái %1 trong %2',[n('INDEX'),a('STRING')]],
  ['go_operator_length','operators','num','length of %1','chiều dài của %1',[a('STRING')]],
  ['go_operator_contains','operators','bool','%1 contains %2 ?','%1 chứa %2 ?',[a('STRING1'),a('STRING2')]],
  ['go_operator_convert','operators','any','convert %1 to %2','chuyển đổi %1 thành %2',[a('VALUE'),dd('TYPE','DOI')]],
  ['go_variables_variable','data','num','%1','%1',[bien('VARIABLE')]],
  ['go_variables_set_variable','data','stmt','set %1 to %2','đặt %1 thành %2',[bien('VARIABLE'),a('VALUE')]],
  ['go_variables_change_variable','data','stmt','change %1 by %2','thay đổi %1 bởi %2',[bien('VARIABLE'),n('VALUE')]],
  ['go_variables_boolean','data','bool','%1','%1',[bien('VARIABLE')]],
  ['go_variables_set_boolean','data','stmt','set %1 to %2','đặt %1 thành %2',[bien('VARIABLE'),b('VALUE')]],
  ['go_variables_true_false','data','bool','%1','%1',[dd('GT','DS')]],
  ['go_list_set','data','stmt','set %1 to %2 %3 %4','đặt %1 thành %2 %3 %4',[bien('LIST'),n('I1'),n('I2'),n('I3')]],
  ['go_list_item','data','num','item %1 of %2','mục %1 của %2',[n('INDEX'),bien('LIST')]],
  ['go_list_replace','data','stmt','replace item %1 of %2 with %3','thay mục %1 của %2 bằng %3',[n('INDEX'),bien('LIST'),n('VALUE')]],
  ['go_list_length','data','num','length of %1','độ dài của %1',[bien('LIST')]],
  ['go_myblock_define','khoi','hat','define %1','định nghĩa %1',[{type:'field_label_serializable',name:'TEN',text:'khoi'}]],
  ['go_myblock_define_n','khoi','hat','define %1 ( %2 )','định nghĩa %1 ( %2 )',[{type:'field_label_serializable',name:'TEN',text:'khoi'},{type:'field_label_serializable',name:'TS',text:'so'}]],
  ['go_myblock_call','khoi','stmt','%1','%1',[{type:'field_label_serializable',name:'TEN',text:'khoi'}]],
  ['go_myblock_call_n','khoi','stmt','%1 %2','%1 %2',[{type:'field_label_serializable',name:'TEN',text:'khoi'},n('ARG')]],
  ['go_myblock_param','khoi','num','%1','%1',[{type:'field_label_serializable',name:'TS',text:'so'}]]
  ];
}
// Ô chọn thiết bị (MOTOR / BUMPER / MAGNET) chỉ nhận tên có trong danh sách của robot, nên phải đọc robot xong mới nạp chương trình đã lưu
// — nạp sớm hơn thì mọi tên bị thay bằng "—". Tên không còn trên robot: robot chỉ có 1 thiết bị loại đó thì lấy nó, còn lại giữ nguyên tên để em tự chọn lại.
// file bài nộp do người ngoài sửa được: ghi chú chỉ để đọc — đổi mọi kiểu xuống dòng về \n; id khối có ký tự lạ thì bỏ để Blockly cấp id mới
const XD=/\r\n?|[\u2028\u2029]/g;
function lamSach(o){ const c=o.icons&&o.icons.comment; if(c&&typeof c==='object'&&typeof c.text==='string') c.text=c.text.replace(XD,'\n');
  if(typeof o.type==='string'&&o.id!==undefined&&!(typeof o.id==='string'&&/^[\x21-\x7e]{1,64}$/.test(o.id)&&!/['\\]/.test(o.id))) delete o.id; }
const O_TB={MOTOR:'motor',BUMPER:'den',MAGNET:'nc'}, tenLa={motor:new Set(),den:new Set(),nc:new Set()};
function chuanTB(khoi){ const K=JSON.parse(JSON.stringify(khoi)); Object.values(tenLa).forEach(s=>s.clear());
  const di=o=>{ if(!o||typeof o!=='object') return; lamSach(o); if(o.fields) for(const n in O_TB){ const v=o.fields[n], k=O_TB[n]; if(typeof v!=='string') continue; const ds=dsTB(k).map(x=>x[1]).filter(x=>x!=='_'&&!tenLa[k].has(x));
      if(ds.includes(v)) continue; if(ds.length===1) o.fields[n]=ds[0]; else tenLa[k].add(v); }
    Object.values(o).forEach(di); };
  di(K); return K; }
// chương trình đã lưu của bài (giáo viên xem bài nộp: chương trình của học sinh) → nạp vào khung khối lệnh khi robot đã sẵn sàng
function napDaLuu(){ if(!ws||!ws._cho||!(ST&&ST.K)) return; const cu=ws._cho; ws._cho=null;
  try{ Blockly.serialization.workspaces.load(chuanTB(cu),ws); }catch(e){ ws.clear(); ws._canMau=true; } }
const khoiDangCo=()=>ws?(ws._cho||Blockly.serialization.workspaces.save(ws)):doc(KHOA_KHOI)||window.__khoiNop||doc(KHOA_KHOI_CU);
function dsTB(k){ const ds=!ST?[]:k==='motor'?ST.motor.filter(m=>!m.xe).map(m=>m.ten):k==='den'?ST.den.map(d=>d.ten):k==='nc'?ST.namcham.map(n=>n.ten):[]; const la=[...tenLa[k]].filter(t=>!ds.includes(t)&&t!=='_').map(t=>[t,t]); if(ds.length&&tenLa[k].has('_')) la.push(['—','_']); return ds.length||la.length?ds.map(t=>[t,t]).concat(la):[['—','_']]; }
const TIN_MAC=()=>NN==='vi'?'sự_kiện_của_tôi':'my_event';
function dsTin(){ const ds=ws?ws.getVariablesOfType('broadcast_msg').map(v=>v.name):[]; if(!ds.length) ds.push(TIN_MAC()); return ds.map(t=>[t,t]).concat([[T('suKienMoi'),'__moi__']]); }

function dinhNghiaKhoi(){
  const B=Blockly;
  bangKhoi().forEach(([type,kieu,dang,en,vi,args,them])=>{
    const js={type,message0:NN==='vi'?vi:en,args0:args,style:kieu+'_blocks',inputsInline:true};
    if(dang==='stmt'){ js.previousStatement=null; js.nextStatement=null; } else if(dang==='end'){ js.previousStatement=null; }
    else if(dang==='hat'){ js.nextStatement=null; } else js.output=dang==='num'?'Number':dang==='bool'?'Boolean':dang==='str'?'String':null;
    B.Blocks[type]={ init(){ this.jsonInit(js); if(dang==='hat') this.hat='cap';
      if(them&&(them.cho||them.hang)) ganTat(this,them.cho?T('khongCho'):T('xuongHang'));
      const f=this.getField('BROADCAST_OPTION'); if(f) f.setValidator(v=>{ if(v!=='__moi__') return v; const t=(prompt(T('tenSuKien'),'')||'').trim(); if(!t) return null; if(!ws.getVariable(t,'broadcast_msg')) ws.createVariable(t,'broadcast_msg'); return t; }); },
      saveExtraState(){ return this.tat_?{tat:true}:null; }, loadExtraState(s){ datTat(this,!!(s&&s.tat)); },
      mutationToDom(){ if(!this.coTat_) return null; const m=B.utils.xml.createElement('mutation'); m.setAttribute('tat',this.tat_?'true':'false'); return m; },
      domToMutation(x){ datTat(this,x.getAttribute('tat')==='true'); } };
  });
}
// nút ▶ cuối khối: "and don't wait" / "and set cursor to next row"
function ganTat(blk,nhan){ blk.coTat_=true; blk.tat_=false; blk.nhanTat_=nhan;
  blk.appendDummyInput('VX_TAT').appendField(new Blockly.FieldImage(MUI(false),12,14,'▶',f=>{ const b=f.getSourceBlock(); if(!b||b.isInFlyout) return; datTat(b,!b.tat_); luuKhoi(); }),'VX_MUI'); }
function datTat(b,v){ if(!b.coTat_) return; b.tat_=v; const inp=b.getInput('VX_TAT'); if(!inp) return;
  if(b.getField('VX_NHAN')) inp.removeField('VX_NHAN'); if(v) inp.insertFieldAt(0,new Blockly.FieldLabel(b.nhanTat_),'VX_NHAN');
  const m=b.getField('VX_MUI'); m&&m.setValue(MUI(v)); }

// danh mục theo thứ tự VEXcode GO; chỉ hiện nhóm có thiết bị tương ứng
function danhMuc(){
  const vi=NN==='vi', s=(n,v=0)=>({kind:'block',type:'math_number',fields:{NUM:v}}), SH=v=>({shadow:{type:'math_number',fields:{NUM:v}}}), TX=t=>({shadow:{type:'text',fields:{TEXT:t}}});
  const k=(type,inputs,fields)=>({kind:'block',type,...(inputs?{inputs}:{}),...(fields?{fields}:{})});
  const L=(t,h1)=>({kind:'label',text:t,'web-class':h1?'vxH1':'vxH2'});
  const mot=ST?ST.motor.filter(m=>!m.xe):[], ten0=k_=>{ const d=dsTB(k_)[0][1]; return d; };
  const C=[];
  if(ST&&ST.coXe) C.push({id:'drive',ten:vi?'Hệ thống truyền động':'Drivetrain',mau:'#77b2ff',c:[L(vi?'Hệ thống truyền động':'Drivetrain',1),L(vi?'Hệ thống truyền động - Hành động':'Drivetrain - Actions'),
    k('go_drivetrain_drive'),k('go_drivetrain_drive_for',{AMOUNT:SH(100)}),k('go_drivetrain_drive_until'),k('go_drivetrain_turn',null,{TURNDIRECTION:'right'}),k('go_drivetrain_turn_for',{AMOUNT:SH(90)},{TURNDIRECTION:'right'}),k('go_drivetrain_turn_to_heading',{HEADING:SH(90)}),k('go_drivetrain_turn_to_rotation',{ROTATION:SH(90)}),k('go_drivetrain_stop_driving'),
    L(vi?'Hệ thống truyền động - Cài đặt':'Drivetrain - Settings'),k('go_drivetrain_set_drive_velocity',{VELOCITY:SH(50)}),k('go_drivetrain_set_turn_velocity',{VELOCITY:SH(50)}),k('go_drivetrain_set_drive_stopping'),k('go_drivetrain_set_drive_timeout',{TIMEOUT:SH(1)}),k('go_drivetrain_set_drive_heading',{HEADING:SH(0)}),k('go_drivetrain_set_drive_rotation',{ROTATION:SH(0)}),
    L(vi?'Hệ thống truyền động - Cảm biến':'Drivetrain - Sensing'),k('go_sensing_drive_is_done'),k('go_sensing_drive_heading'),k('go_sensing_drive_rotation'),k('go_sensing_drive_velocity')]});
  C.push({id:'inertial',ten:vi?'Quán tính':'Inertial',mau:'#73c7ca',c:[L(vi?'Quán tính':'Inertial',1),k('go_sensing_crash'),k('go_sensing_acceleration'),...(ST&&ST.coXe?[]:[k('go_sensing_set_gyro_heading',{VALUE:SH(0)}),k('go_sensing_gyro_heading'),k('go_sensing_gyro_rotation')])]});
  if(mot.length) C.push({id:'motion',ten:vi?'Cử động':'Motion',mau:'#a8bcf6',c:[L(vi?'Cử động':'Motion',1),L(vi?'Cử động - Hành động':'Motion - Actions'),
    k('go_motion_spin',null,{MOTOR:mot[0].ten}),k('go_motion_spin_for',{AMOUNT:SH(90)},{MOTOR:mot[0].ten}),k('go_motion_spin_to_position',{AMOUNT:SH(90)},{MOTOR:mot[0].ten}),k('go_motion_stop_motor',null,{MOTOR:mot[0].ten}),
    L(vi?'Cử động - Cài đặt':'Motion - Settings'),k('go_motion_set_motor_position',{DEGS:SH(0)},{MOTOR:mot[0].ten}),k('go_motion_set_motor_velocity',{VELOCITY:SH(50)},{MOTOR:mot[0].ten}),k('go_motion_set_motor_stopping',null,{MOTOR:mot[0].ten}),k('go_motion_set_motor_torque',{TORQUE:SH(50)},{MOTOR:mot[0].ten}),k('go_motion_set_motor_timeout',{TIMEOUT:SH(1)},{MOTOR:mot[0].ten}),
    L(vi?'Cử động - Cảm biến':'Motion - Sensing'),k('go_sensing_motor_is_done',null,{MOTOR:mot[0].ten}),k('go_sensing_motor_is_spinning',null,{MOTOR:mot[0].ten}),k('go_sensing_motor_position',null,{MOTOR:mot[0].ten}),k('go_sensing_motor_velocity',null,{MOTOR:mot[0].ten}),k('go_sensing_motor_current',null,{MOTOR:mot[0].ten})]});
  if(ST&&ST.namcham.length) C.push({id:'magnet',ten:vi?'Nam châm':'Magnet',mau:'#a8bcf6',c:[L(vi?'Nam châm':'Magnet',1),k('go_magnet_energize',null,{MAGNET:ST.namcham[0].ten})]});
  if(ST&&ST.den.length) C.push({id:'led',ten:'LED',mau:'#f18d8d',c:[L('LED',1),k('go_looks_set_bumper_color',null,{BUMPER:ST.den[0].ten}),k('go_looks_set_bumper_brightness',{AMOUNT:SH(50)},{BUMPER:ST.den[0].ten}),k('go_sensing_bumper',null,{BUMPER:ST.den[0].ten})]});
  if(ST&&ST.mat.length) C.push({id:'eye',ten:vi?'Mắt':'Eye',mau:'#73c7ca',c:[L(vi?'Mắt':'Eye',1),k('go_sensing_eye_set_light_on'),k('go_sensing_eye_set_range'),k('go_sensing_eye_set_light_power',{POWER:SH(50)}),k('go_sensing_eye_found_object'),k('go_sensing_eye_detect'),k('go_sensing_eye_brightness'),k('go_sensing_eye_hue')]});
  C.push({id:'console',ten:vi?'Bảng điều khiển':'Console',mau:'#b3adf2',c:[L(vi?'Bảng điều khiển':'Console',1),k('go_looks_print',{DATA:TX('VEXcode')}),k('go_looks_set_print_precision',null,{PRECISION:'1'}),k('go_looks_clear_all_rows'),k('go_looks_next_row'),k('go_looks_set_print_color')]});
  C.push({id:'control',ten:vi?'Điều khiển':'Control',mau:'#f1ae34',c:[L(vi?'Điều khiển':'Control',1),k('go_control_wait',{DURATION:SH(1)}),k('go_control_wait_until'),k('go_control_repeat',{TIMES:SH(10)}),k('go_control_forever'),k('go_control_repeat_until'),k('go_control_while'),k('go_control_if_then'),k('go_control_if_then_else'),k('go_control_if_elseif_else'),k('go_control_break'),k('go_control_stop_project')]});
  C.push({id:'timer',ten:vi?'Bộ đếm thời gian':'Timer',mau:'#73c7ca',c:[L(vi?'Bộ đếm thời gian':'Timer',1),k('go_sensing_reset_timer'),k('go_sensing_timer_value')]});
  C.push({id:'events',ten:vi?'Sự kiện':'Events',mau:'#F2CD16',c:[L(vi?'Sự kiện':'Events',1),k('go_events_when_timer',{AMOUNT:SH(1)}),k('go_events_when_started'),k('go_events_when_broadcasted'),k('go_events_broadcast'),k('go_events_broadcast_and_wait')]});
  C.push({id:'operators',ten:vi?'Người điều hành':'Operators',mau:'#4AD367',c:[L(vi?'Người điều hành':'Operators',1),k('go_operator_math',{NUM1:SH(0),NUM2:SH(0)}),k('go_operator_comparison',{NUM1:SH(0),NUM2:SH(50)}),k('go_operator_and_or'),k('go_operator_not'),k('go_operator_range',{NUM1:SH(0),NUM2:SH(0),NUM3:SH(0)}),
    k('go_operator_random',{FROM:SH(1),TO:SH(10)}),k('go_operator_round',{NUM:SH(0),DECIMAL:SH(0)}),k('go_operator_function',{NUM:SH(0)}),k('go_operator_remainder',{NUM1:SH(0),NUM2:SH(0)}),
    k('go_operator_join',{STRING1:TX('apple'),STRING2:TX('banana')}),k('go_operator_find',{INDEX:SH(1),STRING:TX('apple')}),k('go_operator_length',{STRING:TX('apple')}),k('go_operator_contains',{STRING1:TX('apple'),STRING2:TX('a')}),k('go_operator_convert',{VALUE:SH(0)})]});
  const vs=ws?ws.getVariablesOfType(''):[];
  C.push({id:'vars',ten:vi?'Biến số':'Variables',mau:'#F2A579',c:[L(vi?'Biến số':'Variables',1),{kind:'button',text:T('taoBien'),callbackKey:'vxTaoBien'},
    ...vs.map(v=>({kind:'block',type:'go_variables_variable',fields:{VARIABLE:{id:v.getId()}}})),
    ...(vs.length?[k('go_variables_set_variable',{VALUE:SH(0)},{VARIABLE:{id:vs[0].getId()}}),k('go_variables_change_variable',{VALUE:SH(1)},{VARIABLE:{id:vs[0].getId()}})]:[])]});
  { const c=C[C.length-1].c; if(vs.length) c.push(k('go_variables_boolean',null,{VARIABLE:{id:vs[0].getId()}}),k('go_variables_set_boolean',{VALUE:{shadow:{type:'go_variables_true_false'}}},{VARIABLE:{id:vs[0].getId()}}),
      L(vi?'Danh sách':'Lists'),k('go_list_set',{I1:SH(0),I2:SH(0),I3:SH(0)},{LIST:{id:vs[0].getId()}}),k('go_list_item',{INDEX:SH(1)},{LIST:{id:vs[0].getId()}}),k('go_list_replace',{INDEX:SH(1),VALUE:SH(0)},{LIST:{id:vs[0].getId()}}),k('go_list_length',null,{LIST:{id:vs[0].getId()}})); }
  const dns=ws?ws.getTopBlocks(false).filter(b=>/^go_myblock_define/.test(b.type)):[];
  C.push({id:'khoi',ten:vi?'Khối của em':'My Blocks',mau:'#FF8FB1',c:[L(vi?'Khối của em':'My Blocks',1),{kind:'button',text:vi?'Tạo khối':'Make a Block',callbackKey:'vxTaoKhoi'},{kind:'button',text:vi?'Tạo khối có 1 số':'Make a Block with a number',callbackKey:'vxTaoKhoiSo'},
    ...dns.map(d=>d.type==='go_myblock_define'?k('go_myblock_call',null,{TEN:d.getFieldValue('TEN')}):k('go_myblock_call_n',{ARG:SH(90)},{TEN:d.getFieldValue('TEN')})),
    ...[...new Set(dns.filter(d=>d.type==='go_myblock_define_n').map(d=>d.getFieldValue('TS')))].map(t=>k('go_myblock_param',null,{TS:t}))]});
  return C;
}
let DM=[];
function capToolbox(){ if(!ws) return; DM=danhMuc(); ws.updateToolbox({kind:'flyoutToolbox',contents:DM.flatMap(c=>c.c)});
  UI.sbCat.innerHTML=DM.map(c=>`<button data-id="${c.id}"><i style="background:${c.mau}"></i>${esc(c.ten)}</button>`).join('');
  UI.sbCat.querySelectorAll('button').forEach(b=>b.onclick=()=>cuonToi(b.dataset.id)); capCat(); capLoi(); }
function viTriNhan(){ const fl=ws&&ws.getFlyout(); if(!fl) return []; return (fl.getContents()||[]).map(it=>it.button||(it.getElement&&it.getElement())).filter(e=>e&&e.isLabel&&e.isLabel()).map(e=>({t:e.getButtonText(),y:e.getPosition().y})); }
function cuonToi(id){ const c=DM.find(x=>x.id===id); if(!c) return; const fw=ws.getFlyout().getWorkspace(); const h=viTriNhan().find(x=>x.t===c.c[0].text); if(!h) return;
  fw.scrollbar.setY(Math.max(0,(h.y-6)*fw.scale)); setTimeout(()=>capCat(c.id),30); }
let catT=0;
function capCat(ep){ if(!ws||!UI.sbCat) return; const fw=ws.getFlyout().getWorkspace(), y=-fw.scrollY/fw.scale+12; const h1=new Set(DM.map(c=>c.c[0].text)); const ds=viTriNhan().filter(x=>h1.has(x.t)); let on=ds[0]&&ds[0].t;
  ds.forEach(x=>{ if(x.y<=y) on=x.t; }); if(ep){ const c=DM.find(x=>x.id===ep); if(c) on=c.c[0].text; }
  UI.sbCat.querySelectorAll('button').forEach(b=>{ const c=DM.find(x=>x.id===b.dataset.id); b.classList.toggle('on',!!c&&c.c[0].text===on); }); }

function taoKhoi(){
  const B=Blockly, J=window.javascript.javascriptGenerator, O=window.javascript.Order;
  dinhNghiaKhoi();
  // bộ vẽ Zelos chỉnh như VEXcode: chữ đen đậm, mũi tên đen
  if(!B.blockRendering.isRegistered||!taoKhoi.daDK){ taoKhoi.daDK=true;
    class HangSo extends B.zelos.ConstantProvider{ constructor(){ super(); this.FIELD_TEXT_FONTWEIGHT='bold'; this.FIELD_TEXT_FONTFAMILY='"Helvetica Neue","Segoe UI",Helvetica,Roboto,Arial,sans-serif'; this.FIELD_DROPDOWN_SVG_ARROW_DATAURI=MUI_DD; } }
    class BoVe extends B.zelos.Renderer{ makeConstants_(){ return new HangSo(); } }
    try{ B.blockRendering.register('vexgo',BoVe); }catch(e){} }
  const bs={}; Object.entries(KIEU).forEach(([k,[a,b2,c]])=>{ bs[k+'_blocks']={colourPrimary:a,colourSecondary:b2,colourTertiary:c,hat:k==='event'?'cap':undefined}; });
  bs.math_blocks=bs.so_blocks; bs.text_blocks=bs.so_blocks;
  const theme=B.Theme.defineTheme('vexgo-z1-'+NN,{base:B.Themes.Classic,blockStyles:bs,componentStyles:{workspaceBackgroundColour:'#ffffff',flyoutBackgroundColour:'#f9f9f9',flyoutOpacity:1,scrollbarColour:'#cfd6df',insertionMarkerColour:'#000',insertionMarkerOpacity:.25},fontStyle:{family:'"Helvetica Neue","Segoe UI",Helvetica,Roboto,Arial,sans-serif',weight:'bold',size:12}});
  // --- sinh mã ---
  const g=(t,f)=>{ J.forBlock[t]=f; };
  const v=(b,n,d='0')=>J.valueToCode(b,n,O.NONE)||d, f=(b,n)=>JSON.stringify(b.getFieldValue(n)), cho=b=>b.tat_?'false':'true';
  const lenh=s=>`await R.${s};\n`, gt=(s,o=O.FUNCTION_CALL)=>[s,o], than=(b,n)=>J.statementToCode(b,n);
  const bien=b=>`R.v[${JSON.stringify(b.getField('VARIABLE').getText())}]`;
  g('go_drivetrain_drive',b=>lenh(`chay(${f(b,'DIRECTION')})`));
  g('go_drivetrain_drive_for',b=>lenh(`chayDoan(${f(b,'DIRECTION')},${v(b,'AMOUNT')},${f(b,'UNITS')},${cho(b)})`));
  g('go_drivetrain_drive_until',b=>lenh(`chayToi(${f(b,'DIRECTION')},${f(b,'OBSTACLES')},${cho(b)})`));
  g('go_drivetrain_turn',b=>lenh(`re(${f(b,'TURNDIRECTION')})`));
  g('go_drivetrain_turn_for',b=>lenh(`reGoc(${f(b,'TURNDIRECTION')},${v(b,'AMOUNT')},${cho(b)})`));
  g('go_drivetrain_turn_to_heading',b=>lenh(`reHuong(${v(b,'HEADING')},${cho(b)})`));
  g('go_drivetrain_turn_to_rotation',b=>lenh(`reXoay(${v(b,'ROTATION')},${cho(b)})`));
  g('go_drivetrain_stop_driving',()=>lenh('dungXe()'));
  g('go_drivetrain_set_drive_velocity',b=>lenh(`tocXe(${v(b,'VELOCITY')})`)); g('go_drivetrain_set_turn_velocity',b=>lenh(`tocRe(${v(b,'VELOCITY')})`));
  g('go_drivetrain_set_drive_stopping',b=>lenh(`kieuDungXe(${f(b,'MODE')})`)); g('go_drivetrain_set_drive_timeout',b=>lenh(`hetGioXe(${v(b,'TIMEOUT')})`));
  g('go_drivetrain_set_drive_heading',b=>lenh(`datHuong(${v(b,'HEADING')})`)); g('go_drivetrain_set_drive_rotation',b=>lenh(`datXoay(${v(b,'ROTATION')})`));
  g('go_sensing_drive_is_done',()=>gt('R.xeXong()')); g('go_sensing_drive_is_moving',()=>gt('R.xeDangChay()'));
  g('go_sensing_drive_heading',()=>gt('R.huong()')); g('go_sensing_drive_rotation',()=>gt('R.xoayTich()')); g('go_sensing_drive_velocity',()=>gt('R.tocDoXe()'));
  g('go_sensing_crash',()=>gt('R.vaCham()')); g('go_sensing_acceleration',b=>gt(`R.giaToc(${f(b,'DIRECTIONS')})`));
  g('go_sensing_set_gyro_heading',b=>lenh(`datHuong(${v(b,'VALUE')})`)); g('go_sensing_gyro_heading',()=>gt('R.huong()')); g('go_sensing_gyro_rotation',()=>gt('R.xoayTich()'));
  g('go_motion_spin',b=>lenh(`quay(${f(b,'MOTOR')},${f(b,'DIRECTION')})`));
  g('go_motion_spin_for',b=>lenh(`quayDoan(${f(b,'MOTOR')},${f(b,'DIRECTION')},${v(b,'AMOUNT')},${f(b,'UNITS')},${cho(b)})`));
  g('go_motion_spin_to_position',b=>lenh(`quayDen(${f(b,'MOTOR')},${v(b,'AMOUNT')},${f(b,'UNITS')},${cho(b)})`));
  g('go_motion_stop_motor',b=>lenh(`dungMotor(${f(b,'MOTOR')})`));
  g('go_motion_set_motor_position',b=>lenh(`datViTri(${f(b,'MOTOR')},${v(b,'DEGS')},${f(b,'UNITS')})`));
  g('go_motion_set_motor_velocity',b=>lenh(`tocMotor(${f(b,'MOTOR')},${v(b,'VELOCITY')})`));
  g('go_motion_set_motor_stopping',b=>lenh(`kieuDung(${f(b,'MOTOR')},${f(b,'MODE')})`));
  g('go_motion_set_motor_torque',b=>lenh(`momen(${f(b,'MOTOR')},${v(b,'TORQUE')})`));
  g('go_motion_set_motor_timeout',b=>lenh(`hetGioMo(${f(b,'MOTOR')},${v(b,'TIMEOUT')})`));
  g('go_sensing_motor_is_done',b=>gt(`R.motorXong(${f(b,'MOTOR')})`)); g('go_sensing_motor_is_spinning',b=>gt(`R.dangQuay(${f(b,'MOTOR')})`));
  g('go_sensing_motor_position',b=>gt(`R.viTri(${f(b,'MOTOR')},${f(b,'UNITS')})`)); g('go_sensing_motor_velocity',b=>gt(`R.vanTocMo(${f(b,'MOTOR')})`)); g('go_sensing_motor_current',b=>gt(`R.dongDien(${f(b,'MOTOR')})`));
  g('go_magnet_energize',b=>lenh(`namCham(${f(b,'MAGNET')},${f(b,'ACTION')})`));
  g('go_looks_set_bumper_color',b=>lenh(`mauDen(${f(b,'BUMPER')},${f(b,'COLORS')})`)); g('go_looks_set_bumper_brightness',b=>lenh(`doSangDen(${f(b,'BUMPER')},${v(b,'AMOUNT')})`));
  g('go_sensing_bumper',b=>gt(`R.bam(${f(b,'BUMPER')})`));
  g('go_sensing_eye_set_light_on',b=>lenh(`denMat(${f(b,'MODE')})`)); g('go_sensing_eye_set_range',b=>lenh(`tamMat(${f(b,'MODE')})`)); g('go_sensing_eye_set_light_power',b=>lenh(`congSuatMat(${v(b,'POWER')})`));
  g('go_sensing_eye_found_object',()=>gt('R.thayVat()')); g('go_sensing_eye_detect',b=>gt(`R.thayMau(${f(b,'COLORS')})`)); g('go_sensing_eye_brightness',()=>gt('R.doSang()')); g('go_sensing_eye_hue',()=>gt('R.sacDo()'));
  g('go_looks_print',b=>lenh(`inRa(${v(b,'DATA','""')},${b.tat_?'true':'false'})`)); g('go_looks_set_print_precision',b=>lenh(`doChinhXac(${f(b,'PRECISION')})`));
  g('go_looks_clear_all_rows',()=>lenh('xoaIn()')); g('go_looks_next_row',()=>lenh('xuongDong()')); g('go_looks_set_print_color',b=>lenh(`mauIn(${f(b,'COLORS')})`));
  g('go_control_wait',b=>lenh(`cho(${v(b,'DURATION')})`)); g('go_control_wait_until',b=>`await R.choDen(()=>(${v(b,'CONDITION','false')}));\n`);
  g('go_control_repeat',b=>{ const i=J.nameDB_.getDistinctName('i','VARIABLE'); return `for (let ${i} = 0; ${i} < (${v(b,'TIMES')}); ${i}++) {\n${than(b,'SUBSTACK')}  await R.nhip();\n}\n`; });
  g('go_control_forever',b=>`while (true) {\n${than(b,'SUBSTACK')}  await R.nhip();\n}\n`);
  g('go_control_repeat_until',b=>`while (!(${v(b,'CONDITION','false')})) {\n${than(b,'SUBSTACK')}  await R.nhip();\n}\n`);
  g('go_control_while',b=>`while (${v(b,'CONDITION','false')}) {\n${than(b,'SUBSTACK')}  await R.nhip();\n}\n`);
  g('go_control_if_then',b=>`if (${v(b,'CONDITION','false')}) {\n${than(b,'SUBSTACK')}}\n`);
  g('go_control_if_then_else',b=>`if (${v(b,'CONDITION','false')}) {\n${than(b,'SUBSTACK')}} else {\n${than(b,'SUBSTACK2')}}\n`);
  g('go_control_if_elseif_else',b=>`if (${v(b,'CONDITION1','false')}) {\n${than(b,'SUBSTACK1')}} else if (${v(b,'CONDITION2','false')}) {\n${than(b,'SUBSTACK2')}} else {\n${than(b,'SUBSTACK_ELSE')}}\n`);
  g('go_control_break',()=>'break;\n'); g('go_control_stop_project',()=>lenh('dungDuAn()'));
  g('go_sensing_reset_timer',()=>lenh('datLaiGio()')); g('go_sensing_timer_value',()=>gt('R.gio()'));
  const thanHat=b=>{ const x=b.getNextBlock(); const c=x?J.blockToCode(x):''; return J.prefixLines(typeof c==='string'?c:c[0],J.INDENT); };
  g('go_events_when_started',b=>`R.batDau(async()=>{\n${thanHat(b)}});\n`);
  g('go_events_when_timer',b=>`R.khiGio(${v(b,'AMOUNT')},async()=>{\n${thanHat(b)}});\n`);
  g('go_events_when_broadcasted',b=>`R.khiNhan(${f(b,'BROADCAST_OPTION')},async()=>{\n${thanHat(b)}});\n`);
  g('go_events_broadcast',b=>lenh(`phat(${f(b,'BROADCAST_OPTION')})`)); g('go_events_broadcast_and_wait',b=>lenh(`phatCho(${f(b,'BROADCAST_OPTION')})`));
  const so=(b,n)=>`(+(${v(b,n)})||0)`;
  g('go_operator_math',b=>{ const o=b.getFieldValue('MATH'); return [`(${so(b,'NUM1')} ${o} ${so(b,'NUM2')})`,O.ATOMIC]; });
  g('go_operator_comparison',b=>{ let o=b.getFieldValue('COMPARISON'); if(o==='=') o='=='; return [`(${so(b,'NUM1')} ${o} ${so(b,'NUM2')})`,O.ATOMIC]; });
  g('go_operator_and_or',b=>[`(!!(${v(b,'OPERAND1','false')}) ${b.getFieldValue('CHECK')==='and'?'&&':'||'} !!(${v(b,'OPERAND2','false')}))`,O.ATOMIC]);
  g('go_operator_not',b=>[`(!(${v(b,'OPERAND','false')}))`,O.ATOMIC]);
  g('go_operator_range',b=>gt(`R.khoang(${v(b,'NUM1')},${f(b,'COMPARISON1')},${v(b,'NUM2')},${f(b,'COMPARISON2')},${v(b,'NUM3')})`));
  g('go_operator_random',b=>gt(`R.ngauNhien(${v(b,'FROM')},${v(b,'TO')})`)); g('go_operator_round',b=>gt(`R.lamTron(${v(b,'NUM')},${v(b,'DECIMAL')})`));
  g('go_operator_function',b=>gt(`R.ham(${f(b,'OPERATOR')},${v(b,'NUM')})`)); g('go_operator_remainder',b=>gt(`R.du(${v(b,'NUM1')},${v(b,'NUM2')})`));
  g('go_operator_join',b=>[`(String(${v(b,'STRING1','""')})+String(${v(b,'STRING2','""')}))`,O.ATOMIC]); g('go_operator_find',b=>gt(`R.chuCai(${v(b,'INDEX')},${v(b,'STRING','""')})`));
  g('go_operator_length',b=>[`String(${v(b,'STRING','""')}).length`,O.MEMBER]); g('go_operator_contains',b=>[`String(${v(b,'STRING1','""')}).includes(String(${v(b,'STRING2','""')}))`,O.FUNCTION_CALL]);
  g('go_operator_convert',b=>gt(`R.doi(${v(b,'VALUE')},${f(b,'TYPE')})`));
  g('go_variables_variable',b=>[`(${bien(b)}??0)`,O.ATOMIC]); g('go_variables_set_variable',b=>`${bien(b)} = ${v(b,'VALUE')};\n`);
  g('go_variables_change_variable',b=>`${bien(b)} = (+${bien(b)}||0) + (+(${v(b,'VALUE')})||0);\n`);
  g('go_variables_boolean',b=>[`(!!${bien(b)})`,O.ATOMIC]); g('go_variables_set_boolean',b=>`${bien(b)} = !!(${v(b,'VALUE','false')});\n`);
  g('go_variables_true_false',b=>[b.getFieldValue('GT')==='true'?'true':'false',O.ATOMIC]);
  const ds=b=>`R.v[${JSON.stringify('[]'+b.getField('LIST').getText())}]`;
  g('go_list_set',b=>`${ds(b)} = [${v(b,'I1')},${v(b,'I2')},${v(b,'I3')}];\n`); g('go_list_item',b=>[`((${ds(b)}||[])[Math.round(${v(b,'INDEX','1')})-1]??0)`,O.ATOMIC]);
  g('go_list_replace',b=>`(${ds(b)}=${ds(b)}||[])[Math.round(${v(b,'INDEX','1')})-1] = ${v(b,'VALUE')};\n`); g('go_list_length',b=>[`(${ds(b)}||[]).length`,O.ATOMIC]);
  const dn=b=>`R._khoi[${f(b,'TEN')}]=async(thamSo)=>{\n${thanHat(b)}};\n`; g('go_myblock_define',dn); g('go_myblock_define_n',dn);
  g('go_myblock_call',b=>lenh(`goi(${f(b,'TEN')})`)); g('go_myblock_call_n',b=>lenh(`goi(${f(b,'TEN')},${v(b,'ARG')})`)); g('go_myblock_param',()=>['(typeof thamSo==="undefined"?0:thamSo)',O.ATOMIC]);
  g('math_number',b=>[String(+b.getFieldValue('NUM')||0),O.ATOMIC]); g('text',b=>[JSON.stringify(b.getFieldValue('TEXT')),O.ATOMIC]);
  // ghi chú khối KHÔNG đưa vào mã chạy: scrub_ mặc định của Blockly ghi chú thành dòng // … và chỉ tách dòng theo \n,
  // nên ghi chú có \r / U+2028 / U+2029 trong file bài nộp thoát khỏi // và chạy được trong trang giáo viên
  J.scrub_=function(b,code,chiMot){ const sau=b.nextConnection&&b.nextConnection.targetBlock(); return code+(chiMot?'':this.blockToCode(sau)); };
  J.INFINITE_LOOP_TRAP='await R.nhip();\n'; J.STATEMENT_PREFIX='await R.hl(%1);\n';
  ws=B.inject(UI.sbKhoi,{toolbox:{kind:'flyoutToolbox',contents:[]},media:GOC_SB+'blockly-media/',sounds:false,renderer:'vexgo',theme,trashcan:false,
    zoom:{controls:true,wheel:true,startScale:.72,maxScale:1.6,minScale:.35,scaleSpeed:1.15},move:{scrollbars:true,drag:true,wheel:false},grid:{spacing:40,length:0,colour:'#fff',snap:false}});
  ws.registerButtonCallback('vxTaoBien',()=>{ const t=(prompt(T('tenBien'),'')||'').trim(); if(!t) return; if(!ws.getVariable(t,'')) ws.createVariable(t,''); capToolbox(); });
  const taoDN=(so)=>{ const hoi=(vi_,en)=>(prompt(NN==='vi'?vi_:en,'')||'').trim(); const t=hoi('Tên khối mới (vd: napTay)','New block name'); if(!t) return; if(ws.getTopBlocks(false).some(b=>/^go_myblock_define/.test(b.type)&&b.getFieldValue('TEN')===t)){ bao('Đã có khối tên này.'); return; }
    const ts=so?(hoi('Tên của số truyền vào (vd: goc)','Input name')||'so'):null; const y=Math.max(30,...ws.getTopBlocks(false).map(b=>b.getRelativeToSurfaceXY().y+b.getHeightWidth().height+30));
    B.serialization.blocks.append({type:so?'go_myblock_define_n':'go_myblock_define',x:30,y,fields:so?{TEN:t,TS:ts}:{TEN:t}},ws); capToolbox(); };
  ws.registerButtonCallback('vxTaoKhoi',()=>taoDN(false)); ws.registerButtonCallback('vxTaoKhoiSo',()=>taoDN(true));
  const cu=window.__xemBai?window.__khoiXem:doc(KHOA_KHOI)||window.__khoiNop||doc(KHOA_KHOI_CU);   // giáo viên xem bài nộp (xuong.js ?xem): chương trình của học sinh
  if(cu&&cu.blocks&&JSON.stringify(cu).includes('go_events_when')){ ws._cho=cu; napDaLuu(); } else ws._canMau=true;
  if(ws._canMau&&ST&&ST.K){ ws._canMau=false; khoiMau(); }
  ws.addChangeListener(e=>{ if(e.isUiEvent){ return; } clearTimeout(ws._hen); ws._hen=setTimeout(()=>{ luuKhoi(); capLoi(); },500); if((e.type===B.Events.BLOCK_DELETE&&JSON.stringify(e.oldJson||'').includes('go_myblock_define'))||e.type===B.Events.FINISHED_LOADING||e.type===B.Events.VAR_CREATE||e.type===B.Events.VAR_DELETE||e.type===B.Events.VAR_RENAME) setTimeout(capToolbox,0); });
  ws.getFlyout().getWorkspace().addChangeListener(e=>{ if(e.type===B.Events.VIEWPORT_CHANGE){ clearTimeout(catT); catT=setTimeout(capCat,60); } });
  ws.addChangeListener(e=>{ if(e.type===B.Events.VIEWPORT_CHANGE) return; });
  if(ST&&ST.K) capToolbox();
}
function khoiMau(){ const B=Blockly; const xe=ST&&ST.coXe, m=ST&&ST.motor.find(x=>!x.xe);
  const sh=n=>`<shadow type="math_number"><field name="NUM">${n}</field></shadow>`;
  const than=xe?`<block type="go_drivetrain_drive_for"><field name="DIRECTION">fwd</field><field name="UNITS">mm</field><value name="AMOUNT">${sh(300)}</value><next><block type="go_drivetrain_turn_for"><field name="TURNDIRECTION">right</field><value name="AMOUNT">${sh(90)}</value></block></next></block>`
    :m?`<block type="go_motion_spin_for"><field name="MOTOR">${esc(m.ten)}</field><field name="DIRECTION">fwd</field><field name="UNITS">rev</field><value name="AMOUNT">${sh(2)}</value></block>`:'';
  B.Xml.domToWorkspace(B.utils.xml.textToDom(`<xml><block type="go_events_when_started" x="40" y="40">${than?'<next>'+than+'</next>':''}</block></xml>`),ws); }
function luuKhoi(){ if(!ws||ws._cho||window.__xemBai) return; ghiLS(KHOA_KHOI,Blockly.serialization.workspaces.save(ws)); try{ localStorage.removeItem(KHOA_KHOI_CU); }catch(e){} }
function sinhMa(){
  const J=window.javascript.javascriptGenerator; J.init(ws); delete J.definitions_['variables']; let ma='', n=0;
  ws.getTopBlocks(true).forEach(b=>{ if(/^go_events_when_/.test(b.type)&&b.isEnabled()){ const c=J.forBlock[b.type](b,J); ma+=c; if(b.type==='go_events_when_started') n++; else n+=0.5; } });
  ws.getTopBlocks(true).forEach(b=>{ if(/^go_myblock_define/.test(b.type)&&b.isEnabled()) ma=J.forBlock[b.type](b,J)+ma; });
  ma='R._khoi={};\n'+J.finish(ma); return {ma,ds:n>=1?n:0};
}

window.SaBan={dien:()=>{ keoDien(); return ST.dien; },pt:()=>phanTichDay(XN.tatCa().filter(o=>!o.userData.day)),taiDe:taiDeBai,cham:()=>chamDiem(),KQ:()=>KQ,napDapAn:()=>napDapAn(),khoiDapAn:()=>khoiDapAn(SB.dapan),buoc:dt=>buoc(dt),ctl:()=>controls,gh:m=>gioiHanMotor(m),thap:(i,g)=>thapNhat(ST.nhom[i],g),SB:()=>SB,cam:()=>camera,tuTheNam,nhinMat:e=>nhinMat(e),mo,R,ST:()=>ST,docRobot:()=>docRobot(),sinhMa:()=>sinhMa(),ws:()=>ws,khoi:()=>khoiDangCo(),KHOA_KHOI,chay,dung:()=>dungChuongTrinh(),datLai:()=>datLai(),chonDe};
})();
