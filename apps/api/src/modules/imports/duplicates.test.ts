import { describe, expect, it } from "vitest";
import { markDuplicates, type DupCandidate, type ExistingTx } from "./duplicates.js";

const row = (o: Partial<DupCandidate> = {}): DupCandidate => ({
  occurredOn: "2026-11-03", amountCents: 4890, type: "expense", sourceKey: "PADARIA", externalId: null, ...o,
});
const tx = (o: Partial<ExistingTx> = {}): ExistingTx => ({
  id: "t1", occurredOn: "2026-11-03", amountCents: 4890, type: "expense", sourceKey: "PADARIA", externalId: null, ...o,
});

describe("markDuplicates", () => {
  it("FITID igual marca mesmo com chave e data diferentes", () => {
    expect(markDuplicates([row({ externalId: "F1", sourceKey: "OUTRA", occurredOn: "2026-11-09" })], [tx({ externalId: "F1" })]))
      .toEqual([true]);
  });
  it("lançamento digitado à mão (sourceKey null) casa por data+valor+tipo", () => {
    expect(markDuplicates([row()], [tx({ sourceKey: null })])).toEqual([true]);
  });
  it("um existente marca só uma de duas linhas iguais", () => {
    expect(markDuplicates([row(), row()], [tx()])).toEqual([true, false]);
  });
  it("duas linhas iguais no arquivo sem existentes", () => {
    expect(markDuplicates([row(), row()], [])).toEqual([false, false]);
  });
  it("chaves diferentes não casam", () => {
    expect(markDuplicates([row({ sourceKey: "MERCADO" })], [tx()])).toEqual([false]);
  });
  it("tipo ou valor diferente não casa", () => {
    expect(markDuplicates([row({ type: "income" }), row({ amountCents: 1 })], [tx(), tx({ id: "t2" })])).toEqual([false, false]);
  });
  it("FITID tem prioridade: o existente casado por FITID não é reusado por outra linha", () => {
    expect(markDuplicates([row(), row({ externalId: "F1" })], [tx({ externalId: "F1" })])).toEqual([false, true]);
  });
});
