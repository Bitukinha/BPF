import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ErroCarregamento } from "@/components/ErroCarregamento";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type EvidenciaResumo, listEvidencias } from "@/lib/evidencias";
import { listSetores } from "@/lib/setores";
import { Footer, TopBar } from "@/components/Layout";

export const Route = createFileRoute("/indicadores")({
  head: () => ({
    meta: [{ title: "Nutrimilho — Indicadores de BPF" }],
  }),
  component: Indicadores,
});

// Cores das séries, validadas para daltonismo contra fundo branco (o âmbar fica
// abaixo de 3:1, por isso todo gráfico mostra os números escritos e há tabela).
const COR_CONCLUIDA = "#107823";
const COR_ABERTA = "#c98a00";

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function hojeLocal() {
  const d = new Date();
  return { ano: String(d.getFullYear()), mes: String(d.getMonth() + 1).padStart(2, "0") };
}

function fmtData(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function pct(parte: number, total: number) {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

type Contagem = { total: number; concluidas: number; abertas: number };

function contar(lista: EvidenciaResumo[]): Contagem {
  const concluidas = lista.filter((i) => i.status === "concluida").length;
  return { total: lista.length, concluidas, abertas: lista.length - concluidas };
}

function agrupar(lista: EvidenciaResumo[], chave: (i: EvidenciaResumo) => string) {
  const map = new Map<string, EvidenciaResumo[]>();
  for (const i of lista) {
    const k = chave(i);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(i);
  }
  return Array.from(map.entries())
    .map(([nome, itens]) => ({ nome, ...contar(itens) }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}

function Indicadores() {
  const hoje = hojeLocal();
  const [ano, setAno] = useState(hoje.ano);
  const [mes, setMes] = useState<string>(hoje.mes);
  const [setor, setSetor] = useState("todos");

  const { data: items = [], isLoading, error, refetch } = useQuery({
    queryKey: ["evidencias"],
    queryFn: () => listEvidencias(),
  });
  const { data: setores = [] } = useQuery({
    queryKey: ["setores"],
    queryFn: () => listSetores(),
  });

  const anos = useMemo(() => {
    const s = new Set(items.map((i) => i.data.slice(0, 4)));
    s.add(hoje.ano);
    return Array.from(s).sort().reverse();
  }, [items, hoje.ano]);

  const setoresFiltro = useMemo(() => {
    const nomes = new Set(setores.map((s) => s.nome));
    for (const i of items) nomes.add(i.setor);
    return Array.from(nomes).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [setores, items]);

  const doAno = useMemo(() => items.filter((i) => i.data.startsWith(ano)), [items, ano]);
  const doPeriodo = useMemo(
    () => (mes === "todos" ? doAno : doAno.filter((i) => i.data.slice(5, 7) === mes)),
    [doAno, mes],
  );
  // Recorte completo (ano + mês + setor) para os totais, auditor, turno e abertas.
  const recorte = useMemo(
    () => (setor === "todos" ? doPeriodo : doPeriodo.filter((i) => i.setor === setor)),
    [doPeriodo, setor],
  );

  const totais = contar(recorte);
  const aderencia = pct(totais.concluidas, totais.total);
  const auditorias = new Set(recorte.map((i) => `${i.data}|${i.turno}|${i.auditor}`)).size;

  // O ranking compara todos os setores no período; o setor filtrado fica destacado.
  const porSetor = useMemo(() => agrupar(doPeriodo, (i) => i.setor), [doPeriodo]);
  const porAuditor = useMemo(() => agrupar(recorte, (i) => i.auditor), [recorte]);
  const porTurno = useMemo(() => agrupar(recorte, (i) => i.turno), [recorte]);

  // Evolução no ano: respeita o setor, ignora o filtro de mês (que fica destacado).
  const porMes = useMemo(() => {
    const base = setor === "todos" ? doAno : doAno.filter((i) => i.setor === setor);
    return MESES_CURTOS.map((nome, idx) => {
      const m = String(idx + 1).padStart(2, "0");
      return { mes: m, nome, ...contar(base.filter((i) => i.data.slice(5, 7) === m)) };
    });
  }, [doAno, setor]);

  const abertasAntigas = useMemo(
    () =>
      recorte
        .filter((i) => i.status === "aberta")
        .sort((a, b) => a.data.localeCompare(b.data) || a.createdAt - b.createdAt)
        .slice(0, 10),
    [recorte],
  );

  const tituloPeriodo = `${mes === "todos" ? "Ano" : MESES[Number(mes) - 1]} ${ano}${
    setor === "todos" ? "" : ` · ${setor}`
  }`;

  return (
    <div className="flex min-h-screen flex-col bg-background print:bg-white">
      <TopBar />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Indicadores de não conformidades</h1>
            <p className="text-sm text-muted-foreground">{tituloPeriodo}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3 print:hidden">
            <Filtro label="Ano" value={ano} onChange={setAno} width="w-28">
              {anos.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </Filtro>
            <Filtro label="Mês" value={mes} onChange={setMes} width="w-40">
              <SelectItem value="todos">Ano todo</SelectItem>
              {MESES.map((nome, idx) => {
                const v = String(idx + 1).padStart(2, "0");
                return (
                  <SelectItem key={v} value={v}>
                    {nome}
                  </SelectItem>
                );
              })}
            </Filtro>
            <Filtro label="Setor" value={setor} onChange={setSetor} width="w-52">
              <SelectItem value="todos">Todos os setores</SelectItem>
              {setoresFiltro.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </Filtro>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-lg border-2 border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
            Carregando indicadores...
          </div>
        ) : error ? (
          <ErroCarregamento erro={error} onTentar={() => refetch()} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <Kpi titulo="Não conformidades" valor={totais.total} dica={`${auditorias} auditoria(s)`} />
              <Kpi
                titulo="Aderência"
                valor={totais.total > 0 ? `${aderencia}%` : "—"}
                dica="NCs com ação corretiva concluída"
                destaque
              />
              <Kpi titulo="Concluídas" valor={totais.concluidas} cor={COR_CONCLUIDA} />
              <Kpi titulo="Abertas" valor={totais.abertas} cor={COR_ABERTA} />
            </div>

            <Cartao
              titulo="Não conformidades por setor"
              descricao={`Todos os setores em ${mes === "todos" ? `${ano}` : `${MESES[Number(mes) - 1]}/${ano}`}, do que tem mais NCs para o que tem menos`}
              legenda
            >
              {porSetor.length === 0 ? (
                <Vazio />
              ) : (
                <RankingSetores linhas={porSetor} destaque={setor} />
              )}
            </Cartao>

            <Cartao
              titulo={`Evolução em ${ano}`}
              descricao={`NCs por mês${setor === "todos" ? "" : ` em ${setor}`}`}
              legenda
            >
              <EvolucaoMensal meses={porMes} destaque={mes} />
            </Cartao>

            <div className="grid gap-4 lg:grid-cols-2">
              <Cartao titulo="Por auditor" descricao={tituloPeriodo}>
                <TabelaContagem linhas={porAuditor} rotulo="Auditor" />
              </Cartao>
              <Cartao titulo="Por turno" descricao={tituloPeriodo}>
                <TabelaContagem linhas={porTurno} rotulo="Turno" />
              </Cartao>
            </div>

            <Cartao
              titulo="Abertas há mais tempo"
              descricao="NCs com ação corretiva pendente, da mais antiga para a mais recente"
            >
              {abertasAntigas.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma NC aberta neste período.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Data</th>
                        <th className="py-2 pr-3 font-medium">Setor</th>
                        <th className="py-2 pr-3 font-medium">Não conformidade</th>
                        <th className="py-2 text-right font-medium">Dias em aberto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {abertasAntigas.map((i) => (
                        <tr key={i.id} className="border-b last:border-0">
                          <td className="py-2 pr-3 whitespace-nowrap">{fmtData(i.data)}</td>
                          <td className="py-2 pr-3">{i.setor}</td>
                          <td className="py-2 pr-3">{i.naoConformidade}</td>
                          <td className="py-2 text-right tabular-nums">
                            {Math.max(
                              0,
                              Math.floor((Date.now() - new Date(`${i.data}T00:00:00`).getTime()) / 86_400_000),
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-3 text-xs text-muted-foreground print:hidden">
                    Para concluir, use o botão "Marcar concluída" na{" "}
                    <Link to="/" className="underline">
                      tela de evidências
                    </Link>
                    .
                  </p>
                </div>
              )}
            </Cartao>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

function Filtro({
  label,
  value,
  onChange,
  width,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  width: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={width}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

function Kpi({
  titulo,
  valor,
  dica,
  cor,
  destaque,
}: {
  titulo: string;
  valor: string | number;
  dica?: string;
  cor?: string;
  destaque?: boolean;
}) {
  return (
    <div className={`rounded-lg border-2 bg-card p-4 ${destaque ? "border-brand" : "border-border"}`}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        {cor && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: cor }} />}
        {titulo}
      </div>
      <div className={`mt-1 text-3xl font-bold tabular-nums ${destaque ? "text-brand" : ""}`}>
        {valor}
      </div>
      {dica && <div className="mt-1 text-xs text-muted-foreground">{dica}</div>}
    </div>
  );
}

function Cartao({
  titulo,
  descricao,
  legenda,
  children,
}: {
  titulo: string;
  descricao?: string;
  legenda?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border-2 border-border bg-card p-4 print:break-inside-avoid">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{titulo}</h2>
          {descricao && <p className="text-xs text-muted-foreground">{descricao}</p>}
        </div>
        {legenda && <Legenda />}
      </div>
      {children}
    </section>
  );
}

function Legenda() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_CONCLUIDA }} /> Concluídas
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_ABERTA }} /> Abertas
      </span>
    </div>
  );
}

function Vazio() {
  return <p className="text-sm text-muted-foreground">Nenhuma não conformidade neste período.</p>;
}

/** Barra horizontal empilhada (concluídas + abertas), proporcional ao maior total. */
function BarraEmpilhada({ c, max }: { c: Contagem; max: number }) {
  const larg = (n: number) => `${max > 0 ? (n / max) * 100 : 0}%`;
  return (
    <div className="flex h-3.5 w-full items-center gap-[2px]">
      {c.concluidas > 0 && (
        <div
          className="h-full rounded-l-[4px] last:rounded-r-[4px]"
          style={{ width: larg(c.concluidas), background: COR_CONCLUIDA }}
          title={`${c.concluidas} concluída(s)`}
        />
      )}
      {c.abertas > 0 && (
        <div
          className="h-full rounded-r-[4px] first:rounded-l-[4px]"
          style={{ width: larg(c.abertas), background: COR_ABERTA }}
          title={`${c.abertas} aberta(s)`}
        />
      )}
    </div>
  );
}

function RankingSetores({
  linhas,
  destaque,
}: {
  linhas: ({ nome: string } & Contagem)[];
  destaque: string;
}) {
  const max = Math.max(...linhas.map((l) => l.total));
  const total = linhas.reduce((s, l) => s + l.total, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">#</th>
            <th className="py-2 pr-3 font-medium">Setor</th>
            <th className="w-[38%] min-w-20 py-2 pr-3 font-medium">
              <span className="sr-only">Gráfico</span>
            </th>
            <th className="py-2 pr-3 text-right font-medium">NCs</th>
            <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">% do total</th>
            <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">Abertas</th>
            <th className="py-2 text-right font-medium">Aderência</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, idx) => (
            <tr
              key={l.nome}
              className={`border-b last:border-0 ${l.nome === destaque ? "bg-accent/60 font-semibold" : ""}`}
            >
              <td className="py-2 pr-3 tabular-nums text-muted-foreground">{idx + 1}º</td>
              <td className="py-2 pr-3">{l.nome}</td>
              <td className="py-2 pr-3">
                <BarraEmpilhada c={l} max={max} />
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">{l.total}</td>
              <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{pct(l.total, total)}%</td>
              <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{l.abertas}</td>
              <td className="py-2 text-right tabular-nums">{pct(l.concluidas, l.total)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EvolucaoMensal({
  meses,
  destaque,
}: {
  meses: ({ mes: string; nome: string } & Contagem)[];
  destaque: string;
}) {
  const max = Math.max(1, ...meses.map((m) => m.total));
  const ALTURA = 160;
  return (
    <div>
      <div className="grid grid-cols-12 items-end gap-0.5 sm:gap-2">
        {meses.map((m) => {
          const h = (n: number) => (n / max) * ALTURA;
          const ativo = m.mes === destaque;
          return (
            <div
              key={m.mes}
              className={`flex min-w-0 flex-col items-center rounded-md pt-1 sm:px-1 ${ativo ? "bg-accent/60" : ""}`}
              title={`${m.nome}: ${m.total} NC(s) · ${m.concluidas} concluída(s) · ${m.abertas} aberta(s)`}
            >
              <div className="text-xs font-medium tabular-nums">{m.total > 0 ? m.total : ""}</div>
              <div className="flex w-full max-w-9 flex-col justify-end gap-[2px]" style={{ height: ALTURA }}>
                {m.abertas > 0 && (
                  <div
                    className="w-full rounded-t-[4px]"
                    style={{ height: h(m.abertas), background: COR_ABERTA }}
                  />
                )}
                {m.concluidas > 0 && (
                  <div
                    className={`w-full ${m.abertas > 0 ? "" : "rounded-t-[4px]"}`}
                    style={{ height: h(m.concluidas), background: COR_CONCLUIDA }}
                  />
                )}
              </div>
              <div className="mt-1 h-px w-full bg-border" />
              <div className={`mt-1 text-[10px] sm:text-xs ${ativo ? "font-semibold" : "text-muted-foreground"}`}>
                {m.nome}
              </div>
              <div className="text-[9px] tabular-nums text-muted-foreground sm:text-[10px]">
                {m.total > 0 ? `${pct(m.concluidas, m.total)}%` : "—"}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Número acima de cada barra: total de NCs. Abaixo do mês: aderência.
      </p>
    </div>
  );
}

function TabelaContagem({
  linhas,
  rotulo,
}: {
  linhas: ({ nome: string } & Contagem)[];
  rotulo: string;
}) {
  if (linhas.length === 0) return <Vazio />;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          <th className="py-2 pr-3 font-medium">{rotulo}</th>
          <th className="py-2 pr-3 text-right font-medium">NCs</th>
          <th className="py-2 pr-3 text-right font-medium">Abertas</th>
          <th className="py-2 text-right font-medium">Aderência</th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.nome} className="border-b last:border-0">
            <td className="py-2 pr-3">{l.nome}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{l.total}</td>
            <td className="py-2 pr-3 text-right tabular-nums">
              {l.abertas > 0 ? (
                <Badge variant="outline" className="tabular-nums">
                  {l.abertas}
                </Badge>
              ) : (
                0
              )}
            </td>
            <td className="py-2 text-right tabular-nums">{pct(l.concluidas, l.total)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
