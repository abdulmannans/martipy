/* Shader pieces, all drawn through ONE shared WebGL context.

   Browsers cap how many WebGL contexts a page may hold (about 8 on Android Chrome,
   16 on desktop) and silently kill the oldest when you go over. The gallery has a
   background plus many shader artworks, so on phones the background was being
   killed and showed up white. Now there is a single hidden WebGL canvas: each piece
   renders into a corner of it and is copied onto its own (2D) canvas.

   Each piece is logged in GL_REPORT (shown by ?debug). After its first frames it
   also samples its own pixels: all pure white means the chip got the maths wrong,
   so `broken` is set and the caller shows a fallback. */
export const GL_REPORT = [];
let S = null;   // the shared context: {cv, gl, w, h, lost, progs, precision}

export function glInfo(){
  const s = shared();
  if(!s.gl) return {webgl:false, contexts:DIRECT};
  const gl = s.gl, dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  return {webgl:true, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    fragmentHighp: hp ? `${hp.precision} bits` : 'none', contexts: 1 + DIRECT, lost: s.lost, programs: s.progs.size};
}

function makeCtx(cv){
  const gl = cv.getContext('webgl', {antialias:false, alpha:false, depth:false, stencil:false});
  const c = {cv, gl, w:cv.width, h:cv.height, lost:false, progs:new Map(), precision:'highp'};
  if(!gl) return c;
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  c.precision = hp && hp.precision > 0 ? 'highp' : 'mediump';
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); c.lost = true; });
  return c;
}
function shared(){
  if(S) return S;
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const gl = cv.getContext('webgl', {antialias:false, alpha:false, depth:false, stencil:false});
  S = {cv, gl, w:1, h:1, lost:false, progs:new Map(), precision:'highp'};
  if(!gl) return S;
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  S.precision = hp && hp.precision > 0 ? 'highp' : 'mediump';
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); S.lost = true; console.warn('[martipy] shared WebGL context lost'); });
  return S;
}

/* compile (once per shader source) */
function program(frag, entry, s){
  const gl = s.gl;
  if(s.progs.has(frag)) return s.progs.get(frag);
  const sh = (type, src) => {
    const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
    if(!gl.getShaderParameter(o, gl.COMPILE_STATUS)){ entry.status = 'compile-error'; entry.info = String(gl.getShaderInfoLog(o)).slice(0, 300); console.error(`[martipy] ${entry.name}:`, entry.info); return null; }
    return o;
  };
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
  const derivatives = frag.includes('fwidth(') && gl.getExtension('OES_standard_derivatives')
    ? '#extension GL_OES_standard_derivatives : enable\n#define HAS_DERIVATIVES\n' : '';
  const fs = vs && sh(gl.FRAGMENT_SHADER, derivatives + `precision ${s.precision} float;` + frag);
  if(!fs) return null;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr, gl.LINK_STATUS)){ entry.status = 'link-error'; entry.info = String(gl.getProgramInfoLog(pr)).slice(0, 300); console.error(`[martipy] ${entry.name}:`, entry.info); return null; }
  const p = {pr, U:{}};
  s.progs.set(frag, p);
  return p;
}

/* opts.direct: give this canvas its own context (background, fullscreen, saving: big
   canvases where copying would cost more than it saves). Otherwise the piece draws
   through the shared context and is copied in: used for the many small gallery cards. */
let DIRECT = 0;
export function glPiece(cv, frag, name = '', opts = {}){
  const entry = {name, status:'ok', info:''}; GL_REPORT.push(entry);
  const direct = !!opts.direct;
  const s = direct ? makeCtx(cv) : shared();
  if(!s.gl){ entry.status = 'no-webgl'; return null; }
  if(direct) DIRECT++;
  const prog = program(frag, entry, s);
  if(!prog){ if(direct){ DIRECT--; s.gl.getExtension('WEBGL_lose_context')?.loseContext(); } return null; }
  const ctx = direct ? null : cv.getContext('2d');
  if(!direct && !ctx){ entry.status = 'no-2d-canvas'; return null; }
  const gl = s.gl;
  let frames = 0;
  const piece = {
    broken: false,
    draw(vals){
      if(piece.broken) return;
      if(s.lost){ piece.broken = true; entry.status = 'context-lost'; return; }
      const w = cv.width, h = cv.height;
      if(!direct && (w > s.w || h > s.h)){ s.w = Math.max(s.w, w); s.h = Math.max(s.h, h); s.cv.width = s.w; s.cv.height = s.h; }   // grows, never shrinks
      gl.useProgram(prog.pr);
      gl.viewport(0, 0, w, h);
      for(const k in vals){ const u = prog.U[k] ??= gl.getUniformLocation(prog.pr, k); const v = vals[k]; Array.isArray(v) ? gl.uniform2f(u, v[0], v[1]) : gl.uniform1f(u, v); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if(++frames === 3 || frames === 30){   // self-check: is the whole picture pure white?
        const px = new Uint8Array(4);
        let white = 0;
        for(const [fx, fy] of [[.5, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]]){
          gl.readPixels(Math.floor(w*fx), Math.floor(h*fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if(px[0] > 250 && px[1] > 250 && px[2] > 250) white++;
        }
        if(white === 5){ piece.broken = true; entry.status = 'all-white'; entry.info = `precision ${s.precision}`; console.warn(`[martipy] ${name}: renders all white on this device`); return; }
      }
      // shared: the rendered corner is bottom-left in WebGL, so copy from (0, s.h − h)
      if(!direct) ctx.drawImage(s.cv, 0, s.h - h, w, h, 0, 0, w, h);
    },
    destroy(){
      if(entry.status === 'ok') entry.status = 'closed';
      if(direct && !piece.freed){ piece.freed = true; DIRECT--; gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    },
  };
  return piece;
}

/* Match a canvas's backing size to its CSS size × devicePixelRatio × scale. */
let DPR_CAP = 2;   // lowered on weaker devices by the quality manager
export const setDprCap = v => { DPR_CAP = v; };
export const fit = (cv, scale, cap = DPR_CAP) => {
  const d = Math.min(devicePixelRatio || 1, cap) * scale;
  const w = Math.max(1, Math.round(cv.clientWidth * d)), h = Math.max(1, Math.round(cv.clientHeight * d));
  if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; return true; }
  return false;
};
