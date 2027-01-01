const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
// 55 + DDD existente + celular (9 dígitos, começa em 9) ou fixo (8 dígitos, começa em 2 a 5).
const FORMATO_NUMERO = /^55(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])(?:9\d{8}|[2-5]\d{7})$/;
const numeroValido = (n) => typeof n === 'string' && FORMATO_NUMERO.test(n);
// Só nome@dominio em ASCII minúsculo: sem esquema, cabeçalhos, espaços, aspas, % ou controle.
const FORMATO_EMAIL = /^[a-z0-9]+(?:[._-][a-z0-9]+)*@(?:[a-z0-9]+(?:-+[a-z0-9]+)*\.)+[a-z]{2,63}$/;
const emailValido = (e) => typeof e === 'string' && e.length <= 254 && FORMATO_EMAIL.test(e);
// Tudo ou nada: com um canal ausente, inválido ou repetido, nenhum contato chega ao HTML.
const contatoPronto = (c) => numeroValido(c.whatsapp) && numeroValido(c.whatsappAlternativo)
  && c.whatsapp !== c.whatsappAlternativo && emailValido(c.emailInstitucional);
// Só https://dominio/caminho em ASCII: sem credenciais, porta, IP, consulta, fragmento ou barra no fim.
const FORMATO_SITE = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9](?:\/[\w.~-]+)*$/;
const urlSiteValida = (valor) => {
  if (typeof valor !== 'string' || !FORMATO_SITE.test(valor)) return false;
  try {
    const { href } = new URL(valor);
    return href === valor || href === `${valor}/`; // recusa o que o navegador reescreveria, como /../
  } catch { return false; }
};
const urlSite = (c) => (urlSiteValida(c.siteUrl) ? c.siteUrl : '');

export function validar(c) {
  const erros = [];
  for (const campo of ['whatsapp', 'whatsappAlternativo']) {
    if (!numeroValido(c[campo])) erros.push(`${campo}: informe 55 + DDD + número, só dígitos`);
  }
  if (numeroValido(c.whatsapp) && c.whatsapp === c.whatsappAlternativo) erros.push('whatsappAlternativo: informe um número diferente do principal');
  if (!emailValido(c.emailInstitucional)) erros.push('emailInstitucional: informe só nome@dominio, em minúsculas e sem acentos');
  if (!urlSiteValida(c.siteUrl)) erros.push('siteUrl: informe uma URL https válida, sem credenciais, porta, consulta, fragmento ou barra no fim');
  return erros;
}

// O GitHub Pages serve a 404 no endereço pedido, inclusive aninhado: o retorno precisa ser absoluto.
export function renderizar404(html, c) {
  const relativo = 'href="./index.html"';
  if (!html.includes(relativo)) throw new Error('404.html sem o link de retorno esperado');
  const url = urlSite(c);
  return url ? html.replace(relativo, () => `href="${esc(url)}/"`) : html;
}

export function gerarRobots(c) {
  const url = urlSite(c);
  return `User-agent: *\nAllow: /\n${url ? `Sitemap: ${url}/sitemap.xml\n` : ''}`;
}

// Sem URL válida não há sitemap.
export function gerarSitemap(c) {
  const url = urlSite(c);
  return url ? `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(url)}/</loc></url></urlset>\n` : null;
}

export function linkWhatsapp(c, chave, campo = 'whatsapp') {
  if (!(chave in c.mensagens)) throw new Error(`Mensagem de WhatsApp desconhecida: ${chave}`);
  return contatoPronto(c) ? `https://wa.me/${c[campo]}?text=${encodeURIComponent(c.mensagens[chave])}` : '#contato';
}

// Só é chamada com o contato completo. Rótulos genéricos, sem nome de pessoas.
function canaisDeContato(c) {
  const whatsapp = (campo, rotulo) => `<li><a class="botao botao-claro" data-whatsapp-action href="${esc(linkWhatsapp(c, 'contato', campo))}" target="_blank" rel="noopener noreferrer">${rotulo}</a></li>`;
  return `<a class="botao botao-grande" id="enviar" data-whatsapp-action href="{{wa:contato}}">Revisar mensagem no WhatsApp</a>
    <ul aria-label="Canais de contato">
      ${whatsapp('whatsapp', 'WhatsApp 1')}
      ${whatsapp('whatsappAlternativo', 'WhatsApp 2')}
      <li><a class="botao botao-claro" href="mailto:${esc(c.emailInstitucional)}">E-mail AutoMax</a></li>
    </ul>`;
}

// previa: build que não é a oficial. Fica fora do Google mesmo com o contato completo.
export function renderizar(html, c, { previa = false } = {}) {
  const pronto = contatoPronto(c);
  const url = urlSite(c);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Organization', name: 'AUTOMAX',
    slogan: 'Tecnologia que simplifica. Processos que evoluem.',
    description: 'Automação, inteligência artificial, integrações e sites para empresas atenderem, venderem e operarem melhor.',
    areaServed: 'BR',
    ...(url && { url: `${url}/`, logo: `${url}/apple-touch-icon.png` }),
    ...(pronto && {
      email: c.emailInstitucional,
      contactPoint: [c.whatsapp, c.whatsappAlternativo].map((n) => ({ '@type': 'ContactPoint', telephone: `+${n}`, contactType: 'sales', availableLanguage: 'pt-BR' })),
    }),
  };
  const head = [
    (previa || !pronto) && '<meta name="robots" content="noindex">', // fora do Google até a build oficial com contato completo
    url && `<link rel="canonical" href="${esc(url)}/">`,
    url && `<meta property="og:url" content="${esc(url)}/">`,
    url && `<meta property="og:image" content="${esc(url)}/img/og-automax.jpg">`,
    url && '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
    url && '<meta property="og:image:alt" content="AUTOMAX: Seu cliente perguntou. Alguém viu?">',
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n  ');

  return html
    .replace('<!--head-->', head)
    .replace('<!--aviso-previa-->', pronto ? '' : '<p class="catalogo-status" role="status">Prévia do catálogo · contratação indisponível no momento.</p>')
    .replace('<!--aviso-->', pronto ? '<p class="pendente" role="status">Contato disponível: nenhuma mensagem foi enviada. Os links de contato só abrem o WhatsApp com um texto pronto ou o seu programa de e-mail. Você revisa e decide se envia.</p>' : '<p class="pendente" role="status">Contato pendente. Canais comerciais ainda não configurados. Nenhuma mensagem será enviada.</p>')
    .replace('<!--contato-botao-->', () => (pronto ? canaisDeContato(c) : '<p id="enviar" class="pendente" role="status">Canal de contato indisponível nesta prévia.</p>'))
    .replace('<!--contato-status-->', pronto ? 'disponível' : 'pendente')
    .replace(/\{\{wa:(\w+)\}\}/g, (_, k) => esc(linkWhatsapp(c, k)) + (pronto ? '" target="_blank" rel="noopener noreferrer' : ''))
    .replace(/\{\{msg:(\w+)\}\}/g, (_, k) => esc(c.mensagens[k]))
    .replace(/\{\{preco:(\w+)\}\}/g, (_, k) => esc(c.precos[k] || 'Valor definido na proposta'));
}
