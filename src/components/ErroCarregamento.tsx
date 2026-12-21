// Mostrado quando a lista não pôde ser lida do banco, para não parecer que
// não há registros (os dados continuam lá).
export function ErroCarregamento({ erro, onTentar }: { erro: unknown; onTentar: () => void }) {
  const msg = erro instanceof Error ? erro.message : String(erro);
  const cota = /quota/i.test(msg);
  return (
    <div className="rounded-lg border-2 border-dashed border-destructive/50 bg-card p-10 text-center text-sm">
      <p className="font-semibold text-destructive">Não foi possível carregar os dados.</p>
      <p className="mt-2 text-muted-foreground">
        {cota
          ? "O banco de dados atingiu o limite de uso do plano. Os registros não foram perdidos; voltam a aparecer quando a cota for renovada ou o plano for ampliado."
          : msg}
      </p>
      <button
        type="button"
        onClick={onTentar}
        className="mt-4 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted"
      >
        Tentar novamente
      </button>
    </div>
  );
}
