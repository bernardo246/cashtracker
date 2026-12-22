import { expect, it } from "vitest";
import { sourceKey } from "./source-key.js";

it.each([
  ["IFOOD *PIZZARIA 03/11", "IFOOD PIZZARIA"],
  ["PIX ENVIADO João da Silva 12:30", "JOAO DA SILVA"],
  ["COMPRA CARTAO 4521 NETFLIX.COM", "NETFLIX COM"],
  ['Compra no debito: "No estabelecimento PADARIA PAO QUENTE SAO PAULO"', "PADARIA PAO QUENTE SAO PAULO"],
  ["123456", ""],
])("sourceKey(%s) = %s", (input, key) => expect(sourceKey(input)).toBe(key));
