'use strict'
// Tide web preview · seascape adapted from the Mac renderer.
'use strict'

// ESO/S. Brunier, The Milky Way panorama. See Notices/Galaxy.txt.
// The chart is equirectangular in Galactic coordinates. Aim a cylindrical
// camera along its great circle, framing the core even during a long wait.
const galaxyGLSL = `
uniform sampler2D panorama;
uniform float chartSize,chartOpacity;
uniform vec4 meteorPath;   // midpoint x, initial y, travel in short-side units
uniform vec4 meteorState;  // elapsed, flight, afterglow, intensity
const float tau=6.28318530718;
vec2 starMap(vec2 uv) {
  float wide=smoothstep(.72,1.46,ar);
  float x=uv.x-.5;
  // Change the camera's heading, not the aspect ratio of the photograph.
  float scale=mix(2.46,2.14,wide);
  float fieldWidth=min(ar*scale,4.72);
  float yaw=x*fieldWidth;
  float alt=(shore-uv.y)*scale;
  // Ease the vertical projection near the zenith, where a cylindrical
  // view would stretch point sources horizontally on portrait displays.
  alt-=.28*sq(max(0.,alt-.55));
  vec3 v=vec3(sin(yaw)*cos(alt),sin(alt),cos(yaw)*cos(alt));
  // A bounded sweep driven by the same two-hour clock as the lunar sky.
  float height=mix(1.32,.779,wide)+.103*orbit.x;
  float offset=mix(1.016,.89,wide)+.13*orbit.x;
  // Anchor the bulge, not the middle of the Galactic equator. Keep the
  // bright part above open water and away from the secondary lighthouse.
  float anchor=mix(.18,.222,wide)+.028*orbit.y;
  float heading=anchor*fieldWidth-atan(sin(offset),cos(height)*cos(offset));
  vec3 east=vec3(cos(heading),0.,-sin(heading));
  vec3 zenith=vec3(sin(heading)*cos(height),sin(height),cos(heading)*cos(height));
  vec3 pole=cross(zenith,east);
  float longitude=atan(dot(v,east),dot(v,zenith));
  float latitude=asin(clamp(dot(v,pole),-1.,1.));
  return vec2(.5+(longitude-offset)/tau,.5-2.*latitude/tau);
}
float chartLuma(vec3 c) { return dot(c,vec3(.24,.66,.10)); }

// Suppress positive, point-sized excursions while retaining dark dust filaments.
// Texture levels are relative to the angular size of the source, not the screen.
vec3 softField(vec2 uv,float lod) {
  vec3 fine=textureLod(panorama,uv,lod).rgb;
  float scale=log2(chartSize/6000.);
  vec3 local=textureLod(panorama,uv,max(lod+.8,2.35+scale)).rgb;
  vec3 broad=textureLod(panorama,uv,max(lod+1.6,3.42+scale)).rgb;
  float l=chartLuma(local);
  float cloud=smoothstep(.047,.24,l);
  float peak=chartLuma(fine)-l;
  float keep=mix(.26,.64,cloud)*(1.-.78*smoothstep(.022,.131,peak));
  // Lift only substantial sources. Small white specks do not inherit a halo.
  keep+=.49*smoothstep(.21,.6,chartLuma(fine))*smoothstep(.069,.163,l);
  vec3 detail=(fine-local)*keep;
  vec3 shape=(local-broad)*mix(.73,1.07,cloud);
  return max(vec3(0.),broad+shape+detail);
}
vec3 gradeField(vec2 uv,vec3 texel){
  // Separate the light of the bulge from the dust in front of it. The
  // narrow warm component follows bright knots; faint lanes stay silver.
  vec2 sep=vec2((fract(uv.x)-.5)*2.,uv.y-.5);
  float l=chartLuma(texel);
  float silver=smoothstep(.064,.38,l);
  float core=exp(-sq(sep.x/.098)-sq(sep.y/.071));
  float warmth=core*smoothstep(.084,.435,l);
  vec3 tint=mix(vec3(.82,.917,1.16),vec3(1.018,.983,1.023),silver);
  tint=mix(tint,vec3(1.27,.981,.702),warmth);
  vec3 field=mix(vec3(l),texel,.54);
  vec3 light=max(vec3(0.),field-vec3(.032))*tint;
  return light*(.752+.355*silver)*(1.-.16*smoothstep(.52,.98,l));
}
// Both sky and sea sample this airlight at the reflected elevation.
vec3 nightAir(float y){
  float fall=smoothstep(-.075,shore,y);
  vec3 blue=mix(vec3(.036,.091,.182),vec3(.168,.251,.37),fall);
  return blue+vec3(.157,.085,.061)*exp(-max(0.,shore-y)*16.);
}
vec3 chartLight(vec2 uv,float blur){
  return gradeField(uv,textureLod(panorama,uv,blur).rgb);
}
// Selected local maxima in the 6000 x 3000 ESO panorama, in source pixels.
// The inverse screen Jacobian keeps the optical point spread circular as
// the camera sweeps. Stellar colours are artistic, not a spectral catalogue.
vec3 accent(vec2 delta,mat2 toScreen,vec3 colour,float size) {
  vec2 offset=toScreen*delta;
  float d2=dot(offset,offset)/sq(size);
  if(d2>420.)return vec3(0.);
  float core=exp(-d2*1.15);
  float bloom=.412*exp(-d2*.131)+.112*exp(-d2*.016);
  float shimmer=.94+.06*sin(seconds*.85+size*94.);
  return (core*mix(colour,vec3(1.),.89)*1.27+bloom*colour)*shimmer*(.59+.345*size);
}
vec3 highlights(vec2 chart){
  vec2 q=vec2(fract(chart.x),chart.y)*vec2(6000.,3000.)-.5;
  mat2 grad=mat2(dFdx(q),dFdy(q));
  if(abs(determinant(grad))<.00001)return vec3(0.);
  float base=max(1.,min(resolution.x,resolution.y)*.00155);
  mat2 J=inverse(grad)/base;
  vec3 pink=vec3(1.,.247,.535),ruby=vec3(1.,.095,.113);
  vec3 pearlBlue=vec3(.46,.72,1.);
  vec3 light=accent(q-vec2(1400.,1136.),J,pearlBlue,.73);
  light+=accent(q-vec2(1666.,1480.),J,pink,1.23);
  light+=accent(q-vec2(1917.,1379.),J,pearlBlue,.85);
  light+=accent(q-vec2(2282.,1497.),J,ruby,.82);
  light+=accent(q-vec2(2442.,1662.),J,pink,.88);
  light+=accent(q-vec2(2585.,1618.),J,pearlBlue,.84);
  light+=accent(q-vec2(2656.,1480.),J,pink,1.59);
  light+=accent(q-vec2(2869.,1247.),J,pearlBlue,.8);
  light+=accent(q-vec2(2915.,1860.),J,ruby,.82);
  light+=accent(q-vec2(3041.,1402.),J,ruby,1.26);
  light+=accent(q-vec2(3169.,1088.),J,pearlBlue,.68);
  return light;
}
// Evaluate time since passage at each point on a finite trajectory. The
// trail stays in the sky after the head burns out, thinning towards both ends.
vec3 meteorLight(vec2 p){
  if(meteorState.w<=0.)return vec3(0.);
  vec2 travel=meteorPath.zw*unit;
  vec2 start=vec2((meteorPath.x-.5)*ar-.5*travel.x,meteorPath.y);
  vec2 ray=p-start;
  float u=dot(ray,travel)/dot(travel,travel);
  if(u<=0. || u>=1.)return vec3(0.);
  float age=meteorState.x-u*meteorState.y;
  float tail=age/meteorState.z;
  if(age<-.025 || tail>=1.)return vec3(0.);
  float burn=smoothstep(0.,.24,u)*(1.-smoothstep(.60,1.,u));
  float dist=dot(ray,normalize(vec2(-travel.y,travel.x)));
  float width=.00073*unit*(.55+.52*burn)*sqrt(meteorState.w);
  float aa=sqrt(sq(width)+sq(.53*px));
  if(abs(dist)>aa*22.)return vec3(0.);
  float d=dist/aa;
  float head=gaussian(age/.011);
  float wake=smoothstep(-.009,.008,age)*exp(-max(age,0.)*13.);
  float lingering=smoothstep(0.,.09,age)*(1.-smoothstep(.0,1.,tail));
  float flare=smoothstep(1.,1.16,meteorState.w);
  float core=gaussian(d)*(.90*head+.78*wake);
  float halo=gaussian(d*.24)*((.26+.17*flare)*head+.088*wake)+.089*head*gaussian(d*.095);
  // Only the faint trail drifts. Its texture is anchored along the track
  // so the afterglow dissipates without crawling along with the head.
  float wind=soft(vec2(u*8.5,meteorPath.x*400.))-.5;
  float drift=wind*flare*5.*smoothstep(.08,1.65,age);
  float trace=gaussian((d-drift)/(1.18+1.42*max(0.,tail)))*lingering*(.04+.13*flare)*(1.+.55*wind);
  vec3 light=vec3(.91,.969,1.)*core+vec3(.47,.74,1.)*halo+vec3(.68,.807,1.)*trace;
  return light*burn*meteorState.w*(width/aa);
}
vec3 galaxySky(vec2 p,vec2 uv) {
  vec2 chart=starMap(uv);
  vec2 chartPixels=chart*vec2(2.,1.);
  float area=max(length(dFdx(chartPixels)),length(dFdy(chartPixels)));
  float lod=clamp(log2(max(1.,area*chartSize*.5))-.18,0.,3.3);
  vec3 stars=gradeField(chart,softField(chart,lod))+highlights(chart);
  float veil=opacityAt(density(p),uv.y)*smoothstep(.24,shore,uv.y);
  float air=exp(-max(0.,shore-uv.y)*12.);
  vec3 sky=nightAir(uv.y)+vec3(.015,.019,.029)*veil;
  return sky+(stars+meteorLight(p))*(1.-.52*air)*(1.-.29*veil);
}
`

