/*
 * BÀI TẬP VỀ NHÀ — Tự lắp robot kéo thả (trang bai-tap.html trong thư mục mô hình).
 * Khay chi tiết bên trái, robot ở giữa: kéo chi tiết thả vào chỗ sáng cam. ?goi-y=bong|cham|khong · ?khay=chang|ca-bo
 * Phần dựng mô hình / camera giữ y như lap-rap.js.
 *
 * Bộ dựng hướng dẫn lắp 3D — dùng chung cho các mô hình VEX GO dựng từ FreeCAD (skill mo-hinh-3d-vex-go).
 * Lấy nguyên từ khuôn trang một file của skill, chỉ khác: đọc dữ liệu qua khung.js thay vì nhúng base64,
 * bỏ nút nâng (khuôn không dùng), thêm nhãn bước nổi khi ẩn bảng hướng dẫn.
 * Cần three.min.js + orbit-controls.js + khung.js nạp trước.
 *   model.json  — title, core, geoms, steps (items: g, pn, m, o, f, st, mt, bb…), phases, names, colors
 *   model.bin   — lưới 3D (gzip): với mỗi hình khối: vị trí float32 × 3, màu uint8 × 3 (đệm tới nc), chỉ số uint32
 */
(async function(){
// ---- tiến độ bài: Thử thách → Tự lắp robot → Lập trình, làm lần lượt, học sinh không chọn (luật chung: mohinh/homework.mjs) ----
// Trong trang làm bài của LMS: data-xong của trang cha (theo bài đã nộp, lam-bai.js cập nhật khi nhận kết quả); ngoài LMS: localStorage.
const TIEN_DO=(()=>{ const slug=(/\/btvn\/([a-z0-9-]+)\//.exec(location.pathname)||[])[1]||'', THU_TU=['trac-nghiem','tu-lap','lap-trinh'];
  let g=null; try{ g=window.parent!==window&&window.parent.document.getElementById('lam-bai'); }catch(e){}
  window.__khoaTen='z1-ten-hs'+(g&&g.dataset.em?'@'+g.dataset.em:'');   // tên em gõ ở màn mở đầu: nhớ riêng từng em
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
if(TIEN_DO.truoc('tu-lap')){ location.replace(TIEN_DO.truoc('tu-lap')); return; }   // chưa làm Thử thách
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
  const l=DD&&DD.loai(TEN_G[gi]), gon=l?DD.gonLuoi(geo,l):geo;
  return {geo:gon,edges:new THREE.EdgesGeometry(gon,35)};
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
      sub.add(new THREE.Mesh(g.geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55})));
      sub.add(new THREE.LineSegments(g.edges,new THREE.LineBasicMaterial({color:0x3a3f47,transparent:true,opacity:.5})));
      const m=it.m; new THREE.Matrix4().set(m[0],m[1],m[2],it.o[0], m[3],m[4],m[5],it.o[1], m[6],m[7],m[8],it.o[2], 0,0,0,1).decompose(sub.position,sub.quaternion,sub.scale); grp.add(sub);
      const l=DD&&DD.loai(MODEL.names[it.pn]); if(l){ sub.updateMatrix(); grp.add(DD.ve([{l,M:sub.matrix.clone()}],null).g); }});
    THUMB[it0.pn]=shot(grp); });
  r.dispose();
})();
const col=c=>new THREE.Color().setRGB(...MODEL.colors[c],THREE.SRGBColorSpace);
const PHASES=MODEL.phases, HINGE=[0,0], ROPES=[];
const pivot=new THREE.Group(); scene.add(pivot);
const SUBS=MODEL.steps.map(s=>({phase:s.phase,title:s.title,hints:s.hints,fly:s.fly,page:s.page,vd:s.vd,xr:s.xr,focus:s.focus||[],objs:[],ropes:[],cables:[],items:s.items,count:s.count}));
const N=SUBS.length;
// bước 3: bài có thiết bị điện tử → Lập trình (?mau=1: đặt robot vừa lắp lên Xưởng, mở sa bàn); không có → Lắp sáng tạo
const CO_THIET_BI=Object.values(MODEL.names).some(n=>/^(Brain|Motor|LED Bumper|Mắt|Eye|Nam châm)/.test(n||''));
const BUOC3=CO_THIET_BI?{url:'xuong-sang-tao.html?mau=1',ten:'LẬP TRÌNH'}:{url:'xuong-sang-tao.html',ten:'LẮP SÁNG TẠO'};
const EDGE_C=0x3a3f47;
SUBS.forEach((S,k)=>S.items.forEach(it=>{
  const g=geoms[it.g];
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.55,metalness:.05,transparent:true,opacity:1,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const grp=new THREE.Group(); grp.add(new THREE.Mesh(g.geo,mat));
  const e=new THREE.LineSegments(g.edges,new THREE.LineBasicMaterial({color:EDGE_C,transparent:true,opacity:.55})); grp.add(e);
  const m=it.m, M=new THREE.Matrix4().set(m[0],m[1],m[2],it.o[0], m[3],m[4],m[5],it.o[1], m[6],m[7],m[8],it.o[2], 0,0,0,1);
  M.decompose(grp.position,grp.quaternion,grp.scale);
  grp.updateMatrixWorld(true);
  const bb=it.bb&&!(DD&&DD.loai(MODEL.names[it.pn]))?new THREE.Box3(new THREE.Vector3(it.bb[0],it.bb[1],it.bb[2]),new THREE.Vector3(it.bb[3],it.bb[4],it.bb[5])):new THREE.Box3().setFromObject(grp);
  grp.userData={it,bb,home:grp.position.clone(),pn:it.pn,mat,edge:e.material,sub:k,fly:it.f?new THREE.Vector3(...it.f):null,stages:(it.st?(Array.isArray(it.st[0])?it.st:[[it.st,it.mt]]):[]).map(([o,i])=>({off:new THREE.Vector3(...o),at:i}))};   // cụm lắp rời: dời off cho tới bước ghép at (có thể nhiều chặng)
  scene.add(grp); S.objs.push(grp);
}));
const ALLOBJ=SUBS.flatMap(s=>s.objs);
// dây điện: tính một lần theo mô hình đã lắp xong; chưa có Brain (hoặc cụm còn lắp rời) thì chỉ vẽ đoạn dây ngắn theo thiết bị
const DIEN=[]; if(DD){
  const tb=ALLOBJ.map(o=>({o,l:DD.loai(MODEL.names[o.userData.pn])})).filter(x=>x.l), br=ALLOBJ.find(o=>DD.laBrain(MODEL.names[o.userData.pn]));
  const slug=(location.pathname.match(/rob\d\d-bai\d\d/)||[''])[0], C=DD.congBai(slug), dem={motor:0,den:0,nc:0};
  tb.forEach(x=>{ if(x.l.k in dem) x.cong=(C[x.l.k]||[])[dem[x.l.k]++]; });
  const vat=ALLOBJ.map(o=>({geo:o.children[0].geometry,M:o.matrixWorld,quay:DD.LA_QUAY.test(MODEL.names[o.userData.pn])}));
  const zSan=Math.min(...ALLOBJ.map(o=>o.userData.bb.min.z));
  if(tb.length){ const du=br?DD.ve(tb.map(x=>({l:x.l,M:x.o.matrixWorld,cong:x.cong})),br.matrixWorld,vat,zSan,true):null;
    tb.forEach((x,i)=>{ const ng=DD.ve([{l:x.l,M:new THREE.Matrix4()}],null,null,undefined,true).soi[0]; x.o.add(ng.g); if(du) scene.add(du.soi[i].g);
      DIEN.push({o:x.o,br,ngan:ng,dai:du&&du.soi[i].noi?du.soi[i]:null}); }); } }
