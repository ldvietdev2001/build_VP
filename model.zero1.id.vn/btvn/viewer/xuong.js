/*
 * XƯỞNG SÁNG TẠO — sa bàn lắp tự do có kiểm tra lắp đúng (trang xuong-sang-tao.html trong thư mục mô hình).
 * Dùng chung model.json + model.bin với trang hướng dẫn; dữ liệu lỗ / thể tích từng chi tiết dò sẵn trong chi-tiet.json
 * (thiếu file thì tự dò khi mở trang; ?xuat-chi-tiet để xuất file). Cần three.min.js + orbit-controls.js + khung.js.
 */
(async function(){
// ---- tiến độ bài: Thử thách → Tự lắp robot → Lập trình, làm lần lượt, học sinh không chọn (luật chung: mohinh/homework.mjs) ----
// Trong trang làm bài của LMS: data-xong của trang cha (theo bài đã nộp, lam-bai.js cập nhật khi nhận kết quả); ngoài LMS: localStorage.
const TIEN_DO=(()=>{ const slug=(/\/btvn\/([a-z0-9-]+)\//.exec(location.pathname)||[])[1]||'', THU_TU=['trac-nghiem','tu-lap','lap-trinh'];
  let g=null; try{ g=window.parent!==window&&window.parent.document.getElementById('lam-bai'); }catch(e){}
  const xong=hd=>{ if(g) return (g.dataset.xong||'').split(' ').includes(hd); try{ return localStorage.getItem('z1-xong-'+slug+'-'+hd)==='1'; }catch(e){ return false; } };
  return { xong,
    danhDau:hd=>{ try{ localStorage.setItem('z1-xong-'+slug+'-'+hd,'1'); }catch(e){} },
    // trang của bước chưa xong đứng trước hd (null: được làm hd)
    truoc:hd=>{ const t=THU_TU.slice(0,THU_TU.indexOf(hd)).find(b=>!xong(b)); return t?{'trac-nghiem':'trac-nghiem.html','tu-lap':'bai-tap.html'}[t]:null; },
    // màn kết quả: đếm ngược rồi tự sang bước sau, bấm nút thì sang ngay; trả về hàm dừng (khi em bấm Làm lại)
    tuSang(nut,nhan,url,giay=6){ let n=giay; const cu=nut.onclick, ve=()=>{ nut.textContent=nhan+' ('+n+')'; };
      const t=setInterval(()=>{ if(--n<=0){ clearInterval(t); location.href=url; } else ve(); },1000);
      ve(); nut.disabled=false; nut.onclick=()=>{ clearInterval(t); location.href=url; };
      return ()=>{ clearInterval(t); nut.onclick=cu; }; } };
})();
// giáo viên mở kèm ?gv=1: máy chủ chỉ gửi đáp án sa bàn (sa-ban.json: de[].dapan) cho thầy cô / nhân sự / admin / dev → có đáp án mới
// là giáo viên thật: bỏ qua thứ tự bước, đặt sẵn robot mẫu + mở sa bàn, hiện nút Nạp đáp án. Phụ huynh tự thêm ?gv=1 thì như học sinh.
const GV_THAT=!window.XUONG_TU_DO&&/[?&]gv(=|&|$)/.test(location.search)&&await fetch('sa-ban.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(j=>!!(j&&(j.de||[]).some(d=>d.dapan))).catch(()=>false);
// trang Xưởng của bài (không phải Xưởng tự do, không phải giáo viên xem bài nộp / xem đáp án): chưa xong Thử thách + Tự lắp robot thì quay về bước đó
if(!window.XUONG_TU_DO&&!GV_THAT&&!(window.parent!==window&&/[?&]xem\b/.test(location.search))&&TIEN_DO.truoc('lap-trinh')){ location.replace(TIEN_DO.truoc('lap-trinh')); return; }
const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(); scene.background=new THREE.Color(0xffffff);
const camera=new THREE.PerspectiveCamera(32,1,1,5000); camera.up.set(0,0,1);
const controls=new OrbitControls(camera,canvas); controls.enableDamping=true; controls.dampingFactor=.12;
scene.add(new THREE.HemisphereLight(0xffffff,0xb8c4d6,1.6));
const d1=new THREE.DirectionalLight(0xffffff,1.6); d1.position.set(200,-300,400); scene.add(d1);
const d2=new THREE.DirectionalLight(0xffffff,.6); d2.position.set(-300,200,150); scene.add(d2);

// ---- dữ liệu: model.json + model.bin (khung.js tải và giải nén) ----
const {MODEL,raw}=await Z1.taiMoHinh();
// dây điện gọn (viewer/day-dien.js) — nằm cùng chỗ three.min.js
const DAY_DIEN_V='4f134888';
if(!window.DayDien) await new Promise(ok=>{ const t=document.querySelector('script[src*="three.min.js"]'), s=document.createElement('script'); s.src=(t?t.src.replace(/three\.min\.js.*$/,''):'../viewer/')+'day-dien.js?v='+DAY_DIEN_V; s.onload=s.onerror=ok; document.head.appendChild(s); });
const DD=window.DayDien||null;
for(const pn in MODEL.names){ const t=MODEL.names[pn].trim(); if(/^led bumper$/i.test(t)) MODEL.names[pn]='LED Bumper'; else if(/^brain$/i.test(t)) MODEL.names[pn]='Brain'; }   // tên gõ lệch hoa / thường trong CAD: sa bàn nhận thiết bị theo tên
const TEN_G={}; MODEL.steps.forEach(s=>s.items.forEach(it=>{ TEN_G[it.g]=MODEL.names[it.pn]; }));
const s2l=v=>{v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);};
const LUT=new Float32Array(256).map((_,i)=>s2l(i));
const geoms=MODEL.geoms.map((g,gi)=>{
  const o=g.off, pos=new Float32Array(raw.buffer.slice(o,o+g.nv*12));
  const c8=new Uint8Array(raw.buffer.slice(o+g.nv*12,o+g.nv*12+g.nv*3));
  const io=o+g.nv*12+g.nc, idx=new Uint32Array(raw.buffer.slice(io,io+g.ni*4));
  const cl=new Float32Array(g.nv*3); for(let i=0;i<cl.length;i++) cl[i]=LUT[c8[i]];
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(pos,3)); geo.setAttribute('color',new THREE.BufferAttribute(cl,3)); geo.setIndex(new THREE.BufferAttribute(idx,1));
  geo.computeVertexNormals(); geo.computeBoundingBox();
  const l=DD&&DD.loai(TEN_G[gi]), gon=l?DD.gonLuoi(geo,l):geo;   // geo: lưới gốc (định tâm mẫu, dữ liệu lỗ dò sẵn) · gon: bỏ dây, dùng để vẽ
  return {geo,gon,edges:new THREE.EdgesGeometry(gon,35)};
});
// ảnh chi tiết dựng từ chính lưới 3D (đúng màu CAD)
const THUMB={};
(function(){
  const cv=document.createElement('canvas'); cv.width=240; cv.height=196;
  const r=new THREE.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true,alpha:false}); r.outputColorSpace=THREE.SRGBColorSpace;
  const sc=new THREE.Scene(); sc.background=new THREE.Color(0xffffff);
  sc.add(new THREE.HemisphereLight(0xffffff,0xb8c4d6,1.7)); const dl=new THREE.DirectionalLight(0xffffff,1.5); dl.position.set(2,-3,4); sc.add(dl);
  const cam=new THREE.PerspectiveCamera(28,240/196,.1,5000); cam.up.set(0,0,1);
  const shot=(obj)=>{sc.add(obj); const b=new THREE.Box3().setFromObject(obj),c=b.getCenter(new THREE.Vector3()),R=b.getSize(new THREE.Vector3()).length()/2;
    const d=R/Math.sin(14*Math.PI/180)*1.05; cam.position.copy(c).add(new THREE.Vector3(1,-1.3,.9).normalize().multiplyScalar(d)); cam.lookAt(c); cam.updateProjectionMatrix();
    r.render(sc,cam); sc.remove(obj); return cv.toDataURL('image/png');};
  const seen=new Set();
  MODEL.steps.forEach(st=>{ const it0=st.items[0]; if(!it0||seen.has(it0.pn)) return; seen.add(it0.pn);
    const grp=new THREE.Group();
    st.items.filter(it=>it.inst===0).forEach(it=>{const g=geoms[it.g]; const sub=new THREE.Group();
      sub.add(new THREE.Mesh(g.gon,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55})));
      sub.add(new THREE.LineSegments(g.edges,new THREE.LineBasicMaterial({color:0x3a3f47,transparent:true,opacity:.5})));
      const m=it.m; new THREE.Matrix4().set(m[0],m[1],m[2],it.o[0], m[3],m[4],m[5],it.o[1], m[6],m[7],m[8],it.o[2], 0,0,0,1).decompose(sub.position,sub.quaternion,sub.scale); grp.add(sub);
      const l=DD&&DD.loai(MODEL.names[it.pn]); if(l){ sub.updateMatrix(); grp.add(DD.ve([{l,M:sub.matrix.clone()}],null).g); }});
    THUMB[it0.pn]=shot(grp); });
  r.dispose();
})();

// ==== XƯỞNG SÁNG TẠO: sa bàn lắp tự do có kiểm tra lắp đúng ====
// Khay = mọi loại chi tiết có trong mô hình của bài (không giới hạn số lượng).
// Luật lắp (giống bộ kit thật):
//   • Chốt / trục phải cắm vào lỗ (hoặc nằm trên bàn); không được xuyên qua chỗ không có lỗ.
//   • Chi tiết không được chồng lấn vào nhau.
//   • Mọi chi tiết phải đặt trên bàn hoặc được chốt giữ — không đặt lơ lửng / gác hờ lên nhau.
// Lỗ của từng chi tiết được dò tự động từ hình 3D (tia quét theo lưới lỗ 12,7 mm của VEX GO).
const BUOC=12.7, NUA=BUOC/2;
const panel=document.getElementById('panel'), mainEl=canvas.parentElement;
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
// bỏ phần trước /btvn/ — bản Zero1 có /api/v1/model-library/<vé>/ phía trước, vé đổi mỗi 6 giờ (docs/robotics-homework.md §2)
// Trong trang làm bài của LMS, bài làm dở lưu trên máy theo từng em (data-em của trang cha): các em dùng chung máy không thấy robot, code của nhau.
const LMS=(()=>{ try{ return window.parent!==window&&window.parent.document.getElementById('lam-bai')||null; }catch(e){ return null; } })();
const EM=LMS&&LMS.dataset.em?'@'+LMS.dataset.em:'', BAI_LUU=location.pathname.replace(/^.*?\/btvn\//, '/')+EM;
window.__em=EM;   // sa-ban.js dùng chung hậu tố này
const KHOA='z1-xuong-'+BAI_LUU, KHOA_CODE='zero1.saban.khoi.v2:'+BAI_LUU;
const TRONG_KHUNG=window.parent!==window;   // bản Zero1: trang nằm trong khung của app Zero1 Homework → nộp thẳng, không tải file
// bản Zero1, giáo viên chấm bài trong LMS (?xem): nạp robot + chương trình học sinh nộp, không ghi gì vào máy giáo viên
const XEM=TRONG_KHUNG&&/[?&]xem\b/.test(location.search);
window.__gv=GV_THAT;   // giáo viên mở kèm ?gv=1 (đã xác nhận ở trên): sa bàn hiện nút nạp đáp án (đọc trước khi ?mau=1 bị xoá khỏi địa chỉ)
window.__xemBai=XEM; window.__khoiXem=null;
const TU_DO=!!window.XUONG_TU_DO;   // trang xuong-tu-do/: mọi chi tiết VEX GO, không gắn bài nào
const V=(x,y,z)=>new THREE.Vector3(x,y,z), E=[V(1,0,0),V(0,1,0),V(0,0,1)];

// ---- mẫu chi tiết: lấy bản lắp đầu tiên của mỗi loại, đưa tâm về gốc ----
const MAU={};
MODEL.steps.forEach(st=>{const it0=st.items[0]; if(!it0||MAU[it0.pn]) return;
  const grp=new THREE.Group();
  // bản lắp đầu tiên nằm xiên (góc không phải bội 90°) thì dựng mẫu theo lưới gốc của chi tiết, để chi tiết nằm vuông theo lưới lỗ
  const mt=it=>{const m=it.m; return new THREE.Matrix4().set(m[0],m[1],m[2],it.o[0], m[3],m[4],m[5],it.o[1], m[6],m[7],m[8],it.o[2], 0,0,0,1);};
  const xien=it0.m.some(v=>Math.min(Math.abs(v),Math.abs(Math.abs(v)-1))>.02), inv0=xien?mt(it0).invert():null;
  st.items.filter(it=>it.inst===0).forEach(it=>{const g=geoms[it.g]; const sub=new THREE.Group();
    sub.add(new THREE.Mesh(g.geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.05,side:THREE.DoubleSide})));   // 2 mặt: tia dò thấy cả mặt ra
    sub.add(new THREE.LineSegments(g.edges,new THREE.LineBasicMaterial({color:0x3a3f47,transparent:true,opacity:.55})));
    (xien?inv0.clone().multiply(mt(it)):mt(it)).decompose(sub.position,sub.quaternion,sub.scale); grp.add(sub);});
  grp.updateMatrixWorld(true);
  const c=new THREE.Box3().setFromObject(grp).getCenter(new THREE.Vector3());
  grp.children.forEach(ch=>ch.position.sub(c)); grp.updateMatrixWorld(true);
  // xoay về tư thế nằm: cạnh dài nhất theo X, cạnh mỏng nhất theo Z (đặt lên bàn cho tự nhiên)
  const S0=new THREE.Box3().setFromObject(grp).getSize(new THREE.Vector3()), dd=[S0.x,S0.y,S0.z], o=[0,1,2].sort((a,b)=>dd[b]-dd[a]);
  const cols=[o[0],o[1],o[2]].map(i=>E[i]);   // trục cũ ứng với X,Y,Z mới
  const m=new THREE.Matrix4().makeBasis(cols[0],cols[1],cols[2]).transpose();
  if(m.determinant()<0) m.makeBasis(cols[0],cols[1].clone().negate(),cols[2]).transpose();
  const R=new THREE.Quaternion().setFromRotationMatrix(m);
  grp.children.forEach(ch=>{ch.position.applyQuaternion(R); ch.quaternion.premultiply(R);}); grp.updateMatrixWorld(true);
  MAU[it0.pn]=grp;});
// ---- dây mềm: mỗi sợi là 2 đầu nối (cắm chốt như chi tiết thường), thân dây vẽ lại giữa 2 đầu ----
const DAI_DAY={'Dây đen ngắn':165,'Dây đen dài':300,'Dây dài (Long Rope)':280};   // mm, ước lượng từ bản vẽ — đo lại trên kit thật
const DAY={};
function dauNoiDay(){   // đầu nối: vòng tròn có lỗ chốt ở giữa + mấu nhỏ phía +X (chỗ sợi dây ra)
  const vong=new THREE.LatheGeometry([new THREE.Vector2(3.3,-2.5),new THREE.Vector2(4.8,-2.5),new THREE.Vector2(4.8,2.5),new THREE.Vector2(3.3,2.5),new THREE.Vector2(3.3,-2.5)],28); vong.rotateX(Math.PI/2);
  const mau=new THREE.BoxGeometry(2.6,3.2,3.2); mau.translate(6,0,0);
  const mat=new THREE.MeshStandardMaterial({color:0x2b2f36,roughness:.7}), g=new THREE.Group(), sub=new THREE.Group();
  [vong,mau].forEach(geo=>{ sub.add(new THREE.Mesh(geo,mat)); sub.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo,35),new THREE.LineBasicMaterial({color:0x111111,transparent:true,opacity:.45}))); });
  g.add(sub); g.updateMatrixWorld(true); return g; }
Object.keys(MAU).forEach(pn=>{ const ten=MODEL.names[pn]; if(!/^Dây/i.test(ten)) return; DAY[pn]={L:DAI_DAY[ten]||200}; MAU[pn]=dauNoiDay(); });
const LOAI=Object.keys(MAU).sort((a,b)=>MODEL.names[a].localeCompare(MODEL.names[b],'vi'));
const KHAY=LOAI.filter(pn=>!(MODEL.an||[]).includes(pn));   // khay chi tiết: bỏ mã cũ trùng tên (MODEL.an — tao-xuong-tu-do.mjs), mã đó chỉ để nạp robot đã lưu

