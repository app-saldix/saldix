export const CATEGORIAS_RECEITA = [
  "Salário",
  "Freelance",
  "Investimentos",
  "Outros",
] as const;

export const CATEGORIAS_DESPESA = [
  "Mercado",
  "Combustível",
  "Manutenção",
  "Lazer",
  "Alimentação",
  "Outros",
] as const;

export type Category =
  | (typeof CATEGORIAS_RECEITA)[number]
  | (typeof CATEGORIAS_DESPESA)[number];
