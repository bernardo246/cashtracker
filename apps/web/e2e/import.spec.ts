import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { open, signUp, uniqueEmail } from "./support/helpers";

const OFX = fileURLToPath(new URL("./fixtures/extrato-sintetico.ofx", import.meta.url));

async function processOfx(page: Page) {
  await open(page, "/lancamentos/importar");
  await page.getByLabel("Arquivo do extrato").setInputFiles(OFX);
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("button", { name: "Processar" }).click();
  await expect(page.getByText(/^3 linhas · /)).toBeVisible();
}
const november = (page: Page) => page.getByRole("main").getByRole("listitem");

test("importar um OFX, reimportar (duplicados desmarcados) e desfazer", async ({ page }) => {
  await signUp(page, uniqueEmail());

  await processOfx(page);
  await expect(page.getByText("2 linhas ignoradas")).toBeVisible(); // os dois saldos
  await expect(page.getByLabel("Categoria de IFOOD *PIZZARIA EXEMPLO").locator("option:checked")).toHaveText("Delivery");
  await page.getByRole("button", { name: "Salvar 3 lançamentos" }).click();
  await expect(page.getByText("3 lançamentos importados")).toBeVisible();
  await expect(page).toHaveURL(/\/lancamentos\?mes=2026-11/);
  await expect(november(page)).toHaveCount(3);

  await processOfx(page);
  await expect(page.getByText("⚠ possível duplicado")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Salvar 0 lançamentos" })).toBeDisabled();

  await open(page, "/ajustes");
  await page.getByRole("button", { name: "Desfazer extrato-sintetico.ofx" }).click();
  const dialog = page.getByRole("dialog", { name: "Desfazer importação" });
  await expect(dialog).toContainText("Apagar 3 lançamentos desta importação?");
  await dialog.getByRole("button", { name: "Apagar" }).click();
  await expect(page.getByText("Importação desfeita")).toBeVisible();
  await expect(page.getByText("Nenhuma importação ainda.")).toBeVisible();

  await open(page, "/lancamentos?mes=2026-11");
  await expect(page.getByRole("heading", { name: "Lançamentos" })).toBeVisible();
  await expect(page.getByText("SALARIO EMPRESA EXEMPLO")).toHaveCount(0);
  await expect(november(page)).toHaveCount(0);
});

test("o + também leva à importação do extrato", async ({ page }) => {
  await signUp(page, uniqueEmail("mais"));
  await page.getByRole("button", { name: "Novo lançamento" }).click();
  await page.getByRole("dialog", { name: "Novo lançamento" }).getByRole("link", { name: "Importar extrato" }).click();
  await expect(page).toHaveURL(/\/lancamentos\/importar$/);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByLabel("Arquivo do extrato")).toBeVisible();
});