// ---- dữ liệu hình học từng loại (tính khi cần): kiểu, lỗ, ô chiếm chỗ ----
const RC=new THREE.Raycaster(); RC.firstHitOnly=false;
const TT={};
function meshesOf(g){const a=[]; g.traverse(m=>{if(m.isMesh) a.push(m);}); return a;}
function hitsAlong(ms,o,d,far=1e4){RC.set(o,d); RC.far=far; return RC.intersectObjects(ms,false).map(h=>h.distance);}
function tt(pn){
  if(TT[pn]) return TT[pn];
  const g=MAU[pn], ms=meshesOf(g), B=new THREE.Box3().setFromObject(g), S=B.getSize(new THREE.Vector3());
  const d=[S.x,S.y,S.z], ord=[0,1,2].sort((a,b)=>d[a]-d[b]);
  const T={pn,B,S,d};
  // chốt / trục: hai cạnh nhỏ ≤ 7 mm và dài gấp đôi (thanh 8 mm có lỗ như Thanh xanh dương, Thanh trượt là thanh, không phải chốt)
  const ten=MODEL.names[pn]||'';
  if((d[ord[1]]<=7&&d[ord[2]]>=d[ord[1]]*1.8)||/^Chốt (đỏ|xanh|hồng|vàng|trắng|cam|tím)/i.test(ten)){
    T.chot=true; T.ax=(d[ord[1]]<=7&&d[ord[2]]>=d[ord[1]]*1.8)?ord[2]:[0,1,2].sort((a,b)=>Math.abs(d[b]-(d[0]+d[1]+d[2]-d[b])/2)-Math.abs(d[a]-(d[0]+d[1]+d[2]-d[a])/2))[0];
    T.h=d[T.ax]/2; TT[pn]=T; return T; }
  // lỗ: quét lưới 12,7 mm (cộng tâm mặt) theo 3 trục, mỗi trục 2 chiều; lỗ = tia giữa lọt sâu, 4 tia vòng quanh chạm vật liệu
  const holes=[], pegs=[], R=4.3;
  for(let k=0;k<3;k++){ const u=(k+1)%3, v=(k+2)%3;
    const min=Math.min(...d), mong=d[k]===min&&min<=7.5;
    const lat=(a)=>{const out=[], lo=B.min.getComponent(a), hi=B.max.getComponent(a);
      if(mong){ for(let x=lo+3;x<=hi-3;x+=3.2) out.push(x); const c=(lo+hi)/2; if(hi-lo<12&&!out.some(x=>Math.abs(x-c)<.8)) out.push(c); return out; }   /* thanh hẹp: thêm đường giữa */
      for(let x=lo+NUA;x<=hi-NUA+.6;x+=NUA) out.push(x); /* bước nửa lỗ: bắt cả lỗ lệch nửa bước (lỗ chéo, lỗ trên Motor / Pin / khối vuông) */ const c=(lo+hi)/2; if(!out.some(x=>Math.abs(x-c)<1.5)) out.push(c); return out;};
    const us=lat(u), vs=lat(v), w2=Math.min(d[u],d[v]), R=(k===ord[0]&&w2>=6&&w2<8.7)?w2/2-.7:4.3;   // thanh hẹp (8 mm): vòng tia phải nằm trong bề ngang
    for(const pu of us) for(const pv of vs) for(const s of [1,-1]){
      const o=new THREE.Vector3(); o.setComponent(u,pu); o.setComponent(v,pv); o.setComponent(k,s>0?B.min.getComponent(k)-2:B.max.getComponent(k)+2);
      const dir=E[k].clone().multiplyScalar(s);
      const c=hitsAlong(ms,o,dir);
      let ring=[]; for(const [du,dv] of [[R,0],[-R,0],[0,R],[0,-R]]){const oo=o.clone(); oo.setComponent(u,pu+du); oo.setComponent(v,pv+dv); const h=hitsAlong(ms,oo,dir); if(h.length) ring.push(h[0]);}
      if(ring.length<3) continue;
      const surf=Math.min(...ring), first=c.length?c[0]:Infinity;
      // chốt liền thân: tia giữa chạm vật liệu sớm hơn hẳn 4 tia quanh, và thân mảnh hơn 3,2 mm (góc vuông có chốt, trục motor…)
      // chốt VEX GO rỗng ruột, có khe: lấy điểm chạm sớm nhất của tia giữa và 4 tia sát (1,6 mm)
      let firstP=first; for(const [du,dv] of [[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]]){const oo=o.clone(); oo.setComponent(u,pu+du); oo.setComponent(v,pv+dv); const h=hitsAlong(ms,oo,dir); if(h.length) firstP=Math.min(firstP,h[0]);}
      if(firstP<Infinity&&surf-firstP>=3.5&&surf-firstP<=16){ const first=firstP;
        let thon=0; for(const [du,dv] of [[3.2,0],[-3.2,0],[0,3.2],[0,-3.2]]){const oo=o.clone(); oo.setComponent(u,pu+du); oo.setComponent(v,pv+dv); const h=hitsAlong(ms,oo,dir); if(!h.length||h[0]>first+2) thon++;}
        if(thon>=3){ const len=surf-first, p=o.clone().addScaledVector(dir,first+len/2);
          const cu=pegs.find(g=>g.k===k&&g.out.dot(dir)<0&&g.p.distanceTo(p)<3.2);
          if(cu){ cu.sum.add(p); cu.n++; cu.p.copy(cu.sum).divideScalar(cu.n); cu.len=Math.max(cu.len,len); }
          else pegs.push({p,k,len,out:dir.clone().negate(),sum:p.clone(),n:1}); }
        continue; }
      if(first-surf<3.5) continue;
      const through=!c.length, depth=through?d[k]:first-surf;
      const p=o.clone().addScaledVector(dir,through?2+d[k]/2:surf+depth/2);
      const cu=holes.find(h=>h.k===k&&h.through===through&&(through||h.out.dot(dir)<0)&&h.p.distanceTo(p)<3.2);
      if(cu){ cu.sum.add(p); cu.n++; cu.p.copy(cu.sum).divideScalar(cu.n); continue; }
      holes.push({p,k,through,depth,out:dir.clone().negate(),sum:p.clone(),n:1});
    }}
  T.holes=holes.map(h=>({p:h.p,k:h.k,through:h.through,depth:h.depth,out:h.out}));
  T.pegs=pegs.map(g=>({p:g.p,k:g.k,len:g.len,out:g.out}));
  // chi tiết tròn (bánh răng, bánh xe, vành, lốp, chốt tròn): lỗ gần trục giữa thì kéo đúng về tâm
  if(Math.abs(d[ord[1]]-d[ord[2]])<1.2&&d[ord[0]]<d[ord[1]]*.8){ const a=ord[0], c=B.getCenter(new THREE.Vector3());
    T.holes.forEach(h=>{ if(h.k!==a) return; const w=h.p.clone().sub(c); w.setComponent(a,0); if(w.length()<3.2){ for(let u=0;u<3;u++) if(u!==a) h.p.setComponent(u,c.getComponent(u)); } });
    T.holes=T.holes.filter((h,i,arr)=>arr.findIndex(x=>x.k===h.k&&x.p.distanceTo(h.p)<1)===i); }
  // tấm / thanh mỏng VEX GO: lỗ nằm trên lưới 12,7 mm tính từ giữa chi tiết, cộng lỗ chéo ở tâm mỗi ô 2x2 (lệch nửa bước cả hai chiều).
  // Kéo tâm lỗ dò được về đúng điểm lưới (dò bằng tia hay lệch 1–3 mm ở thanh dài), gộp lỗ trùng, bỏ điểm không thuộc hai lưới đó
  if(Math.min(...d)<=7.5&&d[ord[1]]<11){ const a=ord[1], c=(B.min.getComponent(a)+B.max.getComponent(a))/2;   // thanh hẹp: lỗ nằm giữa bề ngang
    T.holes.forEach(h=>{ if(h.k!==a) h.p.setComponent(a,c); }); T.holes=T.holes.filter((h,i,arr)=>arr.findIndex(x=>x.k===h.k&&x.p.distanceTo(h.p)<1)===i); }
  if(Math.min(...d)<=7.5&&d[ord[1]]>=11&&!/độ/i.test(ten)){   // thanh hẹp hơn 1 lỗ (lỗ bước 6,35 mm) giữ nguyên lỗ dò được
    const luoiTruc=(a,nua)=>{const n=Math.max(1,Math.round(d[a]/BUOC))-(nua?1:0), c=(B.min.getComponent(a)+B.max.getComponent(a))/2;
      return v=>{ if(n<1) return null; const i=Math.max(0,Math.min(n-1,Math.round((v-c)/BUOC+(n-1)/2))); return c+(i-(n-1)/2)*BUOC; };};
    const LU=[0,1,2].map(a=>[luoiTruc(a,false),luoiTruc(a,true)]), giu=[];
    for(const h of T.holes){ let q=null;
      for(const kieu of [0,1]){ const p=h.p.clone(); let tren=true;
        for(let a=0;a<3;a++){ if(a===h.k) continue; const s=LU[a][kieu](p.getComponent(a)); if(s===null||Math.abs(s-p.getComponent(a))>2.6){tren=false;break;} p.setComponent(a,s); }
        if(tren){ q=p; break; } }
      if(!q) continue; const cu=giu.find(x=>x.k===h.k&&x.p.distanceTo(q)<1);
      if(cu){ if(h.through&&!cu.through) Object.assign(cu,{through:true,depth:h.depth}); continue; }
      giu.push({...h,p:q}); }
    if(giu.length>=T.holes.length*.55) T.holes=giu;
  }
  // ô chiếm chỗ 1,6 mm: tia dọc trục dài nhất, chẵn/lẻ số lần cắt
  const r=d[ord[2]]>60?2.2:1.6, L=ord[2], a1=ord[0], a2=ord[1];
  const n=[Math.ceil(d[0]/r),Math.ceil(d[1]/r),Math.ceil(d[2]/r)];
  const bits=new Uint8Array(n[0]*n[1]*n[2]), idx=(i,j,l)=>(i*n[1]+j)*n[2]+l;
  const pts=[];
  for(let i1=0;i1<n[a1];i1++) for(let i2=0;i2<n[a2];i2++){
    const o=new THREE.Vector3(); o.setComponent(a1,B.min.getComponent(a1)+(i1+.5)*r); o.setComponent(a2,B.min.getComponent(a2)+(i2+.5)*r); o.setComponent(L,B.min.getComponent(L)-1);
    // chẵn / lẻ số lần cắt mặt (mesh 2 mặt nên thấy cả mặt ra); gộp các lần cắt trùng nhau (cạnh tam giác)
    RC.set(o,E[L]); RC.far=1e4;
    const hs=RC.intersectObjects(ms,false).map(h=>h.distance-1).filter((x,i,arr)=>i===0||x-arr[i-1]>.02);
    const inside=[]; for(let q=0;q+1<hs.length;q+=2) inside.push([hs[q],hs[q+1]]);
    for(const [z0,z1] of inside){
      for(let iL=Math.max(0,Math.floor(z0/r));iL<Math.min(n[L],Math.ceil(z1/r));iL++){const zc=(iL+.5)*r; if(zc<z0||zc>z1) continue;
        const ii=[0,0,0]; ii[a1]=i1; ii[a2]=i2; ii[L]=iL; if(bits[idx(...ii)]) continue; bits[idx(...ii)]=1; pts.push(new THREE.Vector3(B.min.x+(ii[0]+.5)*r,B.min.y+(ii[1]+.5)*r,B.min.z+(ii[2]+.5)*r));}}}
  const step=Math.max(1,Math.floor(pts.length/450));
  T.vox={n,r,bits,idx,mau:pts.filter((_,i)=>i%step===0)};
  TT[pn]=T; return T;
}

function xuatTT(){ const out={}; LOAI.forEach(pn=>{const T=tt(pn);
    out[pn]=T.chot?{chot:1,ax:T.ax,h:+T.h.toFixed(3),d:T.d.map(v=>+v.toFixed(1))}:{d:T.d.map(v=>+v.toFixed(1)),pegs:(T.pegs||[]).map(g=>({p:g.p.toArray().map(v=>+v.toFixed(2)),k:g.k,l:+g.len.toFixed(2),o:g.out.toArray().map(Math.round)})),holes:T.holes.map(h=>({p:h.p.toArray().map(v=>+v.toFixed(2)),k:h.k,t:h.through?1:0,d:+h.depth.toFixed(2),o:h.out.toArray().map(Math.round)})),
      vox:{n:T.vox.n,r:T.vox.r,b:btoa(String.fromCharCode(...(()=>{const a=new Uint8Array(Math.ceil(T.vox.bits.length/8)); T.vox.bits.forEach((v,i)=>{if(v) a[i>>3]|=1<<(i&7);}); return a;})()))}};});
  return {v:4,buoc:BUOC,loai:out}; }
function napTT(J){ if(!J||!J.loai||J.v!==4) return; for(const pn of Object.keys(J.loai)){ if(!MAU[pn]) continue; const x=J.loai[pn];
    const g=MAU[pn], B=new THREE.Box3().setFromObject(g), S=B.getSize(new THREE.Vector3()), d=[S.x,S.y,S.z];
    if(!x.d||x.d.some((v,i)=>Math.abs(v-d[i])>.3)) continue;   // mẫu đã đổi so với lúc dò: dò lại khi cần
    const T={pn,B,S,d};
    if(x.chot){ T.chot=true; T.ax=x.ax; T.h=x.h; TT[pn]=T; continue; }
    T.holes=x.holes.map(h=>({p:new THREE.Vector3(...h.p),k:h.k,through:!!h.t,depth:h.d,out:new THREE.Vector3(...h.o)}));
    T.pegs=(x.pegs||[]).map(g=>({p:new THREE.Vector3(...g.p),k:g.k,len:g.l,out:new THREE.Vector3(...g.o)}));
    const n=x.vox.n, r=x.vox.r, raw=atob(x.vox.b), bits=new Uint8Array(n[0]*n[1]*n[2]), idx=(i,j,l)=>(i*n[1]+j)*n[2]+l, pts=[];
    for(let i=0;i<bits.length;i++) if(raw.charCodeAt(i>>3)>>(i&7)&1){ bits[i]=1; const l=i%n[2], j=Math.floor(i/n[2])%n[1], ii=Math.floor(i/(n[1]*n[2])); pts.push(V(B.min.x+(ii+.5)*r,B.min.y+(j+.5)*r,B.min.z+(l+.5)*r)); }
    const step=Math.max(1,Math.floor(pts.length/450)); T.vox={n,r,bits,idx,mau:pts.filter((_,i)=>i%step===0)}; TT[pn]=T; } }
try{ const r=await fetch('chi-tiet.json',{cache:'no-cache'}); if(r.ok) napTT(await r.json()); }catch(e){}
Object.keys(DAY).forEach(pn=>{ delete TT[pn]; const T=tt(pn); T.chot=false; T.holes=[{p:V(0,0,0),k:2,through:true,depth:5,out:V(0,0,1)}]; T.pegs=[]; });

// thiết bị: bỏ dây duỗi thẳng khỏi hình, ô chiếm chỗ và lỗ dò nhầm trên dây (toạ độ mẫu giữ nguyên nên bài đã lưu, chi-tiet.json không đổi)
if(DD) Object.keys(MAU).forEach(pn=>{ const l=DD.loai(MODEL.names[pn]); if(!l) return; const T=tt(pn); if(T.chot) return;
  const sub=MAU[pn].children[0], g=geoms.find(x=>x.geo===sub.children[0].geometry); sub.updateMatrix(); const Mi=sub.matrix.clone().invert(), t=l.than;
  if(!g||g.gon===g.geo) return; sub.children[0].geometry=g.gon;
  const trong=(p,e)=>{ const q=p.clone().applyMatrix4(Mi); return q.x>t[0]-e&&q.x<t[3]+e&&q.y>t[1]-e&&q.y<t[4]+e&&q.z>t[2]-e&&q.z<t[5]+e; };
  const X=T.vox, [a,b,c]=X.n, P=[]; for(let i=0;i<a;i++) for(let j=0;j<b;j++) for(let k=0;k<c;k++){ const o=X.idx(i,j,k); if(!X.bits[o]) continue; const p=V(T.B.min.x+(i+.5)*X.r,T.B.min.y+(j+.5)*X.r,T.B.min.z+(k+.5)*X.r); if(trong(p,1.2)) P.push(p); else X.bits[o]=0; }
  const step=Math.max(1,Math.floor(P.length/450)); X.mau=P.filter((_,i)=>i%step===0); T.holes=(T.holes||[]).filter(h=>trong(h.p,2.5)); });

// ---- tra cứu theo thế giới ----
const _q=new THREE.Quaternion(), _v=new THREE.Vector3();
function toLocal(o,p){return p.clone().sub(o.position).applyQuaternion(_q.copy(o.quaternion).invert());}
function toWorld(o,p){return p.clone().applyQuaternion(o.quaternion).add(o.position);}
function dirWorld(o,v){return v.clone().applyQuaternion(o.quaternion);}
function trongVat(o,pw){const T=tt(o.userData.pn); if(T.chot) return false; const p=toLocal(o,pw), X=T.vox;
  const i=Math.floor((p.x-T.B.min.x)/X.r), j=Math.floor((p.y-T.B.min.y)/X.r), l=Math.floor((p.z-T.B.min.z)/X.r);
  return i>=0&&j>=0&&l>=0&&i<X.n[0]&&j<X.n[1]&&l<X.n[2]&&X.bits[X.idx(i,j,l)]===1;}
function trongVatThat(o,pw){   // kiểm lại bằng tia trên lưới thật của chi tiết (ô 1,6 mm phình ra tới nửa ô nên hai mặt áp sát dễ bị tính là chồng)
  const T=tt(o.userData.pn), p=toLocal(o,pw), ms=T.ms||(T.ms=meshesOf(MAU[o.userData.pn])), L=T.d.indexOf(Math.max(...T.d));
  let le=0; for(const s of [1,-1]){ const dir=E[L].clone().multiplyScalar(s); RC.set(p,dir); RC.far=1e4;
    const hs=RC.intersectObjects(ms,false).map(h=>h.distance).filter((x,i,arr)=>i===0||x-arr[i-1]>.02); if(hs.length%2===1) le++; }
  return le===2; }
function hopTG(o){o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o);}
function trucChot(o){const T=tt(o.userData.pn); return {c:o.position.clone(), d:dirWorld(o,E[T.ax]).normalize(), h:T.h};}
function chotLien(o){const T=tt(o.userData.pn); return (T.pegs||[]).map(g=>({c:toWorld(o,g.p),d:dirWorld(o,g.out).normalize(),h:g.len/2,peg:true,o}));}
function loTG(o){const T=tt(o.userData.pn); return (T.holes||[]).map(h=>({p:toWorld(o,h.p),a:dirWorld(o,E[h.k]).normalize(),h,o}));}
function xuyenLo(c,lo){   // chốt c có đi vào lỗ lo không: cùng trục, lệch tâm < 1,9 mm, đoạn chốt lọt vào lòng lỗ ≥ 1,5 mm
  if(Math.abs(c.d.dot(lo.a))<.97) return false;
  const w=lo.p.clone().sub(c.c), t=w.dot(c.d);
  if(w.addScaledVector(c.d,-t).length()>=1.9) return false;
  const nd=lo.h.depth/2;
  return Math.min(c.h,t+nd)-Math.max(-c.h,t-nd)>=1.5;
}
const tatCa=()=>ban.children;
const laChot=o=>tt(o.userData.pn).chot;
const chamBan=o=>hopTG(o).min.z<.8;

// ---- kiểm tra luật: trả về null nếu hợp lệ, hoặc {loi, ds:[chi tiết lỗi]} ----
function boQuaChong(a,b,lb){   // chỗ giao nhau hợp lệ: răng hai bánh răng ăn khớp, chốt liền thân cắm vào lỗ (kể cả lỗ bước dò chưa thấy)
  const fs=[];
  const rang=o=>{ const T=tt(o.userData.pn); if(!/Bánh răng/i.test(MODEL.names[o.userData.pn])) return null; const k=T.d.indexOf(Math.min(...T.d)), c=T.B.getCenter(new THREE.Vector3()), R=Math.max(...T.d)/2;
    return w=>{ const p=toLocal(o,w).sub(c); p.setComponent(k,0); return p.length()>R-4.5; }; };
  const ra=rang(a), rb=rang(b); if(ra&&rb) fs.push(w=>ra(w)&&rb(w));
  const loA=loTG(a);
  const cam=(t,k,lk)=>lk.some(l=>xuyenLo(t,l))||trongLoAn(t,k);
  const trongChot=t=>w=>{ const v=w.clone().sub(t.c), x=v.dot(t.d); return Math.abs(x)<=t.h+.6&&v.addScaledVector(t.d,-x).length()<=3.5; };
  chotLien(a).filter(t=>cam(t,b,lb)).forEach(t=>fs.push(trongChot(t)));
  chotLien(b).filter(t=>cam(t,a,loA)).forEach(t=>fs.push(trongChot(t)));
  return fs.length?w=>fs.some(f=>f(w)):()=>false; }
