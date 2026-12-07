/**
 * Phaser 4 trims for the production build (vite.config.ts `phaserFlags` runs them on every file under
 * node_modules/phaser/src). Phaser 4 pulls whole namespaces into modules that use one small part of them; each trim
 * below swaps that for the part, so the custom build (src/presentation/render/phaserBuild.js) stays inside the
 * first-download budget (tools/perf/bundle-budget.mjs). The two file-specific trims fail the build when a Phaser
 * update changes the line they expect, rather than silently letting the namespace back in.
 */

const normal = (id) => id.split('\\').join('/');

/**
 * `renderNodes/BatchHandler.js` requires the whole `renderer` namespace (every shader and render node, ~35 KB gzip)
 * only to read `Renderer.Events`. A module whose every use of the namespace is `.Events` gets
 * `{ Events: require('…/renderer/events') }` instead. Anything else is left as it is.
 */
export function narrowRendererRequires(code) {
  const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  return code.replace(/^var (\w+) = require\('((?:\.\.\/)+renderer)'\);/gm, (line, name, path) => {
    const uses = bare.match(new RegExp(`\\b${name}\\b(\\.\\w+)?`, 'g')) ?? [];
    const onlyEvents = uses.length > 1 && uses.filter((u) => u !== name).every((u) => u === `${name}.Events`) && uses.filter((u) => u === name).length === 1;
    return onlyEvents ? `var ${name} = { Events: require('${path}/events') };` : line;
  });
}

/**
 * `core/Config.js` and `utils/object/GetAdvancedValue.js` require the whole `math` namespace (noise, easing,
 * interpolation, every vector type) only for `Math.RND`, the seeded generator the game never uses. Both get the
 * small `math/const` object (`RND: null`) instead: Config sets its RND from `RandomDataGenerator`, and
 * GetAdvancedValue reads it there.
 */
export const MATH_NARROWING = {
  'core/Config.js': [
    "var PhaserMath = require('../math/');",
    "var PhaserMath = { RandomDataGenerator: require('../math/random-data-generator/RandomDataGenerator'), set RND (rnd) { require('../math/const').RND = rnd; } };",
  ],
  'utils/object/GetAdvancedValue.js': ["var MATH = require('../../math');", "var MATH = require('../../math/const');"],
};

export function narrowMathRequires(code, id) {
  const file = Object.keys(MATH_NARROWING).find((f) => normal(id).endsWith('/phaser/src/' + f));
  if (!file) return code;
  const [from, to] = MATH_NARROWING[file];
  if (!code.includes(from)) throw new Error(`phaser/src/${file} no longer has \`${from}\`: review narrowMathRequires (tools/perf/phaser-trim.mjs)`);
  return code.replace(from, to);
}

/**
 * The WebGL renderer registers every render node up front (`RenderNodeManager._nodeConstructors`) but builds one
 * only when something draws with it. The game draws images, sprites, text, graphics, containers, layers and
 * particles; a trace of the village, the menus and a battle (2026-12-07) built only the quad, tile-sprite and shape
 * nodes. Filters (the game sets none), lights, meshes, tilemaps and stamps are left out: their constructor becomes a
 * stub that throws a clear error if a later change starts using one, instead of drawing nothing.
 */
export const LEFT_OUT_RENDER_NODES = /^(BaseFilter\w*|Filter\w+|BatchHandlerPointLight|BatchHandlerStrip|BatchHandlerTri|SubmitterMeshToQuad|SubmitterTile|SubmitterTilemapGPULayer|TransformerStamp|TransformerTile|TransformerVertex)$/;

export function leaveOutRenderNodes(code, id) {
  if (!normal(id).endsWith('/phaser/src/renderer/webgl/renderNodes/RenderNodeManager.js')) return code;
  let count = 0;
  const out = code.replace(/^var (\w+) = require\('\.\/[\w/]+'\);$/gm, (line, name) => {
    if (!LEFT_OUT_RENDER_NODES.test(name)) return line;
    count++;
    return `var ${name} = function () { throw new Error('Phaser render node ${name} is left out of this build (tools/perf/phaser-trim.mjs)'); };`;
  });
  if (count < 30) throw new Error(`RenderNodeManager.js: only ${count} render nodes left out; review leaveOutRenderNodes (tools/perf/phaser-trim.mjs) for this Phaser version`);
  return out;
}

/** All three, for one Phaser source file. */
export function trimPhaser(code, id) {
  return leaveOutRenderNodes(narrowMathRequires(narrowRendererRequires(code), id), id);
}
