import { maps, outdoorScan, skyScan, valleyMist } from './surfaces.js';
import * as T from './engine.js';
import { lanes } from './atlas.js';
import { Model } from './model.js';

export const iron = '#1e1c1a', slate = '#272c32', copper = '#8a5b38', verdigris = '#2f5d57';
export const darkGold = '#9c7834', brass = '#c8a35a', gold = '#e5be6b', limestone = '#b6a88e', granite = '#575149';
export const brick = '#6f4135', soot = '#2d2724', glass = '#16252e', fire = '#ffd178', lamp = '#ffac47';
export const tau = Math.PI * 2;
export const timber = '#4f3629', tile = '#6a4133', plaster = '#b49e7c';
const metals = new Set([iron, copper, verdigris, darkGold, brass, gold]);
const torus = new T.TorusGeometry(1, .038, 6, 64);
const sphere = new T.SphereGeometry(1, 32, 20);
const bead = new T.SphereGeometry(1, 12, 8);
const smallRing = new T.TorusGeometry(1, .038, 5, 32);

// IDs 0..7 are the scan order in tools/town-materials.md.
const finishes = new Map([
  [brick, 1], [soot, 1], [slate, 2],
  [granite, 3], [limestone, 3], ['#58646e', 3], ['#6f7982', 3],
  [timber, 4], ['#80593a', 4], ['#553c2e', 4], ['#514f45', 5], [tile, 6],
  [plaster, 7], ['#bf9572', 7], ['#702e2c', 7], ['#d6c29a', 7], ['#762d27', 7], ['#e0ba84', 7],
  [glass, 8], [fire, 9], [lamp, 10],
  // 11 is plain paint. Rock, gasbag, fountain, sail, enamel dial and fur follow.
  ['#494540', 12], ['#323639', 12], ['#a28966', 13], ['#285159', 14],
  ['#47443f', 19], ['#3f3a35', 19],
  ['#b7a58b', 18], ['#686059', 18],
  ['#d2b991', 15], ['#d6bf92', 16], ['#352e2b', 17], ['#ae693d', 17], ['#c6ad90', 17],
]);
const surface = color => metals.has(color) ? 0 : finishes.get(color) ?? 11;

// Bake soft contact and lamplight footprints on the paving once per mount.
// The red channel attenuates daylight. Green stores lamp spill and blue marks the road bed.
export function pavingLight(places, lanterns, beds) {
  const sheet = document.createElement('canvas');
  sheet.width = 1024;
  sheet.height = 768;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#f00';
  ctx.fillRect(0, 0, 1024, 768);
  ctx.translate(512, 384);
  ctx.scale(20, 20);
  ctx.shadowColor = 'rgba(0,0,0,.82)';
  ctx.shadowBlur = 13;
  ctx.fillStyle = '#470000';
  for (const { x, z, yaw } of places) {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-yaw);
    ctx.fillRect(-1.34, -1.1, 2.68, 2.2);
    ctx.restore();
  }
  ctx.shadowColor = 'transparent';
  ctx.globalCompositeOperation = 'lighter';
  function pool(x, z, r, strength) {
    const light = ctx.createRadialGradient(x, z, 0, x, z, r);
    light.addColorStop(0, '#00ff00');
    light.addColorStop(0.48, '#004d00');
    light.addColorStop(1, '#000000');
    ctx.globalAlpha = strength;
    ctx.fillStyle = light;
    ctx.fillRect(x - r, z - r, r * 2, r * 2);
  }
  for (const { x, z, yaw } of places) pool(x + 1.4 * Math.sin(yaw), z + 1.4 * Math.cos(yaw), 1.35, 0.61);
  for (const [x, z] of lanterns) {
    pool(x, z, 2.25, 0.89);
    pool(-x, z, 2.25, 0.89);
  }
  pool(0, 0, 3.8, 1);
  // A single continuous cobbled surface. Round the bends and join routes
  // at junctions without overlapping coplanar triangles at their ends.
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.58;
  ctx.strokeStyle = '#0000ff';
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const path of lanes) {
    ctx.beginPath();
    for (const [x, z] of path) ctx.lineTo(x, z);
    ctx.stroke();
  }
  ctx.fillStyle = '#0000ff';
  ctx.beginPath();
  ctx.arc(0, 0, 2.7, 0, tau);
  ctx.fill();
  // The fourth channel reserves soil under the trees without altering
  // the three lighting and lane channels above.
  ctx.globalCompositeOperation = 'destination-out';
  for (const [x, z, r] of beds) {
    const bed = ctx.createRadialGradient(x, z, 0, x, z, r);
    bed.addColorStop(0, 'rgba(0,0,0,.96)');
    bed.addColorStop(0.46, 'rgba(0,0,0,.76)');
    bed.addColorStop(1, 'transparent');
    ctx.fillStyle = bed;
    ctx.fillRect(x - r, z - r, 2 * r, 2 * r);
  }
  const map = new T.CanvasTexture(sheet);
  map.flipY = false;
  return map;
}