function trongLoAn(t,k){   // chốt nằm trong một lỗ mà bước dò chưa thấy: dọc trục chốt là chỗ trống, quanh trục (bán kính 3,6 mm) là vật liệu, dài ≥ 2 mm
  const bk=hopTG(k); if(!bk.intersectsBox(new THREE.Box3().setFromCenterAndSize(t.c,V(1,1,1).multiplyScalar(2*t.h)))) return false;
  const u=Math.abs(t.d.x)<.9?V(1,0,0):V(0,1,0), e1=u.clone().cross(t.d).normalize(), e2=t.d.clone().cross(e1).normalize();
  let n=0;
  for(let s=-t.h+.5;s<=t.h-.5;s+=1){ const p=t.c.clone().addScaledVector(t.d,s); if(!bk.containsPoint(p)||trongVat(k,p)) continue;
    let vong=0; for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) if(trongVat(k,p.clone().addScaledVector(e1,3.6*a).addScaledVector(e2,3.6*b))) vong++;
    if(vong>=3&&++n>=2) return true; }
  return false;
}
function trongLo(los,w){ return los.some(l=>{ const v=w.clone().sub(l.p), t=v.dot(l.a); return Math.abs(t)<=l.h.depth/2+.5&&v.addScaledVector(l.a,-t).length()<2.8; }); }
function keNoi(ds,chots,khois,truc,loCua,khongDay){   // đồ thị nối: chốt ↔ khối có lỗ chốt đi qua; khối ↔ khối khi chốt liền thân của khối này nằm trong lỗ khối kia
  const ke=new Map(ds.map(o=>[o,new Set()]));
  for(const c of chots){ const t=truc.get(c); for(const k of khois){ if(loCua.get(k).some(l=>xuyenLo(t,l))||trongLoAn(t,k)){ ke.get(c).add(k); ke.get(k).add(c);} } }
  // chốt liền thân (góc vuông có chốt, khối có chốt): vật liệu của khối này nằm trong lòng lỗ của khối kia thì coi là cắm vào nhau
  for(const a of khois){ const pg=chotLien(a); if(!pg.length) continue; for(const b of khois){ if(a===b||ke.get(a).has(b)) continue; if(pg.some(t=>loCua.get(b).some(l=>xuyenLo(t,l)))){ ke.get(a).add(b); ke.get(b).add(a);} } }
  for(let i=0;i<khois.length;i++) for(let j=0;j<khois.length;j++){ if(i===j) continue; const a=khois[i], b=khois[j];
    if(ke.get(a).has(b)||!hopTG(a).expandByScalar(.5).intersectsBox(hopTG(b))) continue;
    if(loCua.get(b).some(l=>{ let n=0; for(const f of [-.3,0,.3]) if(trongVat(a,l.p.clone().addScaledVector(l.a,f*l.h.depth))) n++; return n>=2; })){ ke.get(a).add(b); ke.get(b).add(a); } }
  if(!khongDay) for(const k of khois){ const d=k.userData.day; if(!d) continue; const p=khois.find(x=>x!==k&&x.userData.day&&x.userData.day.id===d.id); if(p){ ke.get(k).add(p); ke.get(p).add(k); } }   // dây nối hai đầu
  return ke;
}
function kiemTra(doi){   // doi: các chi tiết vừa thêm / dời / xoay (nhóm cứng)
  const ds=tatCa(), nhom=new Set(doi);
  const chots=ds.filter(laChot), khois=ds.filter(o=>!laChot(o));
  const truc=new Map(chots.map(c=>[c,trucChot(c)]));
  const loCua=new Map(khois.map(k=>[k,loTG(k)]));
  // 1. chồng lấn giữa khối dời và khối khác
  for(const a of doi){ if(laChot(a)) continue; const ba=hopTG(a).expandByScalar(-.8), T=tt(a.userData.pn);
    for(const b of khois){ if(b===a||nhom.has(b)) continue; if(!ba.intersectsBox(hopTG(b))) continue;
      const lb=loCua.get(b);   // phần nằm trong lỗ của b (chốt liền thân, trục) không tính là chồng lấn
      const bq=boQuaChong(a,b,lb);
      let dem=0; for(const p of T.vox.mau){ const w=toWorld(a,p); if(trongVat(b,w)&&!trongLo(lb,w)&&!bq(w)&&trongVatThat(b,w)&&++dem>=8) return {loi:"chong",ds:[a,b]}; } } }
  // 2. chốt không được xuyên vật liệu (chốt dời, hoặc khối dời đè lên chốt cũ)
  for(const c of chots){ const t=truc.get(c), lienQuan=nhom.has(c)||doi.some(o=>!laChot(o));
    if(!lienQuan) continue;
    for(const k of khois){ if(!nhom.has(c)&&!nhom.has(k)) continue; if(!hopTG(k).intersectsBox(hopTG(c))) continue;
      if(loCua.get(k).some(l=>xuyenLo(t,l))||trongLoAn(t,k)) continue;   // chốt đang ở trong một lỗ của k: ô thể tích quá thô để thấy lỗ nhỏ (trục, vòng chặn)
      let dem=0; for(let s=-t.h+1.6;s<=t.h-1.6;s+=1){ if(trongVat(k,t.c.clone().addScaledVector(t.d,s))&&++dem>=2) return {loi:nhom.has(c)?'chot_xuyen':'lech_lo',ds:[c,k]}; } } }
  // 3. nối
  const ke=keNoi(ds,chots,khois,truc,loCua);
  // chốt dời phải cắm vào ít nhất một lỗ (trừ khi nằm trên bàn)
  for(const c of doi) if(laChot(c)&&!ke.get(c).size&&!chamBan(c)) return {loi:'chot_khong_lo',ds:[c]};
  for(const o of khois){ const d=o.userData.day; if(!d||d.dau!==0) continue; const p=banDay(o); if(p&&diemRa(o).distanceTo(diemRa(p))>(d.L||DAY[o.userData.pn].L)+1.5) return {loi:'day_ngan',ds:[o,p]}; }
  // 4. cụm chứa chi tiết vừa đặt / dời phải chạm bàn (cụm khác không liên quan thì bỏ qua)
  const tham=new Set();
  for(const o of doi){ if(tham.has(o)||o.parent!==ban) continue; const cum=[], st=[o]; tham.add(o);
    while(st.length){const x=st.pop(); cum.push(x); ke.get(x).forEach(y=>{if(!tham.has(y)){tham.add(y);st.push(y);}});}
    if(!cum.some(chamBan)&&!cum.some(x=>camTay.has(x))) return {loi:'lo_lung',ds:cum}; }   // cụm đang cầm trên tay (đã Nâng cả cụm) thì chưa cần chạm bàn
  return null;
}
const LOI={day_ngan:'Dây <b>không đủ dài</b> — đưa hai đầu dây lại gần nhau hơn.', chong:'Hai chi tiết đang <b>chồng lấn</b> vào nhau — dời ra một chút nhé.',
  chot_xuyen:'Chốt phải <b>cắm vào lỗ</b>, không đâm xuyên qua chỗ không có lỗ.',
  lech_lo:'Chi tiết bị <b>lệch lỗ</b> so với chốt — đặt sao cho chốt lọt vào lỗ.',
  chot_khong_lo:'Chốt phải <b>cắm vào lỗ</b> của một chi tiết (hoặc để nằm trên bàn).',
  lo_lung:'Chi tiết đang <b>lơ lửng / gác hờ</b> — cần chốt giữ, hoặc đặt xuống bàn.'};

// ---- sa bàn ----
const ban=new THREE.Group(); scene.add(ban);
const luoi=new THREE.GridHelper(BUOC*40,40,0xBFD8F0,0xE3ECF7); luoi.rotation.x=Math.PI/2; luoi.position.z=-.05; scene.add(luoi);
const matBan=new THREE.Mesh(new THREE.PlaneGeometry(BUOC*40,BUOC*40),new THREE.MeshBasicMaterial({color:0xF7FAFE})); matBan.position.z=-.1; scene.add(matBan);
const VIEW=V(1,-1.25,.95).normalize();
let camAnim=null;
const ease=t=>1-Math.pow(1-t,3);
function nhinTong(instant){
  const b=new THREE.Box3(); ban.children.forEach(o=>b.expandByObject(o));
  const c=b.isEmpty()?V(0,0,20):b.getCenter(new THREE.Vector3());
  const r=b.isEmpty()?110:Math.max(90,b.getSize(new THREE.Vector3()).length()/2+30);
  const fov=camera.fov*Math.PI/180, d=r/Math.sin(Math.min(fov,fov*Math.min(camera.aspect,1.6))/2)*.9;
  const to={t:c,p:c.clone().addScaledVector(VIEW,d)};
  if(instant){controls.target.copy(to.t);camera.position.copy(to.p);return;}
  camAnim={t0:performance.now(),dur:600,ft:controls.target.clone(),fp:camera.position.clone(),tt:to.t,tp:to.p};
}

// ---- tạo / chọn ----
const chon=new Set();
const DIA_CHON=new THREE.CylinderGeometry(3.3,3.3,5,16).rotateX(Math.PI/2), MAT_AN=new THREE.MeshStandardMaterial({transparent:true,opacity:0,depthWrite:false});
function taoChiTiet(pn){const o=MAU[pn].clone(true); o.traverse(x=>{if(x.material) x.material=x.material.clone();}); o.userData={pn};
  if(DAY[pn]){ const d=new THREE.Mesh(DIA_CHON,MAT_AN.clone()); d.userData.anChon=true; o.add(d); }   // đầu dây nhỏ: lấp lòng lỗ bằng đĩa vô hình để bấm trúng dễ
  return o;}
function to(o,mau){o.traverse(x=>{if(x.isLineSegments){x.material.color.set(mau.edge); x.material.opacity=mau.eo;} if(x.isMesh) x.material.emissive.setRGB(...mau.em);});}
const KIEU={thuong:{edge:0x3a3f47,eo:.55,em:[0,0,0]},chon:{edge:0xFF8232,eo:1,em:[.12,.05,0]},loi:{edge:0xE02424,eo:1,em:[.55,0,0]},ok:{edge:0x23B26D,eo:1,em:[0,.18,.06]}};
function veChon(){ban.children.forEach(o=>to(o,chon.has(o)?KIEU.chon:KIEU.thuong)); veCongCu();}
function chonMot(o,them){ if(!them) chon.clear(); if(o){ if(them&&chon.has(o)) chon.delete(o); else chon.add(o);} veChon(); }
let nhieu=false;
function cumCua(ds){   // các chi tiết nối cứng với nhau (chốt, chốt liền thân, trục…) — dây mềm không tính, kéo cụm này không kéo theo đầu dây bên kia
  const tat=tatCa(), chots=tat.filter(laChot), khois=tat.filter(o=>!laChot(o)), truc=new Map(chots.map(c=>[c,trucChot(c)])), loCua=new Map(khois.map(k=>[k,loTG(k)])), ke=keNoi(tat,chots,khois,truc,loCua,true);
  const out=new Set(ds), st=[...ds]; while(st.length){const x=st.pop(); (ke.get(x)||[]).forEach(y=>{if(!out.has(y)){out.add(y);st.push(y);}});}
  return out;
}
function kemChot(ds){   // chốt chỉ cắm vào các khối đang dời thì đi theo
  const S=new Set(ds), khoisDoi=[...S].filter(o=>!laChot(o)); if(!khoisDoi.length) return S;
  const khoisKhac=tatCa().filter(o=>!laChot(o)&&!S.has(o));
  tatCa().filter(o=>laChot(o)&&!S.has(o)).forEach(c=>{const t=trucChot(c);
    const vao=khoisDoi.some(k=>loTG(k).some(l=>xuyenLo(t,l))), khac=khoisKhac.some(k=>loTG(k).some(l=>xuyenLo(t,l)));
    if(vao&&!khac) S.add(c);});
  return S;
}

// ---- lịch sử + lưu ----
const lichSu=[];
function trangThai(){return ban.children.map(o=>({pn:o.userData.pn,p:o.position.toArray().map(v=>+v.toFixed(3)),q:o.quaternion.toArray().map(v=>+v.toFixed(6)),...(o.userData.coHuong?{h:1}:{}),...(camTay.has(o)?{c:1}:{}),...(o.userData.day?{y:o.userData.day.L?[o.userData.day.id,o.userData.day.dau,o.userData.day.L]:[o.userData.day.id,o.userData.day.dau]}:{})}));}
// file dự án có thể bị sửa tay: phần tử nào hỏng (không phải object, mã chi tiết lạ, p không đủ 3 số / q không đủ 4 số hữu hạn) thì bỏ qua riêng nó,
// không để một phần tử làm mất cả robot. Trả về số phần tử đã bỏ qua.
const soOK=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<1e5, dsSo=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(soOK);
const ctHopLe=d=>!!d&&typeof d==='object'&&typeof d.pn==='string'&&Object.prototype.hasOwnProperty.call(MAU,d.pn)&&dsSo(d.p,3)&&dsSo(d.q,4)&&Math.hypot(...d.q)>1e-6;
function napTrangThai(ds){chon.clear(); camTay.clear(); while(ban.children.length) ban.remove(ban.children[0]); let boQua=0;
  (Array.isArray(ds)?ds:[]).forEach(d=>{ if(!ctHopLe(d)){ boQua++; return; }
    try{ const o=taoChiTiet(d.pn); o.position.fromArray(d.p); o.quaternion.fromArray(d.q).normalize(); if(d.h) o.userData.coHuong=true; if(d.c) camTay.add(o);
      if(Array.isArray(d.y)&&Number.isInteger(d.y[0])&&d.y[0]>0&&d.y[0]<1e6){ o.userData.day={id:d.y[0],dau:d.y[1]?1:0}; if(soOK(d.y[2])&&d.y[2]>0) o.userData.day.L=d.y[2]; soDay=Math.max(soDay,d.y[0]); }
      ban.add(o); }catch(e){ boQua++; } });
  demSo(); veChon(); return boQua; }
const baoBoQua=n=>n?' <b>Bỏ qua '+n+' chi tiết hỏng</b> trong file.':'';
let soDay=0;
function banDay(o){ const d=o.userData.day; if(!d) return null; return ban.children.find(x=>x!==o&&x.userData.day&&x.userData.day.id===d.id)||null; }
function diemRa(o){ return toWorld(o,V(7.3,0,0)); }   // chỗ sợi dây đi ra khỏi đầu nối
function kemDay(ds){ const s=new Set(ds); ds.forEach(o=>{ const p=banDay(o); if(p) s.add(p); }); return [...s]; }
function datDauKia(a){   // vừa thả một đầu dây từ khay: đặt đầu còn lại xuống bàn gần đó
  const L=DAY[a.userData.pn].L, id=++soDay; a.userData.day={id,dau:0};
  const b=taoChiTiet(a.userData.pn); b.userData.day={id,dau:1}; ban.add(b); const P=a.position;
  for(const f of [.55,.4,.25,.7]) for(let i=0;i<12;i++){ const g=i*Math.PI/6; b.quaternion.identity(); b.position.set(P.x+Math.cos(g)*f*L,P.y+Math.sin(g)*f*L,2.5); b.updateMatrixWorld(true);
    if(diemRa(a).distanceTo(diemRa(b))<=L-2&&!kiemTra([b])) return b; }
  ban.remove(b); a.userData.day=null; return null; }
const camTay=new Set();   // cụm được nâng nguyên khối lên để lắp phần bên dưới (bánh xe…) — như đang cầm trên tay
function donCam(){ if(!camTay.size) return; [...camTay].forEach(o=>{ if(o.parent!==ban) camTay.delete(o); }); if(!camTay.size) return;
  const tat=tatCa(), chots=tat.filter(laChot), khois=tat.filter(o=>!laChot(o)), truc=new Map(chots.map(c=>[c,trucChot(c)])), loCua=new Map(khois.map(k=>[k,loTG(k)])), ke=keNoi(tat,chots,khois,truc,loCua), tham=new Set();
  [...camTay].forEach(o=>{ if(tham.has(o)) return; const cum=[], st=[o]; tham.add(o); while(st.length){ const x=st.pop(); cum.push(x); ke.get(x).forEach(y=>{ if(!tham.has(y)){ tham.add(y); st.push(y);} }); }
    if(cum.some(chamBan)) cum.forEach(x=>camTay.delete(x)); }); }
function ghi(){donCam(); lichSu.push(JSON.stringify(trangThai())); if(lichSu.length>80) lichSu.shift(); luu();}
function hoanTac(){ if(lichSu.length<2){ if(lichSu.length===1){lichSu.pop(); napTrangThai([]); luu();} return;} lichSu.pop(); napTrangThai(JSON.parse(lichSu[lichSu.length-1])); luu(); thongBao('↶ Đã hoàn tác.'); }
// tu: mã file dự án (lần nộp) mà bản lưu trên máy này nối tiếp — khác mã đang có trên máy chủ nghĩa là em đã nộp bản mới hơn từ máy khác
let tuBai='';
const maNop=()=>LMS&&LMS.dataset.duAnMa||'';
function luu(){if(XEM) return; try{localStorage.setItem(KHOA,JSON.stringify({ten:document.getElementById('tenRobot')?.value||'',ds:trangThai(),tu:tuBai}));}catch(e){}}
window.addEventListener('zero1-da-nop',()=>{ tuBai=maNop(); luu(); });
// Bài đã nộp mà máy này chưa có (máy khác, trình duyệt đã xoá dữ liệu): tải robot + chương trình đã nộp về làm tiếp.
// Tải không được thì giữ nguyên bản trên máy và KHÔNG nhận mã lần nộp, để lần sau mở lại còn tải tiếp.
async function layBaiDaNop(){
  let cu=null; try{ cu=JSON.parse(localStorage.getItem(KHOA)||'null'); }catch(e){}
  tuBai=cu&&cu.tu||'';
  if(XEM||GV_THAT||!maNop()||(cu&&cu.tu===maNop())) return {du:cu||{}};
  try{
    const r=await fetch(LMS.dataset.duAn,{credentials:'same-origin'}); if(!r.ok) throw new Error('HTTP '+r.status);
    const d=await r.json(); if(!Array.isArray(d.robot)) throw new Error('file dự án hỏng');
    tuBai=maNop(); const du={ten:typeof d.ten==='string'?d.ten:'',ds:d.robot,tu:tuBai};
    window.__khoiNop=d.khoi||null;
    try{ localStorage.setItem(KHOA,JSON.stringify(du)); if(d.khoi) localStorage.setItem(KHOA_CODE,JSON.stringify(d.khoi)); else localStorage.removeItem(KHOA_CODE); }catch(e){}
    return {du,taiVe:true,cu:cu&&cu.ds&&cu.ds.length?cu.ds:null};
  }catch(e){ return {du:cu||{},loi:true}; }
}
function chup(ds){return ds.map(o=>({o,p:o.position.clone(),q:o.quaternion.clone()}));}
function traLai(s){s.forEach(x=>{x.o.position.copy(x.p); x.o.quaternion.copy(x.q); x.o.updateMatrixWorld(true);});}
// áp thay đổi: hợp lệ thì ghi, không thì trả về + báo
function chot(ds,snap,thanhCong){
  const e=kiemTra(ds);
  if(e){ traLai(snap); nhayLoi(e); return false; }
  ghi(); if(thanhCong) thongBao(thanhCong,'ok'); return true;
}
let nhay=null;
function nhayLoi(e){ thongBao('⛔ '+LOI[e.loi],'no'); nhay={ds:e.ds.filter(o=>o.parent===ban),t:performance.now()}; }

