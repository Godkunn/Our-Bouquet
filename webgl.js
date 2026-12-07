(function (global) {
  'use strict';

  const VS = `
    attribute vec3 aPos, aCol, aVec;
    attribute vec2 aSF;
    uniform mat3 uR;
    uniform float uT, uF, uAsp, uPs, uAlpha, uBias, uHair, uZoom, uScatter, uPulseAge, uIsPoint;
    varying vec4 vC;

    vec3 flow(vec3 p, float t) {
      return vec3(
        sin(p.y * 1.9 + t * 0.55) + 0.6 * sin(p.z * 3.1 + p.x * 1.3 + t * 0.37),
        sin(p.x * 2.2 + t * 0.47 + 1.7) + 0.6 * sin(p.z * 2.7 - t * 0.41 + p.y * 0.9),
        sin(p.x * 2.9 + p.y * 1.1 + t * 0.43) + 0.6 * sin(p.y * 2.5 - t * 0.52)
      );
    }

    void main() {
      float s = aSF.x;
      float tip = aSF.y;
      vec3 p = aPos;

      // Organic breathing + micro surface ripple + grain shimmer
      p += 0.045 * flow(p, uT);
      p += 0.012 * flow(p * 3.7 + 4.0, uT * 1.9);
      p += 0.0035 * vec3(
        sin(uT * 2.3 + s * 90.0),
        cos(uT * 2.9 + s * 70.0),
        sin(uT * 1.7 + s * 50.0)
      );

      vec3 hv = aVec * uHair * (0.7 + 0.5 * sin(uT * 1.4 + s * 40.0));
      hv += length(aVec) * 0.4 * vec3(
        sin(uT * 2.1 + s * 61.0),
        cos(uT * 1.7 + s * 47.0),
        sin(uT * 1.3 + s * 29.0)
      );
      p += tip * hv;

      // Stardust scatter morph transition
      if (uScatter > 0.001) {
        float ang = s * 6.28318 * 3.0 + p.y * 1.4;
        vec3 burst = vec3(cos(ang), sin(s * 17.3) * 0.85, sin(ang)) * (1.2 + 1.8 * s);
        p = mix(p, p * 1.35 + burst, uScatter);
      }

      // Golden ripple wave on click/tap
      float pulseGlow = 0.0;
      if (uPulseAge >= 0.0 && uPulseAge < 2.2) {
        float waveY = -2.2 + uPulseAge * 2.35;
        float dist = abs(p.y - waveY);
        pulseGlow = exp(-dist * dist * 6.5) * (1.0 - uPulseAge / 2.2);
        p += normalize(p + vec3(0.0, 0.4, 0.0)) * (0.08 * pulseGlow);
      }

      vec3 q = uR * (p * uZoom);
      float w = 6.0 - q.z;
      gl_Position = vec4(q.x * uF / uAsp, (q.y + 0.14 * uZoom) * uF, (-q.z * 0.14 - uBias) * w, w);
      gl_PointSize = clamp(uPs * (0.85 + 0.15 * uZoom) * 6.0 / max(1.2, w) * (1.0 + 0.55 * pulseGlow), 1.0, 10.0);

      vec3 col = mix(aCol, vec3(1.0, 0.92, 0.68), pulseGlow * 0.65);
      float fade = (1.0 - 0.82 * uScatter) * (1.0 - 0.45 * tip);
      vC = vec4(col, uAlpha * fade);
    }
  `;

  const FS = `
    precision mediump float;
    uniform float uIsPoint;
    varying vec4 vC;
    void main() {
      if (uIsPoint > 0.5) {
        vec2 c = gl_PointCoord - 0.5;
        if (dot(c, c) > 0.34) discard;
      }
      gl_FragColor = vC;
    }
  `;

  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      return null;
    }

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh));
      }
      return sh;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog));
    }
    gl.useProgram(prog);

    const loc = {};
    for (const name of ['aPos', 'aCol', 'aVec', 'aSF']) {
      loc[name] = gl.getAttribLocation(prog, name);
    }
    const U = {};
    for (const name of [
      'uR',
      'uT',
      'uF',
      'uAsp',
      'uPs',
      'uAlpha',
      'uBias',
      'uHair',
      'uZoom',
      'uScatter',
      'uPulseAge',
      'uIsPoint',
    ]) {
      U[name] = gl.getUniformLocation(prog, name);
    }

    function makeBuffer(arr) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return { b, n: arr.length / 11 };
    }

    function bindBuffer(o) {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
      const stride = 44;
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aCol);
      gl.vertexAttribPointer(loc.aCol, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(loc.aVec);
      gl.vertexAttribPointer(loc.aVec, 3, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(loc.aSF);
      gl.vertexAttribPointer(loc.aSF, 2, gl.FLOAT, false, stride, 36);
    }

    // Build delicate ambient starfield
    const starArr = [];
    const rng = global.FlowerGarden.createRng(991122);
    for (let i = 0; i < 420; i++) {
      const u = rng.rand() * 2 - 1;
      const th = rng.rnd(0, Math.PI * 2);
      const r = rng.rnd(3.2, 5.2);
      const s = Math.sqrt(1 - u * u);
      const col = rng.rand() < 0.35 ? [1.0, 0.82, 0.90] : [0.82, 0.88, 1.0];
      const br = rng.rnd(0.28, 0.78);
      starArr.push(
        r * s * Math.cos(th),
        r * u,
        r * s * Math.sin(th),
        col[0] * br,
        col[1] * br,
        col[2] * br,
        0,
        0,
        0,
        rng.rand(),
        0
      );
    }
    const starsBuf = makeBuffer(starArr);

    const density = global.innerWidth <= 430 ? 0.54 : global.innerWidth < 768 ? 0.72 : 1.0;
    const cache = new Map();

    function getSceneBuffers(sceneDef) {
      if (cache.has(sceneDef.id)) return cache.get(sceneDef.id);
      const built = sceneDef.build(density);
      const entry = {
        pts: makeBuffer(built.PTS),
        hair: makeBuffer(built.HAIR),
        conn: makeBuffer(built.CONN),
      };
      cache.set(sceneDef.id, entry);
      return entry;
    }

    let W = 1;
    let H = 1;
    let DPR = 1;

    function resize() {
      const maxDpr = global.innerWidth <= 430 ? 1.75 : 2;
      DPR = Math.min(global.devicePixelRatio || 1, maxDpr);
      W = global.innerWidth;
      H = global.innerHeight;
      canvas.width = Math.max(1, Math.floor(W * DPR));
      canvas.height = Math.max(1, Math.floor(H * DPR));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();

    const state = {
      activeScene: global.FlowerGarden.SCENES[0],
      pendingScene: null,
      transitionPhase: 'idle', // 'idle' | 'out' | 'in'
      scatter: 0,
      t: 0,
      paused: false,
      yaw: 0,
      targetYaw: 0,
      pitch: 0,
      targetPitch: 0,
      zoom: 1.0,
      targetZoom: 1.0,
      parallaxX: 0,
      parallaxY: 0,
      pulseAge: -1,
    };

    function switchToScene(sceneDef) {
      if (!sceneDef || sceneDef.id === state.activeScene.id) return;
      state.pendingScene = sceneDef;
      state.transitionPhase = 'out';
    }

    function triggerPulse() {
      state.pulseAge = 0;
    }

    function resetView() {
      state.targetYaw = 0;
      state.targetPitch = 0;
      state.targetZoom = 1.0;
    }

    // Preload initial scene
    let currentBufs = getSceneBuffers(state.activeScene);
    let last = performance.now();

    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!state.paused) {
        state.t += dt;
      }

      if (state.pulseAge >= 0) {
        state.pulseAge += dt;
        if (state.pulseAge > 2.3) state.pulseAge = -1;
      }

      // Smooth scatter morph transition between flowers
      if (state.transitionPhase === 'out') {
        state.scatter = Math.min(1, state.scatter + dt * 2.8);
        if (state.scatter >= 1) {
          state.activeScene = state.pendingScene;
          currentBufs = getSceneBuffers(state.activeScene);
          state.pendingScene = null;
          state.transitionPhase = 'in';
        }
      } else if (state.transitionPhase === 'in') {
        state.scatter = Math.max(0, state.scatter - dt * 2.3);
        if (state.scatter <= 0) {
          state.transitionPhase = 'idle';
        }
      }

      // Smooth camera interpolation
      state.yaw += (state.targetYaw - state.yaw) * 0.08;
      state.pitch += (state.targetPitch - state.pitch) * 0.08;
      state.zoom += (state.targetZoom - state.zoom) * 0.09;

      const ay = Math.sin(state.t * 0.23) * 0.12 + state.yaw + state.parallaxX * 0.22;
      const ax = Math.sin(state.t * 0.17 + 1.0) * 0.05 + state.pitch + state.parallaxY * 0.12;
      const cy = Math.cos(ay);
      const sy = Math.sin(ay);
      const cx = Math.cos(ax);
      const sx = Math.sin(ax);
      const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];

      const asp = canvas.width / canvas.height;
      const fovWidth = asp < 0.8 ? 1.55 : 1.85;
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      gl.uniformMatrix3fv(U.uR, false, R);
      gl.uniform1f(U.uT, state.t);
      gl.uniform1f(U.uAsp, asp);
      gl.uniform1f(U.uF, Math.min(6.0 / 2.05, (6.0 * asp) / fovWidth));
      gl.uniform1f(U.uPs, Math.max(1.75, (Math.min(canvas.height, canvas.width * 1.2) / 900) * 2.65));
      gl.uniform1f(U.uHair, 1.0 + 0.45 * Math.sin(state.t * 0.55));
      gl.uniform1f(U.uZoom, state.zoom);
      gl.uniform1f(U.uScatter, state.scatter);
      gl.uniform1f(U.uPulseAge, state.pulseAge);

      // 1. Background stars (subtle alpha blend, no scatter)
      gl.uniform1f(U.uScatter, 0.0);
      gl.uniform1f(U.uPulseAge, -1.0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(U.uIsPoint, 1.0);
      gl.uniform1f(U.uAlpha, 0.72);
      gl.uniform1f(U.uBias, 0.02);
      bindBuffer(starsBuf);
      gl.drawArrays(gl.POINTS, 0, starsBuf.n);

      // Restore flower uniforms
      gl.uniform1f(U.uScatter, state.scatter);
      gl.uniform1f(U.uPulseAge, state.pulseAge);

      // 2. Flower Points (opaque during idle, soft blend during morph)
      if (state.scatter < 0.02) {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      } else {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
      }
      gl.uniform1f(U.uIsPoint, 1.0);
      gl.uniform1f(U.uAlpha, 1.0);
      gl.uniform1f(U.uBias, 0.0);
      bindBuffer(currentBufs.pts);
      gl.drawArrays(gl.POINTS, 0, currentBufs.pts.n);

      // 3. Gossamer Connection Threads
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(U.uIsPoint, 0.0);
      gl.uniform1f(U.uAlpha, 0.21);
      gl.uniform1f(U.uBias, 0.0);
      bindBuffer(currentBufs.conn);
      gl.drawArrays(gl.LINES, 0, currentBufs.conn.n);

      // 4. Shimmering Edge Hairs
      gl.uniform1f(U.uAlpha, 0.72);
      gl.uniform1f(U.uBias, 0.004);
      bindBuffer(currentBufs.hair);
      gl.drawArrays(gl.LINES, 0, currentBufs.hair.n);

      global.requestAnimationFrame(loop);
    }

    global.requestAnimationFrame(loop);

    return {
      resize,
      state,
      switchToScene,
      triggerPulse,
      resetView,
      preloadAll() {
        for (const s of global.FlowerGarden.SCENES) {
          getSceneBuffers(s);
        }
      },
    };
  }

  global.FlowerWebGL = { createRenderer };
})(window);
