// Flujos completos contra `npm run dev` con base de datos (Fase 4).
// Requiere DATABASE_URL apuntando a una base de pruebas migrada.
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const FIX = path.join(__dirname, "..", "fixtures");
const unique = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.org`;

async function register(page: Page, email = unique()) {
  await page.goto("/register");
  await page.fill("#name", "Dra. Ana Ruiz");
  await page.fill("#email", email);
  await page.fill("#password", "patologia2026");
  await page.fill("#confirmPassword", "patologia2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard");
  return email;
}

test("rutas protegidas redirigen al login conservando el destino", async ({ page }) => {
  await page.goto("/library?minScore=70");
  await expect(page).toHaveURL(/\/login\?next=%2Flibrary%3FminScore%3D70/);
});

test("registro, cierre de sesión e inicio de sesión", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator("#name")).toBeFocused();
  const email = await register(page);
  await page.getByRole("button", { name: /sign out/i }).first().click();
  await page.waitForURL("**/login");
  await page.fill("#email", email);
  await page.fill("#password", "wrongpass1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await page.fill("#password", "patologia2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
});

test("subida real: rechazo de PDF con JavaScript y análisis completo de un PDF válido", async ({ page }) => {
  await register(page);
  await page.goto("/analyses/new");
  const input = page.getByTestId("pdf-input");
  await input.setInputFiles(path.join(FIX, "js.pdf"));
  await page.getByRole("button", { name: "Analyze paper" }).click();
  await expect(page.getByText(/embedded JavaScript/)).toBeVisible();
  await page.getByRole("button", { name: "Choose another file" }).click();
  await page.getByTestId("pdf-input").setInputFiles(path.join(FIX, "ok.pdf"));
  await page.getByRole("button", { name: "Analyze paper" }).click();
  await page.waitForURL("**/processing");
  await expect(page.locator('li[data-status="SKIPPED"]')).toHaveCount(5, { timeout: 20_000 });
  await page.waitForURL(/\/analyses\/[^/]+$/);
  await expect(page.getByText("No AI model connected")).toBeVisible();
});

test("procesamiento DEMO completa los 8 pasos", async ({ page }) => {
  await register(page);
  await page.goto("/analyses/demo/processing");
  await expect(page.locator('li[data-status="DONE"]')).toHaveCount(8, { timeout: 15_000 });
});

test("cuenta nueva: dashboard vacío, biblioteca vacía y comparación de ejemplo", async ({ page }) => {
  await register(page);
  await expect(page.getByText("Analyze your first paper")).toBeVisible();
  await page.goto("/library");
  await expect(page.getByText("Your library is empty")).toBeVisible();
  await page.goto("/compare");
  await page.getByRole("link", { name: "Try with sample data" }).click();
  await expect(page.getByText("Highest methodological quality")).toBeVisible();
  await expect(page.getByText("Demo data — not a scientific assessment.")).toBeVisible();
});

test("el análisis subido aparece en dashboard y biblioteca con su diseño", async ({ page }) => {
  await register(page);
  await page.goto("/analyses/new");
  await page.getByTestId("pdf-input").setInputFiles(path.join(FIX, "papers", "diagnostic-ihc-pathology.pdf"));
  await page.getByRole("button", { name: "Analyze paper" }).click();
  await page.waitForURL(/\/analyses\/[^/]+$/, { timeout: 30_000 });
  await page.goto("/library?specialty=pathology");
  await expect(page.getByRole("cell", { name: "Diagnostic accuracy" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByText("Papers analyzed").locator("../..")).toContainText("1");
});

test("exportar el informe de ejemplo a PDF y Word", async ({ page }) => {
  await register(page);
  await page.goto("/analyses/demo");
  for (const [label, ext] of [["PDF document", ".pdf"], ["Word document (.docx)", ".docx"]] as const) {
    await page.getByRole("button", { name: "Export Report" }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: label }).click()]);
    expect(download.suggestedFilename()).toBe(`SCI-VALID report - Demo paper illustrative sample not a real article${ext}`);
  }
});