// ---- đặt chi tiết ----
const ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
function tia(x,y){const r=canvas.getBoundingClientRect(); ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1); ray.setFromCamera(ndc,camera); return ray;}
const matPhang=new THREE.Plane(V(0,0,1),0);
function trungVao(x,y,bo,boChot){
  const r=tia(x,y), ms=[];
  ban.children.forEach(o=>{if(bo.has(o)||(boChot&&laChot(o))) return; o.traverse(m=>{if(m.isMesh) ms.push(m);});});
  const h=r.intersectObjects(ms,false)[0];
  if(h){let o=h.object; while(o.parent!==ban) o=o.parent; return {p:h.point.clone(),n:h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize(),o,sx:x,sy:y};}
  const p=new THREE.Vector3(); return r.ray.intersectPlane(matPhang,p)?{p,n:V(0,0,1),o:null,sx:x,sy:y}:null;
}
function chamDat(o){const b=hopTG(o); if(b.min.z<0) o.position.z-=b.min.z;}
function dinhTrucN(n){const a=[Math.abs(n.x),Math.abs(n.y),Math.abs(n.z)], k=a.indexOf(Math.max(...a)); const v=E[k].clone(); if(n.getComponent(k)<0) v.negate(); return v;}
function miengLo(l){   // miệng lỗ (thế giới): lỗ xuyên có 2 miệng, lỗ cụt 1 miệng
  if(l.h.through) return [1,-1].map(q=>{const n=l.a.clone().multiplyScalar(q); return {n,m:l.p.clone().addScaledVector(n,l.h.depth/2)};});
  const n=dirWorld(l.o,l.h.out).normalize(); return [{n,m:l.p.clone().addScaledVector(n,l.h.depth/2)}];
}
function manHinh(p){const r=canvas.getBoundingClientRect(), q=p.clone().project(camera); return {x:r.left+(q.x+1)/2*r.width,y:r.top+(1-q.y)/2*r.height};}
const tiaChe=new THREE.Raycaster();
function biChe(p,bo){   // miệng lỗ có bị chi tiết khác che khi nhìn từ camera không
  const d=p.clone().sub(camera.position), L=d.length(); tiaChe.set(camera.position,d.normalize()); tiaChe.far=L-1.2;
  const ms=[]; ban.children.forEach(o=>{if(o!==bo) o.traverse(m=>{if(m.isMesh) ms.push(m);});});
  return tiaChe.intersectObjects(ms,false).length>0;
}
function cacMieng(o){   // mọi miệng lỗ còn trống trên sa bàn (lỗ đã có chốt thì bỏ)
  const chots=ban.children.filter(k=>k!==o&&laChot(k)).map(trucChot), out=[];
  ban.children.forEach(k=>{ if(k===o||laChot(k)) return; loTG(k).forEach(l=>{ if(chots.some(c=>xuyenLo(c,l))) return; miengLo(l).forEach(mi=>out.push({l,mi})); }); });
  return out;
}
const HUT=46;   // bán kính hút (px)
function datChot(o,t,sx,sy,huong){   // chốt: hút vào miệng lỗ gần con trỏ nhất trên màn hình (≤ 46 px); không có lỗ thì nằm trên bàn/mặt
  const T=tt(o.userData.pn); let best=null;
  const ds=cacMieng(o).filter(c=>!huong||Math.abs(c.mi.n.dot(huong))>.97); goiY.ds=[]; goiY.dich=null;
  if(sx!=null){
    let bd=HUT;
    ds.forEach(c=>{ const s=manHinh(c.mi.m); c.px=Math.hypot(s.x-sx,s.y-sy); });
    ds.filter(c=>c.px<HUT+30).forEach(c=>{
      let dd=c.px; if(c.mi.n.dot(camera.position.clone().sub(c.mi.m))<0) dd+=30; else if(biChe(c.mi.m,o)) dd+=30;
      if(dd<bd){bd=dd; best=c;} });
    goiY.ds=ds.filter(c=>c.px<140&&c.mi.n.dot(camera.position.clone().sub(c.mi.m))>0).sort((a,b)=>a.px-b.px).slice(0,18).map(c=>c.mi);
  } else {
    let bd=9;
    ds.forEach(c=>{ const dd=c.mi.m.distanceTo(t.p)-(c.mi.n.dot(t.n)>.7?3:0); if(dd<bd){bd=dd; best=c;} });
  }
  if(best){ o.quaternion.setFromUnitVectors(E[T.ax],best.mi.n); o.updateMatrixWorld(true);
    const sau=best.l.h.through?0:Math.max(0,T.h-best.l.h.depth);
    o.position.copy(best.mi.m).addScaledVector(best.mi.n,sau); goiY.dich=best.mi; return true; }
  if(!t) return false;
  if(huong){   // giữ hướng em đã chọn: áp sát mặt đang trỏ, rơi xuống bàn nếu lơ lửng
    o.position.set(0,0,0); o.updateMatrixWorld(true); const b=hopTG(o), s=b.getSize(new THREE.Vector3()), n=dinhTrucN(t.n);
    o.position.copy(t.p).addScaledVector(n,Math.abs(n.x)*s.x/2+Math.abs(n.y)*s.y/2+Math.abs(n.z)*s.z/2);
    if(Math.abs(n.x)<.5) o.position.x=Math.round(o.position.x/NUA)*NUA; if(Math.abs(n.y)<.5) o.position.y=Math.round(o.position.y/NUA)*NUA;
    o.updateMatrixWorld(true); if(Math.abs(n.z)<.5){ const b2=hopTG(o); o.position.z-=b2.min.z; } chamDat(o); return false; }
  // không có lỗ: nằm theo mặt trỏ
  o.quaternion.setFromUnitVectors(E[T.ax],Math.abs(t.n.z)>.7?E[0]:dinhTrucN(t.n));
  o.position.set(0,0,0); o.updateMatrixWorld(true); const b=hopTG(o), s=b.getSize(new THREE.Vector3());
  const n=dinhTrucN(t.n); o.position.copy(t.p).addScaledVector(n,Math.abs(n.x)*s.x/2+Math.abs(n.y)*s.y/2+Math.abs(n.z)*s.z/2);
  o.position.x=Math.round(o.position.x/NUA)*NUA; o.position.y=Math.round(o.position.y/NUA)*NUA; chamDat(o); return false;
}
let namCham=true;
function dauChot(t){   // đầu chốt còn thò ra (xa chi tiết đang giữ chốt nhất)
  if(t.peg) return {p:t.c.clone().addScaledVector(t.d,t.h),n:t.d.clone()};   // chốt liền thân: d đã hướng ra ngoài
  const a=t.c.clone().addScaledVector(t.d,t.h), b=t.c.clone().addScaledVector(t.d,-t.h);
  const giu=ban.children.filter(k=>!laChot(k)&&loTG(k).some(l=>xuyenLo(t,l))).map(hopTG);
  if(!giu.length) return a.z>=b.z?{p:a,n:t.d.clone()}:{p:b,n:t.d.clone().negate()};
  const da=Math.min(...giu.map(B=>B.distanceToPoint(a))), db=Math.min(...giu.map(B=>B.distanceToPoint(b)));
  return da>=db?{p:a,n:t.d.clone()}:{p:b,n:t.d.clone().negate()};
}
function canhLo(ds,roi){   // dời nhóm để lỗ khớp với nhiều chốt nhất (lệch ≤ 19 mm); không có chốt thì khớp lưới 12,7 mm. roi: sắp thả rơi theo trục đứng
  goiY.ds=[]; goiY.dich=null; goiY.nhieu=null;
  if(!namCham) return 0;
  const khois=ds.filter(o=>!laChot(o)); if(!khois.length) return 0;
  const khoiNgoai=tatCa().filter(o=>!laChot(o)&&!ds.includes(o));
  const ngoai=tatCa().filter(o=>laChot(o)&&!ds.includes(o)).map(trucChot).concat(khoiNgoai.flatMap(chotLien));
  const los=khois.flatMap(loTG), loNgoai=khoiNgoai.flatMap(loTG), pegNhom=khois.flatMap(chotLien);
  const lech=(t,l,v)=>{ const w=t.c.clone().sub(l.p); if(v) w.sub(v); const ax=w.dot(l.a);
    if(!(roi&&Math.abs(l.a.z)>.97)&&Math.abs(ax)>l.h.depth/2+t.h+1) return null;
    return w.addScaledVector(l.a,-ax); };
  const ung=[];
  los.forEach(l=>ngoai.forEach(t=>{ if(Math.abs(t.d.dot(l.a))<.97) return; const v=lech(t,l); if(v&&v.length()<19) ung.push(v); }));
  // chốt liền thân của nhóm đang kéo cắm vào lỗ khối ngoài: dời ngược chiều
  const lech2=(g,l,v)=>{ const w=l.p.clone().sub(g.c); if(v) w.sub(v); const ax=w.dot(l.a); if(!(roi&&Math.abs(l.a.z)>.97)&&Math.abs(ax)>l.h.depth/2+g.h+1) return null; return w.addScaledVector(l.a,-ax).negate(); };
  pegNhom.forEach(g=>loNgoai.forEach(l=>{ if(Math.abs(g.d.dot(l.a))<.97) return; const w=lech2(g,l); if(w&&w.length()<19) ung.push(w.negate()); }));
  let best=null, bs=0, bl=1e9, bkhop=[], bkhop2=[];
  for(const v of ung){ const khop=ngoai.filter(t=>los.some(l=>{ if(Math.abs(t.d.dot(l.a))<.97) return false; const w=lech(t,l,v); return w&&w.length()<1.2; }));
    const khop2=pegNhom.filter(g=>loNgoai.some(l=>{ if(Math.abs(g.d.dot(l.a))<.97) return false; const w=lech2(g,l,v); return w&&w.length()<1.2; }));
    const n=khop.length+khop2.length, L=v.length(); if(n>bs||(n===bs&&L<bl)){bs=n; bl=L; best=v; bkhop=khop; bkhop2=khop2;} }
  goiY.ngang=!!best&&bkhop.concat(bkhop2).some(t=>Math.abs(t.d.z)<.97);   // khớp vào chốt nằm ngang: chốt giữ độ cao, không thả rơi nữa
  // gợi ý: đầu các chốt gần nhóm đang kéo
  const B=new THREE.Box3(); khois.forEach(k=>B.union(hopTG(k))); if(best) B.translate(best); B.expandByScalar(40);
  goiY.ds=ngoai.filter(t=>B.containsPoint(t.c)).map(dauChot); goiY.nhieu=bkhop.map(dauChot);
  if(best){ ds.forEach(o=>{o.position.add(best); o.updateMatrixWorld(true);});
    if(goiY.ngang) ngoiChot(ds,khois,bkhop.find(t=>Math.abs(t.d.z)<.97));
    return bs; }
  const lo=los[0];
  const goc=lo?lo.p:hopTG(khois[0]).min;
  const dx=Math.round(goc.x/BUOC)*BUOC-goc.x, dy=Math.round(goc.y/BUOC)*BUOC-goc.y;
  ds.forEach(o=>{o.position.x+=dx; o.position.y+=dy;});
  return 0;
}
function ngoiChot(ds,khois,t){   // chốt nằm ngang: lỗ đã thẳng trục nhưng chưa lọt vào chốt → đẩy nhóm dọc trục cho tấm ngồi sát gốc chốt
  if(!t) return;
  const ls=khois.flatMap(loTG).filter(l=>{ if(Math.abs(t.d.dot(l.a))<.97) return false; const w=t.c.clone().sub(l.p); w.addScaledVector(t.d,-w.dot(t.d)); return w.length()<1.9; });
  if(!ls.length||ls.some(l=>xuyenLo(t,l))) return;
  const tip=dauChot(t); let tu=2*t.h;   // đoạn chốt còn thò ra
  if(!t.peg){ const giu=ban.children.filter(k=>!laChot(k)&&!ds.includes(k)&&loTG(k).some(l=>xuyenLo(t,l))).map(hopTG);
    for(let s=0;s<=2*t.h;s+=.5){ const q=tip.p.clone().addScaledVector(tip.n,-s); if(giu.some(B=>B.containsPoint(q))){tu=s; break;} } }
  const l=ls.sort((a,b)=>Math.abs(a.p.clone().sub(tip.p).dot(tip.n))-Math.abs(b.p.clone().sub(tip.p).dot(tip.n)))[0], nd=l.h.depth/2;
  const dich=tip.p.clone().addScaledVector(tip.n,-Math.max(nd,tu-nd-.3));
  const dA=dich.sub(l.p).dot(tip.n); if(Math.abs(dA)>2*t.h+nd+2) return;
  ds.forEach(o=>{o.position.addScaledVector(tip.n,dA); o.updateMatrixWorld(true);});
}
function datDauDay(o,t){   // đầu dây: tìm đầu chốt gần điểm trỏ (trong không gian) rồi tự xoay đầu nối cho lỗ thẳng trục chốt và ngồi vào chốt
  if(!t||!t.p) return null; const ung=[];
  tatCa().forEach(k=>{ if(k===o) return; if(laChot(k)) ung.push(trucChot(k)); else if(!k.userData.day) chotLien(k).forEach(g=>ung.push(g)); });
  let tot=null, bd=1e9;
  ung.forEach(c=>{ const tip=dauChot(c), d3=tip.p.distanceTo(t.p), m=t.sx!==undefined?manHinh(tip.p):null, px=m?Math.hypot(m.x-t.sx,m.y-t.sy):1e9;
    if(d3>=22&&px>=40) return; const d=Math.min(px,d3*2); if(d>=bd) return;   // gần theo màn hình (đầu chốt ở xa / bị che) hoặc gần trong không gian
    let tu=2*c.h; if(!c.peg){ const giu=ban.children.filter(k=>k!==o&&!laChot(k)&&loTG(k).some(l=>xuyenLo(c,l))).map(hopTG);
      for(let s=0;s<=2*c.h;s+=.5){ const q=tip.p.clone().addScaledVector(tip.n,-s); if(giu.some(B=>B.containsPoint(q))){ tu=s; break; } } }
    if(tu<2) return;   // chốt đã kín, không còn chỗ cắm thêm
    bd=d; tot={tip,tu}; });
  if(!tot) return null;
  const n=tot.tip.n, q=new THREE.Quaternion().setFromUnitVectors(E[2],n);   // trục lỗ (Z của đầu nối) theo trục chốt
  const kia=banDay(o); if(kia){ const x0=E[0].clone().applyQuaternion(q), v=kia.position.clone().sub(tot.tip.p); v.addScaledVector(n,-v.dot(n));
    if(v.length()>1){ v.normalize(); const g=Math.atan2(x0.clone().cross(v).dot(n),x0.dot(v)); q.premultiply(new THREE.Quaternion().setFromAxisAngle(n,g)); } }   // mấu ra dây quay về phía đầu kia
  o.quaternion.copy(q); o.position.copy(tot.tip.p).addScaledVector(n,-Math.min(2.6,tot.tu/2)); o.updateMatrixWorld(true);
  goiY.ngang=Math.abs(n.z)<.97; return 1; }
function datKhoi(o,t){   // khối: đặt theo điểm trỏ trên mặt phẳng, khớp lỗ với chốt, rồi thả rơi thẳng xuống tới mặt khối bên dưới / mặt bàn (chốt không cản)
  const roiXuong=()=>{ o.updateMatrixWorld(true); const b=hopTG(o); let day=0;
    ban.children.forEach(k=>{ if(k===o||laChot(k)) return; const bk=hopTG(k);
      if(bk.min.x<b.max.x-.5&&bk.max.x>b.min.x+.5&&bk.min.y<b.max.y-.5&&bk.max.y>b.min.y+.5) day=Math.max(day,bk.max.z); });
    o.position.z+=day-b.min.z; o.updateMatrixWorld(true); };
  if(DAY[o.userData.pn]){ const r=datDauDay(o,t); if(r) return r; o.quaternion.identity(); }   // đầu dây không ở gần chốt nào: nằm phẳng
  o.position.set(t.p.x,t.p.y,0); roiXuong();   // đặt tạm ở độ cao nghỉ để lỗ ngang ở gần chốt ngang
  const n=canhLo([o],true); o.updateMatrixWorld(true);
  if(!(n&&goiY.ngang)) roiXuong();
  return n;
}
// ---- vòng gợi ý điểm lắp khi đang kéo ----
const goiY={ds:[],dich:null,nhieu:null,nhom:new THREE.Group(),pool:[]};
goiY.nhom.renderOrder=999; scene.add(goiY.nhom);
const hinhVong=new THREE.RingGeometry(2.5,4.3,32), hinhCham=new THREE.CircleGeometry(1.1,16);
function vongMoi(){ const g=new THREE.Group();
  const v=new THREE.Mesh(hinhVong,new THREE.MeshBasicMaterial({color:0x1FA7D8,transparent:true,opacity:.6,depthTest:false,side:THREE.DoubleSide}));
  const c=new THREE.Mesh(hinhCham,new THREE.MeshBasicMaterial({color:0x1FA7D8,transparent:true,opacity:.6,depthTest:false,side:THREE.DoubleSide}));
  v.renderOrder=c.renderOrder=999; g.add(v,c); goiY.nhom.add(g); goiY.pool.push(g); return g; }