function veDien(){ DIEN.forEach(d=>{ const yen=o=>o.position.distanceTo(o.userData.home)<.6; const dai=!!d.dai&&d.o.visible&&d.br.visible&&yen(d.o)&&yen(d.br);
    if(d.dai) d.dai.g.visible=dai; d.ngan.g.visible=!dai;
    const op=Math.min(d.o.userData.mat.opacity,d.dai&&dai?d.br.userData.mat.opacity:1); [d.ngan,d.dai].forEach(s=>{ if(s) [s.day,s.phich].forEach(m=>{ m.material.opacity=op; m.material.depthWrite=op>.5; }); }); }); }
const mounting=(o,k)=>o.userData.stages.find(s=>s.at===k);   // chặng dời kết thúc ở bước k (cụm đang được ghép)
const movers=k=>ALLOBJ.filter(o=>mounting(o,k));
const basePos=o=>{const u=o.userData,p=u.home.clone(); if(cur>=0){const s=u.stages.find(s=>cur<s.at); if(s) p.add(s.off);} return p;};
const fromPos=(o,k)=>o.userData.home.clone().add(mounting(o,k).off);   // vị trí trước khi ghép ở bước k
const ropeMeshes=[], ropeOwner=[], cableMeshes={}, CABLES={};
let lift=0, liftTarget=0; const LIFT_MAX=0;
function updateRopes(){}
const TEST=-1, ROPE_DONE=1e9;

