/* Tiny WebGL helper: one full-screen triangle and a fragment shader. */
export function glPiece(cv, frag){
  const gl = cv.getContext('webgl', {antialias:false});
  if(!gl) return null;
  const sh = (type, src) => {const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if(!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o;};
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision highp float;' + frag));
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  return {
    draw(vals){
      gl.viewport(0, 0, cv.width, cv.height);
      for(const k in vals){ const u = U[k] ??= gl.getUniformLocation(pr, k); const v = vals[k]; Array.isArray(v) ? gl.uniform2f(u, v[0], v[1]) : gl.uniform1f(u, v); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    /* free the context so repeated viewer opens don't hit the browser's WebGL limit */
    destroy(){ gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  };
}

/* Match a canvas's backing size to its CSS size × devicePixelRatio × scale. */
export const fit = (cv, scale) => {
  const d = Math.min(devicePixelRatio || 1, 2) * scale;
  const w = Math.max(1, Math.round(cv.clientWidth * d)), h = Math.max(1, Math.round(cv.clientHeight * d));
  if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; return true; }
  return false;
};
