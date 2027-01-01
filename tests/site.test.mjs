import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import config from '../config/site.config.js';
import { gerarRobots, gerarSitemap, linkWhatsapp, renderizar, renderizar404, validar } from '../scripts/build/template.mjs';

const fonte = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// Dados sintéticos, só para teste. Nunca copiar para config/site.config.js.
const pronto = {
  ...config,
  whatsapp: '5511900000001',
  whatsappAlternativo: '5511900000002',
  emailInstitucional: 'contato@exemplo.test',
  siteUrl: 'https://exemplo.test',
};
const numerosInvalidos = [
  '', undefined, null, 5511900000003, ['5511900000003'], '+5511900000003', '(11) 90000-0003', '11900000003', '5500900000003',
  '5520900000003', '551190000000', '5511800000003', '55119000000031', ' 5511900000003', '5511900000003\n', '5511900000003\r\nX: y',
  '5511900000003?text=x', '5511900000003"onclick="x', '５５11900000003', 'javascript:alert(1)',
];
const emailsInvalidos = [
  '', undefined, null, ['contato@exemplo.test'], 'contato', 'contato@exemplo', 'contato@@exemplo.test', 'a@b@exemplo.test',
  'mailto:contato@exemplo.test', 'contato@exemplo.test\n', 'contato@exemplo.test\r\nBcc: x@exemplo.test', 'contato\u0000@exemplo.test',
  'contato@exemplo.test?subject=x', 'contato@exemplo.test,x@exemplo.test', 'contato%0A@exemplo.test', ' contato@exemplo.test',
  '"contato"@exemplo.test', '<b>@exemplo.test', 'contato..x@exemplo.test', 'contató@exemplo.test', 'contato@127.0.0.1',
  'contato@-exemplo.test', `${'a'.repeat(250)}@exemplo.test`,
];