// One panorama per WebGL context. The current selection and the lifetime of
// the texture are independent, including when a download finishes mid-switch.
let chartTexture=null,chartPending=null,chartWidth=3200
let themeMix=0,chartFade=0,lastThemeTime=null
function setSceneTheme(name){
  world.theme=name==='galaxy'?'galaxy':'moon'
  if(!gl){stage.classList.add('still');return}
  stage.classList.remove('still')
  if(world.theme==='moon')delete stage.dataset.atlas
  else {
    stage.dataset.atlas=chartTexture?'ready':'loading'
    prepareGalaxy()
  }
}
async function prepareGalaxy(){
  if(!gl || chartTexture)return
  if(chartPending){
    if(world.theme==='galaxy')chartPending.fetchPriority='high'
    return
  }
  const image=chartPending=new Image()
  let texture,bitmap
  try{
    image.decoding='async'
    image.fetchPriority=world.theme==='moon'?'low':'auto'
    image.src='scene/galaxy.jpg'
    await image.decode()
    if(chartPending!==image)return
    const width=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),image.naturalWidth)
    if(window.createImageBitmap){
      // Older WebKit builds may expose the API but reject bitmap options.
      bitmap=await createImageBitmap(image,{resizeWidth:width,resizeHeight:width/2}).catch(()=>null)
    }
    if(chartPending!==image || gl.isContextLost())return
    texture=gl.createTexture()
    if(!texture)throw Error('Panorama texture unavailable')
    gl.activeTexture(gl.TEXTURE1)
    try{
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      const source=bitmap||image
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
      chartWidth=source.width
      gl.generateMipmap(gl.TEXTURE_2D)
    }finally{
      gl.activeTexture(gl.TEXTURE0)
    }
    // Give the GPU a frame to submit the upload before checking for errors.
    await new Promise(requestAnimationFrame)
    if(chartPending!==image || gl.isContextLost())return
    const error=gl.getError()
    if(error!==gl.NO_ERROR)throw Error('Panorama upload '+error)
    gl.uniform1i(locations.panorama,1)
    chartTexture=texture
    delete window.chartErrorMessage
    if(world.theme==='galaxy'){
      stage.dataset.atlas='ready'
      seaFrame=0
      redraw()
    }
  }catch(error){
    if(chartPending!==image)return
    if(texture)gl.deleteTexture(texture)
    window.chartErrorMessage=String(error)
    if(world.theme==='galaxy'){
      stage.dataset.atlas='failed'
      stage.classList.add('still')
    }
  }finally{
    bitmap?.close()
    if(chartPending===image)chartPending=null
  }
}
function themeAmount(sec){
  const instant=reduce||lastThemeTime===null
  const dt=instant?0:clamp(sec-lastThemeTime,0,.12)
  lastThemeTime=sec
  // On slow networks start the sky and reflection together, then blend in
  // the photographic detail as soon as it is available.
  const target=world.theme==='galaxy' && (!reduce||chartTexture) ? 1 : 0
  const step=instant?1:dt/1.55
  if(chartTexture)chartFade=instant||themeMix===0?1:Math.min(1,chartFade+dt/.55)
  themeMix+=clamp(target-themeMix,-step,step)
  gl.uniform1f(locations.chartOpacity,s(0,1,chartFade))
  return s(0,1,themeMix)
}
function changingSky(){
  return themeMix!==Number(world.theme==='galaxy') || (themeMix>0 && chartTexture && chartFade<1)
}

