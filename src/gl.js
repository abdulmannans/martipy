/* Tiny WebGL helper: one full-screen triangle and a fragment shader.

   Some phone graphics chips fail in ways desktops never do: a shader that won't
   compile, missing high precision, or maths that overflows and paints the whole
   canvas white. So every piece records how it went in GL_REPORT (shown by ?debug),
   and after its first few frames it samples its own pixels: if they are all pure
   white, `broken` is set and the caller swaps in a fallback. */
export const GL_REPORT = [];
let PRECISION = null;   // 'highp' where the chip supports it in fragment shaders, else 'mediump'

export function glInfo(){
  const c = document.createElement('canvas'), gl = c.getContext('webgl');
  if(!gl) return {webgl:false};
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  const info = {webgl:true, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    fragmentHighp: hp ? `${hp.precision} bits` : 'none', maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE)};
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return info;
}

export function glPiece(cv, frag, name = ''){
  const entry = {name, status:'ok', info:''}; GL_REPORT.push(entry);
  const gl = cv.getContext('webgl', {antialias:false});
  if(!gl){ entry.status = 'no-webgl'; return null; }
  if(!PRECISION){ const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); PRECISION = hp && hp.precision > 0 ? 'highp' : 'mediump'; }
  const sh = (type, src) => {
    const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
    if(!gl.getShaderParameter(o, gl.COMPILE_STATUS)){ entry.status = 'compile-error'; entry.info = String(gl.getShaderInfoLog(o)).slice(0, 300); console.error(`[martipy] ${name}:`, entry.info); return null; }
    return o;
  };
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
  const fs = sh(gl.FRAGMENT_SHADER, `precision ${PRECISION} float;` + frag);
  if(!vs || !fs) return null;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr, gl.LINK_STATUS)){ entry.status = 'link-error'; entry.info = String(gl.getProgramInfoLog(pr)).slice(0, 300); console.error(`[martipy] ${name}:`, entry.info); return null; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  let frames = 0, dead = false;
  const piece = {
    broken: false,
    draw(vals){
      if(piece.broken) return;
      gl.viewport(0, 0, cv.width, cv.height);
      for(const k in vals){ const u = U[k] ??= gl.getUniformLocation(pr, k); const v = vals[k]; Array.isArray(v) ? gl.uniform2f(u, v[0], v[1]) : gl.uniform1f(u, v); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if(++frames === 3 || frames === 30){   // self-check: is the whole picture pure white?
        const px = new Uint8Array(4), W = cv.width, H = cv.height;
        let white = 0;
        for(const [fx, fy] of [[.5, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]]){
          gl.readPixels(Math.floor(W*fx), Math.floor(H*fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if(px[0] > 250 && px[1] > 250 && px[2] > 250) white++;
        }
        if(white === 5){ piece.broken = true; entry.status = 'all-white'; entry.info = `precision ${PRECISION}`; console.warn(`[martipy] ${name}: renders all white on this device`); }
      }
    },
    /* free the context so repeated viewer opens don't hit the browser's WebGL limit */
    destroy(){ dead = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  cv.addEventListener('webglcontextlost', () => { if(dead){ entry.status = 'closed'; return; } piece.broken = true; entry.status = 'context-lost'; }, {once:true});
  return piece;
}

/* Match a canvas's backing size to its CSS size × devicePixelRatio × scale. */
export const fit = (cv, scale) => {
  const d = Math.min(devicePixelRatio || 1, 2) * scale;
  const w = Math.max(1, Math.round(cv.clientWidth * d)), h = Math.max(1, Math.round(cv.clientHeight * d));
  if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; return true; }
  return false;
};
