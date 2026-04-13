import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  listarContasReceber,
  salvarContasReceber,
  type ContaReceber,
} from "../../app/storage/contasReceber";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

describe("contasReceber storage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("saves and lists contasReceber with contaId", async () => {
    const payload: ContaReceber[] = [
      {
        id: "1",
        descricao: "Salario",
        valor: 2500,
        recebido: true,
        dataPrevista: "2026-03-05",
        categoria: "Outros",
        contaId: "conta-2",
      },
    ];

    await salvarContasReceber(payload);
    const data = await listarContasReceber();

    expect(data).toHaveLength(1);
    expect(data[0].contaId).toBe("conta-2");
    expect(data[0].descricao).toBe("Salario");
  });

  it("normalizes malformed storage data", async () => {
    await AsyncStorage.setItem(
      "@contas_receber",
      JSON.stringify([{ id: 7, valor: "22", recebido: 1, categoria: undefined }])
    );

    const data = await listarContasReceber();
    expect(data[0].id).toBe("7");
    expect(data[0].valor).toBe(22);
    expect(data[0].categoria).toBe("Outros");
  });
});

