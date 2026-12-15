import assert from "node:assert/strict";
import test from "node:test";
import { parseAmount, parseReceiptText } from "./receipt-parser.ts";
import { matchParsedLinesToInventory } from "./item-matcher.ts";
import type { InventoryItem } from "../types.ts";

test("parseAmount maneja decimales con coma, punto y miles", () => {
  assert.equal(parseAmount("$4.50"), 4.5);
  assert.equal(parseAmount("€ 3,20"), 3.2);
  assert.equal(parseAmount("1.250,50"), 1250.5);
  assert.equal(parseAmount("12.500"), 12500);
  assert.equal(parseAmount("S/ 15.80"), 15.8);
});

test("parseReceiptText extrae tienda, fecha, total y líneas limpias filtrando ruido", () => {
  const raw = `
    SUPERMERCADO CENTRAL
    NIT 900.123.456-7
    Fecha: 14/12/2026
    2 x LECHE ENTERA 1L        2.90
    2x PAN MOLDE INTEGRAL      4,70
    1.5 KG MANZANA ROJA        3.60
    ARROZ BLANCO 1KG   2       3.70
    ACEITE OLIVA 500ML         7.40
    SUBTOTAL                  22.30
    IVA                        0.00
    TOTAL A PAGAR             22.30
    TARJETA VISA              22.30
    GRACIAS POR SU COMPRA
  `;

  const parsed = parseReceiptText(raw);
  assert.equal(parsed.storeName, "SUPERMERCADO CENTRAL");
  assert.equal(parsed.purchasedAt, "2026-12-14");
  assert.equal(parsed.detectedTotal, 22.3);
  assert.equal(parsed.lines.length, 5);

  assert.equal(parsed.lines[0].quantity, 2);
  assert.equal(parsed.lines[0].unit, "L");
  assert.equal(parsed.lines[0].totalPrice, 2.9);
  assert.equal(parsed.lines[0].unitPrice, 1.45);

  assert.equal(parsed.lines[1].quantity, 2);
  assert.equal(parsed.lines[1].totalPrice, 4.7);

  assert.equal(parsed.lines[2].quantity, 1.5);
  assert.equal(parsed.lines[2].unit, "kg");
  assert.equal(parsed.lines[2].totalPrice, 3.6);

  assert.equal(parsed.lines[3].quantity, 2);
  assert.equal(parsed.lines[3].totalPrice, 3.7);

  assert.equal(parsed.lines[4].quantity, 1);
  assert.equal(parsed.lines[4].totalPrice, 7.4);
});

test("matchParsedLinesToInventory vincula productos existentes y categoriza nuevos", () => {
  const inventory: InventoryItem[] = [
    {
      id: "item-leche",
      household_id: "h1",
      name: "Leche entera 1L",
      normalized_name: "leche entera 1l",
      category: "lacteos",
      unit: "L",
      quantity: 1,
      min_quantity: 2,
      is_habitual: true,
      needs_purchase: false,
      last_price: 1.4,
      last_store: "Super",
      last_purchased_at: null,
      notes: null,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    },
  ];

  const matched = matchParsedLinesToInventory(
    [
      {
        rawName: "2 x LECHE ENTERA 1L 2.90",
        productName: "Leche entera 1l",
        quantity: 2,
        unit: "L",
        unitPrice: 1.45,
        totalPrice: 2.9,
      },
      {
        rawName: "1 x DETERGENTE LIQUIDO 8.10",
        productName: "Detergente liquido",
        quantity: 1,
        unit: "u",
        unitPrice: 8.1,
        totalPrice: 8.1,
      },
    ],
    inventory
  );

  assert.equal(matched[0].action, "match");
  assert.equal(matched[0].matchedItemId, "item-leche");
  assert.equal(matched[0].matchConfidence, "high");

  assert.equal(matched[1].action, "create");
  assert.equal(matched[1].matchedItemId, null);
  assert.equal(matched[1].category, "limpieza");
});