// A single sky and sea, in screen coordinates with y increasing downwards.
// The two views share time, weather and solar elevation. The second camera looks
// towards the lighthouse. Only the primary camera follows the reader.
const seaShared = `#version 300 es
precision highp float;
uniform sampler2D field;
uniform vec2 resolution;
uniform float seconds, energy, space, sunrise, coastView, calm;
uniform vec2 accents; // bass onset, upper bands
uniform float seaLift; // trailing loudness, 0...0.05
uniform vec4 weather; // Milky Way, northern lights, mist, rain
uniform float themeMix;
uniform vec4 orbit; // stellar rotation, lunar track
uniform vec2 illumination; // projected sunlight and depth on the Moon

const float shore=.623;
const vec3 pearl=vec3(1.,.875,.664);
const vec3 ice=vec3(.52,.84,1.);
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float gaussian(float x){return exp(-x*x);}
float n(vec2 p){return textureLod(field,(p+.5)/512.,0.).x;}
float soft(vec2 p){
  vec2 i=floor(p),f=fract(p);
  return n(i+f*f*(3.-2.*f));
}
float fbm(vec2 p) {
  mat2 r=mat2(1.66,1.21,-1.21,1.66);
  float v=.51*soft(p);
  p=r*p+12.; v+=.26*soft(p);
  p=r*p+34.; v+=.132*soft(p);
  p=r*p+6.;  v+=.067*soft(p);
  p=r*p;     v+=.031*soft(p);
  return v;
}
vec3 hash(vec2 cell){
  return textureLod(field,(cell+.5)/512.,0.).rgb;
}
// Large-scale and fine wind shear use the same coordinates on both passes.
float density(vec2 p){
  vec2 q=vec2(p.x*3.4+coastView*6.1,p.y*16.);
  float f=fbm(q+vec2(seconds*.023,12.3));
  float g=fbm(q*vec2(1.89,1.52)+vec2(-seconds*.043+8.,.35*f+seconds*.006));
  return f*.76+g*.36;
}
float opacityAt(float cloud,float y) {
  float veil=cloud+.06*smoothstep(.03,.59,y)+(.135*weather.w+.032*weather.z)*(1.-sunrise);
  return smoothstep(.55,.825,veil);
}
`
const seaVertex=seaShared+`
flat out vec2 moon;
flat out float moonR, transmission, radiance, daylight, disc;
float cover(vec2 p){return opacityAt(density(p),p.y);}
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
  float ar=resolution.x/resolution.y, unit=min(1.,ar);
  float wide=smoothstep(.87,1.24,ar);
  // Keep the lunar light and reflection in open water beside the headline.
  moon=mix(vec2(.18*ar,.207),vec2(.225*ar,.316),wide);
  moon+=vec2(orbit.z*.016*ar,orbit.w*.024);
  // At completion the lunar source fades out before dawn rises in the east.
  // Switch sources only while both discs and their glitter paths are invisible.
  daylight=smoothstep(.33,.51,sunrise);
  disc=1.-smoothstep(.0,.33,sunrise)+smoothstep(.51,.94,sunrise);
  vec2 sun=vec2(-.325*ar*coastView,mix(.57,.461,smoothstep(.48,1.,sunrise)));
  moon=mix(moon,sun,daylight);
  moonR=unit*mix(.099,.078,wide);
  moonR=mix(moonR,.055*unit,coastView);
  // Integrate the cloud cover across the disc here, just three times per draw
  // rather than evaluating several extra noise fields for every sea pixel.
  vec2 a=vec2(.58*moonR,0.), b=a.yx;
  float veil=.32*cover(moon)+.17*(cover(moon+a)+cover(moon-a)+cover(moon+b)+cover(moon-b));
  transmission=mix(1.-.83*veil,1.,daylight);
  float phase=sqrt(clamp(.5+.5*illumination.y,0.,1.));
  disc*=1.-themeMix*(1.-daylight);
  radiance=mix(.065+.935*phase,1.,daylight)*transmission*disc;
}
`
const seaFragment=seaShared+`
flat in vec2 moon;
flat in float moonR, transmission, radiance, daylight, disc;
out vec4 color;
float t,ar,unit,px;
float mist, rain, polar, galaxy, darkSky;
float starLayer(vec2 p,float cells,float threshold,float size,float footprint) {
  vec2 grid=p*cells, id=floor(grid);
  vec3 seed=hash(id);
  float mag=smoothstep(threshold,1.,seed.x);
  vec2 delta=(fract(grid)-.7*seed.yz-.15)/cells;
  // Integrate small stars over the pixel footprint to avoid crawl during motion.
  float width=size+px*.31;
  float aa=sqrt(sq(width)+.58*sq(footprint));
  float r=length(delta)/aa;
  float k=.81+.13*sin(seed.z*74.+t*(.58+seed.y*.64))+.06*sin(t*1.69+seed.x*78.);
  return mag*k*(sq(width/aa)*exp(-r*r*2.)+.092*(width/aa)*exp(-r*.68));
}
${galaxyGLSL}
// Equal-area coordinates around the pole keep the chart continuous through
// every turn, including the far side of the sky. Only the sightline rotates.
vec2 celestial(vec2 p) {
  const float lens=.83;
  vec3 v=normalize(vec3(p.x,shore-p.y,lens));
  if(coastView>.5) v.xz=mat2(.6,-.8,.8,.6)*v.xz;
  vec3 pole=normalize(vec3(-.085,.354,1.));
  vec3 east=normalize(cross(vec3(0.,1.,0.),pole));
  vec3 up=cross(pole,east);
  vec2 chart=vec2(dot(v,east),dot(v,up))*lens*sqrt(2./max(.01,1.+dot(v,pole)));
  chart=mat2(orbit.x,-orbit.y,orbit.y,orbit.x)*chart;
  return vec2(chart.x-.07,.275-chart.y);
}
vec3 stardust(vec2 air) {
  vec2 p=celestial(air);
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float belt=p.x*.84+.3-p.y*.62;
  vec2 g=vec2(belt,p.y);
  float dust=fbm(g*vec2(14.,6.)+97.);
  float b=gaussian((belt-.18+.25*(dust-.5))/.121);
  float milky=b*sq(max(0.,dust+.36*fbm(g*64.)-.23));
  float fine=starLayer(p+vec2(1.7,9.8),107.,.70,.00054,footprint);
  float clear=starLayer(p+vec2(8.,19.),40.,.66,.00088,footprint);
  float gems=starLayer(p+vec2(1.12,8.),15.,.80,.00134,footprint);
  vec3 sky=vec3(.40,.48,.69)*milky*(.18+galaxy*1.12);
  sky+=vec3(.79,.88,1.)*(clear*1.15+fine*(.50+milky*3.7)+gems*1.64);
  // Each interval has a different launch time, bearing, lifetime and brightness.
  float pass=floor(t/57.);
  vec3 pick=hash(vec2(pass,2.));
  float age=(mod(t,57.)-5.-pick.x*45.)/(1.+.66*pick.z);
  if(age>0. && age<1. && pick.y>.22) {
    vec3 seed=hash(vec2(pass,7.));
    vec2 start=vec2((seed.x-.5)*ar*.63+.083,.035+.163*seed.y);
    vec2 v=normalize(vec2(-1.,.29+.53*seed.z));
    vec2 d=air-start;
    float behind=age*.41-dot(d,v);
    float fade=smoothstep(0.,.22,age)*(1.-smoothstep(.31,1.,age));
    sky+=ice*pick.y*fade*exp(-abs(behind)*21.)*smoothstep(-.004,0.,behind)*gaussian(dot(d,vec2(v.y,-v.x))/.00078);
  }
  return sky;
}
vec3 curtain(vec2 p){
  float x=p.x;
  float base=.27+.056*sin(x*5.8+t*.053)+.03*sin(x*10.+t*.097)+.026*soft(vec2(x*13.+t*.069,t*.013));
  float y=(base-p.y), ray=x+.28*y;
  float filaments=.4+.6*fbm(vec2(ray*72.-t*.64,t*.12));
  float power=gaussian(y/(y>0.?.159:.024))*(.56+.47*gaussian(y/.021));
  return mix(vec3(.055,.61,.49),vec3(.29,.13,.61),smoothstep(.0,.17,y))*power*filaments*(.72+.28*cos(x*6.+t*.08));
}
vec3 lunarDisk(vec2 q,vec3 air){
  float z=sqrt(max(0.,1.-dot(q,q)));
  vec2 uv=q/(.61+z);
  float detail=fbm(uv*38.+28.);
  float sea=fbm(uv*5.+vec2(4.6,-3.2)+.38*detail);
  float dark=smoothstep(.48,.71,sea+.16*(detail-.5));
  float ground=1.02-.24*dark-.11*detail+.065*sea+.08*sq(1.-z);
  // Light crosses the sphere while its near-side markings stay put.
  float mu=dot(q,vec2(.931,.365))*illumination.x+z*illumination.y;
  float sun=smoothstep(-.058,.078,mu+.022*(detail-.5))*smoothstep(-1.,-.995,illumination.y);
  vec3 earthshine=air*.986+vec3(.049,.068,.11)*ground;
  vec3 light=mix(vec3(.87,.815,.728),vec3(1.15,1.106,1.),sqrt(sat(mu)))*ground;
  vec3 disk=mix(earthshine,light,sun)*(.85+.15*transmission);
  return mix(disk,vec3(1.15,1.09,.94-.27*q.y),daylight);
}
vec3 skyAt(vec2 p){
  float y=p.y, dusk=smoothstep(.065,.657,y);
  vec2 d=p-moon;
  float radius=length(d)/moonR;
  vec3 top=mix(vec3(.013,.034,.105),vec3(.19,.136,.34),sunrise);
  vec3 mid=mix(vec3(.105,.242,.465),vec3(.85,.385,.435),sunrise);
  vec3 low=mix(vec3(.538,.574,.765),vec3(1.,.681,.431),sunrise);
  vec3 sky=mix(top,mid,smoothstep(-.045,.465,y));
  sky=mix(sky,low,sq(dusk)*dusk);
  float glow=exp(-abs(y-shore)*17.);
  sky+=mix(vec3(.32,.124,.078),vec3(.23,.137,.025),sunrise)*glow;
  vec3 air=sky;
  float cloud=density(p);
  float vapour=opacityAt(cloud,y);
  float clear=(1.-sunrise)*(1.-.72*mist-.65*rain);
  float glare=exp(-max(0.,radius-1.)*.83);
  sky+=clear*(1.-themeMix)*stardust(p)*(1.-smoothstep(.21,.52,y))*(1.-.88*vapour)*(1.-.9*radiance*glare);
  if(polar>.001)sky+=curtain(p)*polar*(1.-sunrise);
  // Direct rays concentrate on the bright limb. Thin cloud spreads softer light.
  vec2 bright=vec2(.931,.365)*illumination.x*(1.-daylight);
  float rim=length(d/moonR-.55*bright);
  float limb=smoothstep(-.15,.46,dot(d/moonR,bright)+.4*illumination.y+daylight);
  float bloom=(.23*exp(-abs(radius-1.)*4.6)+.126*exp(-abs(radius-1.)*1.11))*limb*disc;
  sky+=mix(vec3(.255,.314,.396),vec3(.51,.37,.134),daylight)*exp(-rim*(.21+.124*transmission))*sqrt(radiance);
  sky+=mix(ice,pearl,.43+sunrise*.57)*bloom*(.36+.64*radiance);
  if(radius<1.12){
    float edge=px/moonR+.022*vapour;
    vec3 scattered=mix(air,sky,.38);
    sky=mix(sky,lunarDisk(d/moonR,scattered),disc*(1.-smoothstep(1.-edge,1.+edge,radius)));
  }
  float shade=exp(-rim*.61)*disc;
  vec3 cloudLit=mix(vec3(.25,.38,.58),vec3(1.,.65,.45),sunrise);
  vec3 cloudDark=mix(vec3(.021,.064,.161),vec3(.337,.202,.39),sunrise);
  vec3 clouds=mix(cloudLit,cloudDark,smoothstep(.58,.855,cloud+.08*rain));
  clouds+=pearl*shade*(.18+.45*sqrt(radiance))*(1.-.35*vapour);
  clouds+=vec3(.25,.095,.072)*dusk;
  sky=mix(sky,clouds,vapour*(.29+.4*dusk+.23*rain+.23*shade));
  sky=mix(sky,vec3(.499,.657,.766)+shade*.27,mist*(.055+.58*sq(dusk)));
  return sky;
}
// Each strip of land is projected independently. Lower shelves and reflected
// silhouettes are clipped by the same profile, with haze increasing by depth.
float ridge(float x, float level) {
  float u=x*8.+level*57.;
  float h=.55*soft(vec2(u,level))+.27*soft(vec2(u*2.8,1.2));
  h+=.116*soft(vec2(u*8.,10.))+.06*soft(vec2(u*21.,24.))+.032*soft(vec2(u*68.,1.));
  return h;
}
float ledge(float x){
  float pos=coastView>.5 ? x-.585 : .212-x;
  float ground=coastView>.5 ? .074:.043;
  float v=ground*smoothstep(-.031,.126,pos)+.069*smoothstep(.16,.58,pos);
  return v+(.011+.016*smoothstep(.0,.4,pos))*(ridge(x*ar*3.,4.)-.55);
}
vec3 land(vec3 c,vec2 uv,float waterJitter) {
  float x=uv.x,y=uv.y;
  if(y<.33 || y>.78)return c;
  float distant=x*ar+coastView*.68;
  float edges=smoothstep(.025,.52,abs(x-.5));
  float skyFog=mist*.54+.23*rain;
  vec3 air=mix(vec3(.41,.484,.655),vec3(1.,.661,.419),sunrise);
  for(int i=0;i<3;i++){
    float layer=float(i);
    float foot=shore+.007+layer*.012;
    if(y>foot+.115)continue;
    float r=ridge(distant*(.42+.105*layer),layer+1.);
    float distScale=(i==0?.14:(i==1?.13:.094));
    float h=(r-.26)*distScale*(.57+.8*edges)+.036*edges-.018-.011*layer;
    h-=.041*gaussian((x-.55)/.21);
    float visible=smoothstep(-px,px,h-abs(y-foot)+step(foot,y)*waterJitter);
    vec3 rock=mix(vec3(.026,.07,.165),vec3(.14,.106,.232),sunrise);
    float haze=.6-layer*.21+.19*exp(-abs(foot-y)*50.);
    vec3 col=mix(rock,air,clamp(haze+skyFog*(1.-haze),0.,1.));
    col=mix(col,col*vec3(.21,.26,.29),darkSky);
    float wet=(y>foot ? .68*exp(-abs(y-foot)*28.):1.);
    c=mix(c,col,visible*wet);
  }
  float coastline=shore+.058;
  float altitude=ledge(x);
  float face=coastline-altitude;
  float side=coastView>.5 ? x-.585 : .212-x;
  float mask=smoothstep(-.016,.004,side)*smoothstep(-px,px,y-face)*smoothstep(-px,px,coastline-y+waterJitter*.18);
  vec3 rock=mix(vec3(.014,.04,.106),vec3(.145,.087,.16),sunrise);
  rock+=.028*fbm(vec2(distant*74.,y*47.));
  rock=mix(rock,air,skyFog*.44+.12*exp(-abs(y-coastline)*72.));
  rock*=1.-darkSky*.67;
  c=mix(c,rock,mask);
  float reflected=gaussian((y-coastline)*32.)*step(coastline,y)*smoothstep(-.016,.055,side+waterJitter);
  c=mix(c,rock,.55*reflected);
  // A few small, warm lights along the distant fishing harbour.
  vec2 grid=vec2(distant*151.,y);
  vec3 seed=hash(vec2(floor(grid.x),5.));
  vec2 delta=vec2((fract(grid.x)-.5)/151.,y-coastline+.004+seed.y*.011);
  float intensity=step(.72,seed.x)*smoothstep(.056,.194,side)*(.9+.1*sin(t+seed.y*23.));
  c+=vec3(1.,.591,.24)*(gaussian(length(delta)/.00095)+.13*gaussian(length(delta)/.0037))*intensity;
  c+=pearl*.23*gaussian(delta.x/.0015)*gaussian((delta.y-.029)/.017)*intensity*smoothstep(.001,.004,waterJitter);
  if(coastView>.5){
    float mark=.756;
    vec2 light=vec2(mark,coastline-ledge(mark)-.049*unit);
    vec2 q=(uv-light)*vec2(ar,1.)/unit;
    float r=length(q),beam=.56+.44*sin(t*.47);
    float tower=step(.005,q.y)*step(q.y,.055)*step(abs(q.x),.0048+q.y*.069);
    float house=step(abs(q.x-.016),.012)*step(abs(q.y-.045),.007);
    float roof=step(abs(q.x-.016),.014)*step(abs(q.y-.037)-min(.0,.006-abs(q.x-.016))*.62,.003);
    c=mix(c,rock+.064,house);
    c=mix(c,rock,roof);
    c+=pearl*step(abs(q.y-.043),.0016)*step(abs(abs(q.x-.016)-.004),.0011)*.62;
    float crown=step(abs(q.y-.006),.0014)*step(abs(q.x),.0083);
    crown+=step(abs(q.x),.0075)*step(abs(q.y),.005);
    crown+=step(abs(q.x),.0077)*step(abs(q.y+.006),.001);
    crown+=step(abs(q.x),.007)*step(abs(q.y+.007)+.51*abs(q.x),.004);
    crown+=step(abs(q.x),.00058)*step(abs(q.y+.012),.0029);
    float sideLight=smoothstep(-.007,.002,-q.x);
    c=mix(c,vec3(.19,.207,.25)+.29*sideLight-.16*step(.018,q.y)*step(q.y,.027),tower);
    c+=pearl*.31*step(abs(q.x+.0005),.0009)*step(abs(q.y-.034),.0016);
    c=mix(c,rock,sat(crown));
    c+=vec3(1.,.71,.38)*(.9*gaussian(r/.0048)+.34*gaussian(r/.018)+.13*gaussian(r/.043))*(.7+.5*beam);
    float fan=gaussian((q.y+.043*q.x)/(.003+.082*abs(q.x)));
    c+=pearl*.155*fan*exp(-abs(q.x)*3.7)*beam*step(q.x,0.);
    if(y>coastline)c+=vec3(1.,.64,.254)*(.36+beam*.32)*gaussian((q.x+waterJitter*1.7)/.024)*gaussian((y-.673)/.065)*smoothstep(.001,.006,waterJitter);
  }
  float fog=mist*gaussian((y-shore+.006)/.063)*(.5+.56*soft(vec2(distant*11.+t*.044,y*74.)));
  return mix(c,air,sat(fog));
}
// Perspective projection onto the water plane. Sample opposing swell and
// capillary bands in world space, filtering the bands towards the vanishing line.
float ripple(vec2 q){
  float f=soft(q+vec2(t*.14,-t*.54));
  f+=.62*soft(q*vec2(2.21,1.74)+vec2(-t*.18,-t*.91)+.52*f);
  f+=.34*soft(q*vec2(5.46,2.95)+vec2(.34*t,t*.73)+f*.42);
  f+=.24*soft(q*vec2(9.87,6.76)+vec2(-t*.81,-t*1.61));
  return f-1.1;
}
vec3 water(vec2 p,out float j){
  float depth=sat((p.y-shore)/(1.-shore));
  float z=1./(depth+.134);
  vec2 q=vec2(p.x*z*8.,z*16.);
  float far=smoothstep(0.,.28,depth);
  float wind=ripple(q+vec2(0.,cos(q.x*.32+t*.28)*.43));
  float crossSea=ripple(q*vec2(-.73,.68)+vec2(20.1,4.5));
  float slope=wind*.69+crossSea*.52;
  float swell=sin(q.y*.27+q.x*.21-t*.53+crossSea)*.084+.26*soft(q*.179-t*.08)-.135;
  float rough=1.+rain*.4;
  // The sea keeps its own phase, speed and horizon. Only the amplitude of
  // the existing waves grows, tapering off towards the distant shore.
  float a=(slope*rough+swell)*(1.+far*seaLift);
  j=a*(.015+.022*depth);
  float tilt=sat(.44+a*.84);
  vec3 deep=mix(vec3(.008,.036,.091),vec3(.073,.059,.149),sunrise);
  vec3 sky=mix(vec3(.173,.306,.506),vec3(.735,.387,.392),sunrise);
  vec3 rim=mix(vec3(.60,.52,.681),vec3(1.,.69,.446),sunrise);
  float surface=sat(.54*exp(-depth*2.4)+tilt*(.47-.29*depth)+.115*wind);
  vec3 c=mix(deep,sky,surface);
  c=mix(c,rim,sat(.61*exp(-depth*10.)*(.85+.36*wind)));
  c+=vec3(.04,.11,.151)*smoothstep(.55,.97,tilt)*(.44+.35*far);
  c+=polar*vec3(.021,.213,.122)*exp(-depth*3.7)*tilt;
  c+=mist*vec3(.11,.12,.106)*(.7-.45*depth);
  // A diffuse reflection sampled along the same sightline as the star field.
  if(darkSky>0.){
    vec2 reflected=vec2(p.x/ar+.5+j*.69,shore-(p.y-shore)+j*3.);
    vec3 light=chartOpacity>0. ? chartLight(starMap(reflected),4.1+depth*4.)*chartOpacity : vec3(0.);
    float fresnel=(.22+.46*tilt)*exp(-depth*2.6);
    // At steep viewing angles the reflected stars fall away. Keep the
    // diffuse skylight on the near water, including in the wave troughs.
    float nearWater=smoothstep(.02,.64,depth);
    vec3 scatter=nightAir(reflected.y)*(.084+.355*fresnel+.16*nearWater);
    vec3 tint=vec3(.46,.53,.505)+vec3(.16,.20,.265)*nearWater;
    c=mix(c,c*tint+light*(1.21*fresnel)+scatter,darkSky);
  }
  // Specular glints widen in the foreground. The moon and its glitter path
  // always use the same centre, even as the reader opens and the camera pans.
  float dx=p.x-moon.x;
  float width=(moonR*.51+.13*depth)*rough;
  float x=dx/width;
  float luminance=radiance*exp(-1.49*depth)*(1.-.55*rain-.36*mist);
  float river=exp(-abs(x)*1.28);
  float broken=gaussian((x+.9*crossSea+.36*swell)*1.48);
  float small=soft(q*vec2(6.4,9.7)+vec2(.069*t,-1.9*t));
  float crest=smoothstep(.17,.62,a+(small-.5)*.39+.05-.18*depth);
  crest*=.44+.66*small;
  float flakes=crest*broken;
  // Music catches on the existing wave facets, including on moonless nights.
  // Keep the effect off the sky, subtitles and overall exposure.
  float facets=smoothstep(.38,.86,crest)*smoothstep(.39,.83,small);
  float trail=exp(-depth*2.4)*(.39+.61*gaussian((p.x+.12*ar)/(.28*ar)));
  c+=vec3(.62,.82,1.)*facets*trail*accents.y*.20*(1.-.46*sunrise-.34*rain);
  vec3 shine=mix(vec3(.775,.875,1.),vec3(1.,.757,.369),sunrise);
  c+=shine*luminance*(.28*river+.12*broken+3.28*flakes+.34*river*tilt);
  c+=shine*(1.-transmission)*radiance*.15*gaussian(x*.46)*exp(-depth*3.);
  c+=vec3(.71,.77,.93)*smoothstep(.59,.83,wind)*(.075+river*.69*luminance);
  if(rain>.01){
    // Short expanding rings where drops touch the water.
    vec2 g=vec2(p.x*13.,(p.y-shore)*57.);
    vec3 seed=hash(floor(g));
    float k=fract(t*.89+seed.x);
    float r=length(fract(g)-.5-.26*(seed.yz-.5));
    c+=ice*.135*gaussian((r-.35*k)/.021)*sq(1.-k)*rain*far;
  }
  return c;
}
float streaks(vec2 p,float scale,float rate){
  vec2 g=vec2((p.x+p.y*.15)*scale,p.y*scale*.084);
  g.y-=rate*t+hash(vec2(floor(g.x),4.)).z*12.;
  vec3 seed=hash(floor(g));
  vec2 delta=fract(g)-.5;
  return step(.76,seed.x)*gaussian((delta.x+seed.y*.45-.22)*22.)*gaussian(delta.y*5.6);
}
// A luminous, music-driven ripple, refracted below the horizon.
vec3 sound(vec2 uv,float jitter) {
  float u=(uv.x-.5)*2., tip=1.-smoothstep(.43,.967,abs(u));
  float envelope=.87*gaussian((u+.21+.088*sin(t*.34))/.249)+.62*gaussian((u-.27)/.179)+.11;
  float k=(uv.y-shore+.004)/unit;
  float gain=tip*envelope*(.01+.022*energy+.021*accents.x)*(.74+.26*space)*(1.-.43*sunrise-.11*calm);
  vec3 tone=mix(mix(vec3(.149,.648,1.),vec3(.737,.496,1.),smoothstep(-.59,.67,u)),pearl,.84*gaussian(u/.24)+.11);
  float strength=0.;
  for(int i=-1;i<=1;i++){
    float off=float(i)*(.61+.35*sin(t*.32));
    float wave=.72*sin(9.4*u-t*.76+off)+.29*sin(17.6*u+t*1.13-off)+.13*cos(27.*u+t*.42);
    float diff=k+gain*wave;
    float r=max(.00061,px*.61/unit);
    strength+=(i==0?1.:.39)*(gaussian(diff/r)+.27*gaussian(diff/.004)+.11*gaussian(diff/.014));
  }
  float caustic=gaussian((k+jitter*2.)/.041)*step(0.,k)*(.11+smoothstep(.001,.006,jitter)*.27);
  // A silvery crest on open water. Let its reflection break up with the waves.
  float lit=radiance*gaussian(((uv.x-.5)*ar-moon.x)/(.13+.15*unit));
  tone=mix(tone,mix(ice,pearl,.34+.43*lit),.56);
  tone=mix(tone,vec3(.87,.70,.51)*.59,darkSky);
  return tone*tip*(strength*(.55+.21*energy+.13*accents.x)+caustic*(.72+.59*lit))*
         (.86-.42*coastView)*(1.-.49*sunrise-.22*mist-.13*rain);
}
void main(){
  ar=resolution.x/resolution.y; unit=min(1.,ar); px=1./resolution.y;
  vec2 uv=vec2(gl_FragCoord.x/resolution.x,1.-gl_FragCoord.y/resolution.y);
  vec2 p=vec2((uv.x-.5)*ar,uv.y);
  t=seconds;
  galaxy=weather.x;polar=weather.y;mist=weather.z*(1.-sunrise);rain=weather.w*(1.-sunrise);
  float wide=smoothstep(.87,1.24,ar);
  darkSky=themeMix*(1.-smoothstep(0.,.77,sunrise));
  float j=0.;
  vec3 rgb;
  if(p.y<shore){
    rgb=darkSky<1. ? skyAt(p) : vec3(0.);
    if(darkSky>0.){
      vec3 field=chartOpacity>0. ? galaxySky(p,uv) : vec3(0.);
      if(chartOpacity<1.)field=mix(nightAir(uv.y)+stardust(p)*(1.-smoothstep(.21,.52,p.y)),field,chartOpacity);
      rgb=mix(rgb,field,darkSky);
    }
  }else rgb=water(p,j);
  if(abs(p.y-shore)<.097)rgb+=sound(uv,j);
  rgb=land(rgb,uv,j);
  if(rain>.01){
    float drops=streaks(p,97.,4.2)+streaks(p,143.,4.8)*.72;
    rgb=mix(rgb,vec3(.112,.18,.254),rain*.29)+ice*drops*.31*rain*(.53+.47*space);
  }
  float dist=length((uv-.5)*vec2(1.,.88));
  rgb*=1.-smoothstep(.34,.78,dist)*.39;
  float grain=hash(gl_FragCoord.xy).y-.5;
  color=vec4(rgb+.015*grain,1.);
}
`

