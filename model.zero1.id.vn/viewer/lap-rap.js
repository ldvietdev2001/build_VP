/*
 * Bộ dựng hướng dẫn lắp 3D — dùng chung cho các mô hình VEX GO dựng từ FreeCAD (skill mo-hinh-3d-vex-go).
 * Lấy nguyên từ khuôn trang một file của skill, chỉ khác: đọc dữ liệu qua khung.js thay vì nhúng base64,
 * bỏ nút nâng (khuôn không dùng), thêm nhãn bước nổi khi ẩn bảng hướng dẫn.
 * Cần three.min.js + orbit-controls.js + khung.js nạp trước.
 *   model.json  — title, core, geoms, steps (items: g, pn, m, o, f, st, mt, bb…), phases, names, colors
 *   model.bin   — lưới 3D (gzip): với mỗi hình khối: vị trí float32 × 3, màu uint8 × 3 (đệm tới nc), chỉ số uint32
 */
(async function(){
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

// ---- state & UI ----
let cur=-1, fade=false, flyStart=0;
const panel=document.getElementById('panel');
const ease=t=>1-Math.pow(1-t,3);
function esc(s){return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));}
function count(pns){const m=new Map(); pns.forEach(pn=>m.set(pn,(m.get(pn)||0)+1)); return [...m];}
function partsHTML(pns){return count(pns).map(([pn,q])=>`<div class="pt" data-pn="${pn}"><img src="${THUMB[pn]}" alt=""><span class="q">×${q}</span><span class="n">${esc(MODEL.names[pn])}</span></div>`).join('');}
function subParts(S){return S.objs.length?Array(S.count||1).fill(S.objs[0].userData.pn):[];}
function renderPanel(){
  if(cur<0){
    const all=SUBS.flatMap(subParts);
    panel.innerHTML=`<div class="stepno">TỔNG QUAN</div><div class="steptitle">${MODEL.title}</div>
    <div class="intro"><p><b>${N} bước</b> chia thành ${PHASES.length} chặng. Bấm <b>BẮT ĐẦU LẮP ▶</b> (hoặc phím →).</p></div>
    <div class="need"><h4>TOÀN BỘ CHI TIẾT</h4>${partsHTML(all)}</div>`;
  } else {
    const S=SUBS[cur]; const ps=subParts(S);
    const isWire=typeof S.fly==='string';
    panel.innerHTML=`<div class="phase">CHẶNG ${S.phase+1} · ${esc(PHASES[S.phase])}</div>
    <div class="stepno">BƯỚC ${cur+1} <small>/ ${N}</small></div><div class="steptitle">${esc(S.title)}</div>
    ${ps.length?`<div class="need"><h4>CHI TIẾT CẦN</h4>${partsHTML(ps)}</div>`:''}
    ${isWire&&S.fly!=='test'&&CABLES[S.fly]?`<div class="need"><h4>THIẾT BỊ</h4>${partsHTML([CABLES[S.fly].pn])}</div>`:''}
    ${S.page?`<p class="note">Trang ${S.page} trong file PDF</p>`:''}
    ${isWire&&S.fly!=='test'?'<p class="note">Đường dây trên hình chỉ là minh hoạ.</p>':''}
`;
  }
  panel.querySelectorAll('.pt').forEach(el=>{
    el.addEventListener('mouseenter',()=>flashPn=el.dataset.pn);
    el.addEventListener('mouseleave',()=>flashPn=null);
    el.addEventListener('click',()=>{flashPn=el.dataset.pn;setTimeout(()=>flashPn=null,1400);});
  });
  panel.scrollTop=0;
}
let flashPn=null;
function shown(k){return cur<0 || k<=cur;}
function setStep(i){
  cur=Math.max(-1,Math.min(N-1,i));
  SUBS.forEach((s,k)=>s.objs.forEach(o=>{
    const u=o.userData; o.visible=shown(k); const mt=!!mounting(o,cur); u.isNew=k===cur||mt||(cur>=0&&focusObjs(SUBS[cur]).includes(o)); u.old=cur>=0&&k<cur&&!mt;
    u.mat.emissive.setRGB(0,0,0);
    if(u.isNew){u.edge.color.set(0xFF8232);} else {u.edge.color.set(0x3a3f47);}
    o.position.copy(basePos(o));
  }));
  ropeMeshes.forEach((m,r)=>{m.visible=shown(ropeOwner[r]);});
  Object.values(cableMeshes).forEach(m=>{m.visible=shown(m.userData.sub); m.material.color.set(m.userData.sub===cur?0xFF8232:0x2b2f36);});
  const canLift=cur<0||cur>=ROPE_DONE;
  if(!canLift){liftTarget=0;lift=0;pivot.rotation.y=0;updateRopes();}
  applyFade(); const ang=stepView()||0;
  flyStart=performance.now()+(ang>.35&&camAnim?camAnim.dur*.7:0);   // camera xoay nhiều thì chi tiết chờ rồi mới bay vào
  renderPanel(); renderNav();
  Z1.nhanBuoc(cur<0?'<b>TỔNG QUAN</b>':`<b>BƯỚC ${cur+1}</b>/${N} · ${esc(SUBS[cur].title)}`);
  document.getElementById('bPrev').disabled=cur<0;
  document.getElementById('bNext').textContent = cur<0?'BẮT ĐẦU LẮP ▶':(cur===N-1?'XONG ✓':'TIẾP ▶');
  try{history.replaceState(null,'',cur<0?location.pathname+location.search:'#buoc-'+(cur+1));}catch(e){}
}
function applyFade(){
  const fd=fade||(cur>=0&&SUBS[cur].xr);
  SUBS.forEach(s=>s.objs.forEach(o=>{const u=o.userData; const aw=cur>=0&&u.away&&!u.isNew, f=(fd&&u.old)||aw;
    u.mat.opacity=aw?.1:f?.3:1; u.mat.depthWrite=!f; u.edge.opacity=aw?.06:f?.18:(u.isNew?1:.55);}));
  ropeMeshes.forEach((m,r)=>{const f=fade&&ropeOwner[r]<cur; m.material.opacity=f?.3:1;});
  Object.values(cableMeshes).forEach(m=>{const f=fade&&m.userData.sub<cur; m.material.opacity=f?.3:1;});
  document.getElementById('bFade').classList.toggle('on',!!fd);
}
function renderNav(){
  const d=document.getElementById('dots'); d.innerHTML='';
  const ov=document.createElement('button'); ov.className='chip'+(cur<0?' cur':''); ov.textContent='★'; ov.title='Tổng quan'; ov.onclick=()=>setStep(-1); d.appendChild(ov);
  PHASES.forEach((p,pi)=>{
    const ks=SUBS.map((s,k)=>s.phase===pi?k:-1).filter(k=>k>=0);
    const b=document.createElement('button'); const curPh=cur>=0&&SUBS[cur].phase===pi;
    b.className='chip'+(curPh?' cur':(cur>Math.max(...ks)?' done':''));
    b.textContent=(pi+1)+'. '+p; b.title=ks.length+' bước';
    b.onclick=()=>setStep(ks[0]); d.appendChild(b);
  });
  const bar=document.getElementById('prog'); bar.style.width=((cur+1)/N*100)+'%';
  const cn=d.querySelector('.cur'); if(cn) cn.scrollIntoView({block:'nearest',inline:'center'});
}
document.getElementById('bPrev').onclick=()=>{if(cur>-1) setStep(cur-1);};
document.getElementById('bNext').onclick=()=>{if(cur<N-1) setStep(cur+1); else setStep(-1);};
document.getElementById('bReplay').onclick=()=>{const ang=stepView()||0; flyStart=performance.now()+(ang>.35&&camAnim?camAnim.dur*.7:0);};
document.getElementById('bFade').onclick=()=>{fade=!fade;applyFade();};
document.getElementById('bView').onclick=()=>stepView();
addEventListener('keydown',e=>{if(e.key==='ArrowRight')document.getElementById('bNext').click(); if(e.key==='ArrowLeft')document.getElementById('bPrev').click();});

