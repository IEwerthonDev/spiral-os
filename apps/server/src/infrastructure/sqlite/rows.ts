import type { SQLOutputValue } from "node:sqlite";

/** Linha crua devolvida pelo node:sqlite. */
export type Row = Record<string, SQLOutputValue>;

/** Helpers de leitura: falham alto se o banco tiver um valor inesperado, em vez de vazar lixo para o domínio. */
export function text(row: Row, key: string): string {
  const value = row[key];
  if (typeof value !== "string") throw new Error(`Coluna ${key} deveria ser texto`);
  return value;
}

export function optionalText(row: Row, key: string): string | undefined {
  const value = row[key];
  return value === null || value === undefined ? undefined : text(row, key);
}

export function num(row: Row, key: string): number {
  const value = row[key];
  if (typeof value === "bigint") return Number(value);
  if (typeof value !== "number") throw new Error(`Coluna ${key} deveria ser número`);
  return value;
}

export function oneOf<T extends string>(row: Row, key: string, allowed: readonly T[]): T {
  const value = text(row, key);
  const match = allowed.find((option) => option === value);
  if (match === undefined) throw new Error(`Valor inválido em ${key}: ${value}`);
  return match;
}

export const toIso = (date: Date): string => date.toISOString();
export const fromIso = (value: string): Date => new Date(value);
