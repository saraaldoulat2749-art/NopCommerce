/* Faceted gemstone renderer. The photograph supplies the front-face color and detail. */
window.ElouraGemRenderer = function (canvas, image) {
  'use strict';
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) return null;

  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUv;
    attribute float aBack;
    uniform vec3 uRotation;
    uniform vec2 uSize;
    uniform float uScale;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vBack;
    vec3 rotate(vec3 p) {
      float x = uRotation.x, y = uRotation.y, z = uRotation.z;
      p = vec3(p.x, cos(x)*p.y-sin(x)*p.z, sin(x)*p.y+cos(x)*p.z);
      p = vec3(cos(y)*p.x+sin(y)*p.z, p.y, -sin(y)*p.x+cos(y)*p.z);
      return vec3(cos(z)*p.x-sin(z)*p.y, sin(z)*p.x+cos(z)*p.y, p.z);
    }
    void main() {
      vec3 p = rotate(aPosition);
      float perspective = 1.0 / (1.0 - p.z * .13);
      gl_Position = vec4(p.xy * uScale * 2.0 / uSize * perspective, -p.z * .3, 1.0);
      vNormal = rotate(aNormal);
      vUv = aUv;
      vBack = aBack;
    }`;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D uPhoto;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vBack;
    void main() {
      vec4 tex = texture2D(uPhoto, vUv);
      if (vBack < .5 && tex.a < .12) discard;
      vec3 normal = normalize(vNormal);
      vec3 light = normalize(vec3(-.55, .75, 1.25));
      float diffuse = max(0.0, dot(normal, light));
      float spec = pow(max(0.0, dot(normal, normalize(light + vec3(0.,0.,1.)))), 28.0);
      vec3 color = tex.rgb;
      if (vBack > .5) {
        color = mix(vec3(.37, .018, .12), color, tex.a * .83);
        color *= .48 + .68 * diffuse;
      } else {
        color *= .86 + .22 * diffuse;
      }
      color += vec3(1., .76, .86) * spec * .16;
      gl_FragColor = vec4(color, vBack > .5 ? 1.0 : tex.a);
    }`;

  function shader(type, source) {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
      gl.deleteShader(result);
      return null;
    }
    return result;
  }
  const vs = shader(gl.VERTEX_SHADER, vertexSource);
  const fs = shader(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const vertices = [];
  const count = 48;
  const radii = [.48, .78, 1, .64, 0];
  const depths = [.32, .20, 0, -.34, -.59];
  function point(ring, i) {
    const angle = (i + (ring === 1 || ring === 3 ? .5 : 0)) * Math.PI * 2 / count;
    return [.90 * radii[ring] * Math.cos(angle), 1.1 * radii[ring] * Math.sin(angle), depths[ring]];
  }
  function triangle(a, b, c, back) {
    const u = b.map((v, i) => v - a[i]);
    const v = c.map((n, i) => n - a[i]);
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const length = Math.hypot(...n);
    if (length < .00001) return;
    const normal = n.map(x => x / length);
    for (const p of [a, b, c]) {
      // Coordinates of the cut stone in the source image.
      const uv = [(598 + p[0] / .90 * 418) / 1199, 1 - (668 - p[1] / 1.1 * 568) / 1312];
      vertices.push(...p, ...normal, ...uv, back ? 1 : 0);
    }
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    triangle([0, 0, depths[0]], point(0, i), point(0, j), false);
    for (let ring = 0; ring < 4; ring++) {
      triangle(point(ring, i), point(ring + 1, i), point(ring + 1, j), ring >= 2);
      triangle(point(ring, i), point(ring + 1, j), point(ring, j), ring >= 2);
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const stride = 9 * 4;
  for (const [name, size, offset] of [['aPosition',3,0],['aNormal',3,3],['aUv',2,6],['aBack',1,8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset * 4);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const rotation = gl.getUniformLocation(program, 'uRotation');
  const size = gl.getUniformLocation(program, 'uSize');
  const scale = gl.getUniformLocation(program, 'uScale');
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw(progress, time, animate) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height || gl.isContextLost()) return false;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const idle = animate ? Math.sin(time * .0012) : 0;
      const turn = (.48 * idle + Math.sin(progress * Math.PI * 6) * .48) * Math.max(0, Math.min(1, (.43 - progress) / .18));
      gl.uniform3f(rotation, -.06 + idle * .035, turn, -.045);
      gl.uniform2f(size, width, height);
      gl.uniform1f(scale, Math.min(height * .39 / 1.1, width * .43 / .90));
      gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 9);
      return true;
    }
  };
};