const _z=V(0,0,1);
function veGoiY(){
  const dich=goiY.dich?[goiY.dich]:(goiY.nhieu||[]);
  const ds=[...dich.map(x=>({x,d:true})),...goiY.ds.filter(x=>!dich.some(y=>(y.m||y.p).distanceTo(x.m||x.p)<.5)).map(x=>({x,d:false}))];
  ds.forEach((it,i)=>{ const g=goiY.pool[i]||vongMoi(), p=it.x.m||it.x.p, n=it.x.n;
    g.visible=true; g.position.copy(p).addScaledVector(n,.5); g.quaternion.setFromUnitVectors(_z,n); g.userData.dich=it.d; g.scale.setScalar(1);
    g.children.forEach(m=>{m.material.color.set(it.d?0x23B26D:0x1FA7D8); m.material.opacity=it.d?.95:.55;}); });
  for(let i=ds.length;i<goiY.pool.length;i++) goiY.pool[i].visible=false;
}
function anGoiY(){ goiY.ds=[]; goiY.dich=null; goiY.nhieu=null; goiY.pool.forEach(g=>g.visible=false); }
function roiXuong(ds){   // đặt nhóm nằm lên mặt khối cao nhất bên dưới (chốt không cản) hoặc mặt bàn
  const kh=ds.filter(o=>!laChot(o)), b=new THREE.Box3(); (kh.length?kh:ds).forEach(o=>b.union(hopTG(o)));
  let day=0;
  ban.children.forEach(k=>{ if(ds.includes(k)||laChot(k)) return; const bk=hopTG(k);
    if(bk.min.z>=b.max.z-.5) return;
    if(bk.min.x<b.max.x-.5&&bk.max.x>b.min.x+.5&&bk.min.y<b.max.y-.5&&bk.max.y>b.min.y+.5) day=Math.max(day,bk.max.z); });
  const dz=day-b.min.z; ds.forEach(o=>o.position.z+=dz);
  const zmin=Math.min(...ds.map(o=>hopTG(o).min.z)); if(zmin<0) ds.forEach(o=>o.position.z-=zmin);
}
// ---- kéo từ khay / dời trên sa bàn ----
let keo=null;
const anhKeo=document.createElement('div'); anhKeo.className='keo'; document.body.appendChild(anhKeo);
function trongKhung(x,y){const r=canvas.getBoundingClientRect(); return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}
function batDauKeoKhay(e){
  e.preventDefault(); const pn=e.currentTarget.dataset.pn;
  keo={loai:'khay',pn,id:e.pointerId,o:null,hl:null};
  anhKeo.innerHTML=`<img src="${THUMB[pn]}" alt="">`; anhKeo.style.display='block'; anhKeo.style.left=e.clientX+'px'; anhKeo.style.top=e.clientY+'px';
  controls.enabled=false; tt(pn);
  addEventListener('pointermove',diKeo); addEventListener('pointerup',thaKeo); addEventListener('pointercancel',thaKeo);
}
let hen=0;
function diKeo(e){
  if(!keo||e.pointerId!==keo.id) return;
  keo.x=e.clientX; keo.y=e.clientY;
  if(keo.loai==='khay'){
    const vao=trongKhung(e.clientX,e.clientY);
    if(vao&&!keo.o){ keo.o=taoChiTiet(keo.pn); ban.add(keo.o); anhKeo.style.display='none'; }
    if(!vao&&keo.o){ ban.remove(keo.o); keo.o=null; anhKeo.style.display='block'; anGoiY(); }
    anhKeo.style.left=e.clientX+'px'; anhKeo.style.top=e.clientY+'px';
    if(keo.o){ const t=trungVao(e.clientX,e.clientY,new Set([keo.o]),!laChot(keo.o)); keo.hut=t?(laChot(keo.o)?datChot(keo.o,t,e.clientX,e.clientY):datKhoi(keo.o,t)):0; veGoiY(); }
  } else {
    if(keo.ds.length===1&&DAY[keo.ds[0].userData.pn]){ const o=keo.ds[0], t=trungVao(e.clientX,e.clientY,new Set([o]),false);   // dời một đầu dây: bám vào đầu chốt gần con trỏ, không thì nằm xuống mặt bên dưới
      keo.hut=t?datKhoi(o,t):0; if(!t) traLai(keo.snap); keo.dich=true; veGoiY(); }
    else if(keo.ds.length===1&&laChot(keo.ds[0])){ const o=keo.ds[0], t=trungVao(e.clientX,e.clientY,new Set([o]),false);
      keo.hut=datChot(o,t,e.clientX,e.clientY,keo.huong); if(!keo.hut&&!t){ traLai(keo.snap); } keo.dich=true; veGoiY(); }
    else { const r=tia(e.clientX,e.clientY), p=new THREE.Vector3();
    if(r.ray.intersectPlane(keo.mp,p)){ const d=p.sub(keo.goc); d.z=0; keo.ds.forEach((o,i)=>o.position.copy(keo.p0[i]).add(d)); keo.hut=canhLo(keo.ds,true);
      const zmin=Math.min(...keo.ds.map(o=>hopTG(o).min.z)); if(zmin<0) keo.ds.forEach(o=>o.position.z-=zmin);
      // giữ độ cao cũ nếu lắp được; không thì cho rơi / đặt lên mặt khối bên dưới (VD Brain đặt lên 4 chốt của tấm)
      if(kiemTra(keo.ds)){ const z0=keo.ds.map(o=>o.position.z); roiXuong(keo.ds); if(kiemTra(keo.ds)) keo.ds.forEach((o,i)=>o.position.z=z0[i]); }
      keo.dich=true; veGoiY(); } }
  }
  if(!hen) hen=requestAnimationFrame(()=>{hen=0; xemTruoc();});
}
function xoayKeo(){   // đang kéo: xoay 90° quanh trục đứng rồi đặt lại theo con trỏ
  if(!keo) return; const q=new THREE.Quaternion().setFromAxisAngle(E[2],Math.PI/2);
  if(keo.loai==='khay'){ if(!keo.o||laChot(keo.o)) return; keo.o.quaternion.premultiply(q); keo.o.updateMatrixWorld(true);
    const t=trungVao(keo.x,keo.y,new Set([keo.o]),true); if(t) keo.hut=datKhoi(keo.o,t); veGoiY(); }
  else { const b=new THREE.Box3(); keo.ds.forEach(o=>b.union(hopTG(o))); const c=b.getCenter(new THREE.Vector3());
    const d=keo.ds.map((o,i)=>o.position.clone().sub(keo.p0[i]));
    keo.ds.forEach((o,i)=>{ o.position.sub(c).applyQuaternion(q).add(c); o.quaternion.premultiply(q); o.updateMatrixWorld(true); keo.p0[i]=o.position.clone().sub(d[i]); });
    keo.dich=true; }
  if(!hen) hen=requestAnimationFrame(()=>{hen=0; xemTruoc();});
}
function xemTruoc(){   // tô xanh / đỏ khi đang kéo
  if(!keo) return; const ds=keo.loai==='khay'?(keo.o?[keo.o]:[]):keo.ds; if(!ds.length) return;
  const e=kiemTra(ds); keo.hopLe=!e;
  ds.forEach(o=>to(o,e?KIEU.loi:KIEU.ok));
  const chotKeo=ds.length===1&&laChot(ds[0]);
  const ngang=keo.huong&&Math.abs(keo.huong.z)<.5;
  const giuHuong=chotKeo&&keo.huong&&!keo.hut?' · Chốt giữ nguyên hướng <b>'+(ngang?'nằm ngang':'đứng')+'</b>, chỉ hút vào lỗ cùng hướng. Muốn đổi hướng: chọn chốt rồi bấm <b>Xoay</b> hoặc <b>Lật</b>.':'';
  const hut=chotKeo?(keo.hut?'🧲 Đã hút vào lỗ — thả tay để cắm chốt.':''):(keo.hut?'🧲 Khớp '+keo.hut+' chốt — thả tay để lắp.':'');
  const meo=goiY.ds.length?(chotKeo?' · Kéo tới <b>vòng xanh</b> để chốt tự hút vào lỗ.':' · Đưa lỗ tới gần <b>đầu chốt</b> (vòng xanh) để tự khớp.'):'';
  const xoayMeo=chotKeo?'':' · <small>Bấm <b>R</b> (hoặc chạm thêm 1 ngón) để xoay.</small>';
  thongBao(e?'⛔ '+LOI[e.loi]+(giuHuong||meo)+xoayMeo:(hut||'✅ Thả được ở đây.'+giuHuong)+xoayMeo,e?'no':'ok');
}
function thaKeo(e){
  if(!keo||e.pointerId!==keo.id) return;
  removeEventListener('pointermove',diKeo); removeEventListener('pointerup',thaKeo); removeEventListener('pointercancel',thaKeo);
  anhKeo.style.display='none'; controls.enabled=true; anGoiY();
  const k=keo; keo=null;
  if(k.loai==='khay'){ if(!k.o) { veChon(); thongBao('Đã bỏ — thả chi tiết <b>vào sa bàn</b> để lắp.'); return; }
    const e2=kiemTra([k.o]);
    if(e2){ ban.remove(k.o); nhayLoi(e2); veChon(); return; }
    if(DAY[k.pn]&&!datDauKia(k.o)){ ban.remove(k.o); veChon(); thongBao('⛔ Không còn chỗ trống trên bàn để đặt đầu dây còn lại.','no'); return; }
    chon.clear(); chon.add(k.o); veChon(); ghi(); demSo(); thongBao(DAY[k.pn]?'✅ Đã thả '+esc(MODEL.names[k.pn])+' (dài '+DAY[k.pn].L+' mm). Kéo <b>từng đầu dây</b> cắm vào chốt — dây tự căng / võng theo hai đầu.':'✅ Đã lắp '+esc(MODEL.names[k.pn])+'.','ok'); }
  else { if(!k.dich){ veChon(); return; } if(!chot(k.ds,k.snap,'✅ Đã dời.')) {} veChon(); }
}
canvas.addEventListener('pointerdown',e=>{
  if(keo){ if(e.pointerId!==keo.id){ e.preventDefault(); xoayKeo(); } return; }   // đang kéo mà chạm thêm 1 ngón: xoay
  boPhim();
  const r=tia(e.clientX,e.clientY); const ms=[]; ban.children.forEach(o=>o.traverse(m=>{if(m.isMesh) ms.push(m);}));
  const h=r.intersectObjects(ms,false)[0];
  if(!h){ diemBam={x:e.clientX,y:e.clientY}; return; }
  let o=h.object; while(o.parent!==ban) o=o.parent;
  const them=nhieu||e.shiftKey||e.ctrlKey||e.metaKey;
  if(them){ chonMot(o,true); return; }
  if(!chon.has(o)) chonMot(o,false);
  if(e.button!==0&&e.pointerType==='mouse') return;
  controls.enabled=false;
  const ds=[...kemChot([...chon])];
  let huong=null;
  if(ds.length===1&&laChot(ds[0])){ const c=ds[0], t=trucChot(c);
    huong=t.d.clone(); }   // chốt có sẵn: giữ nguyên hướng khi kéo (đổi hướng bằng Xoay / Lật)
  keo={loai:'doi',ds,huong,id:e.pointerId,mp:new THREE.Plane(V(0,0,1),-h.point.z),goc:h.point.clone(),p0:ds.map(x=>x.position.clone()),snap:chup(ds),dich:false};
  addEventListener('pointermove',diKeo); addEventListener('pointerup',thaKeo); addEventListener('pointercancel',thaKeo);
},true);
let diemBam=null;
canvas.addEventListener('pointerup',e=>{ if(diemBam&&Math.hypot(e.clientX-diemBam.x,e.clientY-diemBam.y)<6&&!nhieu) chonMot(null,false); diemBam=null; });

// ---- công cụ trên nhóm đang chọn ----
const dsChon=()=>[...kemChot([...chon])];
function xoay(ax){ if(!chon.size) return; const ds=dsChon(), s=chup(ds);
  const b=new THREE.Box3(); ds.forEach(o=>b.union(hopTG(o))); const c=b.getCenter(new THREE.Vector3()), q=new THREE.Quaternion().setFromAxisAngle(ax,Math.PI/2);
  ds.forEach(o=>{o.position.sub(c).applyQuaternion(q).add(c); o.quaternion.premultiply(q); o.updateMatrixWorld(true);});
  const b2=new THREE.Box3(); ds.forEach(o=>b2.union(hopTG(o))); const dz=b.min.z-b2.min.z; ds.forEach(o=>o.position.z+=dz);
  canhLo(ds); const zmin=Math.min(...ds.map(o=>hopTG(o).min.z)); if(zmin<0) ds.forEach(o=>o.position.z-=zmin);
  const cu=ds.map(o=>o.userData.coHuong); ds.forEach(o=>{ if(laChot(o)) o.userData.coHuong=true; });
  if(!chot(ds,s,'✅ Đã xoay.')) ds.forEach((o,i)=>o.userData.coHuong=cu[i]); veChon(); }
function nang(d){ if(!chon.size) return; const ds=dsChon(), s=chup(ds); ds.forEach(o=>o.position.z+=d*NUA);
  const zmin=Math.min(...ds.map(o=>hopTG(o).min.z)); if(zmin<0) ds.forEach(o=>o.position.z-=zmin);
  if(d>0){ const e=kiemTra(ds), tap=new Set(ds);
    if(e&&e.loi==='lo_lung'&&e.ds.every(o=>tap.has(o))){ ds.forEach(o=>camTay.add(o)); ghi(); veChon();   // nâng nguyên cả cụm: cầm trên tay
      thongBao('✋ Đang <b>cầm cả cụm</b> trên tay ('+ds.filter(o=>!laChot(o)).length+' chi tiết) — lắp phần bên dưới (bánh xe…) rồi bấm <b>▼ Hạ</b> để đặt xuống bàn.','ok'); return; } }
  if(d<0&&kiemTra(ds)){ traLai(s); roiXuong(ds); if(ds.some((o,i)=>o.position.z>s[i].p.z+.01)) traLai(s); }   // hạ một nấc chưa chạm thì hạ hẳn xuống mặt bên dưới
  if(ds.every((o,i)=>Math.abs(o.position.z-s[i].p.z)<.01)){ thongBao(d<0?'Đã nằm sát mặt bên dưới — không hạ thêm được.':'Không nâng được.'); veChon(); return; }
  chot(ds,s,d>0?'✅ Đã nâng.':'✅ Đã hạ.'); veChon(); }
