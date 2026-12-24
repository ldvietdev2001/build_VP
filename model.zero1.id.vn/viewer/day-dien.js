/*
 * DÂY ĐIỆN GỌN — dùng chung cho trang hướng dẫn (lap-rap.js), Xưởng (btvn/viewer/xuong.js) và sa bàn (sa-ban.js).
 * Trong CAD, dây của Motor / LED Bumper / Mắt / Nam châm điện / Pin duỗi thẳng ra ngoài, đầu cắm lơ lửng. Ở đây:
 *   gonLuoi()  bỏ phần dây đó khỏi lưới (chỉ giữ thân thiết bị);
 *   ve()       vẽ lại sợi dây chạy sát mô hình từ thiết bị tới đúng cổng của Brain; chưa có Brain thì chỉ còn một đoạn dây ngắn.
 * Toạ độ thân, chỗ dây ra, vị trí cổng đo trên lưới gốc của thiết bị (mọi bài dùng chung một hệ trục cho mỗi loại).
 */
(function(){
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const LOAI=[   // than: hộp thân (mm, trục gốc) · ra: chỗ dây ra · h: hướng dây ra
  {re:/^Motor/i,      k:'motor', than:[-33,-19,-13,13,32,13], ra:[-33,0,0],    h:[-1,0,0], mau:0x23282b},
  {re:/^LED BUmper/i, k:'den',   than:[-13,-6,-13,13,14,13],  ra:[-13,-1,0],   h:[-1,0,0], mau:0x23282b},
  {re:/^Mắt/i,        k:'mat',   than:[-13,0,-13,13,19,13],   ra:[0,7,13],     h:[0,0,1],  mau:0x0b7a7a},
  {re:/^Nam châm điện/i,k:'nc',  than:[-14,-3,-13,13,32,13],  ra:[-13.5,16,0], h:[-1,0,0], mau:0x23282b},
  {re:/^Pin/i,        k:'pin',   than:[-25,0,-38,25,19,38],   ra:[0,9.5,38],   h:[0,0,1],  mau:0xf0621a}];
const loai=ten=>LOAI.find(l=>l.re.test(ten||''))||null;
const laBrain=ten=>/^brain$/i.test((ten||'').trim());
const CONG={1:[-19.5,1,-25,-1],2:[-6.5,1,-25,-1],3:[6.5,1,-25,-1],4:[19.5,1,-25,-1],mat:[-6,1,25,1],pin:[-18,1,25,1]};   // cổng trên Brain: x,y,z, chiều z

function gonLuoi(geo,l){   // → BufferGeometry chỉ còn thân (hoặc chính geo nếu không có dây)
  const e=1, p=geo.attributes.position.array, c=geo.attributes.color&&geo.attributes.color.array, I=geo.index.array, t=l.than;
  const moi=new Int32Array(p.length/3).fill(-1), P=[], C=[], J=[]; let bo=0;
  for(let i=0;i<I.length;i+=3){ let trong=true;
    for(let k=0;k<3&&trong;k++){ const m=(p[I[i]*3+k]+p[I[i+1]*3+k]+p[I[i+2]*3+k])/3; if(m<t[k]-e||m>t[k+3]+e) trong=false; }
    if(!trong){ bo++; continue; }
    for(let q=0;q<3;q++){ const v=I[i+q]; if(moi[v]<0){ moi[v]=P.length/3; P.push(p[v*3],p[v*3+1],p[v*3+2]); if(c) C.push(c[v*3],c[v*3+1],c[v*3+2]); } J.push(moi[v]); } }
  if(!bo||!J.length) return geo;
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(P),3)); if(c) g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(C),3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(J),1)); g.computeVertexNormals(); g.computeBoundingBox(); return g; }

