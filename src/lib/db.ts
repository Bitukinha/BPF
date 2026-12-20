import { Pool } from "pg";

declare global {
  var __bpfPool: Pool | undefined;
  var __bpfSchemaReady: Promise<unknown> | undefined;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  // Neon terminates TLS with a certificate chain that serverless runtimes
  // don't always have the intermediate CA for; encrypt without strict
  // verification rather than fail the handshake.
  return new Pool({ connectionString, ssl: { rejectUnauthorized: false } });
}

// Reused across HMR reloads in dev and warm serverless invocations in prod.
export const pool = globalThis.__bpfPool ?? (globalThis.__bpfPool = createPool());

const SETORES_INICIAIS = [
  "Moagem",
  "Extrusão",
  "Expedição",
  "Manutenção Industrial",
  "Envase",
  "Recebimento",
  "Almoxarifado",
];

function ensureSchema() {
  return pool.query(`
    CREATE TABLE IF NOT EXISTS evidencias (
      id UUID PRIMARY KEY,
      data DATE NOT NULL,
      turno TEXT NOT NULL,
      auditor TEXT NOT NULL,
      setor TEXT NOT NULL,
      nao_conformidade TEXT NOT NULL,
      acao_corretiva TEXT NOT NULL,
      foto TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS auditores (
      id UUID PRIMARY KEY,
      nome TEXT NOT NULL UNIQUE
    );
    -- Várias fotos por evidência. A coluna antiga "foto" continua existindo
    -- (registros antigos e a primeira foto dos novos), nada é reescrito.
    ALTER TABLE evidencias ADD COLUMN IF NOT EXISTS fotos TEXT[];
    CREATE TABLE IF NOT EXISTS setores (
      id UUID PRIMARY KEY,
      nome TEXT NOT NULL UNIQUE,
      ativo BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    -- Semeia com os setores que antes eram fixos no código e com qualquer
    -- setor já usado em evidências. Roda só enquanto a tabela estiver vazia,
    -- para não recriar setores renomeados.
    INSERT INTO setores (id, nome)
    SELECT gen_random_uuid(), nome FROM (
      SELECT unnest(ARRAY[${SETORES_INICIAIS.map((s) => `'${s}'`).join(", ")}]) AS nome
      UNION
      SELECT DISTINCT setor FROM evidencias
    ) s
    WHERE NOT EXISTS (SELECT 1 FROM setores)
    ON CONFLICT (nome) DO NOTHING;
    -- Situação da NC (aberta/concluida). Ao criar a coluna, as NCs já existentes
    -- ficam "concluida" (decisão do usuário); daí em diante o padrão é "aberta".
    -- Na segunda execução o ADD COLUMN não faz nada.
    ALTER TABLE evidencias ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'concluida';
    ALTER TABLE evidencias ALTER COLUMN status SET DEFAULT 'aberta';
    ALTER TABLE evidencias ADD COLUMN IF NOT EXISTS concluida_em TIMESTAMPTZ;
    ALTER TABLE evidencias ADD COLUMN IF NOT EXISTS concluida_por TEXT
  `);
}

export function withSchema() {
  return (globalThis.__bpfSchemaReady ??= ensureSchema());
}