function weather(shader) {
  Object.assign(shader.uniforms, maps, this.userData.sky, this.userData.visibility);
  shader.uniforms.lamps = this.userData.lamps;
  shader.uniforms.townTime = this.userData.townTime;
  shader.uniforms.paving = this.userData.paving;
  shader.vertexShader = `
    attribute vec4 surfaceId;
    varying vec3 localP;
    varying vec3 worldP;
    varying vec3 faceN;
    varying vec4 finish;
    varying vec3 sight;
  ` + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    localP = position;
    worldP = (modelMatrix * vec4(position, 1.)).xyz;
    faceN = normal;
    finish = surfaceId;
    // Incident ray in the pane's own axes. Rotating hulls and the mirror
    // camera both see the room from their actual side of the glass.
    vec3 ray = (worldP-cameraPosition) * mat3(modelMatrix);
    sight = vec3(dot(ray,vec3(normal.z,0.,-normal.x)),ray.y,-dot(ray,normal));
  `);
  shader.fragmentShader = `
    uniform sampler2D scans, paving;
    uniform highp sampler3D skyVolume, lampVolume;
    uniform vec3 skyOrigin, skyExtent;
    uniform vec3 sun;
    uniform float day, night;
    ${outdoorScan}
    ${valleyMist}
    ${skyScan}
    uniform float lamps, townTime;
    varying vec3 localP;
    varying vec3 worldP;
    varying vec3 faceN;
    varying vec4 finish;
    varying vec3 sight;
    // Derivatives of unwrapped coordinates preserve the mip level at tile seams.
    vec3 scan(vec2 p, vec2 cell) {
      vec2 st = (cell + .03125 + .9375 * fract(p)) * .25;
      return textureGrad(scans, st, dFdx(p)*.234375, dFdy(p)*.234375).rgb;
    }
    vec3 bump(vec3 N, vec2 uv, vec2 slope, vec3 pos) {
      vec3 a = cross(dFdy(pos), N), b = cross(N, dFdx(pos));
      vec3 u = a*dFdx(uv.x) + b*dFdy(uv.x);
      vec3 v = a*dFdx(uv.y) + b*dFdy(uv.y);
      return normalize(N + (u*slope.x + v*slope.y) * inversesqrt(max(1.e-12,max(dot(u,u),dot(v,v)))));
    }
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    float id = floor(finish.x+.5);
    bool hull = id == 19.;
    if (hull) id = 0.;
    vec3 n = abs(normalize(faceN));
    vec2 plane = vec2(n.x > n.z ? localP.z : localP.x, localP.y);
    bool roof = id == 2. || id == 6.;
    bool masonry = id == 1. || id == 3.;
    bool curved = finish.w < .5 && finish.y > .5;
    if (curved) plane = vec2(localP.z,finish.z/48.);
    else if (roof && n.y < .99) plane.y /= max(length(n.xz), .28);
    else if (n.y > .77) plane = localP.xz;
    float scale = id == 1. ? 1.12 : id == 2. ? .46 : id == 3. ? .56 : id == 4. ? .62 : id == 5. ? .72 : id == 6. ? .58 : .56;
    vec2 st = plane*scale;
    // Steep faces and distant spires can cover many atlas tiles per pixel.
    // Fade to the scan mean before lower mip levels mix adjacent materials.
    float footprint = max(length(dFdx(st)), length(dFdy(st)));
    vec2 cell = vec2(mod(id,4.),floor(id/4.));
    vec3 tint = diffuseColor.rgb;
    vec3 details = vec3(.5,.5,.78);
    float crevice = 1.;
    float moss = 0.;
    vec3 groundLight = vec3(1.,0.,0.);
    #ifdef TOWN_REFLECTION
    // The water already filters and warps these colours. Use the scan mip
    // for broad markings and keep the live lights, glass and rooms below.
    if (id < 8.) {
      vec2 uv = (cell + .03125 + .9375 * fract(st)) * .25;
      vec3 flecks = textureLod(scans,uv,4.).rgb;
      diffuseColor.rgb *= mix(vec3(1.),2.*flecks,id == 0. ? .48 : .86);
      if (id == 0.) diffuseColor.rgb *= .95;
      if (masonry) diffuseColor.rgb *= mix(vec3(.26,.38,.31),vec3(.91),smoothstep(-1.08,-.56,worldP.y));
      if (hull) diffuseColor.rgb *= vec3(.78,.93,.99);
      float baseAO = .61 + .39 * smoothstep(-.08,.61,worldP.y);
      diffuseColor.rgb *= mix(.82,baseAO,smoothstep(-1.1,-.35,worldP.y));
    }
    if (id == 12.) diffuseColor.rgb *= .52 + .95 * smoothstep(-1.26,-.56,worldP.y+.085);
    if (id == 13.) diffuseColor.rgb *= .82;
    #else
    if (id < 8.) {
      // Blend X/Z projection on curved columns and bevels to prevent texture stretching.
      float blend = smoothstep(.35, .65, n.x / max(n.x + n.z, .001));
      vec3 flecks;
      if (n.y <= .77 && !roof && n.x > .22 && n.z > .22) {
        vec2 stX = vec2(localP.z, localP.y) * scale;
        vec2 stZ = vec2(localP.x, localP.y) * scale;
        flecks = mix(scan(stZ, cell), scan(stX, cell), blend);
        details = mix(scan(stZ, cell + vec2(0.,2.)), scan(stX, cell + vec2(0.,2.)), blend);
      } else {
        flecks = scan(st, cell);
        details = scan(st, cell + vec2(0.,2.));
      }
      float resolve = 1. - smoothstep(.075,.48,footprint);
      flecks = mix(vec3(.5),flecks,resolve);
      details = mix(vec3(.5,.5,.72),details,resolve);
      vec3 albedo = clamp(2.*flecks,.2,2.04);
      diffuseColor.rgb *= mix(vec3(1.), albedo, id == 0. ? .54 : .96);
      if (id == 0.) {
        float oxidation = smoothstep(.02,.30,flecks.r-flecks.b);
        float wear = smoothstep(.55,.88,flecks.g);
        float warmMetal = smoothstep(.05, .28, tint.r - tint.b);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.031,.112,.089), oxidation * (.14 + .56 * warmMetal));
        diffuseColor.rgb *= mix(.92 + .18 * wear, .84 + .32 * wear, warmMetal);
        if (hull) {
          // Runoff crosses the joined plates, interrupted by a glossy
          // waterline where the waves are continually wetting the paint.
          float streak = scan(plane*vec2(1.56,.31),vec2(3.,1.)).g;
          float chalk = smoothstep(.56,.79,streak+.12*flecks.r);
          float tide = 1.-smoothstep(-1.23,-.88,worldP.y+.19*(streak-.5));
          diffuseColor.rgb = mix(diffuseColor.rgb*vec3(1.13,1.33,1.42),vec3(.158,.061,.021),chalk*.68);
          diffuseColor.rgb *= (.69+.81*streak)*(1.-.54*tide);
          details.b = mix(.74-.18*wear,.076,tide);
        }
      } else {
        float drainage = scan(plane*vec2(.64,.13) + vec2(localP.x*.05, 0.),vec2(3.,1.)).r;
        diffuseColor.rgb *= .64 + .62 * drainage;
        // Mortar/slate crevice darkening from scan luminance & subtle masonry block tint variation.
        float lum = dot(flecks, vec3(.3,.59,.11));
        crevice = smoothstep(.16, .58, lum);
        if (masonry) {
          float tide = 1.-smoothstep(-1.08,-.56,worldP.y + .27*(drainage-.5));
          diffuseColor.rgb *= mix(vec3(1.),vec3(.26,.38,.31),tide);
          details.b *= 1.-.86*tide;
          float blockTone = hash21(floor(st * vec2(3.5, 7.) + localP.xz * .2));
          diffuseColor.rgb *= (.84 + .26 * crevice) * (.91 + .17 * blockTone);
        }
        if (roof) {
          float damp = scan(plane * .26 + localP.xz * .07, vec2(3.,1.)).g;
          moss = smoothstep(.58, .86, damp) * smoothstep(.2, .85, n.y);
          diffuseColor.rgb = mix(diffuseColor.rgb * (.85 + .22 * crevice), vec3(.14,.21,.13), moss * .34);
        }
        if (id == 7.) {
          // Aged plaster stains near eaves and base.
          float stain = scan(plane * .34 + localP.xz * .09, vec2(3.,1.)).b;
          diffuseColor.rgb *= .86 + .24 * stain;
        }
      }
      // Stronger ground-contact dampness and occlusion where walls meet cobblestones.
      float baseAO = .61 + .39 * smoothstep(-.08,.61,worldP.y);
      baseAO = mix(.82,baseAO,smoothstep(-1.1,-.35,worldP.y));
      diffuseColor.rgb *= baseAO;
      if (id == 5.) {
        // Worn paving down the centre, lichen taking hold between the stones near walls.
        vec4 pavement = texture2D(paving,.5+worldP.xz*vec2(20./1024.,20./768.));
        groundLight = pavement.rgb;
        float verge = 1. - groundLight.b;
        diffuseColor.rgb *= vec3(2.59,2.4,2.12);
        vec3 setts = sampleLand(localP.xz*.57,2.,0.);
        float cracks = 1.-smoothstep(.23,.49,setts.r);
        float puddle = smoothstep(.50,.74,scan(localP.xz*.104,vec2(3.,1.)).r);
        diffuseColor.rgb = mix(diffuseColor.rgb,tint*pow(2.*setts,vec3(1.38))*.91,verge)
                         * mix(1.2,.73,puddle);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.038,.052,.018),cracks*verge*.71);
        details = mix(details,sampleLand(localP.xz*.57,2.,1.),verge);
        details.b *= 1.-puddle*.79;
        if(pavement.a < .99) {
          vec3 litter = sampleLand(localP.xz*.77,1.,0.);
          float soil = smoothstep(.04,.52,1.-pavement.a+.43*(litter.g-.54))*verge;
          vec3 earth = mix(vec3(.046,.028,.012),vec3(.057,.091,.023),smoothstep(.39,.66,litter.g));
          diffuseColor.rgb = mix(diffuseColor.rgb,earth*litter*1.9,soil);
          details = mix(details,sampleLand(localP.xz*.77,1.,1.),soil);
          groundLight.r = mix(groundLight.r,.79,soil);
        }
      }
    }
    if (id == 12.) {
      // Separate rock strata and lichens. Project on all axes so the scan
      // follows undercuts and ledges as the camera rounds the island.
      vec3 weights = pow(n,vec3(4.));
      weights /= dot(weights,vec3(1.));
      vec3 p = localP * vec3(.32,.47,.32);
      vec3 rock = weights.x*sampleLand(p.zy,0.,0.) + weights.y*sampleLand(p.xz,0.,0.)
                + weights.z*sampleLand(p.xy,0.,0.);
      vec3 pores = weights.x*sampleLand(p.zy,0.,1.) + weights.y*sampleLand(p.xz,0.,1.)
                 + weights.z*sampleLand(p.xy,0.,1.);
      float wet = 1.-smoothstep(-1.28,-.56,worldP.y+rock.r*.17);
      vec3 lichen = p*1.37;
      vec3 crust = weights.x*sampleLand(lichen.zy,1.,0.) + weights.y*sampleLand(lichen.xz,1.,0.)
                 + weights.z*sampleLand(lichen.xy,1.,0.);
      float mossCover = smoothstep(.47,.74,crust.g)*smoothstep(.05,.7,faceN.y)*(1.-wet);
      diffuseColor.rgb = mix(tint*vec3(1.33,1.31,1.28),vec3(.151,.158,.085),mossCover)
                       * pow(max(vec3(.16),rock*2.),vec3(1.65)) * (.67+crust*.65) * (1.-.58*wet);
      details = vec3(pores.rg,mix(pores.b,.1,wet));
    }
    if (id == 13.) {
      // A single continuous weave wraps around the gasbag. Twelve gores,
      // a narrow double seam and grime accumulating under each lashing.
      float az = atan(localP.y, localP.z)*.159154943;
      vec2 cloth = vec2(localP.x*1.83,az*15.);
      float panel = fract(az*12.);
      float seam = min(panel,1.-panel);
      float width = min(.35,fwidth(az*12.));
      float thread = smoothstep(.008,.034+width,seam);
      float stitch = 1.-smoothstep(.005,.018+width,abs(seam-.065));
      float strap = abs(fract(localP.x/.68+.5)-.5);
      float grime = smoothstep(.0,.16,strap);
      vec3 flax = sampleLand(cloth,3.,0.);
      float cloud = scan(plane*.38,vec2(3.,1.)).r;
      diffuseColor.rgb *= (.27+1.42*flax) * (.68+.56*cloud) * (.61+.39*thread) * (.85+.15*grime)
                        * (1.-.24*stitch) * (.87+.13*sin(seam*3.14));
      // Weathered ochre binding alongside a pair of faded madder bands.
      float band = abs(abs(localP.x)-3.06);
      float bleed = clamp(fwidth(localP.x),.008,.14);
      float dye = 1.-smoothstep(.201,.201+bleed,band);
      float braid = 1.-smoothstep(.017,.017+bleed,abs(band-.244));
      diffuseColor.rgb *= mix(vec3(1.),vec3(.55,.137,.104),dye*(1.22-.55*cloud));
      diffuseColor.rgb *= mix(vec3(1.),vec3(.86,.60,.32),braid);
      details = sampleLand(cloth,3.,1.);
      details.rg += .045 * sin(vec2(59.,73.)*localP.x + 27.*az) * (1.-grime);
      st = cloth;
    }
    if (id == 15.) {
      vec2 flax = vec2(localP.z,localP.y) * 3.;
      diffuseColor.rgb *= .27+1.43*sampleLand(flax,3.,0.);
      details = sampleLand(flax,3.,1.);
      st = flax;
    }
    if (id == 14.) {
      float r = length(localP.xz);
      // Wavelets centred at the individual splash points around the basin.
      float sector = floor(atan(localP.x,localP.z)*1.909859+.5)*.523599;
      vec2 drop = localP.xz-.967*vec2(sin(sector),cos(sector));
      float d = length(drop);
      vec2 undulations = sampleLand(localP.xz*.71 + townTime*.027,0.,1.).rg-.5;
      float ripple = sin(d*101.-townTime*9.+undulations.x*4.)*.21 * exp(-4.*d);
      vec2 slope = undulations*.84 + ripple*drop/max(.01,d);
      details = vec3(.5 + slope, .03);
      diffuseColor.rgb *= .66 + .34*undulations.y;
      float splash = 1.-smoothstep(.01,.12,d+.13*undulations.x);
      diffuseColor.rgb += vec3(.62,.75,.72)*splash;
      st = localP.xz;
    }
    if (id == 18.) {
      // Dressed stone retains mineral streaks without the masonry joints
      // that would run straight across a monolithic portico shaft.
      vec2 grain = plane*vec2(2.91,.85);
      vec3 mineral = sampleLand(grain,0.,0.);
      float trail = scan(plane*vec2(.83,.16),vec2(3.,1.)).g;
      float grime = smoothstep(.37,.78,trail);
      diffuseColor.rgb *= (.61+.63*mineral) * (1.05-.34*grime) * (.73+.27*smoothstep(.1,1.1,localP.y));
      details = mix(vec3(.5,.5,.77),sampleLand(grain,0.,1.),.38);
      st=grain;
    }
    if (id == 17.) {
      vec2 fur = plane*vec2(14.,4.6);
      float stripe = sin(localP.y*114.+4.*sin(localP.x*53.)+localP.z*16.);
      float tiger = smoothstep(.45,.89,stripe) * (1.-smoothstep(.1,.29,tint.b));
      diffuseColor.rgb *= (.62+.79*scan(fur,vec2(0.,1.)).r)*(1.-tiger*.46);
      details.b = 1.;
    }
    #endif
    // Uneven drawn glass picks up streaks of sky across the roof lights.
    bool roofLight = id == 8. && finish.w < .5;
    if (roofLight) {
      vec3 waviness = scan(plane*vec2(2.4,.64),vec2(3.,3.));
      details = vec3(.5 + (waviness.rg-.5)*.37,.62+.24*waviness.b);
      diffuseColor.rgb *= .54+.78*scan(plane*vec2(2.7,.32),vec2(3.,1.)).r;
    }
    float metal = float(id == 0.);
    float warmGold = metal * smoothstep(.05, .28, tint.r - tint.b);
    float pane = float(id == 8. || id == 10. || id == 14.);
    if (id == 10.) diffuseColor.rgb = mix(vec3(.023,.041,.054), tint*.21, lamps);
    if (id == 16.) diffuseColor.rgb *= .76+.45*scan(plane*.83,vec2(3.,1.)).r;
    if (id == 9.) diffuseColor.rgb = mix(vec3(.64,.41,.17), tint, lamps);
  `).replace('#include <roughnessmap_fragment>', `
    #include <roughnessmap_fragment>
    float wetMoss = moss * .22;
    roughnessFactor = clamp(.26 + .66*details.b - .10*metal - .04*warmGold - .60*pane - wetMoss + (1.-crevice)*.14,.22,.96);
  `).replace('#include <metalnessmap_fragment>', `
    #include <metalnessmap_fragment>
    metalnessFactor = (hull ? .37 : .74) * metal + .08 * warmGold + .34 * pane;
  `).replace('#include <normal_fragment_maps>', `
    #include <normal_fragment_maps>
    #ifndef TOWN_REFLECTION
    if (id < 8. || id >= 12. || roofLight) normal = bump(normal,st,(details.rg-.5)*(roof ? 3.8 : masonry ? 2.75 : id == 12. ? 4.5 : 2.25), -vViewPosition);
    // Include the perturbation in specular filtering. This keeps a tiny
    // bright reflection from flashing on and off as the camera orbits.
    vec3 dx = dFdx(normal), dy = dFdy(normal);
    float variance = max(dot(dx,dx),dot(dy,dy));
    roughnessFactor = sqrt(min(1., roughnessFactor*roughnessFactor + min(.083,.18*variance)));
    #endif
  `).replace('#include <aomap_fragment>', `
    #include <aomap_fragment>
    vec3 outward = transformDirectionByInverseViewMatrix(nonPerturbedNormal,viewMatrix);
    vec3 voxel = (worldP + outward*.24 - skyOrigin) / skyExtent;
    float openSky = texture(skyVolume,voxel.xzy).r;
    float visibility = mix(.36,1.0,openSky);
    reflectedLight.indirectDiffuse *= visibility;
    reflectedLight.indirectSpecular *= mix(.56,1.,openSky);
    reflectedLight.directDiffuse *= mix(.75,1.,openSky);
  `).replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    if (id == 5.) {
      diffuseColor.rgb *= groundLight.r;
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.86,.82,.31) * groundLight.g * lamps;
    }
    if (lamps > .001 && pane == 0. && id != 9.) {
      vec3 voxel = (worldP-skyOrigin)/skyExtent;
      float bounce = texture(lampVolume,voxel.xzy).r;
      totalEmissiveRadiance += lamps*bounce*diffuseColor.rgb*vec3(1.16,.52,.178)*(1.-.47*metal);
    }
    if (id == 16.) totalEmissiveRadiance += vec3(.85,.45,.139)*lamps*(.66+.59*scan(plane*.89,vec2(3.,1.)).r);
    if (id == 9.) {
      float filament = scan(plane*.57 + townTime*.017,vec2(3.,1.)).g;
      totalEmissiveRadiance += tint * (.24 + 3.6 * lamps) * (.74+.52*filament);
    }
    if (pane > 0.) {
      // Fresnel sunset sky reflection across window glass.
      vec3 viewDir = normalize(vViewPosition);
      float fresnel = pow(max(0.,1. - abs(dot(normal, viewDir))), 3.2);
      vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-viewDir,normal),viewMatrix);
      vec3 skyRefl = skyColor(reflected,sun,day,night,townTime,3.);
      vec3 street = vec3(.18,.17,.16) * (1.+day-.94*night);
      skyRefl = mix(street,skyRefl,smoothstep(-.16,.16,reflected.y));
      totalEmissiveRadiance += skyRefl * ((roofLight ? .22 : .096) + .58*fresnel) * (id == 10. ? .45 : 1.);
    }
    if (finish.w > .5) {
      // The lower quarter of the panorama sheet contains four rooms.
      // Keep the ray and its derivatives continuous as the glass turns.
      vec2 uv = finish.yz/255.;
      vec2 border = min(uv,1.-uv);
      float reveal = smoothstep(.01,.13,min(border.x,border.y));
      vec2 arc = atan(sight.xy,vec2(max(.01,sight.z)));
      vec2 angle = (uv-.5)*vec2(1.38,1.12)+arc*.83;
      float room = mod(floor(finish.w+.5),4.);
      float seed = fract(floor(finish.w+.5)*.137);
      vec2 coord = vec2(angle.x*.159155+seed,angle.y*.56+.5);
      float lod = clamp(log2(max(1.,length(fwidth(coord)*vec2(1024.,256.)))),0.,4.);
      vec2 pos = clamp(vec2(fract(coord.x),coord.y),vec2(.009,.046),vec2(.991,.954));
      vec2 cell = vec2(mod(room,2.),1.-floor(room*.5));
      vec3 roomLight = textureLod(panoramas,(cell+pos)*vec2(.5,.125),lod).rgb;
      float value = dot(roomLight*roomLight,vec3(.24,.62,.14));
      vec3 amber = mix(vec3(1.,.34,.055),vec3(1.,.61,.21),seed);
      float glimmer = id==10. ? lamps*(.79+.55*seed) : 0.;
      vec3 source = vec3(.22,.27,.31)*(1.-night)*.36 + glimmer*amber*1.34;
      totalEmissiveRadiance += source*(.061+value*1.52)*(.42+.58*reveal);
    } else if (id == 10.) {
      totalEmissiveRadiance += vec3(1.,.52,.19)*lamps*.72;
    }
  `).replace('#include <opaque_fragment>', `
    #ifndef USE_FOG
      outgoingLight = mountainAir(outgoingLight,worldP,sun,day,night);
    #endif
    #include <opaque_fragment>
  `);
}

