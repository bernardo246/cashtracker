import { expect, it } from "vitest";
import { decodeStatementBytes } from "./decode.js";

it("decode: bytes windows-1252 de 'Descrição' viram texto correto", () => {
  expect(decodeStatementBytes(new Uint8Array([0x44, 0x65, 0x73, 0x63, 0x72, 0x69, 0xe7, 0xe3, 0x6f]))).toBe("Descrição");
});

it("decode: UTF-8 com BOM perde o BOM", () => {
  expect(decodeStatementBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("Saldo é")])))
    .toBe("Saldo é");
});
