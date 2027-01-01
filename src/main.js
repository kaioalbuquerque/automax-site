import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const raiz = document.documentElement;
raiz.classList.add('js');

// Preferências de exibição: a escolha feita aqui vale mais que a do sistema.
// Só estas três chaves vão para o localStorage; nenhum dado do visitante.
const PREFS = {
  theme: { ligado: 'dark', desligado: 'light', sistema: matchMedia('(prefers-color-scheme: dark)') },
  contrast: { ligado: 'high', desligado: 'normal', sistema: matchMedia('(prefers-contrast: more)') },
  motion: { ligado: 'reduce', desligado: 'full', sistema: matchMedia('(prefers-reduced-motion: reduce)') },
};
function lerPref(nome) {
  try { return localStorage.getItem(`automax.pref.${nome}`); } catch { return null; }
}
function salvarPref(nome, valor) {
  try { localStorage.setItem(`automax.pref.${nome}`, valor); } catch { /* sem armazenamento: vale só nesta visita */ }
}
function prefAtiva(nome) {
  const { ligado, sistema } = PREFS[nome];
  const escolha = raiz.dataset[nome];
  return escolha ? escolha === ligado : sistema.matches;
}
function mostrarPrefs() {
  $$('[data-pref]').forEach((b) => b.setAttribute('aria-pressed', String(prefAtiva(b.dataset.pref))));
  $('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(raiz).getPropertyValue('--bg').trim());
}
Object.entries(PREFS).forEach(([nome, { ligado, desligado, sistema }]) => {
  const salvo = lerPref(nome);
  if (salvo === ligado || salvo === desligado) raiz.dataset[nome] = salvo;
  sistema.addEventListener('change', () => {
    mostrarPrefs();
    if (nome === 'motion') aplicarMovimento();
  });
});
$$('[data-pref]').forEach((b) => b.addEventListener('click', () => {
  const nome = b.dataset.pref;
  const valor = prefAtiva(nome) ? PREFS[nome].desligado : PREFS[nome].ligado;
  raiz.dataset[nome] = valor;
  salvarPref(nome, valor);
  mostrarPrefs();
  if (nome === 'motion') aplicarMovimento();
}));
mostrarPrefs();

// Menu recolhível e painel de exibição
const topo = $('.topo');
const menu = $('#menu');
const menuBotao = $('#menu-botao');
const prefs = $('#prefs');
if (prefs) prefs.hidden = false;
function abrirMenu(aberto) {
  menu?.classList.toggle('aberto', aberto);
  menuBotao?.setAttribute('aria-expanded', String(aberto));
}
const menuMobile = matchMedia('(max-width: 960px)');
const menuAberto = () => menuBotao?.getAttribute('aria-expanded') === 'true';
function fecharTudo() {
  if (prefs) prefs.open = false;
  abrirMenu(false);
}
menuBotao?.addEventListener('click', () => abrirMenu(!menuAberto()));
menuMobile.addEventListener('change', ({ matches }) => {
  const foco = document.activeElement;
  fecharTudo();
  if (matches && menu?.contains(foco)) menuBotao?.focus();
  if (!matches && foco === menuBotao) $('a', menu)?.focus();
});
menu?.addEventListener('click', (e) => { if (e.target.closest('a')) fecharTudo(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  // Fecha uma coisa por vez e devolve o foco a quem abriu
  if (prefs?.open) {
    prefs.open = false;
    $('summary', prefs)?.focus();
  } else if (menuAberto()) {
    abrirMenu(false);
    if (menuMobile.matches) menuBotao?.focus();
  }
});
document.addEventListener('pointerdown', (e) => { if (topo && !topo.contains(e.target)) fecharTudo(); });
topo?.addEventListener('focusout', (e) => { if (e.relatedTarget && !topo.contains(e.relatedTarget)) fecharTudo(); });

// Diagnóstico estático: a seleção fica apenas na memória desta página.
const previa = $('#previa');
const enviar = $('#enviar');
function atualizarDiagnostico() {
  if (!previa) return;
  const demanda = $('input[name=demanda]:checked');
  if (!demanda) return;
  previa.textContent = `Triagem local: ${demanda.value}. Nenhuma informação é enviada ou armazenada.`;
  if (!enviar?.matches('[data-whatsapp-action]')) return;
  const mensagem = `Olá, AUTOMAX! Vim pelo site e quero avaliar: ${demanda.value}.`;
  $$('a[data-whatsapp-action]').forEach((canal) => {
    const destino = new URL(canal.href);
    if (destino.protocol === 'https:' && destino.hostname === 'wa.me') {
      destino.search = `?text=${encodeURIComponent(mensagem)}`; // espaço como %20, igual aos links da build
      canal.href = destino.toString();
      previa.textContent = `Prévia, ainda não enviada: “${mensagem}” O texto só vai para o WhatsApp se você clicar em um dos links.`;
    }
  });
}
$$('input[name=demanda]').forEach((r) => r.addEventListener('change', atualizarDiagnostico));
atualizarDiagnostico();

// Busca apenas em serviços consultivos renderizados. O texto permanece no DOM local.
const buscaServicos = $('#filtro-servicos');
const limparBusca = $('#limpar-filtro');
const listaServicos = $('.catalogo-lista');
const vazioServicos = $('#catalogo-vazio');
function filtrarServicos() {
  if (!buscaServicos || !listaServicos) return;
  const normalizar = (texto) => texto.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const consulta = normalizar(buscaServicos.value.trim());
  let encontrados = 0;
  $$('.catalogo-grupo', listaServicos).forEach((grupo) => {
    const itens = $$('[data-servico]', grupo);
    let grupoEncontrado = 0;
    itens.forEach((item) => {
      const corresponde = !consulta || normalizar(item.textContent).includes(consulta);
      item.hidden = !corresponde;
      if (corresponde) grupoEncontrado += 1;
    });
    grupo.hidden = grupoEncontrado === 0;
    if (consulta && grupoEncontrado) grupo.open = true;
    encontrados += grupoEncontrado;
  });
  if (vazioServicos) vazioServicos.hidden = encontrados > 0;
}
buscaServicos?.addEventListener('input', filtrarServicos);
limparBusca?.addEventListener('click', () => {
  if (!buscaServicos) return;
  buscaServicos.value = '';
  filtrarServicos();
  buscaServicos.focus();
});
enviar?.addEventListener('click', (event) => {
  if (!enviar.matches('[data-whatsapp-action]') || enviar.protocol !== 'https:' || enviar.hostname !== 'wa.me') {
    event.preventDefault();
    return;
  }
  const nota = $('.contato-nota');
  if (nota) nota.textContent = 'Este site não envia a mensagem nem sabe se ela foi enviada. Revise a mensagem e confirme o envio no WhatsApp.';
});

// Soluções: a camada acompanha o texto em leitura (também sem movimento)
const camadas = $$('.camada');
const passos = $$('.passos article');
passos.forEach((passo, i) => ScrollTrigger.create({
  trigger: passo, start: 'top 60%', end: 'bottom 60%',
  onToggle: ({ isActive }) => {
    if (!isActive) return;
    camadas.forEach((c, n) => c.classList.toggle('ativa', n === i));
    passos.forEach((p, n) => p.classList.toggle('ativo', n === i));
  },
}));

// Cenas com GSAP. Regra: texto essencial só se desloca, nunca começa invisível.
function criarCenas(ctx) {
  const { cena, largo, mouse } = ctx.conditions;
  const hero = $('.hero-tela');
  const mundo = $('.mundo');
  if (!cena || !hero || !mundo) return undefined;
  raiz.classList.add('movimento');

  // 1. Câmera atravessa as mensagens (decorativas) enquanto o título fica parado
  const LENTE = 1000;
  const PERCURSO = 3500;
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: '.hero-palco', start: 'top top', end: 'bottom top', scrub: 0.6 },
  });
  tl.fromTo(mundo, { z: 0 }, { z: PERCURSO, duration: 5 }, 0);
  $$('.balao', mundo).forEach((b) => {
    const z = parseFloat(b.style.getPropertyValue('--z'));
    // some antes de cruzar a lente, para não virar uma textura gigante
    const saida = ((LENTE * 0.62 - z) / PERCURSO) * 5;
    if (b.classList.contains('fundo')) tl.fromTo(b, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.7, immediateRender: false }, Math.max(0.3, ((-z - 1700) / PERCURSO) * 5));
    tl.to(b, { autoAlpha: 0, duration: 0.45 }, Math.max(0.1, saida - 0.45));
  });

  // Chegada: as mensagens surgem do fundo, uma única vez
  if (window.scrollY < 10) gsap.from('.mundo-lente', { opacity: 0, scale: 0.86, duration: 1.8, ease: 'power3.out', clearProps: 'all' });

  // Profundidade pelo ponteiro
  let mover;
  if (mouse) {
    const ry = gsap.quickTo(mundo, 'rotationY', { duration: 1.2, ease: 'power3' });
    const rx = gsap.quickTo(mundo, 'rotationX', { duration: 1.2, ease: 'power3' });
    mover = (e) => { ry((e.clientX / innerWidth - 0.5) * 7); rx((0.5 - e.clientY / innerHeight) * 5); };
    hero.addEventListener('pointermove', mover, { passive: true });
  }

  // A conversa espalhada se organiza no pedido
  const ordem = gsap.timeline({
    defaults: { ease: 'power2.out' },
    scrollTrigger: { trigger: '.cena', start: 'top bottom', end: largo ? 'top 35%' : 'top 20%', scrub: 0.6 },
  });
  const origem = [[-160, -60, -400, 10], [140, -30, -300, -12], [-180, 60, -260, 8], [150, 90, -340, -10]];
  $$('.conversa .balao').forEach((b, i) => {
    const [x, y, z, r] = (origem[i] || origem[0]).map((v, n) => (largo || n > 1 ? v : v * 0.3));
    ordem.from(b, { x, y, z, rotationZ: r, duration: 1.1 }, i * 0.2);
  });
  ordem.from('.ficha', { z: -300, rotationY: largo ? -40 : 0, rotationX: largo ? 0 : 25, duration: 1.2 }, 0.5)
    .from('.ficha dd', { x: 16, duration: 0.3, stagger: 0.15 }, 1);

  // 2. Relógio: das 22h às 8h enquanto os problemas passam
  const hora = $('.relogio-hora');
  if (hora) {
    gsap.fromTo({ min: 1320 }, { min: 1320 }, {
      min: 1920, ease: 'none',
      onUpdate() {
        const m = Math.round(this.targets()[0].min) % 1440;
        const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        if (hora.textContent !== t) hora.textContent = t;
      },
      scrollTrigger: { trigger: '.problemas', start: 'top 40%', end: 'bottom bottom', scrub: 0.4 },
    });
  }

  // 3. Camadas se separam em profundidade
  gsap.from('.camadas', { rotationX: 78, rotationZ: -12, scale: 0.8, ease: 'none', scrollTrigger: { trigger: '.solucoes-grade', start: 'top bottom', end: 'top top', scrub: 0.6 } });
  gsap.from(camadas, { z: 0, ease: 'none', scrollTrigger: { trigger: '.solucoes-grade', start: 'top 70%', end: 'top top', scrub: 0.6 } });
  gsap.to('.camadas', { rotationZ: '-=22', ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.solucoes-grade', start: 'top top', end: 'bottom bottom', scrub: 0.6 } });

  // 4. Linha do processo
  gsap.fromTo('.processo ol', { '--avanco': 0 }, { '--avanco': 1, ease: 'none', scrollTrigger: { trigger: '.processo ol', start: 'top 80%', end: largo ? 'top 25%' : 'bottom 65%', scrub: 0.5 } });

  // 5. O azul da marca abre até ocupar a tela (o recorte cabe na margem, sem cortar texto)
  gsap.fromTo('.azul', { clipPath: 'inset(5% 3% 0% 3% round 48px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: '.azul', start: 'top bottom', end: 'top 15%', scrub: true } });

  // 6. Planos chegam de profundidades diferentes
  if (largo) $$('.plano').forEach((p, i) => gsap.from(p, { z: -160 * (i + 1), y: 90 * (i + 1), rotationX: -12, ease: 'none', scrollTrigger: { trigger: '.planos-grade', start: 'top bottom', end: 'top 45%', scrub: 0.6 } }));

  ScrollTrigger.refresh();
  return () => {
    raiz.classList.remove('movimento');
    if (hora) hora.textContent = '22:00';
    if (mover) hero.removeEventListener('pointermove', mover);
  };
}

// Liga ou desliga as cenas sem recarregar. revert() desfaz animações, gatilhos e estilos inline.
let mm;
function aplicarMovimento() {
  const secao = $$('main > section').find((s) => s.getBoundingClientRect().bottom > innerHeight / 3);
  const antes = secao?.getBoundingClientRect().bottom;
  mm?.revert();
  mm = undefined;
  if (!prefAtiva('motion')) {
    mm = gsap.matchMedia();
    mm.add({
      cena: '(min-height: 561px)',
      largo: '(min-width: 761px)',
      mouse: '(hover: hover) and (pointer: fine)',
    }, criarCenas);
  }
  ScrollTrigger.refresh();
  // A altura do hero muda: mantém o visitante no trecho que estava lendo
  if (secao && window.scrollY > 10) window.scrollBy({ top: secao.getBoundingClientRect().bottom - antes, behavior: 'instant' });
}
aplicarMovimento();

// As cenas mudam a altura da página: reposiciona quem chegou por um link com âncora
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
document.fonts?.ready.then(() => ScrollTrigger.refresh());
