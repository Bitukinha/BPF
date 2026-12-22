import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pool, withSchema } from "./db";

export type Evidencia = {
  id: string;
  data: string;
  turno: string;
  auditor: string;
  setor: string;
  naoConformidade: string;
  acaoCorretiva: string;
  fotos: string[];
  createdAt: number;
};

// Na lista as fotos não vêm junto (passariam de 40 MB, acima do limite de resposta
// do servidor); cada evidência busca as suas com getFotosEvidencia.
export type StatusNc = "aberta" | "concluida";
export type EvidenciaResumo = Omit<Evidencia, "fotos"> & {
  qtdFotos: number;
  status: StatusNc;
  /** Nulo nas NCs antigas, marcadas como concluídas na criação da coluna. */
  concluidaEm: number | null;
  concluidaPor: string | null;
};

// Limite por evidência; as fotos já chegam comprimidas pelo navegador.
export const MAX_FOTOS = 10;

const evidenciaInputSchema = z.object({
  id: z.string(),
  data: z.string(),
  turno: z.string(),
  auditor: z.string(),
  setor: z.string(),
  naoConformidade: z.string(),
  acaoCorretiva: z.string(),
  fotos: z.array(z.string()).max(MAX_FOTOS),
  createdAt: z.number(),
});

function isoData(value: Date | string): string {
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function timestampMs(value: Date | string | null): number | null {
  if (!value) return null;
  return typeof value === "string" ? Date.parse(value) : value.getTime();
}

function rowToEvidencia(row: {
  id: string;
  data: Date | string;
  turno: string;
  auditor: string;
  setor: string;
  nao_conformidade: string;
  acao_corretiva: string;
  qtd_fotos: number;
  status: StatusNc;
  concluida_em: Date | string | null;
  concluida_por: string | null;
  created_at: Date | string;
}): EvidenciaResumo {
  return {
    id: row.id,
    data: isoData(row.data),
    turno: row.turno,
    auditor: row.auditor,
    setor: row.setor,
    naoConformidade: row.nao_conformidade,
    acaoCorretiva: row.acao_corretiva,
    qtdFotos: row.qtd_fotos,
    status: row.status,
    concluidaEm: timestampMs(row.concluida_em),
    concluidaPor: row.concluida_por,
    createdAt: typeof row.created_at === "string" ? Date.parse(row.created_at) : row.created_at.getTime(),
  };
}

export const listEvidencias = createServerFn({ method: "GET" }).handler(async () => {
  await withSchema();
  const result = await pool.query(
    `SELECT id, data, turno, auditor, setor, nao_conformidade, acao_corretiva, created_at,
            status, concluida_em, concluida_por,
            COALESCE(array_length(fotos, 1), CASE WHEN foto IS NULL THEN 0 ELSE 1 END)::int AS qtd_fotos
     FROM evidencias
     ORDER BY created_at DESC`,
  );
  return result.rows.map(rowToEvidencia);
});

export const getFotosEvidencia = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data }) => {
    await withSchema();
    const result = await pool.query(`SELECT foto, fotos FROM evidencias WHERE id = $1`, [data.id]);
    const row = result.rows[0] as { foto: string | null; fotos: string[] | null } | undefined;
    if (!row) return [];
    // Registros antigos só têm a coluna "foto".
    return row.fotos?.length ? row.fotos : row.foto ? [row.foto] : [];
  });

export const createEvidencia = createServerFn({ method: "POST" })
  .validator((input: unknown) => evidenciaInputSchema.parse(input))
  .handler(async ({ data }) => {
    await withSchema();
    await pool.query(
      `INSERT INTO evidencias (id, data, turno, auditor, setor, nao_conformidade, acao_corretiva, foto, fotos, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, to_timestamp($10 / 1000.0))`,
      [
        data.id,
        data.data,
        data.turno,
        data.auditor,
        data.setor,
        data.naoConformidade,
        data.acaoCorretiva,
        // "foto" guarda a primeira, para a versão anterior do app continuar exibindo algo.
        data.fotos[0] ?? null,
        data.fotos.length ? data.fotos : null,
        data.createdAt,
      ],
    );
  });

export const setStatusEvidencia = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .discriminatedUnion("status", [
        z.object({ id: z.string(), status: z.literal("concluida"), por: z.string().trim().min(1) }),
        z.object({ id: z.string(), status: z.literal("aberta") }),
      ])
      .parse(input),
  )
  .handler(async ({ data }) => {
    await withSchema();
    if (data.status === "concluida") {
      await pool.query(
        `UPDATE evidencias SET status = 'concluida', concluida_em = now(), concluida_por = $2 WHERE id = $1`,
        [data.id, data.por],
      );
    } else {
      await pool.query(
        `UPDATE evidencias SET status = 'aberta', concluida_em = NULL, concluida_por = NULL WHERE id = $1`,
        [data.id],
      );
    }
  });

export const deleteEvidencia = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data }) => {
    await withSchema();
    await pool.query(`DELETE FROM evidencias WHERE id = $1`, [data.id]);
  });