// ---- camera ----
const box=new THREE.Box3(); SUBS.forEach(s=>s.objs.forEach(o=>box.union(o.userData.bb)));   // khung cả mô hình, không tính dây cáp
const C0=box.getCenter(new THREE.Vector3()); const R=box.getSize(new THREE.Vector3()).length()/2;
const _t=new THREE.Vector3(), _b=new THREE.Box3();
const boxAt=(o,pos)=>_b.copy(o.userData.bb).translate(_t.copy(pos).sub(o.userData.home));
const VIEWDIR=new THREE.Vector3(1,-1.25,.85).normalize();
let camAnim=null;
function fitDist(r=R){const fov=camera.fov*Math.PI/180; const asp=Math.min(camera.aspect,1.6); return r/Math.sin(Math.min(fov,fov*asp)/2)*0.92;}
const sph=v=>{const d=v.length(); return {d,az:Math.atan2(v.y,v.x),el:Math.asin(Math.max(-1,Math.min(1,v.z/d)))};};
const unsph=(d,az,el)=>new THREE.Vector3(Math.cos(el)*Math.cos(az),Math.cos(el)*Math.sin(az),Math.sin(el)).multiplyScalar(d);
// trả về góc camera phải xoay (rad) để phần bay vào chờ camera xoay xong
function goView(target,dist,instant=false,dir=VIEWDIR){
  const to={t:target.clone(),p:target.clone().add(dir.clone().normalize().multiplyScalar(dist))};
  if(instant){controls.target.copy(to.t);camera.position.copy(to.p);return 0;}
  const a=sph(camera.position.clone().sub(controls.target)), b=sph(to.p.clone().sub(to.t));
  let daz=b.az-a.az; while(daz>Math.PI)daz-=2*Math.PI; while(daz<-Math.PI)daz+=2*Math.PI;
  const ang=Math.hypot(daz*Math.cos((a.el+b.el)/2),b.el-a.el);
  camAnim={t0:performance.now(),dur:650+Math.min(700,ang*320),ft:controls.target.clone(),tt:to.t,a,b,daz};
  return ang;
}
const focusObjs=S=>S.focus.map(([si,ii])=>SUBS[si].objs[ii]);
function stepView(){
  if(cur<0||cur===TEST){SUBS.forEach(s=>s.objs.forEach(o=>o.userData.away=false)); applyFade();return goView(C0,fitDist());}
  const S=SUBS[cur]; const b=new THREE.Box3(), all=new THREE.Box3();
  const dir=S.vd?new THREE.Vector3(...S.vd):VIEWDIR;
  const mv=movers(cur);
  const fl=new THREE.Box3();
  [...S.objs,...mv].forEach(o=>{const u=o.userData, f=u.fly||(Array.isArray(S.fly)?_f.set(...S.fly):null);
    b.union(boxAt(o,basePos(o)));
    if(mounting(o,cur)) b.union(boxAt(o,fromPos(o,cur)));
    else if(f) fl.union(boxAt(o,_p.copy(basePos(o)).addScaledVector(f,.6)));});
  focusObjs(S).forEach(o=>b.union(boxAt(o,basePos(o))));
  if(b.isEmpty()) return 0;                    // bước chỉ có lời: giữ nguyên góc nhìn
  // khung = cụm đang lắp: các chi tiết đã hiện chạm nhau (từng chi tiết một) nối tới chi tiết mới;
  // cụm lắp rời, vật đặt riêng không bị kéo vào khung. Đường bay chỉ cộng vào sau, không dùng để nối.
  const seed=[b.clone()], rest=[]; SUBS.forEach((s,k)=>{if(k<=cur) s.objs.forEach(o=>{o.userData.away=false; if(!S.objs.includes(o)&&!mv.includes(o)) rest.push({o,x:boxAt(o,basePos(o)).clone()});});});
  for(let i=0;i<seed.length;i++){const g=seed[i].clone().expandByScalar(4);
    for(let j=rest.length-1;j>=0;j--) if(g.intersectsBox(rest[j].x)){seed.push(rest[j].x); rest.splice(j,1);}}
  seed.forEach(x=>all.union(x)); all.union(fl);
  // đang lắp một cụm rời (phần lớn mô hình không nối với cụm): làm mờ hẳn phần còn lại để không che, không rối
  const staged=S.objs.some(o=>basePos(o).distanceTo(o.userData.home)>1);   // chỉ khi chi tiết mới thuộc cụm đang lắp rời (đặt lệch chỗ)
  // chi tiết mới nằm trong cụm lắp rời: mờ toàn bộ phần còn lại; chi tiết mới ở đúng chỗ: chỉ mờ các cụm rời đang treo lệch chỗ
  // (cụm đang lắp nhỏ hơn phần còn lại và không chạm nó, vd con côn trùng đặt riêng: cũng mờ phần còn lại)
  const apart=seed.length<rest.length;
  rest.forEach(r=>{if(staged||apart||basePos(r.o).distanceTo(r.o.userData.home)>1) r.o.userData.away=true;});
  applyFade();
  const Cv=all.getCenter(new THREE.Vector3()), Rv=Math.max(70,all.getSize(new THREE.Vector3()).length()/2);
  const c=b.getCenter(new THREE.Vector3());
  // tâm hơi lệch về chi tiết mới, rồi lùi đủ xa để cả cụm (kể cả đường bay) nằm trọn trong khung
  const t=Cv.clone().lerp(c,.35); let rq=115;
  for(const x of [all.min.x,all.max.x]) for(const y of [all.min.y,all.max.y]) for(const z of [all.min.z,all.max.z]) rq=Math.max(rq,t.distanceTo(_p.set(x,y,z)));
  const d=fitDist(rq)*.9;
  return goView(t, d, false, dir);
}
const _p=new THREE.Vector3(), _f=new THREE.Vector3();