// ---- xoay quanh chốt: nhóm chỉ còn giữ bằng các chốt nằm trên MỘT trục thì quay được quanh trục đó (như ngoài đời) ----
function trucQuay(ds){
  const khois=ds.filter(o=>!laChot(o)); if(!khois.length) return null;
  const los=khois.flatMap(loTG), ngoai=tatCa().filter(o=>laChot(o)&&!ds.includes(o)).map(trucChot)
    .filter(t=>los.some(l=>xuyenLo(t,l))||khois.some(k=>trongLoAn(t,k)));
  // chốt của nhóm cắm vào khối ngoài nhóm cũng là chỗ giữ
  const khoiNgoai=tatCa().filter(o=>!laChot(o)&&!ds.includes(o));
  ds.filter(laChot).map(trucChot).forEach(t=>{ if(khoiNgoai.some(k=>loTG(k).some(l=>xuyenLo(t,l))||trongLoAn(t,k))) ngoai.push(t); });
  khoiNgoai.flatMap(chotLien).forEach(t=>{ if(los.some(l=>xuyenLo(t,l))) ngoai.push(t); });   // chốt liền thân của khối ngoài cắm vào lỗ nhóm
  khois.flatMap(chotLien).forEach(t=>{ if(khoiNgoai.some(k=>loTG(k).some(l=>xuyenLo(t,l)))) ngoai.push(t); });   // chốt liền thân của nhóm cắm vào lỗ khối ngoài
  if(!ngoai.length) return null;
  const a=ngoai[0];
  for(const t of ngoai){ if(Math.abs(t.d.dot(a.d))<.99) return null; const w=t.c.clone().sub(a.c); if(w.addScaledVector(a.d,-w.dot(a.d)).length()>1.5) return null; }
  const d=a.d.clone(); if(d.dot(camera.position.clone().sub(a.c))<0) d.negate();   // chiều dương: trục chĩa về phía người nhìn, ⟲ là ngược chiều kim đồng hồ trên màn hình
  return {c:a.c.clone(), d};
}
function gocKhop(ds,ax){   // các góc (độ) mà một lỗ của nhóm gặp một chốt ngoài, hoặc chốt của nhóm gặp một lỗ ngoài, cùng bán kính quanh trục
  const ra=p=>{const w=p.clone().sub(ax.c); return w.addScaledVector(ax.d,-w.dot(ax.d));};
  const nhomLo=ds.filter(o=>!laChot(o)).flatMap(loTG).filter(l=>Math.abs(l.a.dot(ax.d))>.97).map(l=>ra(l.p));
  const nhomChot=ds.filter(laChot).map(trucChot).concat(ds.filter(o=>!laChot(o)).flatMap(chotLien)).filter(t=>Math.abs(t.d.dot(ax.d))>.97).map(t=>ra(t.c));
  const ngoaiChot=tatCa().filter(o=>laChot(o)&&!ds.includes(o)).map(trucChot).concat(tatCa().filter(o=>!laChot(o)&&!ds.includes(o)).flatMap(chotLien)).filter(t=>Math.abs(t.d.dot(ax.d))>.97).map(t=>ra(t.c));
  const ngoaiLo=tatCa().filter(o=>!laChot(o)&&!ds.includes(o)).flatMap(loTG).filter(l=>Math.abs(l.a.dot(ax.d))>.97).map(l=>ra(l.p));
  const out=[];
  const cap=(A,B)=>A.forEach(a=>{ if(a.length()<2) return; B.forEach(b=>{ if(Math.abs(a.length()-b.length())>1) return;
    const g=Math.atan2(a.clone().cross(b).dot(ax.d),a.dot(b))*180/Math.PI; if(Math.abs(g)>.5) out.push(g); }); });
  cap(nhomLo,ngoaiChot); cap(nhomChot,ngoaiLo); cap(nhomLo,ngoaiLo);   // lỗ gặp lỗ: hai thanh chụm lại để cắm chung một chốt
  const ch=gocChum(ds,ax), r=out.concat(ch); r.chum=ch; return r;
}
function gocChum(ds,ax){   // thanh khác cũng xoay được quanh một chốt song song (chân chữ A): góc mà một lỗ của nhóm nằm trên vòng quay của một lỗ thanh kia
  const u=Math.abs(ax.d.z)<.9?V(0,0,1).cross(ax.d).normalize():V(1,0,0).cross(ax.d).normalize(), w=ax.d.clone().cross(u);
  const P=p=>{const r=p.clone().sub(ax.c); return [r.dot(u),r.dot(w),r.dot(ax.d)];};
  const dinh=ls=>{ const r=ls.map(l=>Math.hypot(l.q[0]-l.o0[0],l.q[1]-l.o0[1])), m=Math.max(0,...r); return ls.filter((_,i)=>r[i]>=m-8); };   // chỉ lỗ ở đầu xa trục (đỉnh chữ A)
  const nhomLo=dinh(ds.filter(o=>!laChot(o)).flatMap(loTG).filter(l=>Math.abs(l.a.dot(ax.d))>.97).map(l=>({q:P(l.p),h:l.h.depth,o0:[0,0]})));
  if(!nhomLo.length) return [];
  const R=Math.max(...nhomLo.map(a=>Math.hypot(a.q[0],a.q[1])))+30, B0=new THREE.Box3().setFromCenterAndSize(ax.c,V(2*R,2*R,2*R));
  const out=[], tat=tatCa(), chots=tat.filter(laChot), khois=tat.filter(o=>!laChot(o));
  const truc=new Map(chots.map(c=>[c,trucChot(c)])), loCua=new Map(khois.map(k=>[k,loTG(k)])), ke=keNoi(tat,chots,khois,truc,loCua);
  const nhomQuay=[], daCo=new Set();
  const thu=(hat,chan)=>{   // hat: chi tiết treo trên trục; chan: phía đế (không đi qua)
    const G=new Set(), st=[...hat]; while(st.length){ const x=st.pop(); if(G.has(x)||chan.has(x)||ds.includes(x)) continue; G.add(x); ke.get(x).forEach(y=>st.push(y)); }
    const g=[...G]; if(!g.length||g.some(o=>hopTG(o).min.z<.6)) return;   // chạm bàn: là phần đế, không quay được
    const key=g.map(o=>o.id).sort().join(); if(daCo.has(key)) return; daCo.add(key); nhomQuay.push(g); };
  khois.filter(H=>!ds.includes(H)&&hopTG(H).intersectsBox(B0)).forEach(H=>chotLien(H).forEach(t=>{ if(Math.abs(t.d.dot(ax.d))<.99) return;
    thu(khois.filter(b=>b!==H&&loCua.get(b).some(l=>xuyenLo(t,l))),new Set([H])); }));
  chots.filter(c=>!ds.includes(c)&&Math.abs(truc.get(c).d.dot(ax.d))>.99&&B0.containsPoint(truc.get(c).c)).forEach(c=>{ const giu=[...ke.get(c)];
    giu.forEach(h=>thu(giu.filter(x=>x!==h),new Set([h,c]))); });
  nhomQuay.forEach(G=>{ const t=trucQuay(G); if(!t||Math.abs(t.d.dot(ax.d))<.99) return;
    const cb=P(t.c), tam=[cb[0],cb[1]];
    if(Math.hypot(tam[0],tam[1])<2) return;   // cùng trục với nhóm: đã có lỗ–lỗ ở trên
    dinh(G.filter(o=>!laChot(o)).flatMap(loTG).filter(l=>Math.abs(l.a.dot(ax.d))>.97).map(l=>({q:P(l.p),h:l.h.depth,o0:tam}))).forEach(l=>{ const b=l.q, rB=Math.hypot(b[0]-tam[0],b[1]-tam[1]); if(rB<2) return;
      nhomLo.forEach(a=>{ if(Math.abs(a.q[2]-b[2])>(a.h+l.h)/2+1) return;   // phải nằm sát nhau theo trục
        const rA=Math.hypot(a.q[0],a.q[1]); if(rA<2) return;
        const D=Math.hypot(tam[0],tam[1]); if(D>rA+rB||D<Math.abs(rA-rB)) return;
        const x=(rA*rA-rB*rB+D*D)/(2*D), y=Math.sqrt(Math.max(0,rA*rA-x*x)), ex=[tam[0]/D,tam[1]/D], ey=[-ex[1],ex[0]];
        [1,-1].forEach(sg=>{ const g=[ex[0]*x+ey[0]*y*sg, ex[1]*x+ey[1]*y*sg];
          const goc=(Math.atan2(g[1],g[0])-Math.atan2(a.q[1],a.q[0]))*180/Math.PI;
          const gg=((goc+540)%360)-180; if(Math.abs(gg)>.5) out.push(gg); }); }); });
  });
  return out;
}
function quayChot(huong){
  if(!chon.size) return; const ds=dsChon(), ax=trucQuay(ds);
  if(!ax){ thongBao('⛔ Chỉ xoay quanh chốt được khi phần đang chọn còn giữ bằng chốt trên <b>một trục</b> (rút bớt chốt khác ra trước).','no'); return; }
  const s=chup(ds), dung=gocKhop(ds,ax);
  // điểm dừng: mỗi 15° và mọi góc khớp lỗ, theo chiều đã chọn
  const theoChieu=x=>{ const y=huong>0?x:-x; return ((y%360)+360)%360; };
  const ung=[]; for(let g=15;g<=360;g+=15) ung.push(g);
  const khopDs=dung.filter(x=>!dung.chum.includes(x)).map(theoChieu).sort((a,b)=>a-b).filter((g,i,a)=>i===0||g-a[i-1]>.5);
  khopDs.forEach(g=>ung.push(g));
  // điểm chụm: mỗi cặp lỗ ở đỉnh cho một góc, các góc sát nhau (< 2°) gộp làm một — thanh kia xoay sau sẽ dừng đúng chỗ khớp lỗ
  const chumDs=dung.chum.map(theoChieu).sort((a,b)=>a-b), cum=[];
  chumDs.forEach(g=>{ const c=cum[cum.length-1]; if(c&&g-c[c.length-1]<2) c.push(g); else cum.push([g]); });
  cum.forEach(c=>{ const g=c[Math.floor((c.length-1)/2)]; if(!khopDs.some(k=>Math.abs(k-g)<1)) ung.push(g); });
  const goc=[...new Set(ung.map(g=>+g.toFixed(2)))].filter(g=>g>.5).sort((a,b)=>a-b);
  const g=goc[0];   // chỉ tới điểm dừng kế tiếp; quét từng 3° — vướng giữa đường thì dừng (không xuyên qua vật)
  const dat=x=>{ traLai(s); const q=new THREE.Quaternion().setFromAxisAngle(ax.d,huong*x*Math.PI/180);
    ds.forEach(o=>{ o.position.sub(ax.c).applyQuaternion(q).add(ax.c); o.quaternion.premultiply(q); o.updateMatrixWorld(true); }); };
  const vuong=()=>ds.some(o=>hopTG(o).min.z<-.5)||!!kiemTra(ds);
  for(let x=Math.min(3,g); ; x=Math.min(x+3,g)){ dat(x); if(vuong()){ traLai(s); thongBao('⛔ Xoay quanh chốt bị vướng (chạm bàn hoặc chi tiết khác) — xoay chiều ngược lại, hoặc dời chi tiết bên cạnh ra trước.','no'); return; } if(x>=g) break; }
  dat(g); if(kiemTra(ds)){ traLai(s); thongBao('⛔ Xoay quanh chốt bị vướng — xoay chiều ngược lại, hoặc dời chi tiết bên cạnh ra trước.','no'); return; }
  ghi(); veChon(); const trung=x=>Math.abs(theoChieu(x)-g)<.6;
  const khop=khopDs.some(k=>Math.abs(k-g)<.6), chum=!khop&&dung.chum.some(trung);
  const so=x=>String(Math.round(x*10)/10).replace('.',','), ng=gocNghieng(ds,ax.d);
  thongBao('✅ Đã xoay quanh chốt '+so(g)+'°'+(ng?' (lệch '+so(ng.g)+'° so với '+ng.so+')':'')+(khop?' — <b>khớp lỗ</b>, cắm thêm chốt để giữ chặt.':chum?' — lỗ đã nằm trên đường xoay của thanh bên cạnh: <b>xoay thanh kia</b> tới khi hai lỗ chụm lại.':'.'),'ok');
}
function gocNghieng(ds,d){   // góc của cạnh dài nhất (vuông góc trục xoay) so với phương thẳng đứng; trục xoay đứng thì so với cạnh sa bàn
  const o=ds.find(x=>!laChot(x)); if(!o) return null; o.updateMatrixWorld(true); const T=tt(o.userData.pn);
  const es=[0,1,2].map(i=>({e:new THREE.Vector3().setFromMatrixColumn(o.matrixWorld,i).normalize(),l:T.d[i]})).filter(x=>Math.abs(x.e.dot(d))<.2).sort((a,b)=>b.l-a.l);
  if(!es.length) return null; const dung=Math.abs(d.z)<.2, w=dung?V(0,0,1):V(1,0,0);
  return {g:Math.acos(Math.min(1,Math.abs(es[0].e.dot(w))))*180/Math.PI, so:dung?'phương thẳng đứng':'cạnh sa bàn'};
}
function nhanBan(){ if(!chon.size) return; const ds=kemDay(dsChon()); const b=new THREE.Box3(); ds.forEach(o=>b.union(hopTG(o)));
  const w=Math.ceil((b.max.x-b.min.x+BUOC)/BUOC)*BUOC, doiId=new Map();
  const moi=ds.map(o=>{const n=taoChiTiet(o.userData.pn); n.quaternion.copy(o.quaternion); n.position.copy(o.position);
    const d=o.userData.day; if(d){ if(!doiId.has(d.id)) doiId.set(d.id,++soDay); n.userData.day={id:doiId.get(d.id),dau:d.dau}; if(d.L) n.userData.day.L=d.L; } ban.add(n); return n;});
  const tong=new THREE.Box3(); ban.children.forEach(o=>{ if(!moi.includes(o)) tong.union(hopTG(o)); });
  const cho=[[w,0],[-w,0],[0,w],[0,-w],[2*w,0],[0,2*w]];
  // không còn chỗ cạnh bên thì đặt xuống bàn, ngay ngoài mép cả sa bàn
  const cx=(b.min.x+b.max.x)/2, cy=(b.min.y+b.max.y)/2, hx=(b.max.x-b.min.x)/2, hy=(b.max.y-b.min.y)/2, chan=v=>Math.round(v/BUOC)*BUOC;
  cho.push([chan(tong.max.x+BUOC+hx-cx),0],[chan(tong.min.x-BUOC-hx-cx),0],[0,chan(tong.max.y+BUOC+hy-cy)],[0,chan(tong.min.y-BUOC-hy-cy)]);
  for(const [dx,dy] of cho){ moi.forEach((n,i)=>{n.position.copy(ds[i].position).add(V(dx,dy,0)); n.updateMatrixWorld(true);});
    const zmin=Math.min(...moi.map(o=>hopTG(o).min.z)); moi.forEach(o=>o.position.z-=zmin);
    if(!kiemTra(moi)){ chon.clear(); moi.forEach(o=>chon.add(o)); veChon(); ghi(); demSo(); thongBao('✅ Đã nhân bản '+moi.length+' chi tiết.','ok'); return; } }
  moi.forEach(n=>ban.remove(n)); thongBao('⛔ Không còn chỗ trống bên cạnh để nhân bản — dời bớt chi tiết rồi thử lại.','no'); }
function xoa(){ if(!chon.size) return; const ds=kemDay(dsChon()); ds.forEach(o=>ban.remove(o));
  const e=kiemTra([]);
  if(e){ ds.forEach(o=>ban.add(o)); nhayLoi({loi:'lo_lung',ds:e.ds}); thongBao('⛔ Không xoá được: chi tiết này đang <b>giữ</b> chi tiết khác. Gỡ phần phía trên trước nhé.','no'); return; }
  chon.clear(); veChon(); ghi(); demSo(); thongBao('🗑 Đã xoá '+ds.length+' chi tiết.'); }