function* meteorFlights(origin) {
  let state=Math.round(origin*1000)>>>0 || 1
  function random(){
    state^=state<<13
    state^=state>>>17
    state^=state<<5
    return (state>>>0)/4294967296
  }
  let start=0
  for(;;){
    start+=60+random()*120
    const draw=random()
    const count=draw<.004 ? 3 : draw<.02 ? 2 : 1
    const bright=draw>=.02 && draw<.15
    const sign=random()<.5 ? -1 : 1
    const slope=.31+.29*random()
    let at=start
    for(let i=0;i<count;i++){
      const flight=(bright ? .98 : .61)+random()*.28
      const length=(bright ? .47 : .32)+random()*.12
      const afterglow=bright ? 2.4 : .48
      yield {
        at,flight,afterglow,end:at+flight+afterglow,
        x:.30+random()*.40, y:.047+random()*.128,
        dx:sign*length, dy:length*(slope+.055*random()),
        light:(bright ? 1.16 : .63)+random()*.23
      }
      at+=flight+afterglow+.16+.88*random()
    }
  }
}
function meteorClock(origin){
  let flights=meteorFlights(origin), next=flights.next().value
  return elapsed=>{
    while(elapsed>=next.end)next=flights.next().value
    return elapsed>=next.at ? next : null
  }
}


