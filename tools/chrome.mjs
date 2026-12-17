// How the tools' headless Chrome draws WebGL (tools/shot.mjs, tools/smoke.mjs, tools/film.mjs): on the graphics card by
// default, through ANGLE on OpenGL, as Chrome on Linux draws in a window; or, with --cpu, on the processor (SwiftShader),
// where there is no graphics card or to compare with what was measured there before 2026-12-17. Many times slower.
//
// Where the card is asked for and Chrome cannot have it, it draws on the processor: each tool prints the renderer the
// page has (`gl` line), and says so.

/** Whether the tool was asked to draw on the processor: --cpu, or film's --swiftshader, as it was first named. */
export const onCpu = args => args.includes('--cpu') || args.includes('--swiftshader');

/** Chrome's flags for drawing on the processor, or on the graphics card. */
export const glFlags = cpu => cpu
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
  : ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'];

/** An expression for the page: the renderer that WebGL 2 has there, as the graphics card's driver names it. */
export const RENDERER = `(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'no WebGL 2'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); })()`;

/** The line a tool prints about it: the renderer, and whether that is what was asked for. */
export const glLine = (renderer, cpu) => {
  const soft = /swiftshader|llvmpipe|software/i.test(renderer);
  return `gl     ${renderer}` + (cpu ? ' (on the processor, as asked)' : soft ? ' (the graphics card was asked for and not given: drawn on the processor)' : '');
};