let xacNhan=false;
function xoaHet(){ if(!ban.children.length) return; if(!xacNhan){ xacNhan=true; thongBao('Bấm <b>Xoá hết</b> lần nữa để xoá toàn bộ sa bàn.'); setTimeout(()=>{ if(xacNhan){ xacNhan=false; const t=document.getElementById('tb'); if(t&&/Xoá hết/.test(t.textContent)) thongBao(''); } },3000); return; } xacNhan=false; napTrangThai([]); ghi(); nhinTong(false); thongBao('Đã xoá sa bàn. Bấm <b>↶ Hoàn tác</b> nếu lỡ tay.'); }
function anhRobot(){
  const sel=[...chon]; chon.clear(); veChon(); luoi.visible=false;
  renderer.render(scene,camera); const url=canvas.toDataURL('image/png');
  luoi.visible=true; sel.forEach(o=>chon.add(o)); veChon(); return url;
}
function chupAnh(){
  const url=anhRobot();
  const ten=(document.getElementById('tenRobot').value.trim()||'robot-cua-em').replace(/[\\/:*?"<>|]+/g,'-');
  const a=document.createElement('a'); a.href=url; a.download=ten+'.png'; document.body.appendChild(a); a.click(); a.remove();
  thongBao('📷 Đã lưu ảnh <b>'+esc(ten)+'.png</b>.'+(TU_DO?'':' Gửi ảnh này cho thầy cô nhé.'),'ok');
}
// Bản Zero1: gửi ảnh robot + file dự án (robot + chương trình sa bàn) lên app Zero1 Homework, app tự nộp cho thầy cô.
async function nopBai(){
  if(khoaLapTrinh()){ baoKhoa(); return null; }
  if(!ban.children.length){ thongBao('Sa bàn đang trống — lắp robot trước đã.','no'); return null; }
  const ten=(document.getElementById('tenRobot').value.trim()||'Robot của em').slice(0,40), tep=ten.replace(/[\\/:*?"<>|]+/g,'-');
  const anh=await (await fetch(anhRobot())).blob();
  let khoi=null;
  try{ khoi=window.SaBan?window.SaBan.khoi():JSON.parse(localStorage.getItem(KHOA_CODE)||'null')||window.__khoiNop||null; }catch(e){}
  const soKhoi=khoi?(JSON.stringify(khoi).match(/"type":/g)||[]).length:0;
  // sa bàn đang chọn + kết quả tự chấm lần chạy gần nhất (đề riêng của bài có tiêu chí chấm)
  const ST_=window.SaBan&&window.SaBan.ST&&window.SaBan.ST(), deSB=ST_&&ST_.deDangChon||null, kq=window.__ketQuaSaBan||null;
  const duAn={zero1Xuong:1,bai:TU_DO?'Xưởng tự do':MODEL.title,ten,robot:trangThai(),...(khoi?{zero1SaBan:1,khoi}:{}),...(deSB?{deSaBan:deSB}:{}),...(kq?{tuCham:kq}:{})};
  const tomTat='Lập trình: robot "'+ten+'" · '+ban.children.length+' chi tiết · '+(soKhoi?'chương trình '+soKhoi+' khối lệnh':'chưa có chương trình')+(kq?' · '+kq.de+': tự chấm '+kq.diem+'/'+kq.toiDa+(kq.gv?' (+'+kq.gv+' điểm thầy cô chấm)':''):'');
  window.parent.postMessage({type:'zero1-btvn-nop',activity:'lap-trinh',summary:tomTat,files:[
    {name:tep+'.png',blob:anh},{name:tep+'.zero1.json',blob:new Blob([JSON.stringify(duAn)],{type:'application/json'})}]},location.origin);
  thongBao('📤 Đã gửi <b>ảnh robot</b> và <b>chương trình</b> cho thầy cô. Sửa xong bấm nộp lại — bài mới thay bài cũ.','ok');
  return tomTat;
}
window.__nopBai=TRONG_KHUNG&&!XEM?nopBai:null;
function thongBao(h,loai=''){const t=document.getElementById('tb'); if(t){t.className='bt-tb '+loai; t.innerHTML=h;}}
function demSo(){const el=document.getElementById('dem'); if(el) el.textContent=ban.children.length;}

const NHOM=[['tam','Tấm',/^Mảnh/i],['thanh','Thanh · trục',/^(Thanh|Trục|Đầu trượt)/i],['chot','Chốt',/^Chốt/i],
  ['banh','Bánh răng · bánh xe',/^(Bánh|Lốp|Vành)/i],['dien','Điện tử',/^(Brain|Motor|Pin|LED|Mắt|Nam châm)/i],['khac','Khác',/./]];
const nhomCua=pn=>NHOM.find(n=>n[2].test(MODEL.names[pn]||''))[0];
let locNhom='all';
function locKhay(){ const q=(document.getElementById('timCT')?.value||'').trim().toLowerCase();
  let n=0; document.querySelectorAll('#khay .kh').forEach(k=>{ const pn=k.dataset.pn, ok=(locNhom==='all'||nhomCua(pn)===locNhom)&&(!q||MODEL.names[pn].toLowerCase().includes(q));
    k.hidden=!ok; if(ok) n++; });
  document.querySelectorAll('.xs-nhom button').forEach(b=>b.classList.toggle('on',b.dataset.n===locNhom));
  const tr=document.getElementById('khayTrong'); if(tr) tr.hidden=n>0; }
function vePanel(du){
  const coLoc=TU_DO||KHAY.length>30, dem=k=>KHAY.filter(pn=>nhomCua(pn)===k).length;
  const loc=coLoc?`<input class="xs-tim" id="timCT" type="search" placeholder="Tìm chi tiết… (VD: 4x6, chốt đỏ, motor)" aria-label="Tìm chi tiết">
  <div class="xs-nhom"><button data-n="all" class="on">Tất cả <small>${KHAY.length}</small></button>${NHOM.filter(n=>dem(n[0])).map(n=>`<button data-n="${n[0]}">${n[1]} <small>${dem(n[0])}</small></button>`).join('')}</div>`:'';
  panel.innerHTML=`<div class="phase">${TU_DO?'XƯỞNG TỰ DO':'XƯỞNG SÁNG TẠO'}</div>
  <div class="steptitle">Tự thiết kế robot của em</div>
  <label class="bt-ten">Tên robot<input id="tenRobot" maxlength="40" placeholder="VD: Xe cứu hoả siêu tốc" value="${esc(du.ten||'')}"></label>
  <p class="bt-goi">Kéo chi tiết ra sa bàn. <b>Chốt phải cắm vào lỗ</b>, chi tiết không được chồng lấn hay gác hờ. Khi kéo: <b style="color:#149056">xanh</b> = thả được, <b style="color:#D62828">đỏ</b> = chưa đúng.</p>
  <button class="sb-mo" id="moSaBan" style="display:block;width:100%;margin:6px 0 10px;padding:11px 10px;border:0;border-radius:12px;background:#FFC93C;color:#1E2433;font:700 17px \'Barlow Condensed\',Arial,sans-serif;letter-spacing:.5px;cursor:pointer;box-shadow:0 3px 0 #E0A800" title="Đưa robot vừa lắp ra sa bàn, lập trình bằng khối lệnh như VEXcode GO">▶ CHẠY THỬ TRÊN SA BÀN</button>
  <div class="xs-cc" id="cc"></div>
  <div class="bt-tb" id="tb"></div>
  <h4 class="lg-h">KHAY CHI TIẾT <small>· ${KHAY.length} loại · trên sa bàn: <b id="dem">0</b></small></h4>${loc}
  <p class="xs-trong" id="khayTrong" hidden>Không có chi tiết phù hợp.</p>
  <div class="khay" id="khay">${KHAY.map(pn=>`<div class="kh" data-pn="${pn}" title="${esc(MODEL.names[pn])}"><img src="${THUMB[pn]}" alt="" draggable="false"><span class="n">${esc(MODEL.names[pn])}</span></div>`).join('')}</div>`;
  panel.querySelectorAll('.kh').forEach(k=>k.addEventListener('pointerdown',batDauKeoKhay));
  if(coLoc){ document.getElementById('timCT').addEventListener('input',locKhay);
    panel.querySelectorAll('.xs-nhom button').forEach(b=>b.onclick=()=>{locNhom=b.dataset.n; locKhay();}); }
  document.getElementById('tenRobot').addEventListener('input',luu);
  document.getElementById('moSaBan').onclick=moSaBan;
  veCongCu();
}
function veCongCu(){
  const el=document.getElementById('cc'); if(!el) return;
  const n=chon.size, co=n>0;
  const ten=n===1?esc(MODEL.names[[...chon][0].userData.pn]):n+' chi tiết';
  let quayDuoc=false; try{ quayDuoc=co&&!!trucQuay(dsChon()); }catch(e){}
  el.innerHTML=`<div class="xs-chon">${co?`Đang chọn: <b>${ten}</b>`:'Chưa chọn chi tiết nào'}</div>
  <div class="xs-nut">
    <button data-a="xz" ${co?'':'disabled'} title="Xoay ngang 90° (R)">⟳ Xoay</button>
    <button data-a="xx" ${co?'':'disabled'} title="Lật 90° quanh trục X">⤾ Lật</button>
    <button data-a="xy" ${co?'':'disabled'} title="Nghiêng 90° quanh trục Y">⤿ Nghiêng</button>
    <button data-a="len" ${co?'':'disabled'} title="Nâng lên nửa lỗ (PageUp)">▲ Nâng</button>
    <button data-a="xuong" ${co?'':'disabled'} title="Hạ xuống nửa lỗ (PageDown)">▼ Hạ</button>
    <button data-a="nb" ${co?'':'disabled'} title="Nhân bản (Ctrl+D)">⧉ Nhân bản</button>
    <button data-a="qt" ${quayDuoc?'':'disabled'} title="Xoay quanh chốt đang giữ, ngược chiều kim đồng hồ ([)">⟲ Quanh chốt</button>
    <button data-a="qp" ${quayDuoc?'':'disabled'} title="Xoay quanh chốt đang giữ, cùng chiều kim đồng hồ (])">⟳ Quanh chốt</button>
    <button data-a="xoa" class="do" ${co?'':'disabled'} title="Xoá (Delete)">🗑 Xoá</button>
    <button data-a="cum" ${co?'':'disabled'} title="Chọn thêm mọi chi tiết đang nối với phần đã chọn">🔗 Cả cụm</button>
  </div>
  <div class="xs-nut phu">
    <button data-a="nhieu" class="${nhieu?'on':''}" title="Bật để chạm chọn nhiều chi tiết (máy tính: giữ Shift)">☑ Chọn nhiều</button>
    <button data-a="all" title="Chọn tất cả (Ctrl+A)">▦ Chọn hết</button>
    <button data-a="ht" title="Hoàn tác (Ctrl+Z)">↶ Hoàn tác</button>
    <button data-a="nc" class="${namCham?'on':''}" title="Tự khớp lỗ với chốt / lưới lỗ VEX GO">🧲 Khớp lỗ</button>
    <button data-a="nhin" title="Nhìn toàn bộ">⌖ Nhìn toàn bộ</button>
    ${TU_DO||XEM?'':'<button data-a="mau" title="Thay robot đang có bằng robot hoàn chỉnh của bài (Hoàn tác được)">🤖 Robot mẫu</button>'}
    <button data-a="het" class="do" title="Xoá toàn bộ sa bàn">Xoá hết</button>
  </div>`;
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>(boPhim(),{
    xz:()=>xoay(V(0,0,1)), xx:()=>xoay(V(1,0,0)), xy:()=>xoay(V(0,1,0)),
    len:()=>nang(1), xuong:()=>nang(-1), nb:nhanBan, xoa, qt:()=>quayChot(1), qp:()=>quayChot(-1),
    cum:()=>{cumCua([...chon]).forEach(o=>chon.add(o)); veChon(); thongBao('🔗 Đã chọn cả cụm: '+chon.size+' chi tiết. Kéo một chi tiết để dời cả cụm.');},
    nhieu:()=>{nhieu=!nhieu; veCongCu(); thongBao(nhieu?'☑ Chạm từng chi tiết để chọn / bỏ chọn. Kéo một chi tiết đã chọn để dời cả nhóm.':'');},
    all:()=>{ban.children.forEach(o=>chon.add(o)); veChon(); thongBao(chon.size?'Đang chọn <b>'+chon.size+'</b> chi tiết.':'Sa bàn đang trống.');},
    ht:hoanTac, nc:()=>{namCham=!namCham; veCongCu();}, nhin:()=>nhinTong(false), mau:()=>{ if(khoaLapTrinh()) return baoKhoa(); datRobotMau(); thongBao('🤖 Đã đặt robot hoàn chỉnh của bài. Bấm <b>↶ Hoàn tác</b> để lấy lại robot trước đó.','ok'); }, het:xoaHet})[b.dataset.a]());
}
let phim=null;   // đang dời bằng phím mũi tên qua chỗ chưa hợp lệ: {ds, snap = chỗ hợp lệ cuối}
function boPhim(){ if(!phim) return false; traLai(phim.snap); phim=null; veChon(); thongBao('↩ Chỗ đang dời tới chưa lắp được — đã đưa về chỗ cũ.'); return true; }
addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT') return;
  const k=e.key.toLowerCase(), mod=e.ctrlKey||e.metaKey;
  if(keo&&k==='r'){ e.preventDefault(); xoayKeo(); return; }
  if(phim&&!k.startsWith('arrow')&&!['shift','control','meta','alt'].includes(k)){ boPhim(); if(k==='escape') return; }
  if(mod&&k==='z'){e.preventDefault(); hoanTac(); return;}
  if(mod&&k==='a'){e.preventDefault(); ban.children.forEach(o=>chon.add(o)); veChon(); return;}
  if(!chon.size) return;
  if(k==='delete'||k==='backspace'){e.preventDefault(); xoa();}
  else if(k==='r') xoay(V(0,0,1));
  else if(k==='['||k===']') quayChot(k==='['?1:-1);
  else if(mod&&k==='d'){e.preventDefault(); nhanBan();}
  else if(k==='pageup') nang(1); else if(k==='pagedown') nang(-1);
  else if(k==='escape'){chon.clear(); veChon();}
  else if(k.startsWith('arrow')){e.preventDefault(); const v={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,1],arrowdown:[0,-1]}[k], buoc=e.shiftKey?5:1;
    const ds=dsChon(); if(!phim) phim={ds,snap:chup(ds)};
    ds.forEach(o=>{o.position.x+=v[0]*BUOC*buoc; o.position.y+=v[1]*BUOC*buoc;});
    const loi=kiemTra(ds);
    if(loi){ ds.forEach(o=>to(o,KIEU.loi)); thongBao('⛔ '+LOI[loi.loi]+' · Bấm tiếp mũi tên để đi qua, <b>Esc</b> để về chỗ cũ.','no'); }
    else { phim=null; ghi(); veChon(); thongBao('✅ Đã dời.','ok'); } }
});

// ---- chốt chặn thứ hai (đầu trang đã chuyển về bước trước): chưa xong Thử thách + Tự lắp robot thì không mở sa bàn, không nộp ----
function khoaLapTrinh(){ return !TU_DO&&!XEM&&!GV_THAT&&!!TIEN_DO.truoc('lap-trinh'); }
function baoKhoa(){ thongBao('🔒 Phần <b>lập trình</b> mở khi em lắp xong cả robot ở <a href="bai-tap.html">Tự lắp robot</a>. Ở Xưởng em vẫn lắp tự do được.','no'); }
function veNutSaBan(){ const nut=document.getElementById('moSaBan'); if(!nut||!khoaLapTrinh()) return;
  nut.textContent='🔒 LẬP TRÌNH: LẮP XONG ROBOT TRƯỚC'; nut.style.background='#E6E9EF'; nut.style.color='#5B6478'; nut.style.boxShadow='0 3px 0 #C9CFDA'; }

// ---- khởi động ----
document.getElementById('bPrev').hidden=true;
document.getElementById('dots').innerHTML=TU_DO
  ?'<span class="chip cur">🧰 Xưởng tự do · '+KHAY.length+' loại chi tiết VEX GO</span><a class="chip" href="../">🏠 Danh mục bài tập</a>'
  :'<span class="chip cur">🛠 Bước 3/3 · lắp tự do, chạy thử trên sa bàn</span>';
const bN=document.getElementById('bNext');
if(XEM){ bN.textContent='▶ CHẠY THỬ CHƯƠNG TRÌNH'; bN.onclick=()=>moSaBan(); }
else if(TRONG_KHUNG&&!TU_DO){ bN.textContent='📤 NỘP CHO THẦY CÔ'; bN.onclick=()=>{ nopBai().catch(e=>thongBao('⛔ Chưa gửi được bài ('+e.message+').','no')); }; }
else { bN.textContent=TU_DO?'📷 CHỤP ẢNH':'📷 CHỤP ẢNH NỘP'; bN.onclick=chupAnh; }
document.getElementById('bReplay').hidden=true; document.getElementById('bFade').hidden=true;
document.getElementById('bView').onclick=()=>nhinTong(false);
const BAI=await layBaiDaNop(), du=BAI.du; vePanel(XEM?{}:du); veNutSaBan();
if(BAI.cu){ napTrangThai(BAI.cu); lichSu.push(JSON.stringify(trangThai())); }   // bản dở trên máy này trước khi tải bài đã nộp: Hoàn tác lấy lại được
const boQuaDau=napTrangThai(XEM?[]:du.ds||[]); if(ban.children.length) lichSu.push(JSON.stringify(trangThai()));
function resize(){const r=mainEl.getBoundingClientRect(); renderer.setSize(r.width,r.height,false); camera.aspect=r.width/Math.max(1,r.height); camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(mainEl); resize(); nhinTong(true);
Z1.khung({onLayout:()=>{resize();}});
Z1.nhanBuoc('<b>'+(TU_DO?'XƯỞNG TỰ DO':'XƯỞNG SÁNG TẠO')+'</b> · kéo chi tiết ra sa bàn');
if(XEM){   // LMS gửi file dự án (<tên>.zero1.json) học sinh đã nộp — docs/robotics-homework.md §6
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||e.origin!==location.origin) return;
    const m=e.data; if(!m||m.type!=='zero1-btvn-xem'||!m.duAn) return;
    const d=m.duAn; window.__khoiXem=d.khoi||null; window.__deXem=d.deSaBan||null;
    const t=document.getElementById('tenRobot'); if(t){ t.value=d.ten||''; t.readOnly=true; }
    lichSu.length=0; const boQua=napTrangThai(Array.isArray(d.robot)?d.robot:[]); nhinTong(true);
    thongBao('👀 Bài của <b>'+esc(m.hocSinh||'học sinh')+'</b>: '+ban.children.length+' chi tiết'+(d.khoi?' · có chương trình — bấm <b>▶ CHẠY THỬ</b> để xem robot chạy trên sa bàn.':' · chưa có chương trình.')+baoBoQua(boQua),boQua?'no':'ok');
    Z1.nhanBuoc('<b>BÀI NỘP</b> · '+esc(m.hocSinh||''));
  });
  window.parent.postMessage({type:'zero1-btvn-san-sang'},location.origin);
}
document.getElementById('loading').remove();
if(!ban.children.length) thongBao('👉 Kéo một chi tiết từ khay ra sa bàn để bắt đầu.');
if(BAI.taiVe) thongBao('📂 Đã mở lại bài em đã nộp: '+ban.children.length+' chi tiết'+(window.__khoiNop?' và chương trình':'')+'. Em làm tiếp rồi nộp lại được.'+baoBoQua(boQuaDau),'ok');
if(BAI.loi) thongBao('⚠ Chưa tải được bài em đã nộp (mạng yếu?). Tải lại trang để thử lại — bài đã nộp vẫn còn ở chỗ thầy cô.','no');
const dayG=new THREE.Group(); scene.add(dayG); const matDay=new THREE.MeshStandardMaterial({color:0x1d2025,roughness:.85}); let kyDay='';
function veDay(){   // thân dây: thẳng khi căng, võng xuống khi chùng, nằm trên mặt bàn nếu chạm bàn
  const dau=ban.children.filter(o=>o.userData.day), ky=dau.map(o=>o.userData.day.id+'.'+o.userData.day.dau+':'+o.position.toArray().map(v=>v.toFixed(1))+o.quaternion.toArray().map(v=>v.toFixed(3))).join('|');
  if(ky===kyDay) return; kyDay=ky; dayG.children.forEach(m=>m.geometry.dispose()); dayG.clear();
  const theoId=new Map(); dau.forEach(o=>{ const id=o.userData.day.id; if(!theoId.has(id)) theoId.set(id,[]); theoId.get(id).push(o); });
  theoId.forEach(ds=>{ if(ds.length!==2) return; ds.forEach(o=>o.updateMatrixWorld(true)); const A=diemRa(ds[0]), B=diemRa(ds[1]), L=ds[0].userData.day.L||DAY[ds[0].userData.pn].L, D=A.distanceTo(B);
    const s=D<1?L/2:Math.sqrt(Math.max(0,3*D*(L-D)/8)), pts=[];
    const mat=ban.children.filter(o=>!o.userData.day);
    for(let i=0;i<=28;i++){ const t=i/28, q=A.clone().lerp(B,t), day=q.z; q.z-=4*s*t*(1-t);
      if(s>.5&&mat.length) for(const [dx,dy] of [[0,0],[3,0],[-3,0],[0,3],[0,-3]]){ RC.set(V(q.x+dx,q.y+dy,day+.5),V(0,0,-1)); RC.far=day+.5-q.z+.01;   // dây chùng nằm vắt lên mặt chi tiết bên dưới (dò 5 điểm để không lọt xuống lỗ)
        const h=RC.intersectObjects(mat,true).find(x=>!x.object.isLineSegments&&!x.object.userData.anChon); if(h) q.z=Math.max(q.z,h.point.z+1.1); }
      if(q.z<1.2) q.z=1.2; pts.push(q); }
    dayG.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),48,1.1,6,false),matDay)); }); }
// dây điện: thiết bị nối cứng với Brain thì cắm vào cổng, chưa nối thì chỉ có đoạn dây ngắn. Đang kéo thì vẽ dây ngắn, thả tay 0,35 giây mới đi dây
let kyDien='', dienT=0, dienV=null, dienXong=true;
const maTranTB=o=>{ o.updateMatrixWorld(true); const s=o.children[0]; return s.matrixWorld.clone(); };
function congTB(ds){ const dem={}, ui={den:[2,3,4,1],nc:[3,2,4,1],motor:[1,4,3,2]}, dung=new Set(), C=DD.congBai((location.pathname.match(/rob\d\d-bai\d\d/)||[''])[0]);   // chưa bấm chạy thử: cổng theo bài mẫu, thiếu thì lấy cổng còn trống
  ['den','nc','motor'].forEach(k=>ds.filter(t=>t.l.k===k).forEach(t=>{ const i=dem[k]=(dem[k]||0)+1, x=(C[k]||[])[i-1]; t.cong=x&&!dung.has(x)?x:ui[k].find(c=>!dung.has(c)); dung.add(t.cong); })); }
function veDien(now){ if(!DD) return; const tb=ban.children.filter(o=>!o.userData.day&&DD.loai(MODEL.names[o.userData.pn]));
  const ky=ban.children.length+'|'+ban.children.map(o=>o.userData.pn.slice(-3)+o.position.toArray().map(v=>v.toFixed(1))+o.quaternion.toArray().map(v=>v.toFixed(2))).join('|');
  if(ky!==kyDien){ kyDien=ky; dienT=now; dienXong=false; DD.huy(dienV); dienV=null; if(tb.length){ dienV=DD.ve(tb.map(o=>({l:DD.loai(MODEL.names[o.userData.pn]),M:maTranTB(o)})),null); scene.add(dienV.g); } return; }
  if(dienXong||now-dienT<350) return; dienXong=true; const br=ban.children.find(o=>DD.laBrain(MODEL.names[o.userData.pn])); if(!br||!tb.length) return;
  let cum; try{ cum=new Set(cumCua([br])); }catch(e){ return; }
  const ds=tb.map(o=>({o,l:DD.loai(MODEL.names[o.userData.pn]),M:maTranTB(o)})), noi=ds.filter(t=>cum.has(t.o)); if(!noi.length) return; congTB(noi);
  const vat=[]; cum.forEach(o=>o.traverse(m=>{ if(m.isMesh&&!m.userData.anChon) vat.push({geo:m.geometry,M:m.matrixWorld,quay:DD.LA_QUAY.test(MODEL.names[o.userData.pn])}); }));
  DD.huy(dienV); const roi=ds.filter(t=>!cum.has(t.o)); const A=DD.ve(noi,maTranTB(br),vat,0), B=roi.length?DD.ve(roi,null):null; if(B) A.g.add(B.g); A.soi.push(...(B?B.soi:[])); dienV=A; scene.add(A.g); }
