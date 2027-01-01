import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import config from './config/site.config.js';
import { gerarRobots, gerarSitemap, renderizar, renderizar404, validar } from './scripts/build/template.mjs';

export default defineConfig(({ mode, command }) => ({
  base: './',
  build: { target: 'es2020', assetsInlineLimit: 0 },
  plugins: [{
    name: 'automax-config',
    configResolved() {
      const erros = validar(config);
      // Publicar sem os dois WhatsApps e o e-mail deixaria o contato sem destino: a build oficial para aqui.
      if (command === 'build' && mode === 'production' && erros.length) {
        throw new Error(`\n\nconfig/site.config.js incompleto:\n- ${erros.join('\n- ')}\n\nPara gerar só uma prévia: npm run build:preview\n`);
      }
    },
    transformIndexHtml: { order: 'pre', handler: (html) => renderizar(html, config, { previa: mode !== 'production' }) },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '404.html', source: renderizar404(readFileSync(new URL('./404.html', import.meta.url), 'utf8'), config) });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: gerarRobots(config) });
      const sitemap = gerarSitemap(config);
      if (sitemap) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap });
    },
  }],
}));