// ==== BÀI TẬP: LẮP GHÉP KÉO THẢ ====
// Bên trái: khay chi tiết. Ở giữa: robot đang lắp dở, chỗ cần lắp sáng cam.
// HS kéo đúng chi tiết thả vào đúng chỗ thì chi tiết lắp vào; sai thì bật về khay.
let cur=-1, fade=false, flyStart=0;
const panel=document.getElementById('panel'), mainEl=canvas.parentElement;
const ease=t=>1-Math.pow(1-t,3);
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
const QSP=new URLSearchParams(location.search);
const NAM2=/ROB 2\./.test(MODEL.title);
const GOI_Y=QSP.get('goi-y')||(NAM2?'cham':'bong');          // bong: bóng cam đúng hình · cham: chấm cam · khong
const KHAY=QSP.get('khay')||(NAM2?'ca-bo':'chang');           // chang: chi tiết của chặng đang lắp · ca-bo: cả bộ còn lại
const pnOf=o=>o.userData.pn;
// mỗi bước: các "chỗ lắp" = nhóm chi tiết cùng inst (1 chi tiết thật có thể gồm vài khối)
SUBS.forEach((S,k)=>{const m=new Map(); S.objs.forEach((o,i)=>{const key=S.items[i].inst??i; if(!m.has(key)) m.set(key,[]); m.get(key).push(o);});
  S.slots=[...m.values()].map(objs=>({objs,pn:pnOf(objs[0]),done:false}));
  S.tuDong=!S.objs.length||typeof S.fly==='string'||S.objs.some(o=>o.userData.stages.length)||movers(k).length>0;});
let pham=[0,N-1];          // khoảng bước đang làm (cả robot hoặc một chặng)
let tenHS='', t0=0, tKet=0, sai=0, goiY=0, keoDung=0;

// ---- trạng thái 3D ----
function shown(k){return cur<0||k<=cur;}
const cham=[];   // chấm cam cho chế độ Năm 2
function datCham(){cham.forEach(m=>scene.remove(m)); cham.length=0;
  if(cur<0||GOI_Y!=='cham') return;
  SUBS[cur].slots.filter(s=>!s.done).forEach(s=>{const m=new THREE.Mesh(new THREE.SphereGeometry(3.5,20,14),new THREE.MeshBasicMaterial({color:0xFF8232,transparent:true,depthTest:false}));
    m.renderOrder=10; m.position.copy(tamCho(s)); scene.add(m); cham.push(m);});}
function tamCho(s){const b=new THREE.Box3(); s.objs.forEach(o=>b.union(boxAt(o,basePos(o)))); return b.getCenter(new THREE.Vector3());}
function setStep(i){
  cur=Math.max(-1,Math.min(N-1,i));
  SUBS.forEach((s,k)=>s.objs.forEach(o=>{
    const u=o.userData, mt=!!mounting(o,cur);
    const slot=k===cur&&!s.tuDong?s.slots.find(sl=>sl.objs.includes(o)):null;
    u.ghost=!!slot&&!slot.done&&GOI_Y==='bong';
    o.visible=shown(k)&&(!slot||slot.done||u.ghost);
    u.isNew=k===cur||mt; u.old=cur>=0&&k<cur&&!mt; u.anim=null;
    u.mat.emissive.setRGB(0,0,0); u.edge.color.set(u.isNew?0xFF8232:0x3a3f47);
    o.position.copy(basePos(o));
  }));
  applyFade(); stepView(); datCham();
  if(cur>=0&&SUBS[cur].tuDong){ flyStart=performance.now()+300; SUBS[cur].objs.forEach(o=>o.userData.anim=flyStart); }
}
function applyFade(){
  SUBS.forEach(s=>s.objs.forEach(o=>{const u=o.userData; const aw=cur>=0&&u.away&&!u.isNew, f=(fade&&u.old)||aw;
    u.mat.opacity=aw?.1:f?.3:1; u.mat.depthWrite=!f; u.edge.opacity=aw?.06:f?.18:(u.isNew?1:.55);
    if(u.ghost){u.mat.opacity=.2; u.mat.depthWrite=false; u.edge.opacity=.9;}}));
  document.getElementById('bFade').classList.toggle('on',!!fade);
}

// ---- khay chi tiết ----
function khayDS(){   // [pn, số còn lại]
  const tu=KHAY==='chang'?Math.max(pham[0],SUBS.findIndex(s=>s.phase===SUBS[cur].phase)):pham[0];
  const den=KHAY==='chang'?Math.min(pham[1],SUBS.map(s=>s.phase).lastIndexOf(SUBS[cur].phase)):pham[1];
  const m=new Map();
  for(let k=tu;k<=den;k++){const S=SUBS[k]; if(S.tuDong) continue; S.slots.forEach(s=>{if(!s.done) m.set(s.pn,(m.get(s.pn)||0)+1);});}
  return [...m].sort((a,b)=>MODEL.names[a[0]].localeCompare(MODEL.names[b[0]],'vi'));
}
function veKhay(){
  const el=document.getElementById('khay'); if(!el) return;
  el.innerHTML=khayDS().map(([pn,q])=>`<div class="kh" data-pn="${pn}" title="${esc(MODEL.names[pn])}"><img src="${THUMB[pn]}" alt="" draggable="false"><span class="n">${esc(MODEL.names[pn])}</span><span class="q">×${q}</span></div>`).join('');
  el.querySelectorAll('.kh').forEach(k=>k.addEventListener('pointerdown',batDauKeo));
}
function thongBao(html,loai=''){const t=document.getElementById('tb'); if(t){t.className='bt-tb '+loai; t.innerHTML=html;}}

