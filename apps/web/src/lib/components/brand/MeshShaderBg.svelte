<script lang="ts">
  import { onMount } from 'svelte';
  import { themeStore } from '$lib/stores/theme.svelte';

  let canvasEl: HTMLCanvasElement | null = null;

  function parseRgbTriplet(triplet: string): [number, number, number] {
    const parts = triplet.split(',').map((n) => Number(n.trim()) / 255);
    return [parts[0] || 0.03, parts[1] || 0.57, parts[2] || 0.7];
  }

  onMount(() => {
    const canvas = canvasEl;
    if (!canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });

    if (!gl) {
      // Lightweight 2D gradient fallback
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const draw2d = () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        const rgb =
          themeStore.mode === 'dark' ? themeStore.accent.rgbDark : themeStore.accent.rgbLight;
        const grad = ctx.createRadialGradient(
          canvas.width * 0.5,
          canvas.height * 0.18,
          20,
          canvas.width * 0.5,
          canvas.height * 0.25,
          canvas.width * 0.65
        );
        grad.addColorStop(0, `rgba(${rgb}, 0.16)`);
        grad.addColorStop(1, 'transparent');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      };
      draw2d();
      window.addEventListener('resize', draw2d);
      return () => window.removeEventListener('resize', draw2d);
    }

    const vsSource = `#version 300 es
      in vec2 aPos;
      out vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const fsSource = `#version 300 es
      precision mediump float;
      in vec2 vUv;
      uniform float uTime;
      uniform vec3 uAccent;
      uniform float uIsDark;
      out vec4 outColor;

      void main() {
        vec2 p = vUv;
        float w1 = sin(p.x * 3.4 + uTime * 0.28) * cos(p.y * 2.8 - uTime * 0.22);
        float w2 = cos(p.x * 5.2 - uTime * 0.18 + p.y * 2.1);

        vec2 nodeA = vec2(0.28 + 0.08 * sin(uTime * 0.35), 0.26 + 0.05 * cos(uTime * 0.3));
        vec2 nodeB = vec2(0.74 + 0.07 * cos(uTime * 0.25), 0.22 + 0.06 * sin(uTime * 0.4));
        vec2 nodeC = vec2(0.50 + 0.06 * sin(uTime * 0.2), 0.64 + 0.05 * cos(uTime * 0.25));

        float dA = exp(-dot(p - nodeA, p - nodeA) * 5.5);
        float dB = exp(-dot(p - nodeB, p - nodeB) * 6.5);
        float dC = exp(-dot(p - nodeC, p - nodeC) * 4.5);

        float mesh = (dA + dB * 0.85 + dC * 0.45) * (0.75 + 0.25 * (w1 + w2) * 0.5);
        float alpha = clamp(mesh * (uIsDark > 0.5 ? 0.14 : 0.08), 0.0, 0.18);

        // Premultiplied alpha required for WebGL2 alpha-composited canvas
        outColor = vec4(uAccent * alpha, alpha);
      }
    `;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uAccent = gl.getUniformLocation(prog, 'uAccent');
    const uIsDark = gl.getUniformLocation(prog, 'uIsDark');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const elapsed = reducedMotion ? 0 : (now - start) / 1000;
      const isDark = themeStore.mode === 'dark';
      const [r, g, b] = parseRgbTriplet(
        isDark ? themeStore.accent.rgbDark : themeStore.accent.rgbLight
      );

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime, elapsed);
      gl.uniform3f(uAccent, r, g, b);
      gl.uniform1f(uIsDark, isDark ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  });
</script>

<canvas
  bind:this={canvasEl}
  aria-hidden="true"
  class="pointer-events-none fixed inset-0 z-0 h-full w-full"
></canvas>