function resize(){const r=canvas.parentElement.getBoundingClientRect(); renderer.setSize(r.width,r.height,false); camera.aspect=r.width/Math.max(1,r.height); camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(canvas.parentElement); resize();
goView(C0,fitDist(),true);
updateRopes();
const h=/^#buoc-(\d+)$/.exec(location.hash||''); setStep(h?(+h[1]-1):-1);
Z1.khung({onLayout:()=>{resize();stepView();}});   // khung đổi cỡ → căn lại góc nhìn
document.getElementById('loading').remove();

function tick(now){
  if(cur>=0){
    const S=SUBS[cur]; const fly=Array.isArray(S.fly)?new THREE.Vector3(...S.fly):null;
    const e=window.__hold!=null?window.__hold:ease(Math.min(1,Math.max(0,(now-flyStart)/800)));
    S.objs.forEach(o=>{const u=o.userData, f=u.fly||fly;
      if(f){o.position.copy(basePos(o)).addScaledVector(f,1-e);} u.mat.opacity=Math.min(1,.12+e);});
    movers(cur).forEach(o=>{o.position.lerpVectors(fromPos(o,cur),basePos(o),e);});
    S.ropes.forEach(r=>ropeMeshes[r].material.opacity=Math.min(1,.1+e));
    S.cables.forEach(m=>m.material.opacity=Math.min(1,.1+e));
    if(typeof S.fly==='string'&&CABLES[S.fly]){const pn=CABLES[S.fly].pn; if(!flashPn&&now-flyStart<2600) pulse(pn,now);}
  }
  SUBS.forEach(s=>s.objs.forEach(o=>{const u=o.userData; if(!(u.pulsing)) u.mat.emissive.setRGB(0,0,0); u.pulsing=false;}));
  if(flashPn) pulse(flashPn,now);
  if(Math.abs(lift-liftTarget)>.05){lift+=(liftTarget-lift)*.06; pivot.rotation.y=-lift*Math.PI/180; updateRopes();}
  if(camAnim){const t=Math.min(1,(now-camAnim.t0)/camAnim.dur),e=ease(t);
    const A=camAnim; controls.target.lerpVectors(A.ft,A.tt,e); camera.position.copy(controls.target).add(unsph(A.a.d+(A.b.d-A.a.d)*e,A.a.az+A.daz*e,A.a.el+(A.b.el-A.a.el)*e)); if(t>=1)camAnim=null;}
  if(DIEN.length) veDien();
  controls.update(); renderer.render(scene,camera); requestAnimationFrame(tick);
}
function pulse(pn,now){const ph=(Math.sin(now/120)+1)/2;
  SUBS.forEach(s=>s.objs.forEach(o=>{const u=o.userData; if(u.pn===pn&&o.visible){u.mat.emissive.setRGB(ph,.45*ph,.1*ph);u.pulsing=true;}}));}
requestAnimationFrame(tick);
window.__setCam=(t,p)=>{camAnim=null;controls.target.set(...t);camera.position.set(...p);};
window.__api={cam:()=>({dbg:window.__dbg,d:camera.position.distanceTo(controls.target),t:controls.target.toArray().map(Math.round),p:camera.position.toArray().map(Math.round),R,C0:C0.toArray().map(Math.round)}),fit:()=>{camAnim=null;goView(C0,fitDist(),true);},go:i=>setStep(i),thumb:THUMB,n:N,lift:a=>{liftTarget=a;lift=a;pivot.rotation.y=-a*Math.PI/180;updateRopes();},
  fade:f=>{fade=f;applyFade();},view:(t,p)=>{camAnim=null;controls.target.set(...t);camera.position.set(...p);},
  title:i=>SUBS[i].title, phase:i=>PHASES[SUBS[i].phase], skip:()=>{flyStart=-1e9;}};

})().catch(Z1.loi);