// ---- kéo thả ----
let keo=null;
const anhKeo=document.createElement('div'); anhKeo.className='keo'; document.body.appendChild(anhKeo);
function manHinh(v){const r=canvas.getBoundingClientRect(), p=v.clone().project(camera); return {x:r.left+(p.x+1)/2*r.width, y:r.top+(1-p.y)/2*r.height, z:p.z};}
function choGanNhat(x,y){
  if(cur<0||SUBS[cur].tuDong) return null;
  let best=null, bd=1e9;
  SUBS[cur].slots.forEach(s=>{if(s.done) return; const p=manHinh(tamCho(s)); const d=Math.hypot(p.x-x,p.y-y); if(d<bd){bd=d;best=s;}});
  return best?{s:best,d:bd}:null;
}
const BAN_KINH=()=>Math.max(70,Math.min(canvas.clientWidth,canvas.clientHeight)*.12);
function batDauKeo(e){
  if(cur<0||SUBS[cur].tuDong) return;
  e.preventDefault();
  const pn=e.currentTarget.dataset.pn;
  keo={pn,el:e.currentTarget,id:e.pointerId};
  anhKeo.innerHTML=`<img src="${THUMB[pn]}" alt="">`; anhKeo.style.display='block'; diChuyen(e);
  controls.enabled=false; e.currentTarget.classList.add('dang');
  addEventListener('pointermove',diChuyen); addEventListener('pointerup',tha); addEventListener('pointercancel',huy);
}
let sangCho=null;
function diChuyen(e){
  if(!keo||e.pointerId!==keo.id) return;
  anhKeo.style.left=e.clientX+'px'; anhKeo.style.top=e.clientY+'px';
  const g=choGanNhat(e.clientX,e.clientY); sangCho=g&&g.d<BAN_KINH()?g.s:null;
  anhKeo.classList.toggle('gan',!!sangCho);
}
function ketThucKeo(){
  removeEventListener('pointermove',diChuyen); removeEventListener('pointerup',tha); removeEventListener('pointercancel',huy);
  anhKeo.style.display='none'; controls.enabled=true; if(keo) keo.el.classList.remove('dang'); keo=null; sangCho=null;
}
function huy(){ketThucKeo();}
function tha(e){
  if(!keo||e.pointerId!==keo.id) return;
  const pn=keo.pn, r=canvas.getBoundingClientRect();
  const trongKhung=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
  const g=choGanNhat(e.clientX,e.clientY);
  const el=keo.el; ketThucKeo();
  if(!trongKhung) return;
  const canPn=SUBS[cur].slots.filter(s=>!s.done).map(s=>s.pn);
  if(g&&g.d<BAN_KINH()&&g.s.pn===pn){ lap(g.s); return; }
  if(!canPn.includes(pn)){ sai++; nay(el); thongBao(`<b class="no">Chưa phải chi tiết này!</b> ${esc(MODEL.names[pn])} chưa đến lượt lắp. Nhìn kỹ ${GOI_Y==='bong'?'bóng cam':'chỗ cần lắp'} rồi tìm chi tiết khác nhé.`,'no'); veThongKe(); return; }
  // đúng chi tiết nhưng thả xa: gắn vào chỗ gần nhất cùng loại nếu thả không quá xa, không thì nhắc
  const cung=SUBS[cur].slots.filter(s=>!s.done&&s.pn===pn).map(s=>({s,d:(p=>Math.hypot(p.x-e.clientX,p.y-e.clientY))(manHinh(tamCho(s)))})).sort((a,b)=>a.d-b.d)[0];
  if(cung&&cung.d<BAN_KINH()*1.8){ lap(cung.s); return; }
  thongBao(`<b class="ok">Đúng chi tiết rồi!</b> Kéo lại và thả <b>gần chỗ sáng cam</b> hơn nhé.`,'');
}
function nay(el){el.animate([{transform:'translateX(0)'},{transform:'translateX(-8px)'},{transform:'translateX(8px)'},{transform:'translateX(0)'}],{duration:280});}
function lap(s){
  keoDung++; s.done=true;
  const now=performance.now();
  s.objs.forEach(o=>{const u=o.userData; u.ghost=false; o.visible=true; u.mat.depthWrite=true; u.anim=now;});
  applyFade(); datCham();
  const S=SUBS[cur], con=S.slots.filter(x=>!x.done).length;
  thongBao(con?`<b class="ok">Khớp rồi! 👍</b> Còn ${con} chi tiết nữa ở bước này.`:`<b class="ok">${['Tuyệt!','Chính xác!','Giỏi quá!','Chuẩn luôn!'][keoDung%4]} 🎉</b>`,'ok');
  veKhay(); veThongKe();
  if(!con) setTimeout(()=>{ if(SUBS[cur]===S) buocTiep(); },900);
}
function goiY_(){
  if(cur<0||SUBS[cur].tuDong) return;
  const s=SUBS[cur].slots.find(x=>!x.done); if(!s) return;
  goiY++; veThongKe();
  const el=document.querySelector(`.kh[data-pn="${s.pn}"]`);
  if(el){el.scrollIntoView({block:'nearest'}); el.classList.add('goiy'); setTimeout(()=>el.classList.remove('goiy'),2200);}
  thongBao(`💡 Tìm <b>${esc(MODEL.names[s.pn])}</b> trong khay.`,'');
}

