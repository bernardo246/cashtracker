// Capturas das telas com dados de exemplo, para comparar com o design. Só rodam com VISUAL=1:
//   VISUAL=1 pnpm --filter @cash/web e2e visual --project "Desktop Chrome"
// Saída: apps/web/test-results/visual/
import { fileURLToPath } from "node:url";
import { currentMonthSaoPaulo, shiftMonth, todaySaoPaulo, type CategoryDto, type ImportCommitInput } from "@cash/shared";
import { expect, test, type Page } from "@playwright/test";
import { open, PASSWORD, signUp, uniqueEmail } from "./support/helpers";

const OFX = fileURLToPath(new URL("./fixtures/extrato-sintetico.ofx", import.meta.url));
const SIZES = [
  { name: "celular", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "computador", width: 1440, height: 960 },
];

// [categoria, descrição, dia, centavos]
const EXPENSES: [string, string, number, number][] = [
  ["Moradia", "Aluguel", 6, 95000], ["Assinaturas", "Internet", 10, 9990], ["Assinaturas", "Streaming", 15, 3990],
  ["Mercado", "Compra da semana", 3, 21435], ["Mercado", "Feira", 11, 8820], ["Mercado", "Compra da semana", 19, 18755],
  ["Delivery", "Almoço", 4, 3290], ["Delivery", "Pizza", 13, 6480], ["Delivery", "Hambúrguer", 20, 5490],
  ["Transporte", "Recarga do cartão", 2, 8000], ["Transporte", "Corrida de app", 17, 2360], ["Combustível", "Posto", 9, 15000],
  ["Saúde", "Farmácia", 8, 6735], ["Lazer", "Cinema", 14, 5800], ["Lazer", "Show", 21, 12000], ["Moradia", "Conta de luz", 12, 13840],
];
const FREELANCE = [0, 60000, 0, 85000, 40000, 0, 120000, 0, 50000, 70000, 0, 90000];

/** Grava 12 meses de exemplo de uma vez, pela rota de importação. */
async function seed(page: Page, email: string) {
  const headers = { origin: new URL(page.url()).origin };
  const login = await page.request.post("/api/auth/login", { headers, data: { email, password: PASSWORD } });
  const { accessToken } = (await login.json()) as { accessToken: string };
  const auth = { ...headers, authorization: `Bearer ${accessToken}` };
  const cats = (await (await page.request.get("/api/categories", { headers: auth })).json()) as CategoryDto[];
  const id = (name: string, type: "income" | "expense") => cats.find((c) => c.name === name && c.type === type)!.id;

  const today = todaySaoPaulo();
  const rows: ImportCommitInput["rows"] = [];
  const add = (type: "income" | "expense", cat: string, description: string, occurredOn: string, amountCents: number) => {
    if (amountCents > 0 && occurredOn <= today)
      rows.push({ type, categoryId: id(cat, type), description, occurredOn, amountCents: Math.round(amountCents), externalId: null, origin: "csv" });
  };
  for (let m = 0; m < 12; m++) {
    const month = shiftMonth(currentMonthSaoPaulo(), m - 11);
    const on = (day: number) => `${month}-${String(day).padStart(2, "0")}`;
    add("income", "Salário", "Salário", on(5), 320000);
    add("income", "Freelance", "Site de cliente", on(18), FREELANCE[m]!);
    add("income", "Investimentos", "Rendimento", on(1), 4200 + m * 137);
    if (m === 8) add("expense", "Lazer", "Viagem", on(7), 260000); // um mês no vermelho: a linha da diferença passa abaixo do zero
    EXPENSES.forEach(([cat, desc, day, cents], i) => add("expense", cat, desc, on(day), cents * (0.85 + ((m * 7 + i * 13) % 10) / 33)));
  }
  const res = await page.request.post("/api/imports", { headers: auth, data: { fileName: "exemplo.csv", format: "csv", typeFilter: "all", rows } });
  expect(res.status(), await res.text()).toBe(201);
}

// uma conta e um teste por largura: rodam em paralelo
for (const { name, ...viewport } of SIZES) {
  test(`capturas das telas: ${name}`, async ({ page, browser }, info) => {
    test.skip(!process.env.VISUAL || info.project.name !== "Desktop Chrome", "defina VISUAL=1 para gerar as capturas");
    test.setTimeout(90_000);
    const shot = async (p: Page, file: string, fullPage = false) => {
      await p.waitForLoadState("networkidle");
      await p.waitForTimeout(450); // fim das transições (300 ms)
      await p.screenshot({ path: `test-results/visual/${file}-${name}.png`, fullPage });
    };

    await page.setViewportSize(viewport);
    const email = uniqueEmail(`visual-${name}`);
    await signUp(page, email);
    await seed(page, email);

    for (const route of ["visao-geral", "lancamentos", "gastos", "entradas", "ajustes"]) {
      await open(page, `/${route}`);
      await expect(page.getByRole("main")).toBeVisible();
      if (route === "gastos") {
        await page.waitForLoadState("networkidle");
        const row = page.getByRole("main").getByRole("button", { name: /Mercado/ });
        if (await row.count()) await row.first().click();
      }
      if (route === "ajustes") await page.getByRole("button", { name: "Lazer" }).click();
      await shot(page, route);
      if (route === "ajustes") await shot(page, "ajustes-inteiro", true);
    }

    await open(page, `/gastos?mes=${currentMonthSaoPaulo()}&ano=${currentMonthSaoPaulo().slice(0, 4)}`);
    await shot(page, "gastos-ano");
    await open(page, `/visao-geral?mes=${shiftMonth(currentMonthSaoPaulo(), -13)}`); // bloco antigo, sem lançamentos
    await shot(page, "visao-geral-antiga");

    for (const style of ["linha", "classico"]) {
      await page.evaluate((s) => localStorage.setItem("cash-tracker:estilo-dos-graficos", s), style);
      await open(page, "/visao-geral");
      await shot(page, `visao-geral-${style}`);
      if (style === "classico" && viewport.width >= 1024) {
        await page.getByRole("group", { name: "Escolher mês" }).getByRole("button").nth(4).hover();
        await shot(page, "visao-geral-classico-caixa");
        await page.mouse.move(0, 0);
      }
      await open(page, "/lancamentos");
      await shot(page, `lancamentos-${style}`);
    }
    await open(page, "/ajustes");
    await page.getByRole("region", { name: "Estilo dos gráficos" }).scrollIntoViewIfNeeded();
    await shot(page, "ajustes-estilo");

    await page.getByRole("button", { name: "Novo lançamento" }).click();
    await page.getByLabel("Valor").fill("42,90");
    await page.getByRole("radio", { name: "Delivery" }).click();
    await shot(page, "novo");
    await page.getByRole("button", { name: /^Salvar saída/ }).click();
    await expect(page.getByText("Lançamento salvo")).toBeVisible();
    await shot(page, "aviso");

    await open(page, "/lancamentos/importar");
    await page.getByLabel("Arquivo do extrato").setInputFiles(OFX);
    await shot(page, "importar-aviso");
    await page.getByRole("button", { name: "OK" }).click();
    await shot(page, "importar");
    await page.getByRole("button", { name: "Processar" }).click();
    await expect(page.getByText(/^3 linhas · /)).toBeVisible();
    await shot(page, "revisao");

    const guest = await browser.newContext({ viewport, baseURL: info.project.use.baseURL });
    const login = await guest.newPage();
    for (const route of ["login", "cadastro", "esqueci-senha", "redefinir-senha?token=exemplo"]) {
      await open(login, `/${route}`);
      await shot(login, route.split("?")[0]!);
    }
    await guest.close();
  });
}
