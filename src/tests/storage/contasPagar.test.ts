import AsyncStorage from "@react-native-async-storage/async-storage";

import { listarContas, salvarContas, type ContaPagar } from "../../app/storage/contasPagar";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

describe("contasPagar storage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("saves and lists contas with contaId", async () => {
    const payload: ContaPagar[] = [
      {
        id: "1",
        descricao: "Luz",
        valor: 150,
        pago: false,
        vencimento: "2026-03-10",
        categoria: "Outros",
        contaId: "conta-1",
      },
    ];

    await salvarContas(payload);
    const data = await listarContas();

    expect(data).toHaveLength(1);
    expect(data[0].contaId).toBe("conta-1");
    expect(data[0].descricao).toBe("Luz");
  });

  it("normalizes malformed storage data", async () => {
    await AsyncStorage.setItem(
      "@contas_pagar",
      JSON.stringify([{ id: 99, valor: "10", pago: 0, categoria: null }])
    );

    const data = await listarContas();
    expect(data[0].id).toBe("99");
    expect(data[0].valor).toBe(10);
    expect(data[0].categoria).toBe("Outros");
  });
});