// điểm rải trên mặt lưới, thưa ~4 mm (mỗi lưới tính một lần)
const KHO=new WeakMap();
function diemMat(geo){ if(KHO.has(geo)) return KHO.get(geo);
  const p=geo.attributes.position.array, I=geo.index?geo.index.array:null, n=I?I.length:p.length/3, tham=new Set(), out=[], O=4;
  const them=(x,y,z)=>{ const k=(Math.round(x/O)+512)*1048576+(Math.round(y/O)+512)*1024+(Math.round(z/O)+512); if(!tham.has(k)){ tham.add(k); out.push(x,y,z); } };
  for(let i=0;i<n;i+=3){ const a=(I?I[i]:i)*3,b=(I?I[i+1]:i+1)*3,c=(I?I[i+2]:i+2)*3;
    const L=Math.max(Math.abs(p[a]-p[b])+Math.abs(p[a+1]-p[b+1])+Math.abs(p[a+2]-p[b+2]),Math.abs(p[b]-p[c])+Math.abs(p[b+1]-p[c+1])+Math.abs(p[b+2]-p[c+2]),Math.abs(p[a]-p[c])+Math.abs(p[a+1]-p[c+1])+Math.abs(p[a+2]-p[c+2]));
    const m=Math.min(60,Math.ceil(L/3));
    if(m<=1){ them((p[a]+p[b]+p[c])/3,(p[a+1]+p[b+1]+p[c+1])/3,(p[a+2]+p[b+2]+p[c+2])/3); continue; }
    for(let u=0;u<=m;u++) for(let v=0;u+v<=m;v++){ const w=m-u-v; them((p[a]*u+p[b]*v+p[c]*w)/m,(p[a+1]*u+p[b+1]*v+p[c+1]*w)/m,(p[a+2]*u+p[b+2]*v+p[c+2]*w)/m); } }
  const r=new Float32Array(out); KHO.set(geo,r); return r; }

// ---- đi dây ----
const O=5;   // cạnh ô lưới (mm)
/* vat: [{geo, M (Matrix4 → hệ chung), quay:true nếu là bánh / trục quay}]
 * soi: [{A,ha,B,hb}] điểm + hướng ra hai đầu (hệ chung) → mảng đường gấp khúc [Vector3…] */
