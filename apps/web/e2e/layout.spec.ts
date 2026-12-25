import { expect, test, type Page } from "@playwright/test";
import { addExpense, open, signUp, uniqueEmail } from "./support/helpers";

const APP_ROUTES = ["/visao-geral", "/lancamentos", "/gastos", "/entradas", "/ajustes", "/lancamentos/importar"];
const GUEST_ROUTES = ["/login", "/cadastro", "/esqueci-senha"];
const WIDTHS = [360, 390, 768, 1024, 1440];

/** Rolagem horizontal da página e valores cortados ou fora da tela. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const { scrollWidth } = document.documentElement;
    if (scrollWidth > innerWidth) out.push(`rolagem horizontal: ${scrollWidth} > ${innerWidth}`);
    for (const el of document.querySelectorAll<HTMLElement>(".num")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.left < 0 || r.right > innerWidth + 0.5) out.push(`valor fora da tela: ${el.textContent}`);
      if (!(el instanceof HTMLInputElement) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline")
        out.push(`valor cortado: ${el.textContent}`);
      if (el instanceof HTMLInputElement && el.scrollWidth > el.clientWidth + 1) out.push(`campo de valor cortado: ${el.value}`);
    }
    // valores na lateral do gráfico: inteiros, à direita da barra de navegação e sem invadir as barras
    const axis = document.querySelector<HTMLElement>("[data-testid=chart-axis]");
    if (axis && axis.offsetWidth > 0) {
      const box = axis.getBoundingClientRect();
      for (const label of axis.querySelectorAll("span")) {
        const r = label.getBoundingClientRect();
        if (r.left < box.left - 0.5 || r.right > box.right) out.push(`valor da lateral não cabe: ${label.textContent}`);
      }
    }
    return out;
  });

/** Alvos de toque com menos de 44px de altura. */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, a, select, input:not([type=checkbox], [type=radio], [type=date])")]
      .filter((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().height < 43.5)
      .map((el) => `${el.tagName} "${el.getAttribute("aria-label") ?? el.textContent}" ${el.getBoundingClientRect().height}px`),
  );

test("sem rolagem horizontal da página em todas as rotas do app", async ({ page }) => {
  await signUp(page, uniqueEmail("layout"));
  await addExpense(page, "1234,56", "Delivery");
  for (const route of APP_ROUTES) {
    await open(page, route);
    await expect(page.getByRole("main")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await problems(page), route).toEqual([]);
  }
});

test("de 360 a 1440px: valores de 1 bilhão e nomes longos cabem, e tudo dá para tocar", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "as larguras são definidas aqui; o iPhone usa o teste acima");
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page, uniqueEmail("larguras"), undefined, "N".repeat(80));

  await page.getByRole("button", { name: "Novo lançamento" }).click();
  await page.getByLabel("Valor").fill("1.000.000.000,00");
  await page.getByRole("radio", { name: "Delivery" }).click();
  await page.getByLabel("Descrição (opcional)").fill("x".repeat(140));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    expect(await problems(page), `Novo lançamento em ${width}px`).toEqual([]);
    expect(await smallTargets(page), `Novo lançamento em ${width}px`).toEqual([]);
  }
  await page.getByRole("button", { name: /^Salvar saída/ }).click();
  await expect(page.getByLabel("Valor")).toBeHidden();

  await open(page, "/entradas");
  await page.getByRole("button", { name: "Novo lançamento" }).click();
  await page.getByLabel("Valor").fill("999.999.999,99");
  await page.getByRole("radio", { name: "Salário" }).click();
  await page.getByRole("button", { name: /^Salvar entrada/ }).click();
  await expect(page.getByLabel("Valor")).toBeHidden();

  const guest = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  for (const [p, routes] of [[page, APP_ROUTES], [guest, GUEST_ROUTES]] as const) {
    for (const route of routes) {
      await open(p, route);
      await p.waitForLoadState("networkidle");
      if (route === "/gastos") await p.getByRole("main").getByRole("button", { name: /^Delivery/ }).click();
      if (route === "/ajustes") await p.getByRole("button", { name: "Nova categoria" }).click();
      for (const width of WIDTHS) {
        await p.setViewportSize({ width, height: 844 });
        await p.waitForTimeout(50);
        expect(await problems(p), `${route} em ${width}px`).toEqual([]);
        expect(await smallTargets(p), `${route} em ${width}px`).toEqual([]);
      }
    }
  }
  await guest.context().close();

  // os outros estilos do gráfico, com os mesmos valores extremos
  for (const style of ["linha", "classico"]) {
    await page.evaluate((s) => localStorage.setItem("cash-tracker:estilo-dos-graficos", s), style);
    for (const route of ["/visao-geral", "/lancamentos", "/ajustes"]) {
      await open(page, route);
      await page.waitForLoadState("networkidle");
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 844 });
        await page.waitForTimeout(50);
        expect(await problems(page), `${style} em ${route}, ${width}px`).toEqual([]);
        expect(await smallTargets(page), `${style} em ${route}, ${width}px`).toEqual([]);
      }
    }
  }

  // O verificador precisa enxergar os defeitos: aqui eles são provocados. Se isto falhar, os testes acima não valem.
  await open(page, "/gastos");
  await expect(page.getByTestId("total")).toContainText("1.000.000.000,00");
  await page.setViewportSize({ width: 360, height: 844 });
  await page.addStyleTag({ content: '[data-testid="total"] { font-size: 42px !important } main button { min-height: 30px !important; height: 30px !important }' });
  expect((await problems(page)).join()).toContain("1.000.000.000,00");
  expect((await smallTargets(page)).length).toBeGreaterThan(0);
});
