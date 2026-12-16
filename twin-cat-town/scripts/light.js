import { waterLevel } from './daylight.js';
import * as T from './engine.js';
import { releaseMaterials, maps, skyScan } from './surfaces.js';
import { randomSequence } from './model.js';
import { townMaterials } from './foundry.js';
import { ridgeLight, ridgeMap } from './landscape.js';
import { daylightAt, pole } from './celestial.js';
export { cycleSeconds, daylightAt, dialMinutes, townMinutes } from './celestial.js';

// Smooth value noise shared by the cloud deck, harbour chop and steam.
const noise = `
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
      mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
`;

function sky(scene, skyUniforms) {
  const dome = new T.Mesh(new T.SphereGeometry(235, 36, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { ...skyUniforms, panoramas: maps.panoramas, time: { value: 0 }, probe: { value: false } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
        // Even the far rim of the valley must occlude the sky at full zoom-out.
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      uniform vec3 sun, moon;
      uniform float time;
      uniform bool probe;
      uniform float day, night;
      varying vec3 direction;
      ${noise}
      ${skyScan}
      void main() {
        vec3 d = normalize(direction);
        // The environment probe provides soft skylight only. A captured
        // solar disc would cast a second, stationary highlight on the metal.
        if (probe) {
          vec3 fill = mix(vec3(.54,.57,.65),vec3(.27,.38,.64),max(d.y,0.));
          gl_FragColor = vec4(mix(fill,vec3(.075,.054,.044),smoothstep(0.,.32,-d.y)),1.);
          return;
        }
        vec3 sky = skyColor(d,sun,day,night,time,0.);
        // At high viewpoints the outer edge of the relief can fall below
        // horizontal. Close those gaps with a distant misty ridgeline
        // fixed in world azimuth, including in the mirror camera.
        float px = .58*max(length(dFdx(d)),length(dFdy(d)));
        vec2 bearing = d.xz / max(.001,length(d.xz));
        float ridge = .014*noise2(bearing*9.) + .005*noise2(bearing*34.)
                    + .002*noise2(bearing*121.);
        float above = smoothstep(ridge-px,ridge+px,d.y);
        float solar = 1.-smoothstep(.0175-px,.0175+px,length(d-sun));
        float lunar = 1.-smoothstep(.020-px,.020+px,length(d-moon));
        float facing = max(dot(d,sun),0.);
        float moonward = max(dot(d,moon),0.);
        vec3 tint = mix(vec3(1.,.51,.18),vec3(1.,.93,.78),smoothstep(0.,.22,d.y));
        float halo = mix(1.6,.58,smoothstep(.07,.38,sun.y));
        sky += tint*halo*pow(facing,220.)*smoothstep(-.105,.065,sun.y);
        // The pattern turns with the Moon instead of sliding across it.
        vec2 disk = vec2(dot(d,cross(pole,moon)),dot(d,pole))/.020;
        float maria = noise2(disk*3.08)*.4 + noise2(disk*1.38)*.6;
        vec3 moonColor = mix(vec3(1.,.71,.49),vec3(.57,.72,1.),smoothstep(.0,.12,d.y));
        sky += moonColor*.24*pow(moonward,155.)*smoothstep(-.053,.083,moon.y);
        vec3 valley = mix(vec3(.23,.24,.30),vec3(.31,.47,.68),day);
        valley = mix(valley,vec3(.018,.034,.077),night);
        valley = mix(valley,sky,.36);
        // Add both discs before clipping, so a mountain hides the lower
        // limb first and the remaining crescent retains its radiance.
        sky += tint*22.*solar + moonColor*(.42+1.8*maria)*lunar;
        gl_FragColor = vec4(mix(valley,sky,above),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 30;
  scene.add(dome);
  return dome;
}

function water(scene, mobile, skyUniforms, shadow, mirror) {
  const base = T.Reflector.ReflectorShader;
  // Concentrate vertices around the quay. A planar mirror supplies the long
  // reflection while wave heights change the actual waterline on each hull.
  const grid = new T.PlaneGeometry(2, 2, 144, 144);
  const points = grid.attributes.position;
  const stretch = x => x*29 + x**9*181;
  for (let i = 0; i < points.count; i++) points.setXY(i, stretch(points.getX(i)), stretch(points.getY(i)));
  const ocean = new T.Reflector(grid, {
    textureWidth: mobile ? 512 : 1024, textureHeight: mobile ? 768 : 640, multisample: 0, clipBias: .001,
    shader: {
      uniforms: { ...base.uniforms, time: { value: 0 }, ...skyUniforms },
      vertexShader: `
        uniform mat4 textureMatrix;
        uniform float time;
        varying vec4 vUv;
        varying vec3 world;
        varying float ridge;
        ${ridgeLight}
        void main() {
          vec3 wave = position;
          vec2 p = vec2(position.x,-position.y);
          float heave = sin(dot(p,vec2(1.9,3.))+time*3.1)*.027 + sin(dot(p,vec2(-1.8,.7))+time*2.32)*.023;
          wave.z = heave*(1.-smoothstep(21.,36.,length(p)));
          vUv = textureMatrix * vec4(wave,1.);
          world = (modelMatrix * vec4(wave,1.)).xyz;
          ridge = ridgeExposure(world);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(wave,1.);
        }`,
      fragmentShader: `
        varying vec4 vUv;
        varying vec3 world;
        varying float ridge;
        uniform sampler2D tDiffuse, coastMap, mirrorDepth;
        uniform mat4 textureMatrix, mirrorInverse, lightMatrix;
        uniform highp sampler2DShadow quayShadow;
        uniform vec2 coastSize;
        uniform vec4 berths[2];
        uniform vec2 wheelAngles;
        uniform float time;
        uniform vec3 sun, moon;
        uniform float day, night, sunlight, moonlight;
        ${noise}
        void main() {
          vec3 eye = normalize(cameraPosition-world);
          vec2 p = world.xz;
          float range = length(cameraPosition-world);
          // A directional swell with shorter crossing waves. Attenuate each
          // frequency at its pixel footprint instead of clamping the camera.
          vec2 wave = vec2(1.9,3.);
          vec2 slope = vec2(0.);
          float strength = .052;
          float swell = noise2(p*.57+time*.23);
          for(int i=0;i<7;i++){
            float phase = dot(p,wave) + time*sqrt(length(wave)*2.7) + swell*5.;
            float filterWidth = fwidth(phase);
            slope += normalize(wave) * strength * cos(phase) * (1.-smoothstep(1.1,4.8,filterWidth));
            wave = mat2(1.48,1.13,-1.13,1.48)*wave;
            strength *= .83;
          }
          vec2 chop = p*vec2(3.3,6.1);
          float capillary = 1.-smoothstep(.74,1.96,max(length(dFdx(chop)),length(dFdy(chop))));
          slope += (vec2(noise2(chop-time*.82),noise2(chop.yx+time*.68))-.5)*.19*capillary;
          // Transform to each moored steamer. Twelve paddle boards disturb
          // each side once per revolution, with ripples travelling outwards.
          float churn = 0., hullShade = 0.;
          for (int i=0; i<2; i++) {
            vec4 boat = berths[i];
            float c = cos(boat.w), s = sin(boat.w);
            vec2 local = mat2(c,s,-s,c)*(p-boat.xy)/boat.z;
            local.y = abs(local.y);
            vec2 wheel = local-vec2(0.,1.14);
            float radius = length(wheel);
            float strike = 12.*wheelAngles[i]+radius*14.+swell*3.;
            float wavelet = cos(strike)*exp(-2.4*radius);
            slope += wavelet * .19 * wheel/max(.1,radius);
            churn += exp(-2.5*length(wheel*vec2(.68,1.))) * (1.+.19*cos(strike));
            float edge = max(local.y-.69*(1.-pow(min(1.,abs(local.x)/3.79),4.6)),abs(local.x)-3.79);
            hullShade += 1.-smoothstep(-.23,.62,edge);
          }
          vec3 n = normalize(vec3(slope.x,1.,slope.y));
          vec3 reflected = reflect(-eye,n);
          vec2 uv = vUv.xy/vUv.w;
          float coast = texture2D(coastMap,.5+p/coastSize).r;
          float nearTown = 1.-smoothstep(29.,44.,length(p));
          // Reconstruct the distance behind the water from the mirror's
          // oblique depth buffer. A mast tip can shear across many waves,
          // while the hull touching the surface stays attached to its image.
          float depth = texture2D(mirrorDepth,uv).r;
          vec4 view = mirrorInverse * vec4(uv*2.-1., depth*2.-1., 1.);
          float travel = clamp(1.-vUv.w*view.w,0.,.93);
          // TextureMatrix maps the reflector's own XY plane into the mirror.
          vec3 turn = reflected - reflect(-eye,vec3(0.,1.,0.));
          vec4 shift = textureMatrix*vec4(turn.x,-turn.z,turn.y,0.);
          float reach = mix(.11,1.,smoothstep(.02,.85,coast));
          vec2 ripple = (shift.xy-uv*shift.w) * (.018+.44*travel)*reach;
          ripple *= mix(1.,.28,smoothstep(24.,79.,range));
          // Keep projected reflections attached to the shore in close views.
          vec2 texel = 1./vec2(textureSize(tDiffuse,0));
          vec2 lookup = clamp(uv+ripple,texel,1.-texel);
          vec3 reflection = texture2D(tDiffuse,lookup).rgb*.5;
          reflection += .25*(texture2D(tDiffuse,lookup+texel).rgb+texture2D(tDiffuse,lookup-texel).rgb);
          float boundary = length(p/vec2(24.3,15.2));
          float shallow = max((.42+.58*nearTown)*(1.-coast),1.-smoothstep(1.,1.39,boundary));
          vec3 sea = mix(vec3(.006,.033,.046),vec3(.018,.097,.091),shallow*.67+swell*.33);
          sea *= mix(vec3(1.),vec3(.17,.26,.43),night) + day*vec3(.23,.63,.76);
          // The quay and ships can block direct light down to the moving
          // waterline. Leave the reflected sky and the lamps undimmed.
          // The refracted shadow softens and bends with the wave normals.
          vec3 receiver = world - .37*vec3(n.x,0.,n.z);
          vec3 lightUV = (lightMatrix * vec4(receiver,1.)).xyz;
          vec2 margin = .5 - abs(lightUV.xy-.5);
          float coverage = smoothstep(0.,.055,min(margin.x,margin.y));
          float lit = ridge;
          if (coverage > 0.) {
            vec3 a = vec3(.00084,.00034,0.);
            vec3 b = vec3(-a.y,a.x,0.);
            float clear = .25*(texture(quayShadow,lightUV+a)+texture(quayShadow,lightUV-a)
                            + texture(quayShadow,lightUV+b)+texture(quayShadow,lightUV-b));
            lit = min(ridge,mix(1.,clear,coverage));
          }
          float shade = (1.-lit)*(.52*sunlight+.32*moonlight);
          sea *= 1.-shade;
          float specAlign = max(dot(reflected,sun),0.);
          float glitter = pow(specAlign, 690.) * 1.44 + pow(specAlign, 75.) * .11;
          float fresnel = pow(1.-clamp(dot(eye,n),0.,1.),4.);
          // Compress the brightest reflected clouds while retaining the
          // sharply directional glints of the sun and the moon below.
          reflection /= 1.+.49*day*max(0.,dot(reflection,vec3(.3,.59,.11))-.46);
          vec3 color = mix(sea,reflection,(.137-.061*day+.74*fresnel) * (.55+.45*reach));
          color += glitter * vec3(3.9,1.88,.78) * sunlight * lit;
          color += vec3(.54,.75,1.) * lit * moonlight * pow(max(dot(reflected,moon),0.),280.);
          // Bright windows and deck lamps leave long broken highlights
          // on the small capillary waves after dusk.
          float bright = max(0.,reflection.r-.127-.81*day);
          color += reflection * (.17+.39*night)*(1.-exp(-2.4*bright))*nearTown;
          float surf = coast+.18*(swell-.5);
          float waveFront = surf*12.-time*1.93+4.7*swell;
          vec2 current = p+.18*vec2(noise2(chop*.47-time*.11),swell);
          float crest = noise2(current*3.57+time*.31)*.56+noise2(current*11.4-time*.36)*.44;
          float lace = smoothstep(.38,.76,crest+.074*sin(waveFront));
          float foam = lace * (1.-smoothstep(.022,.67,surf));
          color *= (1.-(.14+.33*nearTown)*(1.-smoothstep(.0,.49,coast))) * (1.-hullShade*.55);
          float froth = smoothstep(.27,.89,churn+.78*crest-.32)*smoothstep(.025,.22,churn);
          float eddies = noise2((p+current)*vec2(11.5,13.5)+time*.85);
          float whitecap = max(froth*(.41+eddies*.62),foam*(.059+eddies*.64)*(.22+.78*nearTown));
          color = mix(color,vec3(.68,.77,.74)*(1.-shade),whitecap*(.79-.59*night));
          float sunward = max(0., dot(-eye,sun));
          vec3 air = mix(vec3(.2,.235,.31)+vec3(.65,.26,.095)*pow(sunward,4.),vec3(.47,.69,.94),day);
          vec3 mist = mix(air,vec3(.026,.047,.098),night);
          gl_FragColor = vec4(mix(color,mist,smoothstep(58.,148.,range)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  // Reflector moves the near plane to the surface on each draw. Invert
  // that exact projection (including portrait offsets) after the mirror pass.
  const target = ocean.getRenderTarget();
  target.depthTexture = new T.DepthTexture(target.width, target.height);
  const inverse = ocean.material.uniforms.textureMatrix.value.clone();
  ocean.material.uniforms.mirrorDepth = { value: target.depthTexture };
  ocean.material.uniforms.mirrorInverse = { value: inverse };
  // Bind the live orthographic projection after Reflector clones the shader.
  // Three creates its PCF depth texture during the first shadow pass.
  ocean.material.uniforms.lightMatrix = { value: shadow.matrix };
  ocean.material.uniforms.quayShadow = { value: null };
  const reflect = ocean.onBeforeRender;
  ocean.onBeforeRender = function (renderer, scene, camera) {
    const previous = scene.overrideMaterial;
    scene.overrideMaterial = mirror;
    try {
      reflect.call(this, renderer, scene, camera);
    } finally {
      scene.overrideMaterial = previous;
    }
    ocean.material.uniforms.quayShadow.value = shadow.map.depthTexture;
    inverse.copy(this.getReflectionCamera(camera).projectionMatrix).invert();
  };
  ocean.renderOrder = 10;
  ocean.position.y = waterLevel;
  ocean.rotation.x = -Math.PI / 2;
  scene.add(ocean);
  return ocean;
}

// Only the mirror camera uses layer one. Project each fixed building onto
// the water from the virtual eye. If both the base and the top project
// inside the quay, every intermediate point also lies under solid ground.
// Leave a generous margin around the coast for displacement and ripples.
function reflectionLayers(sea, scene, camera) {
  sea.getReflectionCamera(camera).layers.set(1);
  const lots = [];
  scene.traverse(object => {
    object.layers.enable(1);
    // The first mist update has now created its particle batches. Override
    // only foundry surfaces, preserving the sky, foliage, smoke and people.
    if (object.isMesh) object.material.allowOverride = !!object.geometry.attributes.surfaceId;
    if (!object.isMesh || !object.material.isMeshStandardMaterial || object.parent !== scene || object.userData.mobile) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    const { min, max } = object.geometry.boundingBox;
    if (min.y + object.position.y < sea.position.y) return;
    const corners = [];
    for (const x of [min.x, max.x])
      for (const y of [min.y, max.y])
        for (const z of [min.z, max.z]) {
          const p = new T.Vector3(x, y, z).applyMatrix4(object.matrixWorld);
          p.y -= sea.position.y;
          corners.push(p);
        }
    lots.push({ object, corners });
  });
  const walkers = scene.children.filter(child => child.isGroup);
  function layer(object, hidden) {
    if (hidden) object.layers.disable(1);
    else object.layers.enable(1);
  }
  const corner = new T.Vector3();
  const onLand = (x, z) => (x / 23.8) ** 2 + (z / 14.7) ** 2 < 1;
  // In a close overhead view the entire water plane can lie under the
  // solid quay. Test all four corners down to the trough of the wave.
  // Convexity then guarantees every ray between them is covered too.
  function dryFrame(eye) {
    if (!onLand(eye.x, eye.z)) return false;
    camera.updateMatrixWorld();
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        corner.set(x, y, 0).unproject(camera).sub(eye);
        if (corner.y >= 0) return false;
        const t = (sea.position.y - 0.06 - eye.y) / corner.y;
        if (!onLand(eye.x + t * corner.x, eye.z + t * corner.z)) return false;
      }
    return true;
  }
  return () => {
    const eye = camera.position;
    sea.visible = !dryFrame(eye);
    if (!sea.visible) return;
    const d = Math.max(0, eye.y - sea.position.y);
    // Project all eight box corners. Convexity keeps the intervening
    // faces inside the same ellipse, including buildings on the far shore.
    function covered(x, z, h) {
      const u = (x * d + eye.x * h) / 24;
      const v = (z * d + eye.z * h) / 14.9;
      return u * u + v * v < (0.86 * (d + h)) ** 2;
    }
    for (const { object, corners } of lots) {
      layer(
        object,
        corners.every(p => covered(p.x, p.z, p.y)),
      );
    }
    for (const person of walkers) {
      const { x, z } = person.position;
      const hidden = covered(x, z, 2) && covered(x, z, 1.22);
      for (const part of person.children) layer(part, hidden);
    }
  };
}

// Half-float colour keeps bright lamps and the solar core above white until
// after the bloom filter. Depth comparisons add contact shadows in the alleys.
function film(renderer, scene, camera, mobile, signal, skyUniforms, hdr) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: hdr ? T.HalfFloatType : T.UnsignedByteType, samples: 2, depthTexture: new T.DepthTexture(1, 1),
  });
  // The glow has a broad footprint. Filter it at half width and height,
  // leaving silhouettes, contacts, fine texture and grading at full size.
  const glow = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: target.texture.type });
  const screen = new T.Scene();
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new T.Vector2();
  const solar = new T.Vector3();
  const uniforms = {
    image: { value: target.texture }, depths: { value: target.depthTexture },
    size: { value: size }, clip: { value: new T.Vector2(camera.near, camera.far) },
  };
  const vertexShader = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const inputs = `
      varying vec2 v;
      uniform sampler2D image, depths;
      uniform vec2 size, clip;
      ${noise}
      float distanceAt(vec2 uv) {
        float d = texture2D(depths,uv).x;
        return clip.x*clip.y / (clip.y-d*(clip.y-clip.x));
      }`;
  const scatter = new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { ...uniforms, solar: { value: solar } },
    vertexShader,
    fragmentShader: `${inputs}
      uniform vec3 solar;
      void main(){
        float jitter = hash(gl_FragCoord.xy);
        float ang = jitter * 6.2831853;
        vec2 blDir = vec2(cos(ang), sin(ang));
        vec3 bloom = vec3(0.);
        float bloomW = 0.;
        float shafts = 0.;
        for(int i=0;i<12;i++) {
          blDir = mat2(-.737,.676,-.676,-.737)*blDir;
          float r = (float(i)+.5)/12.;
          float br = r * r;
          vec2 blOffset = blDir * (.08 + br) * (size.y * .014) / size;
          vec3 halo = texture2D(image, clamp(v + blOffset, vec2(.001), vec2(.999))).rgb;
          vec3 bright = max(halo - 1.05, 0.);
          bright = bright / (1. + bright * .35);
          float w = exp(-br * 3.2);
          bloom += min(bright, vec3(2.4)) * w;
          bloomW += w;
          if (solar.z > 0.) {
            vec2 uv = mix(v,solar.xy,(float(i)+jitter)*.035);
            shafts += smoothstep(65.,110.,distanceAt(uv)) * (1.-r);
          }
        }
        vec3 light = (bloom / bloomW) * .28;
        light += .088*solar.z*vec3(1.,.44,.15)*shafts*exp(-2.65*distance(solar.xy,v));
        gl_FragColor = vec4(light,1.);
      }`,
  });
  const compose = new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { ...uniforms, glow: { value: glow.texture }, smoothEdges: { value: false } },
    vertexShader,
    fragmentShader: `${inputs}
      uniform sampler2D glow;
      uniform bool smoothEdges;
      // Sample along the lower-contrast diagonal. A small blend on strong
      // edges steadies rigging and clock hands without softening flat areas.
      vec3 resolveEdges(vec3 center) {
        vec2 h = .5 / size;
        vec3 a = texture2D(image,v+h).rgb;
        vec3 b = texture2D(image,v-h).rgb;
        vec3 c = texture2D(image,v+vec2(h.x,-h.y)).rgb;
        vec3 d = texture2D(image,v-vec2(h.x,-h.y)).rgb;
        const vec3 weights = vec3(.299,.587,.114);
        vec4 l = vec4(dot(a,weights),dot(b,weights),dot(c,weights),dot(d,weights));
        vec4 delta = abs(l-dot(center,weights));
        float contrast = max(max(delta.x,delta.y),max(delta.z,delta.w));
        float diagonal = smoothstep(-.04,.04,abs(l.x-l.y)-abs(l.z-l.w));
        vec3 along = .5 * mix(a+b,c+d,diagonal);
        return mix(center,along,.34*smoothstep(.004,.048,contrast));
      }
      void main(){
        vec3 hdr = texture2D(image,v).rgb;
        float z = distanceAt(v);
        if (smoothEdges && z < 120.) hdr = resolveEdges(hdr);
        if (z < 68.) {
          vec2 aoDir = vec2(.81,.59);
          vec2 reach = clamp(size.y*.48/z,4.,27.) / size;
          float shade = 0.;
          for(int i=0;i<12;i++) {
            aoDir = mat2(-.737,.676,-.676,-.737)*aoDir;
            vec2 offset = aoDir * (.12 + (float(i)+.5)/12.) * reach;
            float dz = z - distanceAt(v + offset);
            shade += smoothstep(.04,.28,dz) * (1.-smoothstep(.54,1.85,dz));
          }
          hdr *= 1. - shade * .054 * (1.-smoothstep(32.,68.,z));
        }
        hdr += texture2D(glow,v).rgb;
        float luma = dot(hdr, vec3(.2126,.7152,.0722));
        hdr = mix(vec3(luma), hdr, .93);
        hdr *= 1.09-.85*dot(v-.5,v-.5);
        gl_FragColor = vec4(hdr,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy)-.5)*.016;
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), scatter);
  screen.add(quad);
  signal.addEventListener('abort', () => {
    target.dispose();
    glow.dispose();
    quad.geometry.dispose();
    scatter.dispose();
    compose.dispose();
  });
  return () => {
    renderer.getDrawingBufferSize(size);
    // Use four coverage samples up through 1080p on desktop. The choice
    // follows the backing size, so camera motion never switches quality.
    target.samples = mobile || size.x * size.y > 1920 * 1080 ? 2 : 4;
    compose.uniforms.smoothEdges.value = target.samples === 2;
    target.setSize(size.x, size.y);
    glow.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    solar.copy(camera.position).addScaledVector(skyUniforms.sun.value, 120).project(camera);
    solar.x = .5 + .5 * solar.x;
    solar.y = .5 + .5 * solar.y;
    solar.z = solar.z < 1 && solar.z > 0 ? skyUniforms.sunlight.value * (1 - skyUniforms.day.value) : 0;
    quad.material = scatter;
    renderer.setRenderTarget(glow);
    renderer.render(screen, eye);
    quad.material = compose;
    renderer.setRenderTarget(null);
    renderer.render(screen, eye);
  };
}

// Screen-facing quads share one draw per blend mode. Keep their centres in
// world space so the reflected camera sees the same plume and lamp positions.
function particles(scene, smoke, sky) {
  const items = [];
  let position, appearance, diameter;
  const time = { value: 0 };
  function add(color, size) {
    const particle = { center: new T.Vector3(), color: new T.Color(color), size, alpha: 0 };
    items.push(particle);
    return particle;
  }
  function build() {
    const geometry = new T.BufferGeometry();
    const uv = [], indices = [];
    for (let i = 0; i < items.length * 4; i += 4) {
      uv.push(-1,-1, 1,-1, 1,1, -1,1);
      indices.push(i,i+1,i+2, i,i+2,i+3);
    }
    position = new T.Float32BufferAttribute(items.length*12,3);
    appearance = new T.Float32BufferAttribute(items.length*16,4);
    geometry.setAttribute('position', position);
    geometry.setAttribute('appearance', appearance);
    diameter = new T.Float32BufferAttribute(items.length*4,1);
    geometry.setAttribute('diameter', diameter);
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      ...(smoke ? { defines: { STEAM: 1 } } : { blending: T.AdditiveBlending }),
      uniforms: { time, night: sky.night, day: sky.day },
      vertexShader: `
        attribute vec4 appearance;
        attribute float diameter;
        varying vec2 local;
        varying vec4 tint;
        varying float seed;
        void main() {
          tint = appearance;
          local = uv;
          seed = float(gl_VertexID / 4);
          vec4 view = viewMatrix * vec4(position,1.);
          #ifdef STEAM
            // The camera can fly through a plume on its way to a shop.
            tint.a *= smoothstep(1.8,8.1,-view.z);
          #endif
          view.xy += local * diameter * .5;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying vec2 local;
        varying vec4 tint;
        varying float seed;
        uniform float time, day, night;
        ${noise}
        void main() {
          float r = dot(local,local);
          if (r>1.) discard;
          vec3 emission = tint.rgb;
          #ifdef STEAM
            vec2 p = local*2.7 + vec2(seed*7.76,-time*.55);
            float billow = noise2(p)*.57+noise2(p*2.34)*.28+noise2(p*5.13)*.15;
            float alpha = smoothstep(.02,.68,billow-r*.69)*(1.-smoothstep(.31,1.,r));
            emission *= mix(vec3(.82,.78,.73)+.29*day,vec3(.15,.19,.27),night) * (.64+.72*billow);
          #else
            float alpha = (1.-r)*(1.-r)/(1.+24.*r);
          #endif
          gl_FragColor = vec4(emission,tint.a*alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T.Mesh(geometry,material);
    mesh.frustumCulled = false;
    mesh.renderOrder = smoke ? 1 : 2;
    scene.add(mesh);
  }
  function update(t) {
    if (!position) build();
    time.value = t;
    for (let i = 0; i < items.length; i++) {
      const {center, color, size, alpha} = items[i];
      for (let j = i*4; j < i*4+4; j++) {
        position.setXYZ(j,center.x,center.y,center.z);
        diameter.setX(j,size);
        appearance.setXYZW(j,color.r,color.g,color.b,alpha);
      }
    }
    position.needsUpdate = appearance.needsUpdate = diameter.needsUpdate = true;
  }
  return { add, update };
}

function haze(scene, lamps, sky) {
  const rand = randomSequence();
  const light = particles(scene,false,sky), steam = particles(scene,true,sky);
  const glows = [], fumes = [], embers = [], beams = [], coronas = [];
  const drift = new T.Vector3();
  for (let i = 0; i < 38; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = i < 16 ? 2.2 + rand()*7.5 : 3 + rand()*19;
    const origin = new T.Vector3(
      Math.cos(angle)*radius, i < 16 ? 7.5 + rand()*9.5 : 1.5 + rand()*11,
      (i < 16 ? -8.4 : 0) + Math.sin(angle)*radius*.62,
    );
    const sprite = light.add(i%3 ? '#ffbe66' : '#ffe3a3', .15+rand()*.21);
    embers.push({ sprite, origin, phase: rand()*Math.PI*2, speed: .24+rand()*.34, span: 1.8+rand()*2.6 });
  }
  function glow(parent, x, y, z, scale, color, opacity) {
    const sprite = light.add(color,scale*parent.scale.x);
    glows.push({ sprite, parent, local: new T.Vector3(x,y,z), opacity });
  }
  function smoke(parent, x, y, z, size) {
    const puffs = Array.from({length: 15}, (_,i) => ({ puff: steam.add('#ded6c8',size), shift:(i+rand())/15 }));
    fumes.push({ parent, local: new T.Vector3(x,y,z), size, puffs });
  }
  function beacon(parent, x, y, z) {
    const source = parent.localToWorld(new T.Vector3(x, y, z));
    const len = 32;
    const cone = new T.CylinderGeometry(.22, 3.8, len, 24, 1, true);
    cone.translate(0, -len / 2, 0);
    cone.rotateX(Math.PI / 2);
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { lamps, color: { value: new T.Color('#ffc966') } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float lamps;
        uniform vec3 color;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float along = vUv.y;
          float ndv = clamp(dot(normalize(vNormalView), normalize(vViewPos)), 0., 1.);
          float edge = ndv * ndv * ndv;
          float fade = along * along * (1.-smoothstep(.88,1.,along));
          gl_FragColor = vec4(color * 1.18, edge * fade * .24 * lamps);
        }`,
    });
    for (const side of [-1, 1]) {
      const beam = new T.Mesh(cone, material);
      beam.position.copy(source);
      beam.rotation.order = 'YXZ';
      beam.rotation.x = -.02;
      beam.renderOrder = 4;
      scene.add(beam);
      beams.push({ beam, offset: side > 0 ? 0 : Math.PI });
    }
  }
  function corona(parent, x, y, z) {
    const source = parent.localToWorld(new T.Vector3(x, y, z));
    // Fade the optical halo before the lens can cross its billboard.
    const halo = { value: 0 };
    const discMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { lamps: halo, time: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform float time, lamps;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2. - 1.;
          float r = length(p);
          float a = atan(p.y, p.x);
          float rays = pow(.5 + .5 * sin(a * 12. + time * .35), 2.4) * .55
                     + pow(.5 + .5 * sin(a * 7. - time * .22), 3.0) * .45;
          float core = exp(-r * 3.8);
          float halo = exp(-r * 2.2) * (.42 + .58 * rays) * (1.-smoothstep(.22,1.,r));
          float pulse = .92 + .08 * sin(time * 1.4);
          vec3 col = mix(vec3(1., .54, .15), vec3(1., .88, .58), core);
          gl_FragColor = vec4(col * 1.45 * pulse * lamps, (core * .22 + halo * .34) * (1.-smoothstep(.65,1.,r)));
        }`,
    });
    const disc = new T.Mesh(new T.PlaneGeometry(14.5, 14.5), discMat);
    disc.position.copy(source);
    disc.renderOrder = 3;
    scene.add(disc);
    // Subtle vertical celestial light pillar as a single cylindrical billboard so it never self-intersects.
    const pillarMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { lamps: halo, time: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform float time, lamps;
        varying vec2 vUv;
        void main() {
          float x = abs(vUv.x - .5) * 2.;
          float y = abs(vUv.y - .5) * 2.;
          float beam = exp(-x * x * 14.) * pow(max(1e-4, 1. - y), 1.65);
          float shimmer = .88 + .12 * sin(time * 1.1 + vUv.y * 8.);
          gl_FragColor = vec4(vec3(1., .68, .28) * shimmer, beam * .22 * lamps);
        }`,
    });
    const pillar = new T.Mesh(new T.PlaneGeometry(4.4, 34), pillarMat);
    pillar.position.set(source.x, source.y + 4.5, source.z);
    pillar.renderOrder = 2;
    scene.add(pillar);
    coronas.push({ source, disc, discMat, pillar, pillarMat, halo });
  }
  function update(t) {
    for (const { sprite, parent, local, opacity } of glows) {
      parent.localToWorld(sprite.center.copy(local));
      sprite.alpha = opacity*lamps.value;
    }
    for (const { parent, local, size, puffs } of fumes) {
      const origin = parent.localToWorld(drift.copy(local));
      for (const { puff, shift } of puffs) {
        const a = (t*.117+shift)%1;
        const curl = a*Math.sin(11*a+t*1.26+shift*17);
        puff.center.set(origin.x + (a*a*8.4+curl*.61)*size,origin.y+7*a*size,origin.z+curl*size);
        puff.size = size*(1.08+5.6*a);
        puff.alpha = (1-a)**1.36*.39;
      }
    }
    for (const e of embers) {
      const u = (t * e.speed * .18 + e.phase) % 1;
      e.sprite.center.set(
        e.origin.x + Math.sin(t * e.speed + e.phase) * .72,
        e.origin.y + (u - .5) * e.span,
        e.origin.z + Math.cos(t * e.speed * .8 + e.phase) * .58,
      );
      const twinkle = .55 + .45 * Math.sin(t * 2.4 + e.phase * 3.);
      const fade = Math.sin(u * Math.PI);
      e.sprite.alpha = fade * twinkle * .68 * lamps.value;
    }
    light.update(t);
    steam.update(t);
    for (const { beam, offset } of beams) {
      beam.rotation.y = .72 + offset + t * .22;
    }
    for (const { discMat, pillarMat } of coronas) {
      discMat.uniforms.time.value = t;
      pillarMat.uniforms.time.value = t;
    }
  }
  function faceCamera(camera) {
    for (const { source, disc, pillar, halo } of coronas) {
      halo.value = lamps.value * T.MathUtils.smoothstep(camera.position.distanceTo(source), 5.5, 12);
      disc.quaternion.copy(camera.quaternion);
      drift.copy(camera.position).sub(source).normalize();
      disc.position.copy(source).addScaledVector(drift, 3.6);
      pillar.rotation.y = Math.atan2(camera.position.x - source.x, camera.position.z - source.z);
    }
  }
  return { glow, smoke, beacon, corona, update, faceCamera };
}

const warm = new T.Color('#ffd49a'), white = new T.Color('#fff2db'), cool = new T.Color('#90b9ff');

// Switch the one shadow camera only when both sources have zero power.
// Its line of sight is the incoming ray, even at a grazing angle.
export function aimKey(key, { direct, day, sunlight, moonlight }) {
  key.position.copy(key.target.position).addScaledVector(direct, 195);
  if (moonlight > 0) key.color.copy(cool);
  else key.color.copy(warm).lerp(white, day);
  key.intensity = (6.1 - day * 1.2) * sunlight + 1.7 * moonlight;
}

export function atmosphere(renderer, scene, camera, signal) {
  const mobile = renderer.domElement.clientWidth < 760;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  // Orbiting a paused scene changes only the eye, never the shadow casters.
  renderer.shadowMap.autoUpdate = false;
  let lightingTime;
  renderer.shadowMap.type = T.PCFShadowMap;
  const key = new T.DirectionalLight('#ffd49a', 6.1);
  const lamps = { value: 0 };
  const channels = ['sun', 'moon', 'direct', 'day', 'night', 'sunlight', 'moonlight'];
  const skyUniforms = { pole: { value: pole }, ridges: { value: ridgeMap() } };
  for (const name of channels) skyUniforms[name] = { value: null };
  key.castShadow = true;
  const resolution = mobile ? 2048 : 3072;
  key.shadow.mapSize.set(resolution, resolution);
  // Keep the texel density over town. The longer depth range includes
  // the ridges that block a grazing sun or moon long before the town.
  Object.assign(key.shadow.camera, { left: -32, right: 32, bottom: -21, top: 24, near: 1, far: 240 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00005;
  key.shadow.normalBias = .024;
  const ambient = new T.HemisphereLight('#c1dffc', '#958071', 1.33);
  scene.add(key, ambient);
  scene.fog = new T.Fog('#92979a', 34, 101);
  const dome = sky(scene, skyUniforms);
  const duskFog = new T.Color('#92979a'), dayFog = new T.Color('#b6cede'), nightFog = new T.Color('#243353');
  function cycle(time) {
    const light = daylightAt(time);
    const { day, night } = light;
    lamps.value = light.lamps;
    for (const name of channels) skyUniforms[name].value = light[name];
    aimKey(key, light);
    ambient.intensity = 2.56 - 1.77 * night;
    scene.environmentIntensity = .5 - .35*night;
    scene.fog.color.copy(duskFog).lerp(dayFog, day).lerp(nightFog, night);
  }
  cycle(0);
  // Bake an azimuth-neutral probe once. The sun and moon are live lights.
  // A float-less WebGL2 device still gets the full-resolution multisample
  // pass and an RGBA8 mirror. PMREM's internal targets require float colour.
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  let skyLight;
  if (hdr) {
    const pmrem = new T.PMREMGenerator(renderer);
    dome.material.uniforms.probe.value = true;
    skyLight = pmrem.fromScene(scene, 0, .1, 290, { size: 128 });
    dome.material.uniforms.probe.value = false;
    pmrem.dispose();
    scene.environment = skyLight.texture;
  }
  const materials = townMaterials(scene);
  const sea = water(scene, mobile, skyUniforms, key.shadow, materials.mirror);
  if (!hdr) sea.getRenderTarget().texture.type = T.UnsignedByteType;
  // Reflector clones the shader uniforms, so bind the live clock after construction.
  Object.assign(sea.material.uniforms, skyUniforms);
  const berths = new Float32Array(8), wheelAngles = new Float32Array(2);
  const steamers = [];
  let updateMirror;
  sea.material.uniforms.berths = { value: berths };
  sea.material.uniforms.wheelAngles = { value: wheelAngles };
  const draw = film(renderer, scene, camera, mobile, signal, skyUniforms, hdr);
  const mist = haze(scene, lamps, skyUniforms);
  signal.addEventListener('abort', () => {
    sea.getRenderTarget().dispose();
    key.shadow.dispose();
    skyLight?.dispose();
    skyUniforms.ridges.value.dispose();
    releaseMaterials();
  });
  return {
    ...mist, lamps, materials, sky: skyUniforms, townTime: dome.material.uniforms.time,
    bindWorld(coast, visibility, paving) {
      Object.assign(sea.material.uniforms, coast);
      const shared = { lamps, sky: skyUniforms, visibility, townTime: dome.material.uniforms.time, paving: { value: paving } };
      for (const material of Object.values(materials)) Object.assign(material.userData, shared);
    },
    moor(hull, wheel) {
      const index = steamers.length;
      berths.set([hull.position.x, hull.position.z, hull.scale.x, hull.rotation.y], index*4);
      steamers.push(wheel);
    },
    render(time, distance) {
      if (time !== lightingTime) {
        steamers.forEach((wheel,i) => { wheelAngles[i] = wheel.rotation.z; });
        renderer.shadowMap.needsUpdate = true;
        cycle(time);
        dome.material.uniforms.time.value = time;
        sea.material.uniforms.time.value = time;
        mist.update(time);
        lightingTime = time;
      }
      scene.fog.near = Math.max(8, distance - 9);
      scene.fog.far = scene.fog.near + 71;
      mist.faceCamera(camera);
      updateMirror ??= reflectionLayers(sea, scene, camera);
      updateMirror();
      draw();
    },
  };
}
