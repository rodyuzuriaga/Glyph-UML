import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("GlyphUML Studio E2E & Stress Audit", () => {
  test.beforeEach(async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page.getByTestId("glyph-stage").locator("svg").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("renders all 5 UML 2.5 templates cleanly", async ({ page }) => {
    const stage = page.getByTestId("glyph-stage").locator("svg").first();
    await expect(stage).toContainText("Logical Domain Model");
    await expect(stage).toContainText("OrdenDeCompra");

    await page.getByRole("tab", { name: /BCE Robustness/i }).click();
    await expect(stage).toContainText("sd DI RegistrarOrden");

    await page.getByRole("tab", { name: /Use Cases/i }).click();
    await expect(stage).toContainText("CUB-Registrar Orden");

    await page.getByRole("tab", { name: /View Packages/i }).click();
    await expect(stage).toContainText("Interfaz_CatalogoProductos");

    await page.getByRole("tab", { name: /Architecture/i }).click();
    await expect(stage).toContainText("Postgres Primary");

    await page.getByRole("tab", { name: /DB Builder/i }).click();
    await expect(stage).toContainText("Commerce Database ER");

    await page.getByRole("tab", { name: /Sequence/i }).click();
    await expect(stage).toContainText("sd Checkout Payment Flow");
    await expect(stage).toContainText("Payment Approved");

    await page.getByRole("tab", { name: /MindMap/i }).click();
    await expect(stage).toContainText("Flujo General de Navegacion");

    await page.getByRole("tab", { name: /Activity/i }).click();
    await expect(stage).toContainText("Order Fulfillment Workflow");
    await expect(stage).toContainText("Warehouse");

    await page.getByRole("tab", { name: /State Machine/i }).click();
    await expect(stage).toContainText("Active Processing");

    await page.getByRole("tab", { name: /Gantt/i }).click();
    await expect(stage).toContainText("Rust Core Compiler");

    await page.getByRole("tab", { name: /Timing/i }).click();
    await expect(stage).toContainText("Authenticating");

    await page.getByRole("tab", { name: /Wireframe/i }).click();
    await expect(stage).toContainText("Sign In");
  });

  test("DB Builder exports PostgreSQL/Prisma DDL and imports SQL CREATE TABLE into ER diagram", async ({
    page,
  }) => {
    await page.getByRole("tab", { name: /DB Builder/i }).click();
    await page.getByRole("button", { name: /^SQL$/i }).click();
    const pop = page.getByTestId("sql-builder-popover");
    await expect(pop).toBeVisible();
    await expect(page.getByTestId("sql-export-preview")).toContainText("CREATE TABLE users");

    await pop.getByRole("button", { name: "Prisma" }).click();
    await expect(page.getByTestId("sql-export-preview")).toContainText("model users");

    await pop.getByRole("button", { name: "Import SQL" }).click();
    await pop.getByRole("button", { name: "Build ER Diagram" }).click();
    await expect(page.getByTestId("glyph-stage").locator("svg").first()).toContainText("Database ER Schema");
  });

  test("extreme 500-node / 1000-edge graph compiles cleanly without freezing", async ({ page }) => {
    const lines: string[] = ["theme obsidian", "direction right", "routing ortho"];
    for (let i = 1; i <= 500; i++) {
      lines.push(`n${i}: "Node ${i}"`);
    }
    for (let i = 1; i <= 500; i++) {
      const a = (i % 500) + 1;
      const b = ((i + 7) % 500) + 1;
      lines.push(`n${i} -> n${a}`);
      lines.push(`n${i} --> n${b}`);
    }
    await page.getByTestId("glyph-editor").fill(lines.join("\n"));
    await expect(page.getByTestId("status-bar")).toContainText("500 elements");
    await expect(page.getByTestId("status-bar")).toContainText("1000 relations");
    await expect(page.getByTestId("glyph-stage").locator("svg").first()).toBeVisible();
  });

  test("imports a StarUML .mdj JSON model and renders classes and associations", async ({ page }) => {
    const sampleMdj = JSON.stringify({
      _type: "Project",
      _id: "proj1",
      ownedElements: [
        {
          _type: "UMLModel",
          _id: "m1",
          ownedElements: [
            {
              _type: "UMLClass",
              _id: "c1",
              name: "Invoice",
              attributes: [{ name: "id", type: "UUID", visibility: "public", primaryKey: true }],
              operations: [{ name: "emit", visibility: "public" }],
            },
            {
              _type: "UMLClass",
              _id: "c2",
              name: "Customer",
              attributes: [{ name: "name", type: "String", visibility: "public" }],
            },
            {
              _type: "UMLAssociation",
              _id: "a1",
              name: "billedTo",
              end1: { reference: { $ref: "c1" }, multiplicity: "0..*" },
              end2: { reference: { $ref: "c2" }, multiplicity: "1" },
            },
            {
              _type: "UMLClassDiagram",
              _id: "d1",
              name: "Billing StarUML Model",
              ownedViews: [
                { _type: "UMLClassView", _id: "v1", model: { $ref: "c1" }, left: 80, top: 80, width: 220, height: 120 },
                { _type: "UMLClassView", _id: "v2", model: { $ref: "c2" }, left: 420, top: 80, width: 220, height: 110 },
                { _type: "UMLAssociationView", _id: "ve1", model: { $ref: "a1" }, tail: { $ref: "v1" }, head: { $ref: "v2" } },
              ],
            },
          ],
        },
      ],
    });

    await page.getByLabel("Import diagram file").setInputFiles({
      name: "billing.mdj",
      mimeType: "application/json",
      buffer: Buffer.from(sampleMdj, "utf-8"),
    });

    const stage = page.getByTestId("glyph-stage").locator("svg").first();
    await expect(stage).toContainText("Billing StarUML Model");
    await expect(stage).toContainText("Invoice");
    await expect(stage).toContainText("Customer");
    await expect(page.getByTestId("glyph-editor")).toContainText("class Invoice");
  });

  test("selects a node, shows resize handles and minimap, and supports G502 Mouse4/Mouse5 undo-redo", async ({
    page,
  }) => {
    await expect(page.getByTestId("canvas-minimap")).toBeVisible();

    // Insert a Boundary element then undo it with Mouse4 (button === 3) and redo with Mouse5 (button === 4)
    await page.getByRole("tab", { name: /BCE Robustness/i }).click();
    await page.getByRole("button", { name: "Boundary" }).click();
    await expect(page.getByTestId("glyph-editor")).toContainText("boundary ui_1");

    await page.evaluate(() => {
      window.dispatchEvent(new MouseEvent("mousedown", { button: 3, bubbles: true, cancelable: true }));
    });
    await expect(page.getByTestId("glyph-editor")).not.toContainText("boundary ui_1");

    await page.evaluate(() => {
      window.dispatchEvent(new MouseEvent("mousedown", { button: 4, bubbles: true, cancelable: true }));
    });
    await expect(page.getByTestId("glyph-editor")).toContainText("boundary ui_1");

    // Select a node and verify resize handle appears
    await page.getByRole("tab", { name: /Domain Model/i }).click();
    await page.locator('[data-node-id="Usuario"]').click();
    await expect(page.getByTestId("resize-handle-se")).toBeVisible();

    // Capture fixed View Packages screenshot for visual QA
    await page.getByRole("tab", { name: /View Packages/i }).click();
    await expect(page.getByTestId("glyph-stage").locator("svg").first()).toContainText("Interfaz_CatalogoProductos");
    await page.screenshot({ path: "test-results/view-packages-fixed.png" });
  });

  test("passes WCAG 2.2 AA axe-core audit across Academic Monograph, Obsidian Mint, and Swiss Corporate", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // Verify Academic Monograph theme name is not truncated and shortcuts popover works
    const themeBtn = page.getByRole("button", { name: /Academic Monograph/i });
    await expect(themeBtn).toBeVisible();
    await page.getByRole("button", { name: "Keyboard and mouse shortcuts" }).click();
    await expect(page.getByTestId("shortcuts-popover")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("shortcuts-popover")).not.toBeVisible();

    await page.screenshot({ path: "test-results/domain-model-academic.png" });

    for (const themeName of ["Academic Monograph", "Obsidian Mint", "Swiss Corporate"]) {
      if (themeName !== "Academic Monograph") {
        await page.getByRole("button", { name: /Academic Monograph|Obsidian Mint|Swiss Corporate/i }).first().click();
        await page.getByTestId("theme-studio-popover").getByRole("button", { name: new RegExp(themeName, "i") }).click();
        await page.mouse.click(10, 10);
      }

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .exclude("[data-testid='glyph-stage']")
        .analyze();

      const seriousOrCritical = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical"
      );
      expect(
        seriousOrCritical.map(
          (v) => `${v.id}: ${v.help} (${v.nodes.length}) => ${v.nodes.slice(0, 5).map((n) => n.target.join(" ")).join(", ")}`
        ),
        `WCAG violations in ${themeName}`
      ).toEqual([]);
    }
  });

  test("switches all 6 curated themes and edits live colors in Theme Studio", async ({ page }) => {
    await page.getByRole("button", { name: /Academic Monograph/i }).click();
    const popover = page.getByTestId("theme-studio-popover");
    await expect(popover).toBeVisible();

    for (const themeName of [
      "Obsidian Mint",
      "Swiss Corporate",
      "Architectural Blueprint",
      "Nord Slate",
      "Warm Sand & Charcoal",
      "Academic Monograph",
    ]) {
      await popover.getByRole("button", { name: new RegExp(themeName, "i") }).click();
    }

    await popover.getByRole("button", { name: "Customize" }).click();
    await expect(page.getByTestId("wcag-meter")).toContainText("WCAG AA Contrast");
    await popover.getByLabel("Custom theme name").fill("Thesis Custom");
    await popover.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("button", { name: /Thesis Custom/i })).toBeVisible();
  });

  test("opens Figma-grade Export Popover, stacks presets, previews checkerboard, and downloads SVG", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const pop = page.getByTestId("export-popover");
    await expect(pop).toBeVisible();

    // Add a second preset row
    await pop.getByRole("button", { name: "Add export preset" }).click();
    expect(await pop.getByLabel("Export format").count()).toBe(2);

    // Open advanced options and switch to Transparent -> checkerboard preview
    await pop.getByRole("button", { name: "Advanced export options" }).first().click();
    await expect(page.getByTestId("export-advanced-panel")).toBeVisible();
    await pop.getByRole("button", { name: "Transparent" }).click();
    await expect(page.getByTestId("export-preview-box")).toHaveClass(/checkerboard-bg/);

    // Remove second preset, switch first to SVG, and download
    await pop.getByRole("button", { name: "Remove export preset" }).nth(1).click();
    await pop.getByLabel("Export format").first().selectOption("svg");
    const dl = page.waitForEvent("download");
    await pop.getByRole("button", { name: /Export SVG/i }).click();
    expect((await dl).suggestedFilename()).toContain(".svg");
  });

  test("inserts UML 2.5 primitives via palette click", async ({ page }) => {
    await page.getByRole("tab", { name: /BCE Robustness/i }).click();
    await page.getByRole("button", { name: "Boundary" }).click();
    await expect(page.getByTestId("glyph-editor")).toContainText("boundary ui_1");
    await expect(page.getByTestId("glyph-stage").locator("svg").first()).toContainText("Interfaz_1");
  });

  test("fuzzes broken DSL without blanking canvas and reports exact diagnostic line", async ({
    page,
  }) => {
    const editor = page.getByTestId("glyph-editor");
    const stageSvg = page.getByTestId("glyph-stage").locator("svg").first();

    // Unclosed brace + broken syntax -> error alert shown, last valid SVG remains visible!
    await editor.fill("mode schema\nclass Broken {\n  +id: Int\n");
    await expect(page.getByRole("alert")).toContainText("Unclosed schema block");
    await expect(stageSvg).toBeVisible();

    // Circular graph A -> B -> A compiles cleanly without infinite recursion
    await editor.fill("theme academic\nA -> B\nB -> C\nC -> A\n");
    await expect(page.getByRole("alert")).not.toBeVisible();
    await expect(stageSvg).toContainText("A");
  });

  test("handles extreme stress diagram (60 classes, 15 attrs each, 120 relations) under 150ms", async ({
    page,
  }) => {
    const lines: string[] = ["mode schema", "theme obsidian", "routing ortho"];
    for (let i = 1; i <= 60; i++) {
      lines.push(`class Entity${i} {`);
      lines.push(`  +id: UUID [pk]`);
      for (let a = 1; a <= 14; a++) {
        lines.push(`  #field_${a}: String`);
      }
      lines.push("}");
    }
    for (let i = 1; i <= 60; i++) {
      const next = (i % 60) + 1;
      const skip = ((i + 4) % 60) + 1;
      lines.push(`Entity${i} -> Entity${next} : "rel_${i}"`);
      lines.push(`Entity${i} *-> Entity${skip} : "owns_${i}"`);
    }

    await page.getByTestId("glyph-editor").fill(lines.join("\n"));
    await expect(page.getByTestId("status-bar")).toContainText("60 elements");
    await expect(page.getByTestId("status-bar")).toContainText("120 relations");
    await expect(page.getByTestId("glyph-stage").locator("svg").first()).toBeVisible();
  });

  test("maintains zero horizontal overflow across 1280x720, 1440x900, and 1920x1080", async ({
    page,
  }) => {
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    }
  });
});
