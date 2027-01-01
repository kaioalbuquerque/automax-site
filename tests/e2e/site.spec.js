import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import config from '../../config/site.config.js';
import { validar } from '../../scripts/build/template.mjs';
const contatosProntos = validar(config).length === 0;

const failures = [];
test.beforeEach(async ({ page }) => {
  failures.length = 0;
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
});
test.afterEach(() => {
  expect(failures, 'erros de página e console').toEqual([]);
  failures.length = 0;
});

const colunasDosPlanos = (page) => page.locator('.planos-grade').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);

test('home mantém navegação, catálogo consultivo e diagnóstico local', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 1280);
  if (!contatosProntos) {
    await expect(page.locator('a[href^="https://wa.me/"]')).toHaveCount(0);
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  }

  const cards = page.locator('.planos-grade .plano');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Business');
  await expect(cards.nth(1)).toContainText('Pro');
  expect(await colunasDosPlanos(page)).toBe(2);
  for (const nome of ['Conversar sobre o Business', 'Conversar sobre o Pro']) {
    const href = await page.getByRole('link', { name: nome }).getAttribute('href');
    expect(contatosProntos ? new URL(href).hostname === 'wa.me' : href === '#contato').toBe(true);
  }
  await expect(page.locator('.contato-nota')).toContainText(contatosProntos ? 'Status do contato: disponível.' : 'Status do contato: pendente.');
  if (!contatosProntos) await expect(page.locator('#contato')).toContainText('Canais comerciais ainda não configurados');
  await expect(page.locator('body')).not.toContainText('R$ 1.397');
  await expect(page.getByRole('heading', { name: 'Central de Vendas' })).toBeVisible();
  await expect(page.locator('.catalogo-piloto .catalogo-status')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Filtrar serviços consultivos' }).fill('domínio');
  await expect(page.locator('.catalogo-lista [data-servico]:visible')).toHaveCount(1);
  await expect(page.locator('.catalogo-lista [data-servico]:visible')).toContainText(/dom\u00ednio/i);
  await page.getByRole('searchbox', { name: 'Filtrar serviços consultivos' }).fill('inexistente xyz');
  await expect(page.getByRole('status', { name: 'Nenhum serviço encontrado' })).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtro' }).click();
  await expect(page.locator('.catalogo-lista [data-servico]:not([hidden])')).toHaveCount(27);

  await page.getByLabel('Sistemas personalizados').check();
  await expect(page.locator('#previa')).toContainText('Sistemas personalizados');
  if (contatosProntos) {
    await expect(page.locator('#previa')).toContainText('ainda não enviada');
    for (const [nome, numero] of [['WhatsApp 1', config.whatsapp], ['WhatsApp 2', config.whatsappAlternativo]]) {
      const link = page.getByRole('link', { name: nome, exact: true });
      const destino = new URL(await link.getAttribute('href'));
      expect(destino.protocol === 'https:' && destino.hostname === 'wa.me' && destino.pathname.slice(1) === numero).toBe(true);
      expect(destino.searchParams.get('text').includes('Sistemas personalizados')).toBe(true);
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    const email = await page.getByRole('link', { name: 'E-mail AutoMax', exact: true }).getAttribute('href');
    expect(email === 'mailto:' + config.emailInstitucional).toBe(true);
  } else {
    await expect(page.locator('#previa')).toContainText('Nenhuma informação é enviada');
    await expect(page.locator('#enviar')).not.toHaveAttribute('href', /wa\.me|mailto:/);
  }

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations.filter(v => ['critical', 'serious'].includes(v.impact))).toEqual([]);
});

test('menu móvel fecha com Escape e devolve foco', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Menu' });
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 320);
  expect(await colunasDosPlanos(page)).toBe(1);
});

test('preferências e leiaute não quebram em 390 e 768 px', async ({ page }) => {
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.evaluate(() => { for (const key of ['theme','contrast','motion']) localStorage.removeItem('automax.pref.' + key); });
    await page.reload();
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.locator('#prefs summary').click();
    await page.getByRole('button', { name: 'Tema escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Alto contraste / daltonismo' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
    await page.getByRole('button', { name: 'Reduzir movimento' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations.filter(v => ['critical', 'serious'].includes(v.impact))).toEqual([]);
  }
});

test('404 direta retorna ao endereço absoluto configurado e passa axe', async ({ page }) => {
  await page.goto('/404.html');
  await expect(page.getByRole('heading', { name: 'Esta página não foi encontrada.' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations.filter(v => ['critical', 'serious'].includes(v.impact))).toEqual([]);
  await expect(page.getByRole('link', { name: 'Ir para a página inicial' })).toHaveAttribute('href', /https:\/\//);
});

// Em localhost, simula a entrega do artefato 404 em rota aninhada para verificar resolução de URL, sem acessar o site público.
test('artefato 404 mantém retorno absoluto em rota aninhada', async ({ page }) => {
  const html = readFileSync(new URL('../../dist/404.html', import.meta.url), 'utf8');
  await page.route('**/rota/inexistente/nivel', route => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('/rota/inexistente/nivel');
  const href = await page.getByRole('link', { name: 'Ir para a página inicial' }).getAttribute('href');
  expect(new URL(href, page.url()).href === config.siteUrl + '/').toBe(true);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
});
