import {
  currencyInputToNumber,
  digitsOnly,
  formatCurrencyInput,
  numberToCurrencyInput,
} from "../../app/constants/format";

describe("format helpers", () => {
  it("formatCurrencyInput formats digits to BRL input style", () => {
    expect(formatCurrencyInput("12345")).toBe("123,45");
    expect(formatCurrencyInput("1")).toBe("0,01");
    expect(formatCurrencyInput("abc")).toBe("0,00");
  });

  it("currencyInputToNumber parses BRL input style", () => {
    expect(currencyInputToNumber("1.234,56")).toBe(1234.56);
    expect(currencyInputToNumber("0,00")).toBe(0);
    expect(currencyInputToNumber("invalido")).toBe(0);
  });

  it("numberToCurrencyInput returns pt-BR numeric text", () => {
    expect(numberToCurrencyInput(1234.56)).toBe("1.234,56");
    expect(numberToCurrencyInput(NaN)).toBe("0,00");
  });

  it("digitsOnly keeps only numbers", () => {
    expect(digitsOnly("12a3")).toBe("123");
    expect(digitsOnly("(11) 99999-0000")).toBe("11999990000");
  });
});

