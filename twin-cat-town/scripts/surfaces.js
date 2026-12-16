import * as T from './engine.js';

// Decoded once, re-uploaded on remount. All four maps store data, not sRGB.
let loaded;
export const maps = { scans: { value: null }, outdoors: { value: null }, panoramas: { value: null }, foliage: { value: null } };
export function prepareMaterials() {
  const loader = new T.TextureLoader();
  return (loaded ??= Promise.all([T.materialAtlas, T.natureAtlas, T.skyAtlas, T.foliageAtlas].map(url => loader.loadAsync(url))).then(
    ([stone, nature, skies, foliage]) => {
      stone.anisotropy = nature.anisotropy = 8;
      skies.wrapS = T.RepeatWrapping;
      foliage.anisotropy = 4;
      maps.foliage.value = foliage;
      maps.scans.value = stone;
      maps.outdoors.value = nature;
      maps.panoramas.value = skies;
    },
  ));
}

export function releaseMaterials() {
  for (const map of Object.values(maps)) map.value?.dispose();
}

// See tools/town-materials.md for the packed diffuse / normal / roughness rows.
export const outdoorScan = `
  uniform sampler2D outdoors;
  vec3 sampleLand(vec2 p, float tile, float normalRow) {
    vec2 tileScale = vec2(.25,.5);
    vec2 st = (vec2(tile,normalRow)+.03125+.9375*fract(p))*tileScale;
    vec2 dx = dFdx(p), dy = dFdy(p);
    vec3 texel = textureGrad(outdoors,st,dx*.9375*tileScale,dy*.9375*tileScale).rgb;
    float farFade = smoothstep(.09,.52,max(length(dx),length(dy)));
    return mix(texel,vec3(.5,.5,.5+.24*normalRow),farFade);
  }
`;

// Wrap longitude without interpolating across the seam. The upper hemispheres
// are cube-root encoded so that a small local texture retains cloud highlights.
export const skyScan = `
  uniform sampler2D panoramas;
  uniform vec3 pole;
  vec3 hemisphere(float u, float elevation, float row, float lod) {
    float v = clamp(elevation,.018,.982);
    vec3 color = textureLod(panoramas,vec2(u,(1.+row+v)*.25),lod).rgb;
    return color*color*color;
  }
  vec3 skyColor(vec3 dir, vec3 sun, float day, float night, float time, float lod) {
    float azimuth = atan(dir.x,-dir.z)*.159154943;
    float y = asin(clamp(dir.y,0.,1.))*.636619772;
    float duskHeight = y*(1.91-.91*y);
    float facing = max(dot(dir,sun),0.);
    // The clouds belong to the atmosphere. Suppress the photographed
    // hotspots, then add forward scattering around the actual sun.
    float u = azimuth + .6 + time*.00048;
    vec3 noon = hemisphere(u,y,2.,lod);
    float cover = hemisphere(u,y,2.,5.).g;
    noon *= vec3(1.26,1.79,2.39)/(1.+3.8*max(0.,cover-.21));
    noon += vec3(.53,.46,.38)*pow(facing,16.);
    vec3 dusk = hemisphere(u,duskHeight,1.,lod);
    // The scanned sunset includes a burnt-out disc at u=.60, v=.05.
    // Fill that patch with an unlit cloud bank from the same latitude.
    vec2 flare = vec2(fract(u-.10)-.5,duskHeight-.05)*vec2(6.,5.);
    dusk = mix(hemisphere(u+.32,duskHeight,1.,lod),dusk,smoothstep(.27,1.,length(flare)));
    dusk *= vec3(1.9,1.27,1.);
    dusk += vec3(.87,.32,.083)*pow(facing,13.)+vec3(.34,.17,.082)*exp(-9.*duskHeight);

    // Sample the star field in the rotating equatorial frame. Remove
    // the wide glow in the original photograph, keeping point sources.
    float longitude = atan(dot(dir,cross(pole,sun)),dot(dir,sun))*.159154943 + .21;
    float declination = asin(clamp(dot(dir,pole),-1.,1.));
    float v = .4 + declination*.37;
    vec3 stars = hemisphere(longitude,v,0.,lod);
    float background = hemisphere(longitude,v,0.,4.).g;
    float sparkle = smoothstep(.06,.61,stars.g-background)*(1.-smoothstep(-.17,-.025,sun.y));
    vec3 dark = min(stars,vec3(.14))*vec3(.049,.102,.252) + vec3(.023,.034,.065)*exp(-10.*y);
    dark += sparkle*vec3(.56,.73,.97)*smoothstep(.025,.17,y);
    vec3 air = mix(vec3(.53,.32,.22)+vec3(.84,.41,.13)*pow(facing,4.),vec3(.51,.66,.86),day);
    air = mix(air,vec3(.018,.031,.079),night);
    return mix(air,mix(mix(dusk,noon,day),dark,night),smoothstep(-.065,.023,dir.y));
  }
`;

// The distant masonry and the slopes behind it share the same valley mist.
export const valleyMist = `
  vec3 mountainAir(vec3 color, vec3 p, vec3 sun, float day, float night) {
    vec3 ray = p-cameraPosition;
    float sunward = max(0.,dot(normalize(ray),sun));
    float low = exp(-.19*max(0.,p.y));
    float haze = 1.-exp(-max(0.,length(ray)-22.)*(.0047+.010*low));
    vec3 air = mix(vec3(.20,.235,.31)+vec3(.65,.26,.095)*pow(sunward,4.),vec3(.37,.576,.81),day);
    air = mix(air,vec3(.026,.047,.098),night);
    return mix(color,air,haze*haze);
  }
`;