test('configuração incompleta é recusada e a completa passa', () => {
  assert.equal(validar({ ...config, whatsapp: '', whatsappAlternativo: '', emailInstitucional: '', siteUrl: '' }).length, 4);
  assert.deepEqual(validar(pronto), []);
  assert.deepEqual(validar({ ...pronto, whatsappAlternativo: '551130000000' }), []); // fixo
});
test('gate exige dois números brasileiros distintos e e-mail simples', () => {
  const unicoErro = (c, campo, caso) => {
    const erros = validar(c);
    assert.equal(erros.length, 1, caso);
    assert.ok(erros[0].startsWith(`${campo}:`), caso);
  };
  for (const n of numerosInvalidos) {
    for (const campo of ['whatsapp', 'whatsappAlternativo']) unicoErro({ ...pronto, [campo]: n }, campo, `${campo} ${JSON.stringify(n)}`);
  }
  unicoErro({ ...pronto, whatsappAlternativo: pronto.whatsapp }, 'whatsappAlternativo', 'números repetidos');
  for (const e of emailsInvalidos) unicoErro({ ...pronto, emailInstitucional: e }, 'emailInstitucional', JSON.stringify(e));
});
test('contato incompleto não expõe nenhum canal, nem os que já são válidos', () => {
  const incompletos = [
    ...numerosInvalidos.flatMap((n) => [{ whatsapp: n }, { whatsappAlternativo: n }]),
    { whatsappAlternativo: pronto.whatsapp },
    ...emailsInvalidos.map((e) => ({ emailInstitucional: e })),
  ];
  for (const parcial of incompletos) {
    const c = { ...pronto, ...parcial };
    const caso = JSON.stringify(parcial);
    const html = renderizar(fonte, c);
    assert.doesNotMatch(html, /wa\.me|mailto:|contactPoint|"email"|9000000|@exemplo|data-whatsapp-action/, caso);
    assert.match(html, /name="robots" content="noindex"/, caso);
    assert.match(html, /Status do contato: pendente\./, caso);
    assert.match(html, /href="#contato">Conversar sobre o Business</, caso);
    assert.match(html, /href="#contato">Conversar sobre o Pro</, caso);
    for (const campo of ['whatsapp', 'whatsappAlternativo']) assert.equal(linkWhatsapp(c, 'contato', campo), '#contato', caso);
  }
});
test('contato completo mostra os três canais com rótulos genéricos e links seguros', () => {
  const html = renderizar(fonte, pronto);
  const ancora = (rotulo) => html.match(new RegExp(`<a [^>]*>${rotulo}</a>`))[0];
  for (const [rotulo, numero] of [['Revisar mensagem no WhatsApp', pronto.whatsapp], ['WhatsApp 1', pronto.whatsapp], ['WhatsApp 2', pronto.whatsappAlternativo]]) {
    const a = ancora(rotulo);
    assert.ok(a.includes(`href="https://wa.me/${numero}?text=${encodeURIComponent(config.mensagens.contato)}"`), rotulo);
    assert.match(a, /target="_blank" rel="noopener noreferrer"/, rotulo);
  }
  assert.match(ancora('E-mail AutoMax'), /href="mailto:contato@exemplo\.test"/);
  assert.match(html, /Status do contato: disponível\./);
  assert.doesNotMatch(html, /[Cc]ontato pendente|contratação indisponível|Canal de contato indisponível/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual(ld.contactPoint.map((p) => p.telephone), [`+${pronto.whatsapp}`, `+${pronto.whatsappAlternativo}`]);
  assert.equal(ld.email, pronto.emailInstitucional);
});
test('prévia fica sem indexação mesmo com contato completo; só a build oficial indexa', () => {
  assert.match(renderizar(fonte, pronto, { previa: true }), /name="robots" content="noindex"/);
  assert.doesNotMatch(renderizar(fonte, pronto), /name="robots"/);
  const vite = readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.match(vite, /renderizar\(html, config, \{ previa: mode !== 'production' \}\)/);
});
test('links do WhatsApp levam número e mensagem', () => {
  const u = new URL(linkWhatsapp(pronto, 'start'));
  assert.equal(u.pathname, `/${pronto.whatsapp}`);
  assert.equal(u.searchParams.get('text'), config.mensagens.start);
  assert.equal(new URL(linkWhatsapp(pronto, 'start', 'whatsappAlternativo')).pathname, `/${pronto.whatsappAlternativo}`);
});
test('sem número, botões levam ao contato e o aviso aparece', () => {
  const html = renderizar(fonte, { ...config, whatsapp: '' });
  assert.ok(!html.includes('wa.me') && html.includes('class="pendente"'));
  assert.match(html, /Prévia do catálogo/);
  assert.match(html, /Contato pendente/);
  assert.match(html, /Canais comerciais ainda não configurados/);
  assert.doesNotMatch(html, /id="enviar" href=/);
});
test('página pronta não tem marcador, aviso ou âncora quebrada', () => {
  const html = renderizar(fonte, pronto);
  assert.doesNotMatch(html, /\{\{|<!--[\w-]+-->/);
  assert.ok(html.includes('Contato disponível') && html.includes('rel="canonical"'));
  assert.match(html, /data-whatsapp-action/);
  assert.match(script, /Revise a mensagem e confirme o envio no WhatsApp/);
  assert.doesNotMatch(script, /Contato pendente/);
  assert.equal(html.match(/https:\/\/wa\.me/g).length, 5);
  for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
  assert.equal(html.match(/<h1/g).length, 1);
});
test('preço só aparece quando configurado', () => {
  assert.ok(!/R\$/.test(renderizar(fonte, { ...config, precos: {} })));
  assert.ok(renderizar(fonte, { ...config, precos: { business: 'Preço de teste' } }).includes('Preço de teste'));
});
test('diagnóstico usa somente opções fechadas e atualiza texto sem HTML', () => {
  const opcoes = [...fonte.matchAll(/<input type="radio" name="demanda" value="([^"]+)"/g)].map(([, v]) => v);
  assert.deepEqual(opcoes, ['Automação e agentes de IA', 'Sistemas personalizados', 'Sites e experiências digitais', 'Integrações e suporte técnico']);
  assert.match(script, /previa\.textContent = `Triagem local:/);
  assert.match(script, /enviar\?\.addEventListener\('click'/);
  assert.match(script, /destino\.protocol === 'https:' && destino\.hostname === 'wa\.me'/);
  assert.match(script, /event\.preventDefault\(\)/);
  assert.match(script, /destino\.search = `\?text=\$\{encodeURIComponent\(mensagem\)\}`/);
  assert.match(renderizar(fonte, { ...config, whatsapp: '' }), /Status do contato: pendente\./);
  assert.match(fonte, /Nenhum dado pessoal é solicitado ou armazenado/);
  assert.match(fonte, /<input id="filtro-servicos" type="search" autocomplete="off"/);
  assert.doesNotMatch(fonte, /<input[^>]+type="(?:text|email|tel)"/i);
});

// Ciclo 1: hero, temas, preferências e menu (verificações estáticas; não substituem teste em navegador)
const css = readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8');
const script = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const bloco = (seletor) => {
  const inicio = css.indexOf(`${seletor} {`);
  assert.ok(inicio >= 0, `seletor ausente: ${seletor}`);
  return css.slice(css.indexOf('{', inicio) + 1, css.indexOf('}', inicio));
};
const tokens = (seletor) => Object.fromEntries([...bloco(seletor).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v]));
const luz = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [maior, menor] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
};

test('hero traz a proposta, os dois CTAs e a simulação rotulada', () => {
  assert.match(fonte, /<h1 id="titulo">Automatize tarefas\. Conecte sistemas\. Faça seu negócio evoluir\.<\/h1>/);
  const acoes = fonte.match(/<div class="acoes">([\s\S]*?)<\/div>/)[1];
  assert.match(acoes, /href="#solucoes">Explorar soluções</);
  assert.match(acoes, /href="#contato">Solicitar diagnóstico</);
  assert.match(fonte, /<figcaption><strong>Simulação<\/strong>/);
});
test('fonte mantém links comerciais e noindex na prévia sem número', () => {
  assert.equal(fonte.match(/\{\{wa:\w+\}\}/g).length, 2);
  assert.match(fonte, /<!--contato-botao-->/);
  assert.ok(!/R\$/.test(fonte));
  assert.match(renderizar(fonte, { ...config, whatsapp: '' }), /name="robots" content="noindex"/);
});
test('ids são únicos e referências aria apontam para elementos existentes', () => {
  const ids = [...fonte.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of fonte.matchAll(/aria-(?:controls|labelledby)="([^"]+)"/g)) assert.ok(ids.includes(id), id);
});
test('menu e preferências têm nome e estado acessíveis', () => {
  assert.match(fonte, /<button[^>]*id="menu-botao"[^>]*aria-expanded="false"[^>]*aria-controls="menu"/);
  assert.match(fonte, /role="group" aria-label="Preferências de exibição"/);
  for (const nome of ['theme', 'contrast', 'motion']) assert.match(fonte, new RegExp(`data-pref="${nome}" aria-pressed="false">[^<]+<`));
  assert.match(script, /'Escape'/);
  assert.match(css, /html:not\(\.js\) \.topo nav/);
});
test('fallback sem JS preserva CTA e menu reinicia ao mudar breakpoint', () => {
  assert.match(css, /html:not\(\.js\) \.topo \.botao \{ display: inline-flex/);
  assert.match(css, /html:not\(\.js\) \.topo \{ position: static/);
  assert.match(script, /menuMobile\.addEventListener\('change',/);
  assert.match(script, /if \(menuMobile\.matches\) menuBotao\?\.focus/);
});

test('contraste forçado mantém foco da marca e alto contraste oculta a decoração', () => {
  assert.match(css, /\.topo-marca:focus-visible \{ outline-color: Highlight/);
  assert.match(css, /:root\[data-contrast="high"\] \.mundo-lente \{ display: none/);
  assert.match(bloco('.pular'), /border: 2px solid var\(--border-strong\)/);
  assert.match(fonte, /Preferências de exibição ficam neste navegador/);
  assert.match(fonte, /og:title" content="Automatize tarefas\. Conecte sistemas\./);
});

test('catálogo distingue piloto, modalidades e tabela comercial autorizada', () => {
  const html = renderizar(fonte, { ...config, whatsapp: '' });
  for (const [key, esperado] of Object.entries({business:'R$ 2.997 + R$ 297/mês',pro:'R$ 4.997 + R$ 597/mês'})) assert.ok(config.precos[key].includes(esperado) && html.includes(esperado));
  assert.match(html, /Central de Vendas/);
  assert.match(html, /Uma solução por produto, com recorrência própria/);
  // A referência geral do Start fica só no config até haver preço validado por produto.
  assert.doesNotMatch(fonte, /\{\{preco:start\}\}/);
  assert.ok(!html.includes(config.precos.start) && !html.includes('R$ 1.397'));
  assert.match(html, /produto piloto/);
  assert.match(html, /preço específico ainda não disponíveis/);
  assert.match(html, /Projetos do zero · consultoria e desenvolvimento/);
  assert.equal((fonte.match(/class="catalogo-grupo"/g)||[]).length,4);
  for(const key of [...fonte.matchAll(/\{\{preco:(\w+)\}\}/g)].map(x=>x[1])) assert.ok(config.precos[key],key);
  assert.doesNotMatch(html, /Comprar agora|Finalizar compra/);
});

test('tema escuro do sistema e o manual usam os mesmos tokens', () => {
  const claro = tokens(':root');
  const escuro = tokens(':root[data-theme="dark"]');
  assert.deepEqual(tokens(':root:not([data-theme="light"])'), escuro);
  assert.deepEqual(Object.keys(escuro), Object.keys(claro));
  assert.deepEqual(tokens(':root:not([data-contrast="normal"])'), tokens(':root[data-contrast="high"]'));
  assert.ok(fonte.includes(`<meta name="theme-color" content="${claro['--bg']}">`));
});
test('pares de cores dos dois temas cumprem o contraste mínimo', () => {
  for (const seletor of [':root', ':root[data-theme="dark"]']) {
    const t = tokens(seletor);
    const minimo = (a, b, valor) => assert.ok(contraste(t[a], t[b]) >= valor, `${seletor} ${a} em ${b}: ${contraste(t[a], t[b]).toFixed(2)}`);
    for (const fundo of ['--bg', '--bg-ice', '--bg-muted', '--surface', '--surface-2']) {
      for (const texto of ['--ink', '--ink-muted', '--link']) minimo(texto, fundo, 4.5);
      for (const ui of ['--border-strong', '--focus-ring']) minimo(ui, fundo, 3);
    }
    for (const fundo of ['--accent', '--accent-hover', '--accent-active', '--accent-strong']) minimo('--accent-ink', fundo, 4.5);
  }
});
test('componentes usam só tokens e nenhum filtro de cor', () => {
  const componentes = css.slice(css.indexOf('/* Componentes'));
  assert.ok(componentes.length < css.length && !/#[\da-f]{3,8}\b/i.test(componentes));
  assert.ok(!/(?:^|[\s;{])(?:backdrop-)?filter\s*:/.test(css));
  assert.match(css, /forced-colors: active/);
});
test('movimento respeita a preferência e não esconde o conteúdo do hero', () => {
  assert.match(css, /:root\[data-motion="reduce"\]/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(script, /prefers-reduced-motion: reduce/);
  assert.match(script, /mm\?\.revert\(\)/);
  assert.ok(!/visibility:\s*hidden/.test(bloco('.ordem')) && !css.includes('.movimento .ordem'));
  assert.ok(!/\.(?:from|to|fromTo|set)\('\.(?:hero-texto|ordem|ficha)[^\n]*(?:autoAlpha|opacity|visibility)/.test(script));
});
test('script não usa HTML dinâmico e só guarda preferências de exibição', () => {
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|\beval\(/.test(script));
  const chaves = [...script.matchAll(/localStorage\.\w+\(([^,)]+)/g)].map(([, chave]) => chave);
  assert.equal(chaves.length, 2);
  for (const chave of chaves) assert.ok(chave.startsWith('`automax.pref.'), chave);
});

test('quatro pilares, seis etapas e duas jornadas estão expostos como conteúdo estático', () => {
  for (const texto of ['Automações e agentes de IA', 'Sistemas personalizados', 'Sites e experiências digitais', 'Integrações e suporte técnico']) assert.ok(fonte.includes(`<h3>${texto}</h3>`), texto);
  const processo = fonte.match(/<section class="processo"[\s\S]*?<ol>([\s\S]*?)<\/ol>/)[1];
  assert.equal((processo.match(/<li>/g) || []).length, 6);
  for (const texto of ['Diagnóstico', 'Levantamento de requisitos', 'Proposta', 'Desenvolvimento e testes', 'Entrega', 'Suporte']) assert.ok(processo.includes(`<h3>${texto}</h3>`), texto);
  assert.match(fonte, /<h3>Solução pronta<\/h3>/);
  assert.match(fonte, /<h3>Projeto personalizado<\/h3>/);
  assert.match(fonte, /sem compra, checkout ou download/);
});

test('27 serviços e valores comerciais existentes continuam no catálogo', () => {
  const catalogo = fonte.match(/<div class="catalogo-lista">([\s\S]*?)<\/div>\s*<p class="catalogo-vazio/)[1];
  const chaves = [...catalogo.matchAll(/\{\{preco:(\w+)\}\}/g)].map(([, k]) => k);
  assert.equal(chaves.length, 27);
  assert.equal(new Set(chaves).size, 27);
  for (const key of chaves) assert.ok(config.precos[key], `preço ausente: ${key}`);
  assert.equal(config.precos.start, 'Implantação a partir de R$ 1.397 + R$ 149/mês');
  assert.equal(config.precos.business, 'Implantação a partir de R$ 2.997 + R$ 297/mês');
  assert.equal(config.precos.pro, 'Implantação a partir de R$ 4.997 + R$ 597/mês');
});
test('config real tem os três contatos vazios ou todos válidos, nunca pela metade', () => {
  const vazios = ['whatsapp', 'whatsappAlternativo', 'emailInstitucional'].every((campo) => config[campo] === '');
  assert.ok(vazios || validar({ ...config, siteUrl: pronto.siteUrl }).length === 0);
});

test('Business e Pro são consultivos; Start fica separado e o piloto não oferece compra', () => {
  const grade = fonte.match(/<div class="planos-grade">([\s\S]*?)<\/div>\s*<article class="projeto-zero">/)[1];
  assert.match(grade, /<h3>Business<\/h3>/);
  assert.match(grade, /<h3>Pro<\/h3>/);
  assert.doesNotMatch(grade, /<h3>Start<\/h3>/);
  assert.match(fonte, /data-product-state="pilot"/);
  assert.doesNotMatch(fonte, /Sebo Digital/);
  assert.doesNotMatch(fonte, /Comprar agora|Finalizar compra|Download do produto/);
});

test('renderização rejeita URLs perigosas e escapa valores inseridos no HTML', () => {
  for (const siteUrl of ['javascript:alert(1)', 'https://usuario:senha@example.test', 'https://example.test/?q=x', 'https://example.test/']) {
    assert.notDeepEqual(validar({ ...pronto, siteUrl }), [], siteUrl);
    const htmlComUrlInvalida = renderizar(fonte, { ...pronto, siteUrl });
    assert.doesNotMatch(htmlComUrlInvalida, /href="javascript:|rel="canonical"/);
  }
  const malicioso = { ...pronto, precos: { ...pronto.precos, tarefas: `"><img src=x onerror=alert(1)>` } };
  const html = renderizar(fonte, malicioso);
  assert.ok(html.includes('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;'));
  assert.doesNotMatch(html, /<dd><img src=x onerror=alert\(1\)>/);
  assert.throws(() => linkWhatsapp(pronto, 'desconhecida'), /desconhecida/);
});

const erro404 = readFileSync(new URL('../404.html', import.meta.url), 'utf8');
const urlsInvalidas = [
  '', undefined, null, ['https://example.test'], 'http://example.test', '//example.test', 'https://localhost', 'https://127.0.0.1',
  'https://example.test:8443', 'https://example.test?', 'https://example.test/#', 'https://example.test/a/../b', 'https://example.test//a',
  'https://example.test\\a', ' https://example.test', 'https://example.test\n', 'https://example.test\nDisallow: /', 'https://EXAMPLE.test',
  'https://example.test/a&b', 'https://example.test/"onclick="x', 'https://example.test/</loc><loc>x', 'https://user@example.test',
];

test('404 é amigável, sem indexação e sem redirecionamento automático', () => {
  assert.match(erro404, /<html lang="pt-BR">/);
  assert.match(erro404, /name="robots" content="noindex, nofollow"/);
  assert.match(erro404, /prefers-reduced-motion/);
  assert.match(erro404, /forced-colors: active/);
  assert.doesNotMatch(renderizar404(erro404, config), /http-equiv="refresh"|<script/i);
});
test('404 servida em rota aninhada volta à home do site configurado', () => {
  for (const siteUrl of [config.siteUrl, 'https://exemplo.test']) {
    const href = renderizar404(erro404, { ...config, siteUrl }).match(/<a href="([^"]+)"/)[1];
    for (const rota of ['/404.html', '/a', '/a/b/c/', '/a/b/c?x=1#y']) assert.equal(new URL(href, siteUrl + rota).href, `${siteUrl}/`, rota);
  }
  assert.throws(() => renderizar404('<a href="/outro">x</a>', config), /link de retorno/);
});
test('siteUrl inválida não chega a 404, robots, sitemap nem metadados da prévia', () => {
  for (const siteUrl of urlsInvalidas) {
    const c = { ...config, whatsapp: '', siteUrl };
    const caso = JSON.stringify(siteUrl);
    assert.ok(validar(c).some((e) => e.startsWith('siteUrl:')), caso);
    assert.equal(renderizar404(erro404, c), erro404, caso);
    assert.equal(gerarRobots(c), 'User-agent: *\nAllow: /\n', caso);
    assert.equal(gerarSitemap(c), null, caso);
    const html = renderizar(fonte, c);
    assert.doesNotMatch(html, /rel="canonical"|property="og:(?:url|image)/, caso);
    assert.match(html, /name="robots" content="noindex"/, caso);
  }
});
test('siteUrl válida gera robots e sitemap e mantém noindex sem contato', () => {
  const c = { ...config, whatsapp: '' };
  assert.ok(gerarRobots(c).endsWith(`Sitemap: ${config.siteUrl}/sitemap.xml\n`));
  assert.ok(gerarSitemap(c).includes(`<loc>${config.siteUrl}/</loc>`));
  assert.match(renderizar(fonte, c), /name="robots" content="noindex"/);
});
test('gate da build final chama o Vite pelo Node, sem shell', () => {
  const gate = readFileSync(new URL('../scripts/build/verify-production-gate.mjs', import.meta.url), 'utf8');
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(gate, /spawnSync\(process\.execPath, \[vite, 'build'\]/);
  assert.doesNotMatch(gate, /shell\s*:|npm\.cmd|\bexec(?:Sync)?\(/);
  assert.equal(scripts.build, 'vite build'); // o gate precisa testar o mesmo comando
});
test('com número válido, prévia e CTA deixam claro que nada foi enviado', () => {
  const html = renderizar(fonte, pronto);
  assert.match(html, /nenhuma mensagem foi enviada/);
  assert.match(html, /Você revisa e decide se envia/);
  assert.match(html, />Revisar mensagem no WhatsApp</);
  assert.match(script, /Prévia, ainda não enviada: “\$\{mensagem\}”/);
  assert.match(script, /não envia a mensagem nem sabe se ela foi enviada/);
  assert.doesNotMatch(html + script, /mensagem enviada|enviad[ao] com sucesso|recebemos (?:sua|seu)/i);
});
test('LP-RF05: só simulação rotulada, sem métricas ou depoimentos', () => {
  assert.equal(fonte.match(/<figure/g).length, 1);
  assert.match(fonte, /<strong>Simulação<\/strong> Conversa e pedido fictícios, só para ilustrar\./);
  // Os únicos percentuais são a condição de pagamento.
  assert.deepEqual(fonte.match(/\d+\s?%/g), ['50%', '50%']);
  assert.doesNotMatch(fonte, /depoimento|casos? de sucesso|\d+\s*(?:clientes|empresas|projetos)\b/i);
});