function diDay(vat,soi,zSan){
  if(!soi.length) return [];
  const mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9], ds=[], q=V();
  vat.forEach(v=>{ const P=diemMat(v.geo), W=new Float32Array(P.length); for(let i=0;i<P.length;i+=3){ q.set(P[i],P[i+1],P[i+2]).applyMatrix4(v.M); W[i]=q.x; W[i+1]=q.y; W[i+2]=q.z; for(let k=0;k<3;k++){ if(W[i+k]<mn[k]) mn[k]=W[i+k]; if(W[i+k]>mx[k]) mx[k]=W[i+k]; } } ds.push(W); });
  soi.forEach(s=>[s.A,s.B].forEach(p=>['x','y','z'].forEach((a,k)=>{ mn[k]=Math.min(mn[k],p[a]); mx[k]=Math.max(mx[k],p[a]); })));
  for(let k=0;k<3;k++){ mn[k]-=20; mx[k]+=20; }
  const n=[0,1,2].map(k=>Math.ceil((mx[k]-mn[k])/O)+1), NN=n[0]*n[1]*n[2], F=new Uint8Array(NN);   // 1 = có chi tiết, 2 = sát phần quay, 3 = dây khác
  const id=(i,j,l)=>(i*n[1]+j)*n[2]+l, oc=p=>[0,1,2].map(k=>Math.max(0,Math.min(n[k]-1,Math.floor(((k?k===1?p.y:p.z:p.x)-mn[k])/O))));
  const tamO=x=>{ const l=x%n[2], j=((x-l)/n[2])%n[1], i=Math.floor(x/(n[1]*n[2])); return V(mn[0]+(i+.5)*O,mn[1]+(j+.5)*O,mn[2]+(l+.5)*O); };
  vat.forEach((v,vi)=>{ if(!v.quay) return; const W=ds[vi]; for(let i=0;i<W.length;i+=3){ const a=Math.floor((W[i]-mn[0])/O),b=Math.floor((W[i+1]-mn[1])/O),c=Math.floor((W[i+2]-mn[2])/O);
    for(let x=-1;x<2;x++) for(let y=-1;y<2;y++) for(let z=-1;z<2;z++){ const o=id(a+x,b+y,c+z); if(!F[o]) F[o]=2; } } });
  vat.forEach((v,vi)=>{ const W=ds[vi]; for(let i=0;i<W.length;i+=3) F[id(Math.floor((W[i]-mn[0])/O),Math.floor((W[i+1]-mn[1])/O),Math.floor((W[i+2]-mn[2])/O))]=1; });
  // khoảng cách tới mặt gần nhất (ô, tối đa 5): dây đi sát mô hình thì rẻ
  const D=new Uint8Array(NN).fill(6), B6=[n[1]*n[2],-n[1]*n[2],n[2],-n[2],1,-1];
  let ke=[]; for(let i=0;i<NN;i++) if(F[i]===1){ D[i]=0; ke.push(i); }
  const bien=o=>{ const l=o%n[2], j=((o-l)/n[2])%n[1], i=Math.floor(o/(n[1]*n[2])); return i<1||j<1||l<1||i>n[0]-2||j>n[1]-2||l>n[2]-2; };
  for(let d=1;d<6;d++){ const s=[]; for(const o of ke){ if(bien(o)) continue; for(const b of B6){ const x=o+b; if(D[x]>d){ D[x]=d; s.push(x); } } } ke=s; }
  const giaD=[1,1,1.25,1.9,2.6,3.2,3.6], L26=[]; for(let x=-1;x<2;x++) for(let y=-1;y<2;y++) for(let z=-1;z<2;z++) if(x||y||z) L26.push([id(x,y,z),Math.hypot(x,y,z)]);
  const oSan=zSan===undefined?-1:Math.floor((zSan+4-mn[2])/O);
  const G=new Float32Array(NN), cha=new Int32Array(NN), dau=new Uint32Array(NN); let luot=0;
  const kq=[];
  soi.map((s,i)=>({...s,i})).sort((a,b)=>a.A.distanceTo(a.B)-b.A.distanceTo(b.B)).forEach(s=>{
    const a0=s.A.clone().addScaledVector(s.ha,8), b0=s.B.clone().addScaledVector(s.hb,13), oa=id(...oc(a0)), ob=id(...oc(b0)), dich=tamO(ob);
    luot++; const H=[], day=(o,f)=>{ let i=H.length; H.push([f,o]); while(i){ const c=(i-1)>>1; if(H[c][0]<=H[i][0]) break; [H[c],H[i]]=[H[i],H[c]]; i=c; } };
    const lay=()=>{ const t=H[0], z=H.pop(); if(H.length){ H[0]=z; let i=0; for(;;){ let c=2*i+1; if(c>=H.length) break; if(c+1<H.length&&H[c+1][0]<H[c][0]) c++; if(H[i][0]<=H[c][0]) break; [H[c],H[i]]=[H[i],H[c]]; i=c; } } return t[1]; };
    const uoc=o=>{ const l=o%n[2], j=((o-l)/n[2])%n[1], i=Math.floor(o/(n[1]*n[2])); return Math.hypot(mn[0]+(i+.5)*O-dich.x,mn[1]+(j+.5)*O-dich.y,mn[2]+(l+.5)*O-dich.z)/O; };
    const xong=new Uint8Array(NN); G[oa]=0; dau[oa]=luot; cha[oa]=-1; day(oa,uoc(oa)); let toi=false;
    while(H.length){ const o=lay(); if(xong[o]) continue; xong[o]=1; if(o===ob){ toi=true; break; } if(bien(o)) continue;
      for(const [b,L] of L26){ const x=o+b; if(xong[x]) continue; let g=L*giaD[D[x]]; if(F[x]===1) g+=45; else if(F[x]===2) g+=30; else if(F[x]===3) g+=6; if(oSan>=0&&x%n[2]<=oSan) g+=30;
        const m=G[o]+g; if(dau[x]!==luot||m<G[x]){ dau[x]=luot; G[x]=m; cha[x]=o; day(x,m+uoc(x)); } } }
    let P=[]; if(toi){ for(let o=ob;o>=0;o=cha[o]){ P.push(tamO(o)); if(F[o]===0) F[o]=3; } P.reverse(); } else P=[a0.clone(),b0.clone()];
    P[0]=a0; P[P.length-1]=b0; if(P.length<2) P=[a0,b0];
    // vuốt êm: mỗi điểm về giữa hai điểm bên cạnh nếu không đâm vào chi tiết
    for(let v=0;v<40;v++) for(let i=1;i<P.length-1;i++){ const m=P[i-1].clone().add(P[i+1]).multiplyScalar(.5).lerp(P[i],.4), f=F[id(...oc(m))]; if(f!==1&&f!==2||F[id(...oc(P[i]))]===1&&f===1) P[i]=m; }
    const R=[P[0]]; for(let i=1;i<P.length-1;i++) if(P[i].distanceTo(R[R.length-1])>=9&&P[i].distanceTo(P[P.length-1])>=6) R.push(P[i]);   // thưa bớt điểm
    kq[s.i]=[s.A.clone(),...R,P[P.length-1],s.B.clone()]; });
  return kq; }

