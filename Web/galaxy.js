'use strict'

// ESO/S. Brunier, The Milky Way panorama. See Notices/Galaxy.txt.
// The chart is equirectangular in Galactic coordinates. Aim a cylindrical
// camera along its great circle, framing the core even during a long wait.
const galaxyGLSL = `
uniform sampler2D panorama;
uniform float chartSize;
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
  float anchor=mix(.147,.247,wide)+.068*orbit.y-.154*coastView;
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

// WKWebView treats file: images as opaque origins for texImage2D. An offline
// script generated by build.zsh supplies the JPEG only when Galaxy is requested.
let chartReady=false,chartPending=false,themeMix=0,lastThemeTime=null
let chartTexture=null,chartWidth=6000
function setSceneTheme(name) {
  world.theme=name==='galaxy'?'galaxy':'moon'
  if(world.theme==='moon') {
    delete stage.dataset.atlas
  } else if(chartReady) {
    stage.dataset.atlas='ready'
  } else if(gl && !chartPending){
    chartPending=true
    stage.dataset.atlas='loading'
    const source=document.createElement('script')
    source.onload=()=>source.remove()
    source.onerror=()=>{source.remove();chartError('无法读取银河影像')}
    source.src='panorama.js'
    document.head.appendChild(source)
  }
  lastStill=''
  if(reduce && horizon)requestAnimationFrame(paintSky)
}
function chartError(reason){
  chartPending=false
  window.chartErrorMessage=String(reason)
  if(world.theme!=='galaxy')return
  stage.dataset.atlas='failed'
  lastStill=''
  if(reduce && horizon)requestAnimationFrame(paintSky)
  if(!horizon)window.tide?.('notice','银河影像加载失败，暂时显示星月')
}
function supplyPanorama(source){
  const img=new Image()
  img.onerror=()=>chartError('JPEG decode failed')
  img.onload=()=>{
    if(!gl || gl.isContextLost())return
    const texture=gl.createTexture()
    try{
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      // Smaller landscape screens see much more sky per pixel. Avoid keeping
      // a full 6K mip chain for every auxiliary display.
      const maxWidth=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),horizon&&cv.width>cv.height?4096:img.width)
      let source=img
      if(img.width>maxWidth){
        source=document.createElement('canvas')
        source.width=maxWidth
        source.height=maxWidth/2
        source.getContext('2d').drawImage(img,0,0,source.width,source.height)
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
      chartWidth=source.width
      gl.generateMipmap(gl.TEXTURE_2D)
      const error=gl.getError()
      if(error!==gl.NO_ERROR)throw Error('Panorama upload '+error)
      gl.uniform1i(locations.panorama,1)
      chartTexture=texture
      chartReady=true
      chartPending=false
      setSceneTheme(world.theme)
    }catch(error){
      gl.deleteTexture(texture)
      chartError(error)
    }finally{
      gl.activeTexture(gl.TEXTURE0)
    }
  }
  img.src=source
}
function themeAmount(sec){
  const target=Number(chartReady && world.theme==='galaxy')
  const step=reduce||lastThemeTime===null?1:clamp((sec-lastThemeTime)/1.55,0,.08)
  lastThemeTime=sec
  themeMix+=clamp(target-themeMix,-step,step)
  if(themeMix===0 && !target && chartTexture){
    gl.uniform1i(locations.panorama,0)
    gl.deleteTexture(chartTexture)
    chartTexture=null
    chartReady=false
  }
  return s(0,1,themeMix)
}
