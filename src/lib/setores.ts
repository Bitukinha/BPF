import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pool, withSchema } from "./db";

export type Setor = {
  id: string;
  nome: string;
  ativo: boolean;
};

export const listSetores = createServerFn({ method: "GET" }).handler(async () => {
  await withSchema();
  const result = await pool.query(
    `SELECT id, nome, ativo FROM setores ORDER BY nome ASC`,
  );
  return result.rows as Setor[];
});

export const createSetor = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ id: z.string(), nome: z.string().trim().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    await withSchema();
    const result = await pool.query(
      `INSERT INTO setores (id, nome) VALUES ($1, $2) ON CONFLICT (nome) DO NOTHING`,
      [data.id, data.nome],
    );
    if (result.rowCount === 0) {
      throw new Error(`O setor "${data.nome}" já está cadastrado.`);
    }
  });

// Renaming also updates the evidences already registered under the old name,
// since evidencias.setor stores the name as text.
export const updateSetor = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        id: z.string(),
        nome: z.string().trim().min(1),
        ativo: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await withSchema();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT nome FROM setores WHERE id = $1 FOR UPDATE`,
        [data.id],
      );
      if (current.rowCount === 0) throw new Error("Setor não encontrado.");
      const oldNome: string = current.rows[0].nome;
      if (oldNome !== data.nome) {
        const dup = await client.query(
          `SELECT 1 FROM setores WHERE nome = $1 AND id <> $2`,
          [data.nome, data.id],
        );
        if ((dup.rowCount ?? 0) > 0) {
          throw new Error(`O setor "${data.nome}" já está cadastrado.`);
        }
        await client.query(`UPDATE evidencias SET setor = $1 WHERE setor = $2`, [
          data.nome,
          oldNome,
        ]);
      }
      await client.query(`UPDATE setores SET nome = $1, ativo = $2 WHERE id = $3`, [
        data.nome,
        data.ativo,
        data.id,
      ]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  });
