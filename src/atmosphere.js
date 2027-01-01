// Pure WebGL 1. No network assets. Each mount owns its clock, GPU state and observers.
export const Atmosphere = (() => {
  const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D lattice;
uniform vec2 travel, sun, origin;
uniform float phase, warmth, density, softness, turbulence, glow, opacity, style, feather;
uniform vec3 shadow, mid, light, rim;
vec2 noise(vec2 p){
  vec2 f=fract(p);
  return texture2D(lattice,(floor(p)+f*f*(3.-2.*f)+.5)/128.).rg-.5;
}

float bell(float x){return exp(-x*x);}
vec2 field(vec2 p){
  vec2 a=noise(p);
  vec2 b=noise(p*2.13+3.4+a.yx*.55);
  vec2 c=noise(p*4.35+1.2+b*.68);
  return a*.67+b*.31+c*.15;
}
void main(){
  float silk=1.-step(.5,style), aurora=step(1.5,style);
  vec2 q=uv-.5;
  // The wide swells move together. Internal filaments slip at different rates.
  vec2 p=vec2(q.x*2.32,q.y*3.5-q.x*(.56+aurora*1.12))+origin;
  vec2 drift=travel*vec2(1.,1.38);
  vec2 swell=field(p*vec2(.55,.42)-drift*.63+vec2(0.,.09*phase));
  vec2 roll=field(p*vec2(.87,.76)+swell*1.34*turbulence-drift+12.);
  vec2 warp=(swell*1.1+roll*.72)*turbulence;
  vec2 z=p+warp-drift;
  vec2 fold=field(z*vec2(.83,1.62)+vec2(.07*phase,0.));
  float y=q.y-.14*q.x+.21*warp.y+.12*warp.x+.09*fold.x;
  y+=.055*sin(4.*q.x+phase*.34+origin.x)+aurora*(.16*q.x+.11*roll.y);
  vec2 fibre=field(z*vec2(1.55,5.4)+fold.yx*1.58+vec2(0.,.12*phase));
  float w=softness;
  // Offset banks of vapor. Deepest layer has the broadest scattering lobe.
  float front=bell((y+.17+.042*fibre.x+.075*roll.x)/(.085+.067*w));
  float back=bell((y-.175+.08*swell.x)/(.135+.07*w));
  float edge=y+.046*fibre.y-.09*fold.y;
  float band=bell(edge/(.066+.082*w));
  float folds=abs(fold.x-.58*roll.y+.075*fibre.x);
  float veil=exp(-folds*(7.+aurora*8.)/(w+.5));
  float haze=.38*back+.62*front+.59*band;
  float mass=haze*(.94+.6*roll.x+.23*fibre.y)+veil*(.24+.24*aurora);
  // A short density difference along the light direction approximates self-shadow.
  vec2 lit=field((z+sun*.10)*vec2(.83,1.62)+vec2(.07*phase,0.));
  float diffuse=clamp(.45+2.65*(fold.x-lit.x)+.42*sun.y+.28*roll.y,0.,1.);
  float fire=bell((edge-.017*sun.y)/(.022+.042*w));
  float lining=bell((y+.185+.082*roll.x+.03*fibre.x)/(.024+.026*w));
  float shine=(fire+.86*lining+.38*veil)*(.45+.62*diffuse);
  float scatter=.68+.35*roll.x+.57*swell.y;
  shine*=.56+.64*scatter;
  float k=clamp(.18+diffuse*.32+.43*band+.27*front+.55*fold.y-.26*back+.19*fibre.x+.33*roll.y,0.,1.);
  k-=.22*bell((edge+.092+.04*roll.x)/(.02+.055*w))*(.85+.66*swell.x);
  k=mix(k,.19+.6*veil+.29*diffuse,aurora*.62);
  k=clamp(k+.21*(density-1.)+.15*(warmth-.5),0.,1.);
  vec3 color=mix(shadow,mid,smoothstep(.25,.65,k));
  color=mix(color,light,smoothstep(.59,1.,k+.05*shine));
  color=mix(color,rim,clamp(glow*(smoothstep(.57,1.18,shine)*.86+.16*veil),0.,1.));
  color+=vec3(.135,.026,-.128)*(warmth-.5)*(.55+.45*k);
  float body=(.50+.49*mass)*bell(y*(2.9+.65*silk+.64*aurora));
  float alpha=1.-exp(-density*(body*1.8+glow*.38*shine+.34*haze));
  float mask=(1.-smoothstep(.24,.5,abs(q.y)))*(1.-smoothstep(.23,.5,abs(q.x)));
  mask*=1.-smoothstep(.35,.62,length(q)+.09*roll.x);
  alpha*=mix(1.,mask,feather)*opacity;
  gl_FragColor=vec4(clamp(color,0.,1.),alpha);
}`;
  const palettes = {
    silk: ["#26394f", "#879fbc", "#e3d6d0", "#fff4df"],
    cloud: ["#314454", "#ed9291", "#ffc271", "#fff9dd"],
    aurora: ["#243555", "#438c9b", "#9ae5d7", "#ffe5b0"],
    dawn: ["#41526c", "#cb849c", "#ffbb94", "#fff4d6"],
    day: ["#526981", "#9abac9", "#ffe3bc", "#fffef8"],
    night: ["#1c2e49", "#516790", "#aaafd1", "#deecff"],
  };
  const common = {
    angle: 38,
    warmth: 0.78,
    density: 1.2,
    softness: 0.67,
    turbulence: 1.13,
    direction: 12,
    speed: 0.105,
    glow: 0.86,
    opacity: 0.96,
    seed: 79,
    feather: 1,
  };
  const variant = (id, palette, opts) => ({
    ...common,
    id,
    colors: palettes[palette].slice(),
    ...opts,
  });
  const variants = {
    "Moonlit silk": variant(0, "silk", {
      angle: 16,
      warmth: 0.25,
      softness: 0.85,
      turbulence: 0.86,
      direction: -12,
      speed: 0.077,
      seed: 476,
    }),
    "Sunset cloud": variant(1, "cloud", {}),
    "Luminous aurora": variant(2, "aurora", {
      angle: 72,
      warmth: 0.37,
      density: 1.03,
      softness: 0.46,
      turbulence: 1.46,
      direction: 35,
      speed: 0.135,
      glow: 1.19,
      seed: 624,
    }),
  };
  const keys = [
    [0, "Night", "night", -32, 0.17, 0.83, 0.9, 0.76, 0.062, 0.67],
    [6, "Dawn", "dawn", 9, 0.67, 1.03, 0.79, 1.04, 0.09, 0.83],
    [12, "Daylight", "day", 73, 0.45, 0.98, 0.91, 0.86, 0.084, 0.75],
    [18, "Sunset", "cloud", 27, 0.86, 1.24, 0.64, 1.14, 0.103, 0.99],
    [24, "Night", "night", -32, 0.17, 0.83, 0.9, 0.76, 0.062, 0.67],
  ];
  const rgb = (s) =>
    [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
  const hex = (c) =>
    "#" +
    c
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const localHour = (d = new Date()) =>
    d.getHours() +
    d.getMinutes() / 60 +
    d.getSeconds() / 3600 +
    d.getMilliseconds() / 3600000;
  function cycle(hour = localHour(), base = variants["Sunset cloud"]) {
    const h = ((hour % 24) + 24) % 24,
      i = Math.floor(h / 6),
      a = keys[i],
      b = keys[i + 1],
      s = (h - i * 6) / 6,
      t = s * s * (3 - 2 * s);
    const lerp = (x, y) => x + (y - x) * t;
    const result = { ...base };
    [
      "angle",
      "warmth",
      "density",
      "softness",
      "turbulence",
      "speed",
      "glow",
    ].forEach((k, j) => (result[k] = lerp(a[j + 3], b[j + 3])));
    // Keep full precision color while the clock is moving.
    result.colors = palettes[a[2]].map((v, j) =>
      rgb(v).map((x, k) => lerp(x, rgb(palettes[b[2]][j])[k])),
    );
    return result;
  }
  const vertex =
    "attribute vec2 point;varying vec2 uv;void main(){uv=point*.5+.5;gl_Position=vec4(point,0.,1.);}";
  function shader(gl) {
    const program = gl.createProgram();
    for (const [kind, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const part = gl.createShader(kind);
      gl.shaderSource(part, src);
      gl.compileShader(part);
      if (!gl.getShaderParameter(part, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(part));
      gl.attachShader(program, part);
      gl.deleteShader(part);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buf = gl.createBuffer(),
      loc = gl.getAttribLocation(program, "point");
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const pixels = new Uint8Array(128 * 128 * 4);
    let rnd = 1842;
    for (let i = 0; i < pixels.length; i++) {
      rnd = (Math.imul(1664525, rnd) + 1013904223) >>> 0;
      pixels[i] = rnd >>> 24;
    }
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      128,
      128,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const uniforms = {};
    const u = (k) => (uniforms[k] ??= gl.getUniformLocation(program, k));
    return {
      release() {
        gl.deleteBuffer(buf);
        gl.deleteTexture(tex);
        gl.deleteProgram(program);
      },
      draw(p, x, y, phase) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        for (const k of [
          "warmth",
          "density",
          "softness",
          "turbulence",
          "glow",
          "opacity",
          "feather",
        ])
          gl.uniform1f(u(k), p[k]);
        gl.uniform1f(u("style"), p.id);
        gl.uniform1f(u("phase"), phase);
        gl.uniform2f(u("travel"), x, y);
        gl.uniform2f(
          u("sun"),
          Math.cos((p.angle * Math.PI) / 180),
          Math.sin((p.angle * Math.PI) / 180),
        );
        gl.uniform2f(
          u("origin"),
          (p.seed * 17.179) % 89,
          (p.seed * 71.733) % 97,
        );
        ["shadow", "mid", "light", "rim"].forEach((k, i) =>
          gl.uniform3fv(
            u(k),
            typeof p.colors[i] === "string" ? rgb(p.colors[i]) : p.colors[i],
          ),
        );
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }
  function mount(canvas, options = {}) {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    });
    let renderer,
      x = options.origin?.x ?? 0,
      y = options.origin?.y ?? 0,
      phase = options.origin?.phase ?? 0,
      last = 0,
      raf = 0,
      timer = 0,
      visible = true,
      paused = false,
      dead = false;
    const read = () => options.read?.() ?? cycle();
    const canRun = () =>
      !dead && visible && !document.hidden && (options.visible?.() ?? true);
    function prepare() {
      try {
        renderer = gl && shader(gl);
      } catch (e) {
        console.warn("Atmosphere", e);
        renderer = null;
      }
      canvas.dataset.renderer = renderer ? "webgl" : "static";
      if (renderer) canvas.style.background = "";
    }
    function draw(dt = 0) {
      const p = read();
      if (!renderer) {
        const [a, b, c, d] = p.colors.map((v) =>
          typeof v === "string" ? v : hex(v),
        );
        canvas.style.background =
          "radial-gradient(ellipse 34% 13% at 58% 55%," +
          d +
          "aa,transparent),radial-gradient(ellipse 44% 27% at 45% 53%," +
          c +
          "," +
          b +
          "99,transparent),radial-gradient(ellipse 47% 42% at 53% 46%," +
          a +
          ",transparent)";
        return;
      }
      const delta = p.speed * dt,
        angle = (p.direction * Math.PI) / 180;
      x += Math.cos(angle) * delta;
      y += Math.sin(angle) * delta;
      phase += delta * 3;
      renderer.draw(p, x, y, phase);
      options.onFrame?.(gl, dt);
    }
    function tick(now) {
      if (!canRun()) return;
      draw(last ? Math.min(0.125, (now - last) / 1000) : 0);
      last = now;
      if (renderer && !paused && !motion.matches)
        timer = setTimeout(
          () => {
            raf = requestAnimationFrame(tick);
          },
          1000 / (options.fps || 24) - 7,
        );
    }
    function sync() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      last = 0;
      if (canRun()) raf = requestAnimationFrame(tick);
    }
    function size() {
      const w = canvas.clientWidth || 320,
        h = canvas.clientHeight || 140;
      const ratio = Math.min(
        devicePixelRatio,
        1.5,
        Math.sqrt((options.pixels || 96000) / (w * h)),
        960 / w,
        720 / h,
      );
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
      sync();
    }
    function lost(e) {
      e.preventDefault();
      renderer = null;
      canvas.dataset.renderer = "static";
      sync();
    }
    function restore() {
      prepare();
      sync();
    }
    prepare();
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(canvas);
    const ac = new AbortController(),
      listen = (el, name, f) =>
        el.addEventListener(name, f, { signal: ac.signal });
    listen(canvas, "webglcontextlost", lost);
    listen(canvas, "webglcontextrestored", restore);
    listen(motion, "change", sync);
    listen(document, "visibilitychange", sync);
    return {
      sync,
      position: () => ({ x, y, phase }),
      reset() {
        x = y = phase = 0;
        sync();
      },
      pause(value) {
        paused = value;
        sync();
      },
      dispose() {
        dead = true;
        sync();
        ro.disconnect();
        io.disconnect();
        ac.abort();
        renderer?.release();
      },
    };
  }
  return { mount, cycle, localHour, hex, variants, palettes };
})();