// ---- vẽ ----
const MAT={}; const vl=(c,trong)=>trong?new THREE.MeshStandardMaterial({color:c,roughness:.75,transparent:true}):MAT[c]||(MAT[c]=new THREE.MeshStandardMaterial({color:c,roughness:.75}));
const PHICH=new THREE.BoxGeometry(8.4,7,12);
function ong(pts){ return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,false,'centripetal'),Math.max(12,Math.min(90,pts.length*5)),1.6,6,false); }
const dauM=(M,l)=>({A:V(...l.ra).applyMatrix4(M),h:V(...l.h).transformDirection(M)});
const congM=(M,c)=>{ const x=CONG[c]; return {B:V(x[0],x[1],x[2]).applyMatrix4(M),h:V(0,0,x[3]).transformDirection(M),y:V(0,1,0).transformDirection(M)}; };
function datPhich(m,p,h,y){ const z=h.clone().normalize(), yy=(y||V(0,0,1)).clone(); if(Math.abs(yy.dot(z))>.95) yy.set(1,0,0); const x=yy.cross(z).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,z.clone().cross(x),z)); m.position.copy(p); }
/* tb: [{l: loai, M: Matrix4 hệ gốc thiết bị → hệ chung, cong: 1..4 (motor / đèn / nam châm)}], brain: Matrix4 | null, vat như diDay
 * → {g: Group, soi:[{g,pts,…}]} — soi[i] ứng với tb[i] */
function ve(tb,brain,vat,zSan,trong){
  const G=new THREE.Group(), noi=[], soi=tb.map(t=>{ const d=dauM(t.M,t.l), c=t.l.k==='mat'?'mat':t.l.k==='pin'?'pin':t.cong; const s={t,...d,g:new THREE.Group()}; G.add(s.g);
    if(brain&&CONG[c]){ const e=congM(brain,c); Object.assign(s,{B:e.B,hb:e.h,yb:e.y,noi:true}); noi.push(s); } return s; });
  const D=diDay(vat||[],noi.map(s=>({A:s.A,ha:s.h,B:s.B,hb:s.hb})),zSan); noi.forEach((s,i)=>s.pts=D[i]);
  soi.forEach(s=>{ if(!s.noi){ s.pts=[s.A.clone(),s.A.clone().addScaledVector(s.h,6),s.A.clone().addScaledVector(s.h,12)]; s.B=s.pts[2]; s.hb=s.h.clone().negate(); }
    s.day=new THREE.Mesh(ong(s.pts),vl(s.t.l.mau,trong)); s.phich=new THREE.Mesh(PHICH,vl(s.t.l.k==='mat'||s.t.l.k==='pin'?0xb9bfb9:0xe9ebe9,trong)); datPhich(s.phich,s.B.clone().addScaledVector(s.hb,s.noi?2.5:-3),s.hb,s.yb);
    [s.day,s.phich].forEach(m=>{ m.userData.anChon=true; m.raycast=()=>{}; s.g.add(m); }); });
  return {g:G,soi}; }
