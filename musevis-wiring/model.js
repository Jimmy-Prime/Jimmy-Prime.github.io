// Three.js r160, local subset. All model coordinates are in mm, +Z faces the viewer.
(() => {
  const T = window.MVThree;
  const byId = id => document.getElementById(id);
  const canvas = byId('assembly');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
  } catch {
    byId('viewer').hidden = true;
    byId('fallback').hidden = false;
    return;
  }
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-400,400,250,-250,1,3000);
  const frame = new T.Group();
  scene.add(frame, new T.HemisphereLight(0xf1faff,0x8499b0,1.6));
  for (const [x,y,z] of [[3,5,4],[-4,2,-4]]) {
    const lamp = new T.DirectionalLight(0xffffff,2);
    lamp.position.set(x,y,z);
    scene.add(lamp);
  }
  const columns = Array.from({length:14},(_,i)=>45*(i-6.5));
  const holes = columns.slice(1).map(x=>x-22.5);
  const plate = 8, pitch = 50/3;
  // Round each absolute center, so the error does not accumulate.
  const centers = Array.from({length:20},(_,i)=>Math.round(i*pitch));
  const height = centers[19]+plate;
  const steel = new T.MeshPhongMaterial({color:0xb2bbc3, specular:0xffffff, shininess:30});
  const board = new T.MeshPhongMaterial({color:0x38444c});
  const glass = new T.MeshPhongMaterial({color:0xb5d7e1,transparent:true,opacity:.18,depthWrite:false,
    specular:0xffffff,shininess:65,side:T.DoubleSide});
  const edge = new T.MeshBasicMaterial({color:0xc3e1e7,transparent:true,opacity:.34,depthWrite:false});
  const rows = [], bars = [], leds = [];
  function mesh(parent,geo,material,x,y,z) {
    const obj = new T.Mesh(geo,material);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  // Laser-cut outline. The short spacers terminate inside the two outer grooves.
  function outline(depth=plate) {
    const short = depth!==plate;
    const shape = new T.Shape(), half = short ? 297.5 : 312.5;
    const front = short ? 15 : -25;
    shape.moveTo(-half,front);
    for (const x of columns) {
      if (x-5 > -half) shape.lineTo(x-5,25);
      shape.lineTo(x-5,22.5);
      shape.lineTo(x+5,22.5);
      if (x+5 < half) shape.lineTo(x+5,25);
    }
    shape.lineTo(half,front);
    if (!short) for (const x of [...holes].reverse()) {
      shape.lineTo(x+2.5,front);
      shape.lineTo(x+2.5,15);
      shape.lineTo(x-2.5,15);
      shape.lineTo(x-2.5,front);
    }
    shape.closePath();
    for (const x of holes) {
      const hole = new T.Path();
      hole.absarc(x,20,3,0,Math.PI*2,true);
      shape.holes.push(hole);
    }
    return new T.ExtrudeGeometry(shape,{depth,curveSegments:12,bevelEnabled:false})
      .rotateX(-Math.PI/2);
  }
  const full = outline(), four = outline(4), five = outline(5);
  const face = new T.BoxGeometry(39.8,plate-.65,.22);
  const chip = new T.BoxGeometry(5,5,1.6);
  const line = new T.BoxGeometry(40,.45,.4);
  const guide = new T.BoxGeometry(39.6,plate-.8,46);
  const glow = columns.map((_,c)=>new T.MeshBasicMaterial({
    color:new T.Color().setHSL(c/13*.75,.76,.58,T.SRGBColorSpace),
    transparent:true,opacity:.4,depthWrite:false
  }));
  for(let r=0;r<20;r++) {
    const layer = new T.Group();
    frame.add(layer);
    rows.push(layer);
    mesh(layer,full,glass,0,0,0);
    if(r<19) {
      layer.userData.lower=mesh(layer,four,glass,0,plate,0);
      layer.userData.upper=mesh(layer,centers[r+1]-centers[r]===17 ? five : four,glass,0,plate+4,0);
    }
    columns.forEach((x,c)=>{
      const mat = new T.MeshBasicMaterial({color:0xffffff});
      const pane = mesh(layer,face,mat,x,plate/2,25);
      mesh(layer,line,edge,x,plate-.22,25.12);
      const pixel = mesh(layer,chip,new T.MeshBasicMaterial(),x,plate/2,-23.32);
      const beam = mesh(layer,guide,glow[c],x,plate/2,1.8);
      leds.push({pane,pixel,beam,c,r});
    });
  }
  const strip = new T.BoxGeometry(10,20*pitch,.65);
  columns.forEach(x=>bars.push(mesh(frame,strip,board,x,0,-24.5)));
  const rods = new T.Group();
  frame.add(rods);
  const rod = new T.CylinderGeometry(2.5,2.5,400,20);
  const hex = new T.CylinderGeometry(5,5,5,6);
  const cap = new T.SphereGeometry(4,18,10,0,Math.PI*2,0,Math.PI/2);
  holes.forEach(x=>{
    mesh(rods,rod,steel,x,-200,-20);
    mesh(rods,hex,steel,x,-1.5,-20);
    mesh(rods,cap,steel,x,1,-20);
  });
  // Slim wall-hugging 2040+2020 aluminum extrusion base (660 x 110 x 80 mm) + 8 mm acrylic adapter plate.
  const base = new T.Group();
  frame.add(base);
  const alu = new T.MeshPhongMaterial({color:0x272e35, specular:0x8fa1b3, shininess:45});
  const slotMat = new T.MeshPhongMaterial({color:0x12161a, shininess:10});
  const bracketMat = new T.MeshPhongMaterial({color:0x667482, specular:0xd8e2ec, shininess:35});
  const padMat = new T.MeshPhongMaterial({color:0x15181b, shininess:8});
  const adapterMat = new T.MeshPhongMaterial({color:0xb5d7e1, transparent:true, opacity:.34, depthWrite:false,
    specular:0xffffff, shininess:70, side:T.DoubleSide});

  // 8 mm acrylic adapter plate: 660 x 72 mm (Z in [-30, +42] -> shape Y in [-42, +30]), 14 open rear notches (R3).
  const adp = new T.Shape();
  adp.moveTo(-326,-42);
  adp.lineTo(326,-42);
  adp.absarc(326,-38,4,-Math.PI/2,0,false);
  adp.lineTo(330,26);
  adp.absarc(326,26,4,0,Math.PI/2,false);
  for (const x of [...columns].reverse()) {
    adp.lineTo(x+7,30);
    adp.lineTo(x+7,17);
    adp.absarc(x+4,17,3,0,-Math.PI/2,true);
    adp.lineTo(x-4,14);
    adp.absarc(x-4,17,3,-Math.PI/2,-Math.PI,true);
    adp.lineTo(x-7,30);
  }
  adp.lineTo(-326,30);
  adp.absarc(-326,26,4,Math.PI/2,Math.PI,false);
  adp.lineTo(-330,-38);
  adp.absarc(-326,-38,4,Math.PI,Math.PI*1.5,false);
  adp.closePath();
  for (const x of holes) {
    const bore = new T.Path();
    bore.absarc(x,20,3,0,Math.PI*2,true);
    adp.holes.push(bore);
  }
  const mountPts = [[-320,32],[-180,32],[0,32],[180,32],[320,32],[-320,12],[320,12]];
  for (const [x,z] of mountPts) {
    const mh = new T.Path();
    mh.absarc(x,-z,2.75,0,Math.PI*2,true);
    adp.holes.push(mh);
  }
  const adpGeo = new T.ExtrudeGeometry(adp,{depth:8,curveSegments:12,bevelEnabled:false}).rotateX(-Math.PI/2);
  mesh(base,adpGeo,adapterMat,0,-8,0);

  // 13x OD16 fender washers + M5 nyloc nuts directly underneath the 8 mm adapter plate (zero pinch).
  const fender = new T.CylinderGeometry(8,8,1.5,20);
  for (const x of holes) {
    mesh(base,fender,steel,x,-8.75,-20);
    mesh(base,hex,steel,x,-12,-20);
  }

  // 7x M5x14 socket-head bolts + washers fastening the adapter plate outside the stack footprint.
  const m5Washer = new T.CylinderGeometry(5,5,1,16);
  const m5Head = new T.CylinderGeometry(4.25,4.25,3,16);
  for (const [x,z] of mountPts) {
    mesh(base,m5Washer,steel,x,0.5,z);
    mesh(base,m5Head,steel,x,2.5,z);
  }

  // 2040 flat top beam (660 x 20 x 40 mm), 2x 2040 posts (40 mm), 2020 bottom tie rail (620 mm), 2x 2020 feet (110 mm).
  mesh(base,new T.BoxGeometry(660,20,40),alu,0,-18,22);
  mesh(base,new T.BoxGeometry(660,5,0.6),slotMat,0,-18,42.1);
  mesh(base,new T.BoxGeometry(660,5,0.6),slotMat,0,-18,1.9);
  mesh(base,new T.BoxGeometry(620,20,20),alu,0,-78,32);
  mesh(base,new T.BoxGeometry(620,5,0.6),slotMat,0,-78,42.1);
  for (const sx of [-1,1]) {
    const xPost = sx*320;
    mesh(base,new T.BoxGeometry(20,40,40),alu,xPost,-48,22);
    mesh(base,new T.BoxGeometry(20,20,110),alu,xPost,-78,15);
    mesh(base,new T.BoxGeometry(0.6,5,110),slotMat,sx*330.1,-78,15);
    mesh(base,new T.BoxGeometry(18,2,18),padMat,xPost,-89,-29);
    mesh(base,new T.BoxGeometry(18,2,18),padMat,xPost,-89,59);
  }

  // 12x 2020 cast aluminum L-brackets (20 x 20 x 18 mm gussets).
  const tri = new T.Shape();
  tri.moveTo(0,0); tri.lineTo(20,0); tri.lineTo(0,20); tri.closePath();
  const gussetGeo = new T.ExtrudeGeometry(tri,{depth:18,bevelEnabled:false}).translate(0,0,-9);
  function addGusset(x,y,z,rx,ry,rz) {
    const g = mesh(base,gussetGeo,bracketMat,x,y,z);
    g.rotation.set(rx,ry,rz);
  }
  for (const sx of [-1,1]) {
    // 4x top beam <-> vertical posts (inner X face, front & rear T-slots)
    for (const z of [12,32]) {
      addGusset(sx*310,-28,z,0,sx<0?0:Math.PI,-Math.PI/2);
    }
    // 4x vertical posts <-> bottom feet (front & rear Z faces)
    addGusset(sx*320,-68,42,0,-Math.PI/2,0);
    addGusset(sx*320,-68,2,0,Math.PI/2,0);
    // 4x bottom front tie rail <-> bottom feet (horizontal X-Z plane)
    addGusset(sx*310,-78,42,Math.PI/2,sx<0?0:Math.PI,0);
    addGusset(sx*310,-78,22,-Math.PI/2,sx<0?0:Math.PI,0);
  }
  byId('base').onclick=e=>{
    base.visible=!base.visible;
    e.currentTarget.setAttribute('aria-pressed',String(base.visible));
    draw();
  };
  const levels = [8,13,17,11,7,9,14,12,6,4,8,6,3,2];
  const palette = columns.map((_,i)=>new T.Color().setHSL(i/13*.75,.76,.61,T.SRGBColorSpace));
  let yaw, tilt, zoom, lights=true, panX=0, panY=0;
  function draw() {
    const gap = Number(byId('explode').value)*.26;
    const top = height/2 + gap*9.5;
    rows.forEach((layer,r)=>{
      layer.position.y=centers[r]+r*gap-top;
      if(r<19) {
        layer.userData.lower.position.y=plate+gap/3;
        layer.userData.upper.position.y=plate+4+gap*2/3;
      }
    });
    rods.position.y=top+4+gap;
    base.position.y=-top-gap;
    frame.position.y=base.visible ? 42 : Math.max(0,32-2*gap);
    bars.forEach(bar=>bar.position.set(bar.position.x,plate/2+9.5*pitch-height/2,-24.5-gap*3));
    for(const {pane,pixel,beam,c,r} of leds) {
      const on = lights && r<levels[c];
      beam.visible=on;
      pane.material = on ? pixel.material : edge;
      pixel.material.color.set(on ? palette[c] : 0xf2eada);
      pixel.position.z=-23.32-gap*3;
      pixel.position.y=plate/2+r*pitch-centers[r]+(9.5-r)*gap;
    }
    const aspect = canvas.clientWidth/canvas.clientHeight;
    // Fit the projected envelope at every orientation, even when the stack is open.
    const sin=Math.abs(Math.sin(yaw)), cos=Math.abs(Math.cos(yaw));
    const depth=Math.max(base.visible ? 110 : 50,50+gap*6);
    const projectedHeight=(2*top+96+2*gap)*Math.cos(tilt)
      +(660*sin+depth*cos)*Math.abs(Math.sin(tilt));
    const w = 1.1*Math.max(660*cos+depth*sin,projectedHeight*aspect,480)/zoom;
    Object.assign(camera,{left:panX-w/2,right:panX+w/2,top:panY+w/2/aspect,bottom:panY-w/2/aspect});
    camera.position.set(Math.sin(yaw)*Math.cos(tilt)*1200,Math.sin(tilt)*1200,Math.cos(yaw)*Math.cos(tilt)*1200);
    camera.lookAt(0,0,0);
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  const viewIds = ['home','front','rear','top'];
  function setActiveView(activeId) {
    for (const id of viewIds) {
      const btn = byId(id);
      if (btn) btn.setAttribute('aria-pressed', String(id === activeId));
    }
  }
  function syncHud() {
    const zEl = byId('zoomVal');
    if (zEl) zEl.textContent = zoom.toFixed(1) + '×';
    const minusBtn = byId('minus'), plusBtn = byId('plus');
    if (minusBtn) minusBtn.disabled = zoom <= 0.701;
    if (plusBtn) plusBtn.disabled = zoom >= 3.999;
    const exp = byId('explode');
    const expVal = byId('explodeVal');
    if (exp) {
      const pct = Math.round(Number(exp.value)) + '%';
      exp.setAttribute('aria-valuetext', pct);
      if (expVal) expVal.textContent = pct;
    }
  }
  function rotate(dx,dy) {
    yaw-=dx*.009;
    tilt=Math.max(-1.55,Math.min(1.55,tilt+dy*.009));
    setActiveView('');
    draw();
  }
  function pan(dx,dy) {
    const unit=(camera.right-camera.left)/Math.max(1,canvas.clientWidth);
    panX-=dx*unit;
    panY+=dy*unit;
    setActiveView('');
    draw();
  }
  function view(angle,elevation,id) {
    yaw=angle; tilt=elevation; zoom=1; panX=panY=0;
    setActiveView(id || '');
    syncHud();
    draw();
  }
  byId('home').onclick=()=>{byId('explode').value=0;view(.41,.26,'home')};
  byId('rear').onclick=()=>view(Math.PI-.28,.22,'rear');
  byId('front').onclick=()=>view(0,0,'front');
  byId('top').onclick=()=>view(0,1.48,'top');
  byId('light').onclick=e=>{
    lights=!lights;
    e.currentTarget.setAttribute('aria-pressed',String(lights));
    draw();
  };
  byId('explode').oninput=()=>{syncHud();draw()};
  function scale(factor) {
    zoom=Math.max(.7,Math.min(4,zoom*factor));
    if(zoom<=1) panX=panY=0;
    syncHud();
    draw();
  }
  byId('plus').onclick=()=>scale(1.22);
  byId('minus').onclick=()=>scale(1/1.22);
  canvas.onkeydown=e=>{
    const delta={ArrowRight:[24,0],ArrowLeft:[-24,0],ArrowUp:[0,24],ArrowDown:[0,-24]}[e.key];
    if(delta){
      e.preventDefault();
      if(e.shiftKey) pan(delta[0],-delta[1]);
      else rotate(...delta);
      return;
    }
    if(e.key==='+'||e.key==='='){e.preventDefault();scale(1.22);return;}
    if(e.key==='-'||e.key==='_'){e.preventDefault();scale(1/1.22);return;}
    if(e.key==='0'||e.key==='r'||e.key==='R'){e.preventDefault();byId('home').click();}
  };
  const pointers = new Map();
  let lastPinchDist = 0;
  let lastMid = null;
  function clearPointer(id) {
    pointers.delete(id);
    if (pointers.size < 2) { lastPinchDist = 0; lastMid = null; }
  }
  canvas.onpointerdown=e=>{
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch {} }
    pointers.set(e.pointerId, {x:e.clientX, y:e.clientY, type:e.pointerType});
    if (pointers.size === 2) {
      const [a,b] = Array.from(pointers.values());
      lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      lastMid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
    }
  };
  canvas.onpointermove=e=>{
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, {x:e.clientX, y:e.clientY, type:e.pointerType});
    if (pointers.size === 2) {
      const [a,b] = Array.from(pointers.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
      if (lastPinchDist > 8 && dist > 8) scale(dist / lastPinchDist);
      if (lastMid) pan(mid.x - lastMid.x, mid.y - lastMid.y);
      lastPinchDist = dist;
      lastMid = mid;
      return;
    }
    if (pointers.size === 1) {
      if (e.shiftKey) pan(dx, dy);
      else rotate(dx, dy);
    }
  };
  canvas.onpointerup=e=>clearPointer(e.pointerId);
  canvas.onpointercancel=e=>clearPointer(e.pointerId);
  canvas.onlostpointercapture=e=>clearPointer(e.pointerId);
  window.addEventListener('blur',()=>{pointers.clear();lastPinchDist=0;lastMid=null;});
  new ResizeObserver(()=>{
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    draw();
  }).observe(canvas);
  byId('home').click();
})();
