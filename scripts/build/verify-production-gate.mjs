import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import config from '../../config/site.config.js';
import { validar } from './template.mjs';

// Mesmo comando de `npm run build`, chamado direto pelo Node, igual em Windows e Linux.
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
if (!existsSync(vite)) {
  console.error('Vite não encontrado. Instale as dependências com `npm ci` antes de verificar o gate.');
  process.exit(1);
}
const result = spawnSync(process.execPath, [vite, 'build'], {
  cwd: fileURLToPath(new URL('../../', import.meta.url)),
  encoding: 'utf8',
});
const log = `${result.stdout || ''}\n${result.stderr || ''}`;
const erros = validar(config);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
if (erros.length) {
  if (result.status === 0 || !log.includes('config/site.config.js incompleto')) {
    console.error('A build final deveria permanecer bloqueada pela configuração incompleta.');
    console.error(log);
    process.exit(1);
  }
  console.log(`Build final bloqueada como esperado. Configuração pendente: ${erros.join('; ')}`);
} else if (result.status !== 0) {
  console.error(log);
  process.exit(result.status || 1);
} else {
  console.log('Configuração válida e build final concluída.');
}