'use strict'
const clamp=(a,m=0,M=1)=>Math.max(m,Math.min(M,a))
const mix=(a,b,v)=>a+(b-a)*v
function s(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
const stage=document.querySelector('#scene')
const cv=document.querySelector('#water')
const horizon=stage.classList.contains('horizon')
let reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
let gl,locations={},dawn=0,waterLift=0

function sizeWater(){
  const maxPixels=innerWidth<700?980000:2350000
  const scale=Math.min(devicePixelRatio||1,1.55,Math.sqrt(maxPixels/Math.max(1,cv.clientWidth*cv.clientHeight)))
  const width=Math.max(1,Math.round(cv.clientWidth*scale))
  const height=Math.max(1,Math.round(cv.clientHeight*scale))
  if(cv.width!==width)cv.width=width
  if(cv.height!==height)cv.height=height
  gl?.viewport(0,0,cv.width,cv.height)

}
function setupOcean(){
  const context=cv.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power'})
  if(!context)throw Error('WebGL 2 unavailable')
  const program=context.createProgram()
  function compile(type,source){
    const shader=context.createShader(type)
    context.shaderSource(shader,source)
    context.compileShader(shader)
    if(!context.getShaderParameter(shader,context.COMPILE_STATUS))throw Error(context.getShaderInfoLog(shader))
    context.attachShader(program,shader)
    context.deleteShader(shader)
  }
  compile(context.VERTEX_SHADER,seaVertex)
  compile(context.FRAGMENT_SHADER,seaFragment)
  context.linkProgram(program)
  if(!context.getProgramParameter(program,context.LINK_STATUS))throw Error(context.getProgramInfoLog(program))
  context.useProgram(program)
  const data=new Uint8Array(512*512*4)
  let x=0x341c4663
  for(let i=0;i<data.length;i++){
    x^=x<<13; x^=x>>>17; x^=x<<5
    data[i]=x&255
  }
  context.bindTexture(context.TEXTURE_2D,context.createTexture())
  context.texParameteri(context.TEXTURE_2D,context.TEXTURE_MIN_FILTER,context.LINEAR)
  context.texParameteri(context.TEXTURE_2D,context.TEXTURE_MAG_FILTER,context.LINEAR)
  context.texImage2D(context.TEXTURE_2D,0,context.RGBA,512,512,0,context.RGBA,context.UNSIGNED_BYTE,data)
  for(const name of ['seconds','space','resolution','energy','accents','seaLift','sunrise','coastView','calm','weather','orbit','illumination','panorama','chartOpacity','themeMix','chartSize','meteorPath','meteorState'])
    locations[name]=context.getUniformLocation(program,name)
  gl=context
  gl.uniform1f(locations.coastView,Number(horizon))
  sizeWater()
}
function startOcean(){
  try { setupOcean() } catch(e) {
    window.oceanError=e.message
    console.warn(e.message)
    gl=null
  }
}
cv.addEventListener('webglcontextlost',e=>{
  e.preventDefault();gl=null;chartTexture=chartPending=null;themeMix=chartFade=0;lastThemeTime=null;delete stage.dataset.ocean;stage.classList.add("still")
})
cv.addEventListener('webglcontextrestored',()=>{startOcean();setSceneTheme(world.theme)})

startOcean()

const world={origin:0,phase:0,offset:44,theme:"moon"}
const activeMeteor=meteorClock(world.origin)
setSceneTheme(world.theme)
function renderSea(sec,e,m,away,beat=0,glints=0){
  if(!gl)return
  const elapsed=reduce?0:sec-world.origin
  const t=elapsed+world.offset
  const weights=[.36,0,0,0]
  const amount=themeAmount(sec)
  gl.uniform1f(locations.themeMix,amount)
  gl.uniform1f(locations.chartSize,chartWidth)
  const meteor=amount>0 && !reduce && activeMeteor(elapsed)
  if(meteor){
    gl.uniform4f(locations.meteorPath,meteor.x,meteor.y,meteor.dx,meteor.dy)
    gl.uniform4f(locations.meteorState,elapsed-meteor.at,meteor.flight,meteor.afterglow,meteor.light)
  }else gl.uniform4f(locations.meteorState,0,0,0,0)
  for(let i=1;i<4;i++)weights[i]*=1-amount
  gl.uniform2f(locations.resolution,cv.width,cv.height)
  gl.uniform1f(locations.seconds,t)
  gl.uniform1f(locations.energy,reduce ? .38 : e)
  gl.uniform2f(locations.accents,reduce ? 0 : beat,reduce ? 0 : glints)
  gl.uniform1f(locations.seaLift,reduce ? 0 : waterLift)
  gl.uniform1f(locations.space,m)
  gl.uniform1f(locations.calm,away)
  gl.uniform1f(locations.sunrise,s(0,1,dawn))
  const theta=elapsed*Math.PI/3600;
  const [c,sn,x,y,light,depth]=[Math.cos(theta),Math.sin(theta),Math.sin(theta),Math.sin(.9*theta),.47,.883]
  gl.uniform4f(locations.orbit,c,sn,x,y)
  gl.uniform2f(locations.illumination,light,depth)
  gl.uniform4fv(locations.weather,weights)
  gl.drawArrays(gl.TRIANGLES,0,3)
  if(!stage.dataset.ocean){stage.dataset.ocean='true';stage.classList.remove('still')}
}