// thiết bị / Brain đổi chỗ (cánh tay quay, cần nâng): kéo hai đầu dây theo, phần giữa dịch dần
function keoTheo(s,MA,MB){ if(!s.noi) return; const a=dauM(MA,s.t.l), dA=a.A.clone().sub(s.A), dR=a.h.clone().sub(s.h).multiplyScalar(8); const N=s.pts.length-1;
  const khoa=dA.length()+dR.length()*.5; if(Math.abs(khoa-(s.khoa||0))<.4&&(!s.dA||s.dA.distanceTo(dA)<.4)) return; s.khoa=khoa; s.dA=dA.clone();
  const L=[0]; for(let i=1;i<=N;i++) L.push(L[i-1]+s.pts[i].distanceTo(s.pts[i-1])); const T=Math.max(1,L[N]-14);
  const pts=s.pts.map((p,i)=>{ const u=Math.max(0,1-L[i]/T), w=u*u*(3-2*u); const q=p.clone().addScaledVector(dA,w); if(i===1) q.add(dR); return q; });
  s.day.geometry.dispose(); s.day.geometry=ong(pts); }
const huy=k=>{ if(!k) return; k.soi.forEach(s=>s.day.geometry.dispose()); if(k.g.parent) k.g.parent.remove(k.g); };
// cổng của từng thiết bị theo bài (đúng cấu hình Devices của giáo án); thứ tự = thứ tự xuất hiện trong model.json
const CONG_BAI={"rob11-bai03":{"motor":[1]},"rob11-bai05":{"motor":[1]},"rob11-bai06":{"motor":[4,1]},"rob11-bai07":{"motor":[4,1],"den":[2]},"rob11-bai08":{"motor":[1,4]},"rob11-bai10":{"motor":[1,4],"den":[2]},"rob12-bai01":{"motor":[1],"den":[2]},"rob12-bai02":{"motor":[1,4]},"rob12-bai03":{"motor":[4,1],"den":[2]},"rob12-bai05":{"motor":[1,4],"nc":[3]},"rob12-bai06":{"motor":[4,1,3]},"rob12-bai07":{"motor":[1,4],"den":[2],"nc":[3]},"rob12-bai08":{"motor":[1,4],"den":[2],"nc":[3]},"rob12-bai10":{"motor":[4,1],"den":[2],"nc":[3]},"rob13-bai01":{"motor":[1,4]},"rob13-bai02":{"motor":[4,1,3]},"rob13-bai03":{"motor":[1,4,3]},"rob13-bai05":{"motor":[1,2,3]},"rob13-bai06":{"motor":[4,1,3],"den":[2]},"rob13-bai07":{"motor":[1,2,3],"nc":[4]},"rob13-bai08":{"motor":[1,4,3],"den":[2]},"rob13-bai10":{"motor":[3,1,4],"nc":[2]},"rob21-bai02":{"motor":[1]},"rob21-bai03":{"motor":[1]},"rob21-bai05":{"motor":[1,4]},"rob21-bai06":{"motor":[1,4]},"rob21-bai07":{"motor":[3,4,1],"den":[2]},"rob21-bai08":{"motor":[3,4,1],"den":[2]},"rob21-bai10":{"motor":[4,1,3],"den":[2]},"rob22-bai01":{"motor":[1],"nc":[3]},"rob22-bai02":{"motor":[1,4],"nc":[3]},"rob22-bai03":{"motor":[4,3,1]},"rob22-bai05":{"motor":[1,4,2],"nc":[3]},"rob22-bai06":{"motor":[1]},"rob22-bai07":{"motor":[4,1]},"rob22-bai08":{"motor":[4,1]},"rob22-bai10":{"motor":[4,1,3]},"rob23-bai01":{"motor":[1],"den":[2]},"rob23-bai02":{"motor":[1,3],"den":[2]},"rob23-bai03":{"motor":[1,4,3],"den":[2]},"rob23-bai05":{"motor":[1],"den":[2]},"rob23-bai06":{"motor":[3,1],"den":[2]},"rob23-bai07":{"motor":[4,1,3],"den":[2]},"rob23-bai08":{"motor":[4,1],"den":[2]},"rob23-bai10":{"motor":[4,1,3],"den":[2]}};
const congBai=s=>CONG_BAI[s]||{};
const LA_QUAY=/^(Lốp|Vành|Bánh|Trục|Vòng|Dây)/i;
window.DayDien={loai,laBrain,gonLuoi,ve,keoTheo,huy,LA_QUAY,CONG,congBai,diDay};
})();