// ---- luồng bài ----
function buocTiep(){
  let k=cur+1;
  if(k>pham[1]){ manKetQua(); return; }
  setStep(k); manBuoc();
}
function manBuoc(){
  const S=SUBS[cur], soBuoc=pham[1]-pham[0]+1, thu=cur-pham[0]+1;
  panel.innerHTML=`<div class="phase">CHẶNG ${S.phase+1} · ${esc(PHASES[S.phase])}</div>
  <div class="lg-dau"><div class="stepno">BƯỚC ${thu} <small>/ ${soBuoc}</small></div><button class="lg-goiy" id="bGoiY" ${S.tuDong?'disabled':''}>💡 Gợi ý</button></div>
  <p class="bt-goi">${S.tuDong?'Bước này robot tự lắp, em xem nhé.':GOI_Y==='bong'?'Kéo chi tiết có hình giống <b style="color:#FF8232">bóng cam</b> rồi thả vào đúng chỗ đó.':GOI_Y==='cham'?'Kéo đúng chi tiết thả vào <b style="color:#FF8232">chấm cam</b>. Xoay robot để nhìn rõ.':'Tìm chỗ còn trống, kéo đúng chi tiết thả vào.'}</p>
  <div class="bt-tb" id="tb"></div>
  <h4 class="lg-h">KHAY CHI TIẾT</h4>
  <div class="khay" id="khay"></div>
  <div class="lg-tk" id="tk"></div>`;
  document.getElementById('bGoiY').onclick=goiY_;
  veKhay(); veThongKe(); renderNav();
  const bN=document.getElementById('bNext');
  if(S.tuDong){ bN.disabled=false; bN.textContent='TIẾP ▶'; thongBao('▶ Xem chi tiết lắp vào, rồi bấm <b>TIẾP</b>.',''); }
  else { bN.disabled=true; bN.textContent='KÉO ĐỂ LẮP'; }
  Z1.nhanBuoc(`<b>BƯỚC ${thu}</b>/${soBuoc} · ${S.tuDong?'Tự lắp':'Kéo chi tiết vào chỗ sáng cam'}`);
}
function veThongKe(){const el=document.getElementById('tk'); if(el) el.innerHTML=`Lắp đúng: <b>${keoDung}</b> · Thả sai: <b>${sai}</b> · Gợi ý: <b>${goiY}</b>`;}
function soSao(){const tong=keoDung||1, loi=sai+goiY; return loi<=tong*.1?3:loi<=tong*.3?2:1;}
function maHoanThanh(){
  const bai=(MODEL.title.match(/ROB (\d)\.(\d).*?Bài (\d+)/)||[]).slice(1).join('');
  const sec=Math.round((tKet-t0)/1000), ph=pham[0]===0&&pham[1]===N-1?'A':String(SUBS[pham[0]].phase+1);
  let h=0; for(const c of [bai,ph,keoDung,sai,goiY,sec,tenHS.toLowerCase()].join('|')) h=(h*31+c.charCodeAt(0))>>>0;
  return `${bai}${ph}-${soSao()}${sai}-${sec.toString(36).toUpperCase()}-${(h%1296).toString(36).toUpperCase().padStart(2,'0')}`;
}
function manBatDau(){ tKet=0;
  setStep(-1);
  panel.innerHTML=`<div class="phase">BÀI TẬP VỀ NHÀ</div>
  <div class="steptitle">TỰ LẮP ROBOT</div><div class="stepno" style="font-size:22px">${esc(MODEL.title)}</div>
  <div class="intro"><p>Em tự lắp robot trên máy: <b>kéo chi tiết từ khay bên ${innerWidth>900?'trái':'dưới'}</b> rồi <b>thả vào chỗ sáng cam</b> trên robot. Đúng chỗ, chi tiết sẽ lắp vào.</p>
  <p>Kẹt thì bấm <b>💡 Gợi ý</b>. Ít thả sai, ít gợi ý thì được nhiều sao.</p></div>
  <label class="bt-ten">Tên của em<input id="ten" maxlength="40" placeholder="VD: Minh Anh – lớp 2A" autocomplete="off"></label>
  <h4 class="lg-h">EM MUỐN LẮP</h4>
  <div class="lg-pham"><button class="lg-p on" data-p="-1">Cả robot · ${SUBS.filter(s=>!s.tuDong).length} bước</button>${PHASES.map((p,i)=>{const ks=SUBS.map((s,k)=>s.phase===i?k:-1).filter(k=>k>=0); return `<button class="lg-p" data-p="${i}">${i+1}. ${esc(p)} · ${ks.length}</button>`;}).join('')}</div>
  <div class="warnbox">Bước 2/3. Lắp xong <b>cả robot</b> em sang ngay <b>${CO_THIET_BI?'Lập trình':'Lắp sáng tạo'}</b>.</div>`;
  try{document.getElementById('ten').value=localStorage.getItem(window.__khoaTen)||'';}catch(e){}
  panel.querySelectorAll('.lg-p').forEach(b=>b.onclick=()=>{panel.querySelectorAll('.lg-p').forEach(x=>x.classList.toggle('on',x===b));});
  renderNav();
  const bN=document.getElementById('bNext'); bN.disabled=false; bN.textContent='BẮT ĐẦU ▶'; bN.style.cssText='';
}
function batDau(){
  const t=document.getElementById('ten'); tenHS=(t&&t.value.trim())||''; try{localStorage.setItem(window.__khoaTen,tenHS);}catch(e){}
  const p=+(panel.querySelector('.lg-p.on')||{dataset:{p:-1}}).dataset.p;
  pham=p<0?[0,N-1]:[SUBS.findIndex(s=>s.phase===p),SUBS.map(s=>s.phase).lastIndexOf(p)];
  SUBS.forEach(S=>S.slots.forEach(s=>s.done=false)); sai=goiY=keoDung=0; t0=Date.now(); tKet=0;
  setStep(pham[0]); manBuoc();
}
function manKetQua(){
  tKet=Date.now(); const sec=Math.round((tKet-t0)/1000), sao=soSao(), caRobot=pham[0]===0&&pham[1]===N-1;
  if(caRobot) TIEN_DO.danhDau('tu-lap');
  SUBS.forEach(S=>S.objs.forEach(o=>o.userData.ghost=false)); setStep(-1);
  const loi=sao===3?'Xuất sắc! Em lắp robot như một kỹ sư thật!':sao===2?'Rất tốt! Em đã lắp xong robot.':'Hoàn thành rồi! Lần sau cố gắng ít thả sai hơn nhé.';
  panel.innerHTML=`<div class="phase">KẾT QUẢ</div><div class="steptitle">${esc(loi)}</div>
  <div class="lg-sao">${'★'.repeat(sao)}<i>${'★'.repeat(3-sao)}</i></div>
  ${caRobot&&CO_THIET_BI?`<a class="nav" href="xuong-sang-tao.html?mau=1" style="display:block;margin:10px 0 12px;padding:12px 10px;text-align:center;background:#FF8232;border-color:#FF8232;color:#fff;font-size:17px;line-height:1.25" title="Đưa robot vừa lắp ra sa bàn, lập trình bằng khối lệnh như VEXcode GO">▶ LẬP TRÌNH ROBOT<br><small style="font:600 12px 'Open Sans',Arial;opacity:.95">chạy thử trên sa bàn — khối lệnh như VEXcode GO</small></a>`:caRobot?'':'<p class="warnbox">Em vừa luyện một chặng. Lắp <b>cả robot</b> từ đầu đến cuối thì bài mới được tính và bước tiếp theo mới mở.</p>'}
  <div class="bt-kq"><div><b>${keoDung}</b><small>chi tiết lắp đúng</small></div><div><b>${sai}</b><small>lần thả sai</small></div><div><b>${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}</b><small>phút</small></div></div>
  ${tenHS?`<p class="bt-goi">Học sinh: <b>${esc(tenHS)}</b> · Gợi ý: ${goiY} lần</p>`:''}
  <div class="bt-ma"><small>MÃ HOÀN THÀNH — gửi cho thầy cô</small><b>${maHoanThanh()}</b></div>
  <div class="bt-nut"><button class="nav ghost" id="bLai">↻ Lắp lại</button></div>`;
  renderNav(); const bN=document.getElementById('bNext'); bN.disabled=false; bN.textContent='↻ LẮP CẢ ROBOT'; bN.style.cssText=caRobot?'background:#FF8232;border-color:#FF8232;color:#fff':'';
  const dung=caRobot?TIEN_DO.tuSang(bN,'TIẾP: '+BUOC3.ten+' ▶',BUOC3.url):()=>{};
  document.getElementById('bLai').onclick=()=>{ dung(); bN.style.cssText=''; manBatDau(); };
  Z1.nhanBuoc(`<b>XONG</b> · ${'★'.repeat(sao)}`);
  // chỉ lắp xong cả robot mới nộp — kết quả một chặng không thay bài đã nộp
  if(caRobot) guiKetQua('tu-lap',`Tự lắp robot: ${sao}/3★ · ${keoDung} chi tiết đúng · ${sai} lần thả sai · ${goiY} gợi ý · ${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`,sao,3,sec);
}
// Bản Zero1: trang nằm trong khung của app Zero1 Homework → báo kết quả để app tự nộp + tính điểm tự chấm (docs/robotics-homework.md §5, §10.2).
// Mở trực tiếp thì không gửi gì.
function guiKetQua(hd,tomTat,sao,saoMax,giay){
  try{ if(window.parent!==window) window.parent.postMessage({type:'zero1-btvn',activity:hd,title:MODEL.title,code:maHoanThanh(),summary:tomTat,stars:sao,maxStars:saoMax,seconds:giay},location.origin); }catch(e){}
}
function renderNav(){
  const d=document.getElementById('dots'); d.innerHTML='';
  PHASES.forEach((p,pi)=>{const ks=SUBS.map((s,k)=>s.phase===pi?k:-1).filter(k=>k>=0&&k>=pham[0]&&k<=pham[1]); if(!ks.length) return;
    const b=document.createElement('span'); const curPh=cur>=0&&SUBS[cur].phase===pi;
    b.className='chip'+(curPh?' cur':(cur>Math.max(...ks)?' done':'')); b.textContent=(pi+1)+'. '+p; d.appendChild(b);});
  const tong=pham[1]-pham[0]+1; document.getElementById('prog').style.width=(cur<0?0:(cur-pham[0]+(cur>=0&&SUBS[cur].slots.every(s=>s.done)&&!SUBS[cur].tuDong?1:0))/tong*100)+'%';
  const cn=d.querySelector('.cur'); if(cn) cn.scrollIntoView({block:'nearest',inline:'center'});
  document.getElementById('bPrev').hidden=true;
}
// lắp cả robot xong thì nút này do TIEN_DO.tuSang giữ (sang bước 3); luyện một chặng xong thì về màn bắt đầu
document.getElementById('bNext').onclick=()=>{ if(tKet&&cur<0){ manBatDau(); return; } if(cur<0) batDau(); else if(SUBS[cur].tuDong||SUBS[cur].slots.every(s=>s.done)) buocTiep(); };
document.getElementById('bReplay').onclick=()=>{stepView(); if(cur>=0) {const now=performance.now(); SUBS[cur].objs.forEach(o=>{if(o.visible&&!o.userData.ghost) o.userData.anim=now;});}};
document.getElementById('bFade').onclick=()=>{fade=!fade;applyFade();};
document.getElementById('bView').onclick=()=>stepView();
let flashPn=null;

