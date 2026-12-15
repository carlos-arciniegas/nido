import assert from "node:assert/strict";
import test from "node:test";
import { parseAmount, parseReceiptText } from "./receipt-parser.ts";
import { matchParsedLinesToInventory } from "./item-matcher.ts";
import { normalizeGeminiReceiptResponse } from "./gemini-ocr.ts";
import type { InventoryItem } from "../types.ts";
import { todayIsoDate } from "../utils.ts";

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

  const withGeminiCategory = matchParsedLinesToInventory(
    [
      {
        rawName: "GALLETA CHOCO",
        productName: "Galleta de chocolate",
        quantity: 2,
        unit: "paq",
        unitPrice: 1.5,
        totalPrice: 3.0,
        category: "despensa",
      },
    ],
    []
  );
  assert.equal(withGeminiCategory[0].category, "despensa");
});

test("parseReceiptText soporta códigos de impuesto, 2 líneas y códigos de barras", () => {
  const raw = `
    SUPERMERCADO LA 14
    Fecha: 15/12/2026
    2 x LECHE ENTERA 1L        2.90 E
    7701234567890 ARROZ DIANA 1KG
    2 x 4.500                  9.000
    CAFE MOLIDO 500 G          7.15 *
    MANZANA GALA
    0.485 KG x 3.20 = 1.55
    JABON BARRA               12.50 IVA
    TOTAL A PAGAR             33.10 *
  `;

  const parsed = parseReceiptText(raw);
  assert.equal(parsed.storeName, "SUPERMERCADO LA 14");
  assert.equal(parsed.purchasedAt, "2026-12-15");
  assert.equal(parsed.detectedTotal, 33.1);
  assert.equal(parsed.lines.length, 5);

  assert.equal(parsed.lines[0].productName, "Leche entera 1l");
  assert.equal(parsed.lines[0].totalPrice, 2.9);

  assert.equal(parsed.lines[1].productName, "Arroz diana 1kg");
  assert.equal(parsed.lines[1].quantity, 2);
  assert.equal(parsed.lines[1].unit, "kg");
  assert.equal(parsed.lines[1].unitPrice, 4500);
  assert.equal(parsed.lines[1].totalPrice, 9000);

  assert.equal(parsed.lines[2].productName, "Cafe molido 500 g");
  assert.equal(parsed.lines[2].totalPrice, 7.15);

  assert.equal(parsed.lines[3].productName, "Manzana gala");
  assert.equal(parsed.lines[3].quantity, 0.49);
  assert.equal(parsed.lines[3].unit, "kg");
  assert.equal(parsed.lines[3].unitPrice, 3.2);
  assert.equal(parsed.lines[3].totalPrice, 1.55);

  assert.equal(parsed.lines[4].productName, "Jabon barra");
  assert.equal(parsed.lines[4].totalPrice, 12.5);
});

test("parseReceiptText no confunde presentaciones como 500 G con un precio cuando está en 2 líneas", () => {
  const raw = `
    TIENDA VERDE
    CAFE MOLIDO 500 G
    1 x 7.15    7.15
    LECHE 1 L   2.40 G
  `;

  const parsed = parseReceiptText(raw);
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0].productName, "Cafe molido 500 g");
  assert.equal(parsed.lines[0].totalPrice, 7.15);
  assert.equal(parsed.lines[1].productName, "Leche 1 l");
  assert.equal(parsed.lines[1].totalPrice, 2.4);
});

test("normalizeGeminiReceiptResponse normaliza JSON válido, fenced, unidades, moneda, fecha y categorías", () => {
  const fencedJson = `\`\`\`json
  {
    "storeName": "Éxito Express",
    "purchasedAt": "fecha-invalida",
    "currency": "cop",
    "detectedTotal": 25400,
    "lines": [
      {
        "rawName": "LCH ENT ALPINA 1L",
        "productName": "Leche entera Alpina 1L",
        "quantity": 2,
        "unit": "litros",
        "unitPrice": 5200,
        "totalPrice": 10400,
        "category": "lacteos"
      },
      {
        "rawName": "DESCUENTO",
        "productName": "Descuento cupón",
        "quantity": 1,
        "unit": "u",
        "unitPrice": -500,
        "totalPrice": -500,
        "category": "hogar"
      },
      {
        "rawName": "ARROZ 1KG",
        "productName": "Arroz blanco 1kg",
        "quantity": 3,
        "unit": "kilos",
        "unitPrice": 0,
        "totalPrice": 15000,
        "category": "categoria_inexistente"
      }
    ]
  }
  \`\`\``;

  const res = normalizeGeminiReceiptResponse(fencedJson);
  assert.equal(res.parsed.storeName, "Éxito Express");
  assert.equal(res.parsed.purchasedAt, todayIsoDate());
  assert.equal(res.detectedCurrency, "COP");
  assert.equal(res.parsed.detectedTotal, 25400);
  assert.equal(res.parsed.lines.length, 2);

  assert.equal(res.parsed.lines[0].unit, "L");
  assert.equal(res.parsed.lines[0].category, "lacteos");
  assert.equal(res.parsed.lines[0].unitPrice, 5200);

  assert.equal(res.parsed.lines[1].unit, "kg");
  assert.equal(res.parsed.lines[1].unitPrice, 5000);
  assert.equal(res.parsed.lines[1].category, undefined);

  assert.throws(
    () => normalizeGeminiReceiptResponse("no es json"),
    /formato esperado/
  );
});
