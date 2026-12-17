// How the tools' headless Chrome draws WebGL (tools/shot.mjs, tools/smoke.mjs, tools/film.mjs): on the graphics card by
// default, through ANGLE on OpenGL, as Chrome on Linux draws in a window; or, with --cpu, on the processor (SwiftShader),
// where there is no graphics card or to compare with what was measured there before 2026-12-17. Many times slower.
//
// Each tool prints the renderer the page has (`gl` line) as soon as the page is there, and stops where there is no WebGL
// 2, with a word to try --cpu. Where the card is asked for and Chrome cannot have it, Chrome may draw on the processor
// all the same, which the line says, or have no WebGL 2: neither was seen (2026-12-17), on a machine with a card.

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
  return `gl     ${renderer}` + (renderer === NO_GL ? (cpu ? '' : ': try --cpu, which draws on the processor') : cpu ? ' (on the processor, as asked)' : soft ? ' (the graphics card was asked for and not given: drawn on the processor)' : '');
};
/** What RENDERER gives where the page has no WebGL 2. */
export const NO_GL = 'no WebGL 2';
/** Prints the line, and throws where there is no WebGL 2: the page would not draw its first frame. */
export const sayGl = (renderer, cpu) => {
  console.log(glLine(renderer, cpu));
  if (renderer === NO_GL) throw new Error('the page has no WebGL 2');
};
