import type { Minify, RsbuildPlugin } from '@rsbuild/core';

// Keep Rslib's conservative compression, with compact whitespace. Names,
// annotations and license comments must survive downstream tree shaking.
export const compactModuleMinify: Minify = {
	css: false,
	js: true,
	jsOptions: {
		minimizerOptions: {
			compress: {
				dead_code: true,
				defaults: false,
				directives: false,
				keep_classnames: true,
				keep_fnames: true,
				toplevel: true,
				unused: true,
			},
			format: {
				comments: 'some',
				preserve_annotations: true,
			},
			mangle: false,
			minify: true,
		},
	},
};

/**
 * Emit public re-exports as compilation assets so build/watch share the same
 * output path, cleanup and error handling. Bundleless entry names follow source
 * paths, so public filenames that differ need these aliases.
 * @internal
 */
export const publicEntryAliases = function publicEntryAliases(
	aliases: Readonly<Record<string, string>>
): RsbuildPlugin {
	return {
		name: 'public-entry-aliases',
		setup(api) {
			// Run after minification to retain the small, stable alias bytes.
			api.processAssets({ stage: 'report' }, ({ compilation, sources }) => {
				if (compilation.errors.length > 0) {
					return;
				}
				// On Windows, assets in subdirectories are named `config\index.js`.
				const emitted = new Set(
					compilation.getAssets().map(({ name }) => name.replaceAll('\\', '/'))
				);
				for (const [filename, target] of Object.entries(aliases)) {
					if (!emitted.has(target.replace(/^\.\//u, ''))) {
						throw new Error(`Missing public entry target: ${target}`);
					}
					compilation.emitAsset(
						filename,
						new sources.RawSource(`export * from '${target}';\n`)
					);
				}
			});
		},
	};
};