function resize(){const r=canvas.parentElement.getBoundingClientRect(); renderer.setSize(r.width,r.height,false); camera.aspect=r.width/Math.max(1,r.height); camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(canvas.parentElement); resize();
goView(C0,fitDist(),true);
manBatDau();
Z1.khung({onLayout:()=>{resize();stepView();}});
document.getElementById('loading').remove();

function tick(now){
  if(cur>=0){
    const S=SUBS[cur], fl=Array.isArray(S.fly)?new THREE.Vector3(...S.fly):null;
    S.objs.forEach(o=>{const u=o.userData; if(u.anim==null||u.ghost) return;
      const e=ease(Math.min(1,Math.max(0,(now-u.anim)/750))), f=u.fly||fl;
      if(mounting(o,cur)) o.position.lerpVectors(fromPos(o,cur),basePos(o),e);
      else if(f) o.position.copy(basePos(o)).addScaledVector(f,1-e);
      u.mat.opacity=Math.min(1,.12+e); if(e>=1) u.anim=null;});
    movers(cur).forEach(o=>{const u=o.userData; if(u.anim==null) u.anim=flyStart; const e=ease(Math.min(1,Math.max(0,(now-u.anim)/750))); o.position.lerpVectors(fromPos(o,cur),basePos(o),e);});
  }
  SUBS.forEach(s=>s.objs.forEach(o=>{const u=o.userData; if(!u.pulsing) u.mat.emissive.setRGB(0,0,0); u.pulsing=false;}));
  const ph=(Math.sin(now/260)+1)/2;
  if(cur>=0) SUBS[cur].objs.forEach(o=>{const u=o.userData; if(u.ghost){u.mat.opacity=.12+.22*ph; u.mat.emissive.setRGB(.9*ph,.4*ph,.1*ph); u.pulsing=true;}});
  cham.forEach(m=>{m.material.opacity=.45+.55*ph; m.scale.setScalar(.8+.5*ph);});
  if(sangCho){ sangCho.objs.forEach(o=>{const u=o.userData; u.mat.emissive.setRGB(.2,.9,.4); if(u.ghost) u.mat.opacity=.55; u.pulsing=true;});
    const i=SUBS[cur].slots.filter(s=>!s.done).indexOf(sangCho); if(cham[i]) cham[i].material.color.set(0x23B26D); }
  else cham.forEach(m=>m.material.color.set(0xFF8232));
  if(camAnim){const t=Math.min(1,(now-camAnim.t0)/camAnim.dur),e=ease(t);
    const A=camAnim; controls.target.lerpVectors(A.ft,A.tt,e); camera.position.copy(controls.target).add(unsph(A.a.d+(A.b.d-A.a.d)*e,A.a.az+A.daz*e,A.a.el+(A.b.el-A.a.el)*e)); if(t>=1)camAnim=null;}
  if(DIEN.length) veDien();
  controls.update(); renderer.render(scene,camera); requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
window.__api={step:()=>cur,slots:()=>cur>=0?SUBS[cur].slots.map(s=>({pn:s.pn,done:s.done,p:manHinh(tamCho(s))})):[],tudong:()=>cur>=0&&SUBS[cur].tuDong,n:N,
  lap:()=>{const s=SUBS[cur].slots.find(x=>!x.done); if(s) lap(s);}, ket:()=>manKetQua()};

})().catch(Z1.loi);
