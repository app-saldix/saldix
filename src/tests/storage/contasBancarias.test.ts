import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  listarContasBancarias,
  salvarContasBancarias,
  type ContaBancaria,
} from "../../app/storage/contasBancarias";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

describe("contasBancarias storage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("saves and lists bank accounts", async () => {
    const payload: ContaBancaria[] = [
      { id: "c1", nome: "Bradesco", saldoInicial: 1000 },
      { id: "c2", nome: "Nubank", saldoInicial: 500 },
    ];

    await salvarContasBancarias(payload);
    const data = await listarContasBancarias();

    expect(data).toHaveLength(2);
    expect(data[0].nome).toBe("Bradesco");
    expect(data[1].saldoInicial).toBe(500);
  });
});

