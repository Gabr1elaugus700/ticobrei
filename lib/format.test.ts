import { describe, it, expect } from "vitest";
import { digits } from "@/lib/format";

describe("digits", () => {
  it("remove tudo que não for dígito", () => {
    expect(digits("(44) 99999-0000")).toBe("44999990000");
    expect(digits("12.345.678/0001-90")).toBe("12345678000190");
    expect(digits("12.345-678")).toBe("12345678");
  });

  it("trata null/undefined/vazio como string vazia", () => {
    expect(digits(null)).toBe("");
    expect(digits(undefined)).toBe("");
    expect(digits("")).toBe("");
    expect(digits("abc")).toBe("");
  });
});
