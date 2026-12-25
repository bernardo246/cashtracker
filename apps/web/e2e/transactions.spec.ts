import { currentMonthSaoPaulo, monthLabel, shiftMonth } from "@cash/shared";
import { expect, test } from "@playwright/test";
import { addExpense, open, signUp, uniqueEmail } from "./support/helpers";

test("lançar R$ 45,90 em Delivery aparece em Lançamentos e em Gastos", async ({ page }) => {
  await signUp(page, uniqueEmail());
  await addExpense(page, "45,90", "Delivery");

  await open(page, "/lancamentos");
  const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "Delivery" });
  await expect(row).toBeVisible();
  await expect(row).toContainText("45,90");

  await open(page, "/gastos");
  const item = page.getByRole("list", { name: /^Gastos por categoria/ }).getByRole("listitem").filter({ hasText: "Delivery" });
  await expect(item).toBeVisible();
  await expect(item).toContainText("R$ 45,90");
});

test("o mês escolhido na fita acompanha a navegação", async ({ page }) => {
  await signUp(page, uniqueEmail("mes"));
  const previous = shiftMonth(currentMonthSaoPaulo(), -1);
  await open(page, "/lancamentos");
  await page.getByRole("button", { name: new RegExp(`^${monthLabel(previous)}`) }).click();
  await expect(page).toHaveURL(new RegExp(`mes=${previous}`));
  await expect(page.getByText(/^Nenhum lançamento em /)).toBeVisible();
  await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Gastos" }).click();
  await expect(page).toHaveURL(new RegExp(`/gastos\\?mes=${previous}`));
});

test("valor tipo maquininha e outra data, digitando de verdade", async ({ page }) => {
  await signUp(page, uniqueEmail("digitar"));
  await page.getByRole("button", { name: "Novo lançamento" }).click();
  const amount = page.getByLabel("Valor");
  await amount.click();
  await amount.pressSequentially("45");
  await expect(amount).toHaveValue("0,45");
  await amount.pressSequentially("90");
  await expect(amount).toHaveValue("45,90");
  await amount.press("Backspace");
  await expect(amount).toHaveValue("4,59");
  // tocar no começo do número não muda onde o próximo dígito entra
  await amount.click({ position: { x: 3, y: 20 } });
  await amount.pressSequentially("0");
  await expect(amount).toHaveValue("45,90");

  const date = `${shiftMonth(currentMonthSaoPaulo(), -1)}-09`;
  await page.getByLabel("Escolher data").fill(date);
  await expect(page.getByText(/^9 de /)).toBeVisible();
  await page.getByRole("radio", { name: "Mercado" }).click();
  await page.getByRole("button", { name: /^Salvar saída de R\$\s45,90$/ }).click();
  await expect(page.getByText("Lançamento salvo")).toBeVisible();
  await open(page, `/lancamentos?mes=${date.slice(0, 7)}`);
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "Mercado" })).toContainText("45,90");
});

test("estilo dos gráficos: escolhido em Ajustes, vale na Visão geral e continua depois de recarregar", async ({ page }) => {
  await signUp(page, uniqueEmail("estilo"));
  await addExpense(page, "45,90", "Delivery");
  await open(page, "/ajustes");
  await page.getByRole("button", { name: "Clássico" }).click();
  await expect(page.getByRole("button", { name: "Clássico" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Visão geral" }).click();
  await expect(page.locator("[data-chart-line]")).toBeAttached();
  await page.reload();
  await expect(page.locator("[data-chart-line]")).toBeAttached();

  const previous = shiftMonth(currentMonthSaoPaulo(), -1);
  await page.getByRole("button", { name: new RegExp(`^${monthLabel(previous)}`) }).click();
  await expect(page).toHaveURL(new RegExp(`mes=${previous}`));

  await open(page, "/gastos");
  await expect(page.getByRole("group", { name: "Escolher mês" })).toBeVisible();
  await expect(page.locator("[data-chart-line]")).toHaveCount(0);
});