function tick(now){ if(window.__saBanMo){ requestAnimationFrame(tick); return; } veDay(); veDien(now);
  if(nhay){ const t=(now-nhay.t)/1000; if(t>1.4){ nhay.ds.forEach(o=>to(o,chon.has(o)?KIEU.chon:KIEU.thuong)); nhay=null; } else nhay.ds.forEach(o=>to(o,(Math.floor(t*6)%2)?KIEU.loi:(chon.has(o)?KIEU.chon:KIEU.thuong))); }
  goiY.pool.forEach(g=>{ if(g.visible&&g.userData.dich) g.scale.setScalar(1.15+.3*Math.sin(now/110)); });
  if(camAnim){const t=Math.min(1,(now-camAnim.t0)/camAnim.dur),e=ease(t),A=camAnim;
    controls.target.lerpVectors(A.ft,A.tt,e); camera.position.lerpVectors(A.fp,A.tp,e); if(t>=1) camAnim=null;}
  controls.update(); renderer.render(scene,camera); requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
// ?xuat-chi-tiet: in dữ liệu dò ra trang (tach-mo-hinh.mjs dùng Chrome --dump-dom để lưu chi-tiet.json)
if(/[?&]xuat-chi-tiet\b/.test(location.search)){ const pre=document.createElement('pre'); pre.id='chi-tiet-json'; pre.textContent=JSON.stringify(xuatTT()); document.body.appendChild(pre); }
(function donNen(){ const pn=LOAI.find(p=>!TT[p]); if(!pn) return; setTimeout(()=>{ tt(pn); donNen(); },120); })();
// ---- sa bàn: viewer/sa-ban.js + blockly.min.js tải khi bấm nút ----
const SA_BAN_V='be116a8a', BLOCKLY_V='d6cad309';
window.__XN={trongVat,tatCa,laChot,trucChot,loTG,keNoi,xuyenLo,chotLien,MODEL,taoChiTiet,tt,toWorld,dirWorld,hopTG,DAY,E,V,banDay,
  ten:o=>MODEL.names[o.userData.pn], tenRobot:()=>((document.getElementById('tenRobot')||{}).value||'').trim(), thongBao};
async function moSaBan(){
  const nut=document.getElementById('moSaBan'), src=(document.querySelector('script[src*="xuong.js"]')||{}).src||'', goc=src.replace(/xuong\.js.*$/,'');
  const tai=u=>new Promise((ok,loi)=>{ const s=document.createElement('script'); s.src=u; s.onload=ok; s.onerror=()=>loi(new Error(u)); document.head.appendChild(s); });
  if(khoaLapTrinh()){ baoKhoa(); return; }
  if(!tatCa().length){ thongBao('Sa bàn của Xưởng đang trống — lắp robot trước đã.','no'); return; }
  try{ nut&&(nut.disabled=true, nut.textContent='Đang mở sa bàn…');
    if(!window.Blockly) await tai(goc+'blockly.min.js?v='+BLOCKLY_V);
    if(!window.SaBan) await tai(goc+'sa-ban.js?v='+SA_BAN_V);
    // chỉ bài có thiết bị (Brain / Motor / …) mới có sa-ban.json riêng (cùng quy tắc homework.mjs: coThietBi) — Xưởng tự do và bài Lắp sáng tạo không gọi, khỏi 404
    if(window.SaBan.taiDe&&!TU_DO&&MODEL.steps.some(s=>(s.items||[]).some(i=>/^(Brain|Motor|LED Bumper|Mắt|Eye|Nam châm)/.test(MODEL.names[i.pn]||'')))) await window.SaBan.taiDe();
    window.SaBan.mo(window.__XN); }
  catch(e){ thongBao('⛔ Không tải được sa bàn ('+e.message+').','no'); }
  finally{ if(nut){ nut.disabled=false; nut.textContent='▶ CHẠY THỬ TRÊN SA BÀN'; } } }
window.__api={dk3:(i,x,y,z)=>{ const o=ban.children[i], s=chup([o]); const n=datKhoi(o,{p:V(x,y,z)}); const e=kiemTra([o]); if(e){ traLai(s); return {n,loi:e.loi}; } ghi(); return {n,p:o.position.toArray().map(v=>+v.toFixed(1)),a:dirWorld(o,E[2]).toArray().map(v=>+v.toFixed(2))}; }, dayTai:(pn,A,B)=>{ const id=++soDay; [A,B].forEach((x,i)=>{ const o=taoChiTiet(pn); o.position.fromArray(x[0]); o.quaternion.fromArray(x[1]||[0,0,0,1]); o.userData.day={id,dau:i}; ban.add(o); o.updateMatrixWorld(true); }); ghi(); return ban.children.length; }, chonI:(...is)=>{chon.clear(); is.forEach(i=>chon.add(ban.children[i])); veChon(); return dsChon().map(o=>ban.children.indexOf(o));}, goc:()=>{const ds=dsChon(), ax=trucQuay(ds); if(!ax) return null; const g=gocKhop(ds,ax); return {c:ax.c.toArray().map(v=>+v.toFixed(2)),d:ax.d.toArray(),khop:g.filter(x=>!g.chum.includes(x)).map(v=>+v.toFixed(2)),chum:g.chum.map(v=>+v.toFixed(2))};}, quay:h=>{quayChot(h); return document.getElementById('tb').innerText;}, peg:i=>chotLien(ban.children[i]).map(t=>({c:t.c.toArray().map(v=>+v.toFixed(2)),d:t.d.toArray().map(v=>+v.toFixed(2)),h:+t.h.toFixed(2)})), dk:(i,x,y)=>{const o=ban.children[i]; const n=datKhoi(o,{p:V(x,y,0)}); return {n,ngang:goiY.ngang,p:o.position.toArray().map(v=>+v.toFixed(2))};}, ttMoi:pn=>{delete TT[pn]; const T=tt(pn); return {pegs:(T.pegs||[]).map(g=>[g.k,g.p.toArray().map(v=>+v.toFixed(1)),+g.len.toFixed(1)]), lo:(T.holes||[]).length};}, sau:(pn,k,s,st)=>{ const g=MAU[pn], ms=meshesOf(g), B=new THREE.Box3().setFromObject(g); const u=(k+1)%3, v=(k+2)%3, rows=[];
  for(let pv=B.min.getComponent(v);pv<=B.max.getComponent(v);pv+=st){ const row=[]; for(let pu=B.min.getComponent(u);pu<=B.max.getComponent(u);pu+=st){ const o=new THREE.Vector3(); o.setComponent(u,pu); o.setComponent(v,pv); o.setComponent(k,s>0?B.min.getComponent(k)-2:B.max.getComponent(k)+2); const h=hitsAlong(ms,o,E[k].clone().multiplyScalar(s)); row.push(h.length?Math.round(h[0]-2):null);} rows.push(row);} return rows; }, chanDoan:()=>{const ds=tatCa(), out=[]; ds.filter(laChot).forEach(c=>{const t=trucChot(c); ds.filter(k=>!laChot(k)&&hopTG(k).intersectsBox(hopTG(c))).forEach(k=>{ let best=null; loTG(k).forEach(l=>{ const par=Math.abs(t.d.dot(l.a)); const w=l.p.clone().sub(t.c), tt=w.dot(t.d); const perp=w.clone().addScaledVector(t.d,-tt).length(); const nd=l.h.depth/2, ov=Math.min(t.h,tt+nd)-Math.max(-t.h,tt-nd); const sc=(par<.97?100:0)+perp; if(!best||sc<best.sc) best={sc,par:+par.toFixed(2),perp:+perp.toFixed(2),ov:+ov.toFixed(1)}; }); const ok=loTG(k).some(l=>xuyenLo(t,l)); if(!ok) out.push([MODEL.names[c.userData.pn]+'#'+ds.indexOf(c), MODEL.names[k.userData.pn]+'#'+ds.indexOf(k), best]); }); }); return out;}, cumDbg:()=>{const ds=tatCa(), chots=ds.filter(laChot), khois=ds.filter(o=>!laChot(o)); const truc=new Map(chots.map(c=>[c,trucChot(c)])); const loCua=new Map(khois.map(k=>[k,loTG(k)]));
  const ke=keNoi(ds,chots,khois,truc,loCua);
  const tham=new Set(), out=[]; for(const o of ds){ if(tham.has(o)) continue; const cum=[], st=[o]; tham.add(o); while(st.length){const x=st.pop(); cum.push(x); ke.get(x).forEach(y=>{if(!tham.has(y)){tham.add(y);st.push(y);}});}
   out.push({dat:cum.some(chamBan),n:cum.length,ten:cum.map(x=>MODEL.names[x.userData.pn]+'#'+ds.indexOf(x))}); } return out;}, hop:()=>{const b=new THREE.Box3(); ban.children.forEach(o=>b.union(hopTG(o))); return [b.min.toArray(),b.max.toArray()];}, loiCu:()=>{const r=[]; const ds=ban.children.slice(); ds.forEach(o=>{const e=kiemTra([o]); if(e) r.push([MODEL.names[o.userData.pn]+'#'+ds.indexOf(o),e.loi,e.ds.map(x=>MODEL.names[x.userData.pn]+'#'+ds.indexOf(x)).slice(0,3)]);}); return r;}, mau:pn=>{const g=MAU[pn]; g.updateMatrixWorld(true); return g.children.map(c=>c.matrix.toArray());}, nap:ds=>{napTrangThai(ds); ghi(); nhinTong(true); return ban.children.length;}, cam:(p,t)=>{camAnim=null; camera.position.set(...p); controls.target.set(...t); controls.update();},canh:(i,roi)=>{const o=ban.children[i]; const n=canhLo([o],roi); return [n,o.position.toArray().map(v=>+v.toFixed(2)),goiY.ds.length,(goiY.nhieu||[]).length];},xuat:xuatTT,tt:pn=>{const T=tt(pn); return {chot:!!T.chot,d:T.d.map(x=>+x.toFixed(1)),lo:(T.holes||[]).length,vox:T.vox?T.vox.mau.length:0};},loai:()=>LOAI,ten:pn=>MODEL.names[pn],
  them:(pn,x,y,z)=>{const o=taoChiTiet(pn); ban.add(o); o.position.set(x||0,y||0,z||0); o.updateMatrixWorld(true); return ban.children.length-1;},
  datChotAt:(x,y)=>{const o=taoChiTiet(Object.keys(MAU).find(p=>MODEL.names[p]==='Chốt đỏ')); ban.add(o); const t=trungVao(x,y,new Set([o]),false); const r=datChot(o,t,x,y); if(!t&&!r){ban.remove(o);return 'notarget';} const e=kiemTra([o]); const info={snap:r,p:o.position.toArray().map(v=>+v.toFixed(1)),hit:t&&t.p.toArray().map(v=>+v.toFixed(1)),n:t&&t.n.toArray().map(v=>+v.toFixed(2)),hitObj:t&&t.o?MODEL.names[t.o.userData.pn]:null}; if(e){ban.remove(o); info.loi=e.loi;} else {ghi();} return info;},
  datTai:(pn,x,y)=>{const o=taoChiTiet(pn); ban.add(o); const t=trungVao(x,y,new Set([o]),!laChot(o)); let hut=0; if(t){hut=laChot(o)?datChot(o,t,x,y):datKhoi(o,t);} const e=kiemTra([o]); if(e){ban.remove(o); return e.loi;} window.__hut=hut; ghi(); demSo(); return 'ok';},
  kiem:()=>{const e=kiemTra(ban.children.slice()); return e?e.loi:"ok";}, kiemMoi:i=>{const e=kiemTra([ban.children[i]]); return e?e.loi:"ok";}, xoayCT:(i,ax)=>{const o=ban.children[i]; o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(...ax),Math.PI/2)); o.updateMatrixWorld(true);}, bo:i=>{ban.remove(ban.children[i]);}, so:()=>ban.children.length, trangThai, man:(o)=>{const r=canvas.getBoundingClientRect(); const p=o.clone().project(camera); return {x:r.left+(p.x+1)/2*r.width,y:r.top+(1-p.y)/2*r.height};},
  vat:(i,p)=>trongVat(ban.children[i],p), dbgCot:(pn,y,z)=>{const ms=meshesOf(MAU[pn]); RC.set(V(-200,y,z),E[0]); RC.far=1e4; return RC.intersectObjects(ms,false).map(h=>[+h.distance.toFixed(2),+h.face.normal.clone().transformDirection(h.object.matrixWorld).x.toFixed(2)]);}, vx:pn=>{const T=tt(pn); return [T.vox.n,T.vox.r,T.vox.mau.length,T.B.min.toArray()];}, lo:(i)=>loTG(ban.children[i]).map(l=>({p:l.p.toArray().map(v=>+v.toFixed(1)),a:l.a.toArray().map(v=>+v.toFixed(2))})), xoa:()=>{ban.clear(); lichSu.length=0; luu();}, nhinTong};

// robot mẫu của bài (từ trang kết quả bài tập: xuong-sang-tao.html?mau=1) → đặt lên sa bàn và mở sa bàn chạy thử
function robotMau(){ const ten2pn={}; KHAY.forEach(p=>{ if(!(MODEL.names[p] in ten2pn)) ten2pn[MODEL.names[p]]=p; });
  const out=[], seen=new Set(), soi=new Map();
  // dây trong CAD (một sợi = nhiều lưới: thân + 2 đầu nối) → gom mọi điểm của sợi, lấy 2 đầu theo trục dài nhất → dây mềm 2 đầu như dây kéo ra từ khay
  MODEL.steps.forEach((st,si)=>st.items.forEach(it=>{ if(!/^Dây/i.test(MODEL.names[it.pn])) return; const k=si+'#'+it.pn+'#'+it.inst;
    if(!soi.has(k)) soi.set(k,{pn:it.pn,P:[]}); const P=soi.get(k).P, pa=geoms[it.g].geo.attributes.position, m=it.m, n=pa.count, st2=Math.max(1,Math.floor(n/400));
    for(let i=0;i<n;i+=st2){ const x=pa.getX(i), y=pa.getY(i), z=pa.getZ(i); P.push(V(m[0]*x+m[1]*y+m[2]*z+it.o[0], m[3]*x+m[4]*y+m[5]*z+it.o[1], m[6]*x+m[7]*y+m[8]*z+it.o[2])); } }));
  let idDay=0; const daSoi=[];
  soi.forEach(({pn:p0,P})=>{ const pn=ten2pn[MODEL.names[p0]]; if(pn===undefined||!MAU[pn]||!DAY[pn]||P.length<4) return;
    const c=P.reduce((a,b)=>a.add(b),V()).multiplyScalar(1/P.length); let u=V(1,0,0);   // trục dài: lặp luỹ thừa trên ma trận hiệp phương sai
    const C=[0,0,0,0,0,0,0,0,0]; P.forEach(q=>{ const d=[q.x-c.x,q.y-c.y,q.z-c.z]; for(let i=0;i<3;i++) for(let j=0;j<3;j++) C[i*3+j]+=d[i]*d[j]; });
    for(let r=0;r<30;r++){ u=V(C[0]*u.x+C[1]*u.y+C[2]*u.z, C[3]*u.x+C[4]*u.y+C[5]*u.z, C[6]*u.x+C[7]*u.y+C[8]*u.z).normalize(); }
    let a=P[0], b=P[0]; P.forEach(q=>{ if(q.clone().sub(c).dot(u)<a.clone().sub(c).dot(u)) a=q; if(q.clone().sub(c).dot(u)>b.clone().sub(c).dot(u)) b=q; });
    const D=a.distanceTo(b); if(D<20) return;   // nút buộc nhỏ ở chốt — không phải một sợi
    if(daSoi.some(s=>s[0].distanceTo(a)+s[1].distanceTo(b)<4)) return; daSoi.push([a,b]);   // cùng một sợi lặp lại ở bước sau
    const id=++idDay; [a,b].forEach((e,i)=>out.push({pn,p:[e.x-7.3,e.y,e.z],q:[0,0,0,1],y:[id,i,+(D+.5).toFixed(1)]})); });
  MODEL.steps.forEach((st,si)=>st.items.forEach(it=>{ const k=si+'#'+it.pn+'#'+it.inst; if(seen.has(k)) return; seen.add(k);
    if(/^Dây/i.test(MODEL.names[it.pn])) return;
    const pn=ten2pn[MODEL.names[it.pn]]; if(pn===undefined||!MAU[pn]) return; MAU[pn].updateMatrixWorld(true);
    const S0=MAU[pn].children[0].matrix, m=it.m, T=new THREE.Matrix4().set(m[0],m[1],m[2],it.o[0], m[3],m[4],m[5],it.o[1], m[6],m[7],m[8],it.o[2], 0,0,0,1);
    const W=T.multiply(S0.clone().invert()), p=V(), q=new THREE.Quaternion(), sc=V(); W.decompose(p,q,sc);
    out.push({pn,p:p.toArray(),q:q.toArray()}); }));
  return out; }
function datRobotMau(){ const ds=robotMau(); if(!ds.length) return false; const cu=ban.children.length?JSON.stringify(trangThai()):null; napTrangThai(ds);
  const b=new THREE.Box3(), bz=new THREE.Box3(); ban.children.forEach(o=>{ const h=hopTG(o); b.union(h); if(!/^(Motor|LED Bumper|Mắt|Nam châm điện)/.test(MODEL.names[o.userData.pn])) bz.union(h); }); if(bz.isEmpty()) bz.copy(b);   // dây cáp của thiết bị buông dài, không tính khi đặt robot xuống bàn
  ban.children.forEach(o=>{ o.position.z-=bz.min.z; o.position.x-=(b.min.x+b.max.x)/2; o.position.y-=(b.min.y+b.max.y)/2; o.updateMatrixWorld(true); });
  if(cu&&!lichSu.length) lichSu.push(cu); ghi(); nhinTong(true); return true; }
if(/[?&]mau=1\b/.test(location.search)&&!TU_DO&&khoaLapTrinh()){ history.replaceState(null,'',location.pathname); baoKhoa(); }
else if((/[?&]mau=1\b/.test(location.search)||GV_THAT)&&!TU_DO){ (async()=>{
  const giu=!GV_THAT&&ban.children.length>0;   // em đã có robot (sửa dở hôm trước / đã nộp): làm tiếp robot đó, không thay bằng robot mẫu
  if(!giu&&!datRobotMau()) return;
  history.replaceState(null,'',location.pathname);
  thongBao(giu?'Đã mở robot em đang làm. Muốn lấy lại robot hoàn chỉnh của bài thì bấm <b>🤖 Robot mẫu</b>. Đang mở sa bàn…':'Đã đặt robot hoàn chỉnh của bài lên Xưởng. Đang mở sa bàn…','ok');
  await new Promise(r=>setTimeout(r,400)); moSaBan(); })().catch(Z1.loi); }
})().catch(Z1.loi);