function townMaterial(tint = 0) {
  const material = new T.MeshStandardMaterial({ vertexColors: true });
  material.onBeforeCompile = weather;
  material.emissive.set(tint).multiplyScalar(.32);
  return material;
}

// The finishes live on vertices. Reuse the same uniforms across addresses,
// keeping the clock and lighting local to each mounted scene. Highlighting
// swaps the material on the picked mesh without changing its neighbours.
const palettes = new WeakMap();
export function townMaterials(scene) {
  if (!palettes.has(scene)) {
    const palette = {
      base: townMaterial(), hover: townMaterial('#78491a'), selected: townMaterial('#4b2f10'),
      distant: townMaterial(), mirror: townMaterial(),
    };
    palette.distant.fog = false;
    palette.mirror.defines.TOWN_REFLECTION = 1;
    palettes.set(scene, palette);
  }
  return palettes.get(scene);
}

export class Foundry extends Model {
  surfaces = [];
  windows = [];
  sources = [];
  courses = [];

  material(parent) {
    while (parent.parent) parent = parent.parent;
    return townMaterials(parent).base;
  }
  tag(color) {
    const id = surface(color);
    while (this.surfaces.length < this.vertices.length / 3) this.surfaces.push(id);
  }
  part(shape, color, ...args) {
    if (color === fire || color === lamp) {
      const [x, y, z, w, h, d] = args;
      const area = Math.max(w * h, h * d, d * w);
      const energy = color === fire ? Math.min(2.3, 0.115 + 2.52 * area) : Math.min(0.055, 0.011 + 0.16 * area);
      this.sources.push([x, y, z, energy]);
    }
    if ((color === glass || color === lamp) && (shape.type === 'BoxGeometry' || shape.type === 'CylinderGeometry')) {
      const room = 1 + ((this.windows.length * 31 + this.vertices.length) % 254);
      this.windows.push({ start: this.surfaces.length, uv: shape.attributes.uv, room });
    }
    super.part(shape, color, ...args);
    this.tag(color);
  }
  quad(color, a, b, c, d, arc) {
    if (arc) this.courses.push({ start: this.surfaces.length, arc });
    // Sheet metal, sails and gables need a back face. Model only those
    // explicitly so the GPU can cull hidden faces on every closed solid.
    const triangle = c === d || a === d || d.every((v, i) => v === a[i]) || d.every((v, i) => v === c[i]);
    super.quad(color, a, b, c, triangle ? c : d);
    if (triangle) super.quad(color, c, b, a, a);
    else super.quad(color, a, d, c, b);
    this.tag(color);
  }
  ring(color, x, y, z, r, rx = 0, ry = 0, rz = 0) {
    this.part(r < 0.6 ? smallRing : torus, color, x, y, z, r, r, r, rx, ry, rz);
  }
  globe(color, x, y, z, r, h = r, depth = r) {
    this.part(Math.max(r, h, depth) < 0.25 ? bead : sphere, color, x, y, z, r, h, depth);
  }
  mesh(parent, ...args) {
    const result = super.mesh(parent, ...args);
    if (this.sources.length) result.userData.sources = this.sources;
    // Keep finish, window coordinates and room seed in one four-byte attribute.
    const packed = new T.Uint8BufferAttribute(this.surfaces.length * 4, 4);
    for (let i = 0; i < this.surfaces.length; i++) packed.setX(i, this.surfaces[i]);
    for (const { start, uv, room } of this.windows) {
      for (let j = 0; j < uv.count; j++) {
        packed.setXYZW(start + j, this.surfaces[start], Math.round(255 * uv.getX(j)), Math.round(255 * uv.getY(j)), room);
      }
    }
    // Non-window sheets can reuse the UV bytes. Carry the accumulated
    // arc length across each vault, including the reversed winding.
    for (const {
      start,
      arc: [a, b],
    } of this.courses) {
      const run = [a, a, b, b, a, b, b, a];
      run.forEach((length, j) => packed.setXYZW(start + j, this.surfaces[start], 1, Math.round(48 * length), 0));
    }
    result.geometry.setAttribute('surfaceId', packed);
    return result;
  }
}

// A toothed wheel in the local XY plane. Positive Z faces the harbour.
export function gear(m, x, y, z, r, teeth, color = brass) {
  m.ring(color, x, y, z, r);
  m.ring(copper, x, y, z, r * .87);
  for (let i = 0; i < teeth; i++) {
    const a = i * tau / teeth;
    m.box(color, x + Math.cos(a) * r, y + Math.sin(a) * r, z, .16 * r, 2.9 * r / teeth, .13 * r, 0, 0, a);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8;
    m.beam(color, x, y, z, .9 * r * Math.cos(a), .9 * r * Math.sin(a), 0, .084 * r);
  }
  m.drum(iron, x, y, z, .23 * r, .28 * r, 1, 16, Math.PI / 2);
  m.drum(gold, x, y, z + .15 * r, .13 * r, .05 * r, 1, 8, Math.PI / 2);
}
