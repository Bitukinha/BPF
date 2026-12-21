import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { ErroCarregamento } from "@/components/ErroCarregamento";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  FileText,
  Trash2,
  Printer,
  Camera,
  Upload,
  Users,
  Factory,
  Pencil,
  Check,
  X,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import {
  type Evidencia,
  type EvidenciaResumo,
  getFotosEvidencia,
  setStatusEvidencia,
  MAX_FOTOS,
  createEvidencia,
  deleteEvidencia,
  listEvidencias,
} from "@/lib/evidencias";
import {
  type Auditor,
  createAuditor,
  deleteAuditor,
  listAuditores,
} from "@/lib/auditores";
import { type Setor, createSetor, listSetores, updateSetor } from "@/lib/setores";
import { compressImage } from "@/lib/imagem";
import nutrimilhoLogo from "@/assets/nutrimilho-logo.png";
import { Footer, TopBar } from "@/components/Layout";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nutrimilho — Registro de Auditoria BPF" },
      {
        name: "description",
        content:
          "Registro de evidências de auditoria de Boas Práticas de Fabricação (BPF) — Nutrimilho.",
      },
    ],
  }),
  component: Index,
});

const TURNOS = ["Turno A", "Turno B", "Turno C", "Turno D"];

// Data local (não UTC): à noite no Brasil o UTC já é o dia seguinte.
function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}
const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
// "2026-12" -> "Dezembro/2026"
function fmtMes(mes: string) {
  const [y, m] = mes.split("-");
  return `${MESES[Number(m) - 1]}/${y}`;
}
function fmt(dateISO: string) {
  const [y, m, d] = dateISO.split("-");
  return `${d}/${m}/${y}`;
}

function Index() {
  const queryClient = useQueryClient();
  const [filterSetor, setFilterSetor] = useState<string>("todos");
  // Abre sempre no mês atual.
  const [filterMes, setFilterMes] = useState<string>(() => todayISO().slice(0, 7));
  const [open, setOpen] = useState(false);
  const [manageAuditoresOpen, setManageAuditoresOpen] = useState(false);
  const [manageSetoresOpen, setManageSetoresOpen] = useState(false);

  const { data: items = [], isLoading, error, refetch } = useQuery({
    queryKey: ["evidencias"],
    queryFn: () => listEvidencias(),
  });

  const { data: auditores = [] } = useQuery({
    queryKey: ["auditores"],
    queryFn: () => listAuditores(),
  });

  const { data: setores = [] } = useQuery({
    queryKey: ["setores"],
    queryFn: () => listSetores(),
  });

  const setoresAtivos = useMemo(() => setores.filter((s) => s.ativo), [setores]);

  // O filtro mostra todos os setores cadastrados (inclusive inativos) e
  // qualquer setor que apareça em evidências antigas.
  const setoresFiltro = useMemo(() => {
    const nomes = new Set(setores.map((s) => s.nome));
    for (const it of items) nomes.add(it.setor);
    return Array.from(nomes).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [setores, items]);

  const invalidateSetores = () => {
    queryClient.invalidateQueries({ queryKey: ["setores"] });
    queryClient.invalidateQueries({ queryKey: ["evidencias"] });
  };

  const createSetorMutation = useMutation({
    mutationFn: (setor: { id: string; nome: string }) => createSetor({ data: setor }),
    onSuccess: invalidateSetores,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar setor"),
  });

  const updateSetorMutation = useMutation({
    mutationFn: (setor: Setor) => updateSetor({ data: setor }),
    onSuccess: (_, setor) => {
      // Se o setor renomeado estava no filtro, o filtro acompanha o novo nome.
      const antigo = setores.find((s) => s.id === setor.id)?.nome;
      if (antigo && antigo !== setor.nome) {
        setFilterSetor((atual) => (atual === antigo ? setor.nome : atual));
      }
      invalidateSetores();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar setor"),
  });

  const createMutation = useMutation({
    mutationFn: (evidencia: Evidencia) => createEvidencia({ data: evidencia }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["evidencias"] }),
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Erro ao salvar evidência"),
  });

  // NC sendo marcada como concluída (abre o diálogo que pede quem concluiu).
  const [concluirItem, setConcluirItem] = useState<EvidenciaResumo | null>(null);

  const statusMutation = useMutation({
    mutationFn: (
      v: { id: string; status: "concluida"; por: string } | { id: string; status: "aberta" },
    ) => setStatusEvidencia({ data: v }),
    onSuccess: (_, v) => {
      toast.success(v.status === "concluida" ? "NC marcada como concluída" : "NC reaberta");
      setConcluirItem(null);
      queryClient.invalidateQueries({ queryKey: ["evidencias"] });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Erro ao atualizar a NC"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteEvidencia({ data: { id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["evidencias"] }),
  });

  const createAuditorMutation = useMutation({
    mutationFn: (auditor: Auditor) => createAuditor({ data: auditor }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auditores"] }),
  });

  const deleteAuditorMutation = useMutation({
    mutationFn: (id: string) => deleteAuditor({ data: { id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auditores"] }),
  });

  // Meses com evidência, mais o mês atual (mesmo vazio), do mais novo ao mais antigo.
  const mesesFiltro = useMemo(() => {
    const meses = new Set(items.map((i) => i.data.slice(0, 7)));
    meses.add(todayISO().slice(0, 7));
    return Array.from(meses).sort().reverse();
  }, [items]);

  const grouped = useMemo(() => {
    const filtered = items.filter(
      (i) =>
        (filterSetor === "todos" || i.setor === filterSetor) &&
        (filterMes === "todos" || i.data.startsWith(filterMes)),
    );
    const map = new Map<string, EvidenciaResumo[]>();
    for (const it of filtered) {
      const key = `${it.data}__${it.turno}__${it.auditor}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    }
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, list]) => {
        const [data, turno, auditor] = key.split("__");
        const bySetor = new Map<string, EvidenciaResumo[]>();
        for (const it of list) {
          if (!bySetor.has(it.setor)) bySetor.set(it.setor, []);
          bySetor.get(it.setor)!.push(it);
        }
        return { data, turno, auditor, bySetor };
      });
  }, [items, filterSetor, filterMes]);

  function addItem(e: Evidencia) {
    createMutation.mutate(e);
  }
  function removeItem(id: string) {
    deleteMutation.mutate(id);
  }
  function addAuditor(nome: string) {
    createAuditorMutation.mutate({ id: crypto.randomUUID(), nome });
  }
  function removeAuditor(id: string) {
    deleteAuditorMutation.mutate(id);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background print:bg-white">
      <TopBar onNew={() => setOpen(true)} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 print:max-w-none print:px-0 print:py-0">
        <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <Label className="text-sm text-muted-foreground">Mês</Label>
            <Select value={filterMes} onValueChange={setFilterMes}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os meses</SelectItem>
                {mesesFiltro.map((m) => (
                  <SelectItem key={m} value={m}>
                    {fmtMes(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-sm text-muted-foreground">Filtrar setor</Label>
            <Select value={filterSetor} onValueChange={setFilterSetor}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os setores</SelectItem>
                {setoresFiltro.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Dialog open={manageSetoresOpen} onOpenChange={setManageSetoresOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <Factory className="h-4 w-4" /> Setores
                </Button>
              </DialogTrigger>
              <ManageSetoresDialog
                setores={setores}
                onAdd={(nome) =>
                  createSetorMutation.mutate({ id: crypto.randomUUID(), nome })
                }
                onUpdate={(s) => updateSetorMutation.mutate(s)}
              />
            </Dialog>
            <Dialog open={manageAuditoresOpen} onOpenChange={setManageAuditoresOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <Users className="h-4 w-4" /> Auditores
                </Button>
              </DialogTrigger>
              <ManageAuditoresDialog
                auditores={auditores}
                onAdd={addAuditor}
                onRemove={removeAuditor}
              />
            </Dialog>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 bg-brand text-brand-foreground hover:bg-brand/90">
                  <Plus className="h-4 w-4" /> Nova evidência
                </Button>
              </DialogTrigger>
              <NewEvidenceDialog
                auditores={auditores}
                setores={setoresAtivos}
                onAdd={(e) => { addItem(e); setOpen(false); }}
              />
            </Dialog>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-lg border-2 border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
            Carregando evidências...
          </div>
        ) : error ? (
          <ErroCarregamento erro={error} onTentar={() => refetch()} />
        ) : grouped.length === 0 ? (
          <EmptyState
            onNew={() => setOpen(true)}
            filtrado={items.length > 0}
          />
        ) : (
          <div className="space-y-8">
            {grouped.map((g, gi) => {
              const totalPages = g.bySetor.size;
              let pageIdx = 0;
              return (
                <div key={gi} className="space-y-4">
                  {Array.from(g.bySetor.entries()).map(([setor, list], si) => {
                    pageIdx += 1;
                    return (
                      <ReportSheet
                        key={si}
                        setor={setor}
                        data={fmt(g.data)}
                        turno={g.turno}
                        auditor={g.auditor}
                        pageIdx={pageIdx}
                        totalPages={totalPages}
                        items={list}
                        onRemove={removeItem}
                        onConcluir={setConcluirItem}
                        onReabrir={(id) => statusMutation.mutate({ id, status: "aberta" })}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={!!concluirItem} onOpenChange={(o) => !o && setConcluirItem(null)}>
        {concluirItem && (
          <ConcluirDialog
            item={concluirItem}
            auditores={auditores}
            salvando={statusMutation.isPending}
            onConfirm={(por) =>
              statusMutation.mutate({ id: concluirItem.id, status: "concluida", por })
            }
          />
        )}
      </Dialog>

      <Footer />
    </div>
  );
}

function EmptyState({ onNew, filtrado }: { onNew: () => void; filtrado: boolean }) {
  return (
    <div className="rounded-lg border-2 border-dashed bg-card p-10 text-center">
      <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
      <h2 className="mt-3 text-lg font-semibold">
        {filtrado ? "Nenhuma evidência neste período" : "Nenhuma evidência registrada"}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {filtrado
          ? "Troque o mês ou o setor no filtro para ver outras evidências."
          : "Adicione a primeira não conformidade encontrada em auditoria."}
      </p>
      <Button
        onClick={onNew}
        className="mt-4 gap-2 bg-brand text-brand-foreground hover:bg-brand/90"
      >
        <Plus className="h-4 w-4" /> Nova evidência
      </Button>
    </div>
  );
}

function ReportSheet({
  setor,
  data,
  turno,
  auditor,
  pageIdx,
  totalPages,
  items,
  onRemove,
  onConcluir,
  onReabrir,
}: {
  setor: string;
  data: string;
  turno: string;
  auditor: string;
  pageIdx: number;
  totalPages: number;
  items: EvidenciaResumo[];
  onRemove: (id: string) => void;
  onConcluir: (item: EvidenciaResumo) => void;
  onReabrir: (id: string) => void;
}) {
  return (
    <article className="overflow-hidden rounded-lg border-2 border-border bg-card shadow-sm print:break-after-page print:shadow-none">
      {/* Header table */}
      <div className="grid grid-cols-[140px_1fr_180px] border-b-2 border-border text-sm">
        <div className="flex items-center justify-center border-r-2 border-border bg-white p-3">
          <img src={nutrimilhoLogo} alt="Nutrimilho" className="h-10 w-auto" />
        </div>
        <div className="flex flex-col justify-center border-r-2 border-border p-3">
          <div className="text-center text-sm font-bold uppercase tracking-wide">
            Evidências de Auditoria de BPF
          </div>
          <div className="mt-1 text-center text-xs text-muted-foreground">
            Setor: <span className="font-medium text-foreground">{setor}</span>
          </div>
        </div>
        <div className="flex flex-col justify-center divide-y-2 divide-border text-xs">
          <div className="px-3 py-2">
            <span className="font-medium">{data}</span> — {turno}
          </div>
          <div className="px-3 py-2">Auditor(es): <span className="font-medium">{auditor}</span></div>
          <div className="px-3 py-2">PÁG: {pageIdx} de {totalPages}</div>
        </div>
      </div>

      {/* Setor title band */}
      <div className="border-b-2 border-border bg-accent/60 py-2 text-center text-sm font-bold uppercase tracking-wider">
        {pageIdx} — {setor}
      </div>

      {/* Rows */}
      <div className="divide-y-2 divide-border">
        {items.map((it) => (
          <EvidenceRow
            key={it.id}
            item={it}
            onRemove={onRemove}
            onConcluir={onConcluir}
            onReabrir={onReabrir}
          />
        ))}
      </div>
    </article>
  );
}

function EvidenceRow({
  item,
  onRemove,
  onConcluir,
  onReabrir,
}: {
  item: EvidenciaResumo;
  onRemove: (id: string) => void;
  onConcluir: (item: EvidenciaResumo) => void;
  onReabrir: (id: string) => void;
}) {
  // Fotos buscadas por evidência; não mudam depois de salvas.
  const { data: fotos = [], isLoading: carregandoFotos } = useQuery({
    queryKey: ["fotos", item.id],
    queryFn: () => getFotosEvidencia({ data: { id: item.id } }),
    enabled: item.qtdFotos > 0,
    staleTime: Infinity,
  });
  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr] gap-0">
      <div className="flex items-center justify-center border-b-2 border-border bg-muted/40 p-3 md:border-b-0 md:border-r-2">
        {item.qtdFotos > 0 && carregandoFotos ? (
          <div className="grid h-40 w-full place-items-center rounded border-2 border-dashed border-border text-xs text-muted-foreground">
            Carregando {item.qtdFotos === 1 ? "foto" : `${item.qtdFotos} fotos`}...
          </div>
        ) : fotos.length === 1 ? (
          <img
            src={fotos[0]}
            alt="Evidência fotográfica"
            className="max-h-72 w-auto rounded-sm object-contain"
          />
        ) : fotos.length > 1 ? (
          <div className="grid w-full grid-cols-2 gap-2">
            {fotos.map((f, i) => (
              <a
                key={i}
                href={f}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center rounded-sm bg-white"
              >
                <img
                  src={f}
                  alt={`Evidência fotográfica ${i + 1}`}
                  className="max-h-48 w-auto rounded-sm object-contain"
                />
              </a>
            ))}
          </div>
        ) : (
          <div className="grid h-40 w-full place-items-center rounded border-2 border-dashed border-border text-xs text-muted-foreground">
            Sem foto anexada
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4">
        <div>
          <Badge className="bg-nc text-nc-foreground hover:bg-nc/90">
            Não conformidade
          </Badge>
          <p className="mt-2 text-sm font-semibold leading-snug">
            {item.naoConformidade}
          </p>
        </div>
        <div className="border-t-2 border-dashed border-border pt-3">
          <div className="text-xs font-bold uppercase tracking-wide text-brand">
            Ação corretiva
          </div>
          <p className="mt-1 text-sm leading-snug">{item.acaoCorretiva}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-dashed border-border pt-3">
          {item.status === "concluida" ? (
            <>
              <Badge className="gap-1 bg-brand text-brand-foreground hover:bg-brand/90">
                <CheckCircle2 className="h-3.5 w-3.5" /> Concluída
              </Badge>
              <span className="text-xs text-muted-foreground">
                {item.concluidaEm
                  ? `em ${new Date(item.concluidaEm).toLocaleDateString("pt-BR")}${item.concluidaPor ? ` por ${item.concluidaPor}` : ""}`
                  : "registro anterior ao controle de situação"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onReabrir(item.id)}
                className="ml-auto h-7 px-2 text-xs print:hidden"
              >
                <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reabrir
              </Button>
            </>
          ) : (
            <>
              <Badge
                variant="outline"
                className="border-[color:var(--accent-yellow)] bg-[color:var(--accent-yellow)]/20 text-foreground"
              >
                Aberta
              </Badge>
              <span className="text-xs text-muted-foreground">ação corretiva pendente</span>
              <Button
                size="sm"
                onClick={() => onConcluir(item)}
                className="ml-auto h-7 bg-brand px-2 text-xs text-brand-foreground hover:bg-brand/90 print:hidden"
              >
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Marcar concluída
              </Button>
            </>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between pt-2 print:hidden">
          <span className="text-xs text-muted-foreground">
            Registrado em {new Date(item.createdAt).toLocaleString("pt-BR")}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRemove(item.id)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Excluir
          </Button>
        </div>
      </div>
    </div>
  );
}

function ConcluirDialog({
  item,
  auditores,
  salvando,
  onConfirm,
}: {
  item: EvidenciaResumo;
  auditores: Auditor[];
  salvando: boolean;
  onConfirm: (por: string) => void;
}) {
  const [por, setPor] = useState("");
  const pronto = por.trim().length > 0 && !salvando;
  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Concluir não conformidade</DialogTitle>
        <DialogDescription>
          {item.setor} · {fmt(item.data)} — {item.naoConformidade}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5 py-2">
        <Label htmlFor="concluida-por">Concluída por</Label>
        <Input
          id="concluida-por"
          list="lista-auditores"
          placeholder="Nome de quem verificou a ação corretiva"
          value={por}
          autoFocus
          onChange={(e) => setPor(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && pronto) {
              e.preventDefault();
              onConfirm(por.trim());
            }
          }}
        />
        <datalist id="lista-auditores">
          {auditores.map((a) => (
            <option key={a.id} value={a.nome} />
          ))}
        </datalist>
        <p className="text-xs text-muted-foreground">A data de conclusão é a de hoje.</p>
      </div>
      <DialogFooter>
        <Button
          disabled={!pronto}
          onClick={() => onConfirm(por.trim())}
          className="bg-brand text-brand-foreground hover:bg-brand/90"
        >
          {salvando ? "Salvando..." : "Marcar como concluída"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function ManageAuditoresDialog({
  auditores,
  onAdd,
  onRemove,
}: {
  auditores: Auditor[];
  onAdd: (nome: string) => void;
  onRemove: (id: string) => void;
}) {
  const [nome, setNome] = useState("");

  function submit() {
    const trimmed = nome.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNome("");
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Auditores</DialogTitle>
        <DialogDescription>
          Cadastre os auditores que poderão ser selecionados ao registrar uma
          evidência.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 py-2">
        <div className="flex gap-2">
          <Input
            placeholder="Nome do auditor"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
          />
          <Button
            onClick={submit}
            className="shrink-0 bg-brand text-brand-foreground hover:bg-brand/90"
          >
            <Plus className="h-4 w-4" /> Adicionar
          </Button>
        </div>

        {auditores.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum auditor cadastrado ainda.
          </p>
        ) : (
          <ul className="divide-y-2 divide-border rounded-md border-2 border-border">
            {auditores.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between px-3 py-2 text-sm"
              >
                {a.nome}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(a.id)}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DialogContent>
  );
}

function ManageSetoresDialog({
  setores,
  onAdd,
  onUpdate,
}: {
  setores: Setor[];
  onAdd: (nome: string) => void;
  onUpdate: (s: Setor) => void;
}) {
  const [nome, setNome] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");

  function submit() {
    const trimmed = nome.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNome("");
  }

  function saveEdit(s: Setor) {
    const trimmed = editNome.trim();
    if (trimmed && trimmed !== s.nome) onUpdate({ ...s, nome: trimmed });
    setEditId(null);
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Setores</DialogTitle>
        <DialogDescription>
          Cadastre os setores auditados. Setores inativos não aparecem para novas
          evidências, mas continuam no histórico e no filtro. Renomear um setor
          também atualiza as evidências já registradas nele.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 py-2">
        <div className="flex gap-2">
          <Input
            placeholder="Nome do setor"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
          />
          <Button
            onClick={submit}
            className="shrink-0 bg-brand text-brand-foreground hover:bg-brand/90"
          >
            <Plus className="h-4 w-4" /> Adicionar
          </Button>
        </div>

        {setores.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum setor cadastrado ainda.</p>
        ) : (
          <ul className="divide-y-2 divide-border rounded-md border-2 border-border">
            {setores.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                {editId === s.id ? (
                  <>
                    <Input
                      autoFocus
                      value={editNome}
                      onChange={(e) => setEditNome(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveEdit(s);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditId(null);
                        }
                      }}
                      className="h-8"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Salvar nome"
                      onClick={() => saveEdit(s)}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Cancelar"
                      onClick={() => setEditId(null)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </>
                ) : (
                  <>
                    <span className={s.ativo ? "" : "text-muted-foreground line-through"}>
                      {s.nome}
                    </span>
                    {!s.ativo && <Badge variant="outline">Inativo</Badge>}
                    <div className="ml-auto flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Renomear ${s.nome}`}
                        onClick={() => {
                          setEditId(s.id);
                          setEditNome(s.nome);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onUpdate({ ...s, ativo: !s.ativo })}
                      >
                        {s.ativo ? "Desativar" : "Ativar"}
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </DialogContent>
  );
}

function NewEvidenceDialog({
  auditores,
  setores,
  onAdd,
}: {
  auditores: Auditor[];
  setores: Setor[];
  onAdd: (e: Evidencia) => void;
}) {
  const [data, setData] = useState(todayISO());
  const [turno, setTurno] = useState("Turno A");
  const [auditor, setAuditor] = useState("");
  const [setorEscolhido, setSetor] = useState("");
  // Usa o primeiro setor ativo enquanto nenhum foi escolhido (ou se o
  // escolhido foi desativado).
  const setor = setores.some((s) => s.nome === setorEscolhido)
    ? setorEscolhido
    : (setores[0]?.nome ?? "");
  const [nc, setNc] = useState("");
  const [ac, setAc] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [processando, setProcessando] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  async function onFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    // Limpa o input para permitir escolher o mesmo arquivo de novo.
    input.value = "";
    if (files.length === 0) return;
    const vagas = MAX_FOTOS - fotos.length;
    if (vagas <= 0) {
      toast.error(`Máximo de ${MAX_FOTOS} fotos por evidência.`);
      return;
    }
    if (files.length > vagas) {
      toast.error(`Máximo de ${MAX_FOTOS} fotos por evidência; só ${vagas} foram adicionadas.`);
    }
    setProcessando(true);
    try {
      const novas = await Promise.all(files.slice(0, vagas).map(compressImage));
      setFotos((atual) => [...atual, ...novas].slice(0, MAX_FOTOS));
    } catch {
      toast.error("Não foi possível ler uma das fotos.");
    } finally {
      setProcessando(false);
    }
  }

  function submit() {
    if (!auditor.trim() || !setor || !nc.trim() || !ac.trim() || processando) return;
    onAdd({
      id: crypto.randomUUID(),
      data,
      turno,
      auditor: auditor.trim(),
      setor,
      naoConformidade: nc.trim(),
      acaoCorretiva: ac.trim(),
      fotos,
      createdAt: Date.now(),
    });
    setNc("");
    setAc("");
    setFotos([]);
  }

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Nova evidência de BPF</DialogTitle>
        <DialogDescription>
          Registre uma não conformidade encontrada em auditoria e a ação
          corretiva associada.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 py-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label>Data</Label>
            <Input
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Turno</Label>
            <Select value={turno} onValueChange={setTurno}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TURNOS.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Auditor</Label>
            <Select value={auditor} onValueChange={setAuditor}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o auditor" />
              </SelectTrigger>
              <SelectContent>
                {auditores.length === 0 ? (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                    Nenhum auditor cadastrado
                  </div>
                ) : (
                  auditores.map((a) => (
                    <SelectItem key={a.id} value={a.nome}>
                      {a.nome}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label>Setor</Label>
          <Select value={setor} onValueChange={setSetor}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o setor" />
            </SelectTrigger>
            <SelectContent>
              {setores.length === 0 ? (
                <div className="px-2 py-1.5 text-sm text-muted-foreground">
                  Nenhum setor ativo cadastrado
                </div>
              ) : (
                setores.map((s) => (
                  <SelectItem key={s.id} value={s.nome}>{s.nome}</SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label>Não conformidade encontrada</Label>
          <Textarea
            rows={3}
            placeholder="Descreva a não conformidade observada..."
            value={nc}
            onChange={(e) => setNc(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label>Ação corretiva</Label>
          <Textarea
            rows={3}
            placeholder="Descreva a ação corretiva a ser tomada..."
            value={ac}
            onChange={(e) => setAc(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label>
            Fotos (opcional — até {MAX_FOTOS})
          </Label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={processando || fotos.length >= MAX_FOTOS}
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera className="mr-1.5 h-4 w-4" />
              Tirar foto
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={processando || fotos.length >= MAX_FOTOS}
              onClick={() => galleryInputRef.current?.click()}
            >
              <Upload className="mr-1.5 h-4 w-4" />
              Enviar fotos
            </Button>
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => onFiles(e.currentTarget)}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => onFiles(e.currentTarget)}
            />
          </div>
          {processando && (
            <p className="text-xs text-muted-foreground">Processando fotos...</p>
          )}
          {fotos.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-2">
              {fotos.map((f, i) => (
                <div key={i} className="relative">
                  <img
                    src={f}
                    alt={`Pré-visualização ${i + 1}`}
                    className="h-24 w-24 rounded border object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remover foto ${i + 1}`}
                    onClick={() => setFotos((atual) => atual.filter((_, j) => j !== i))}
                    className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-destructive text-white shadow"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DialogFooter>
        <Button
          onClick={submit}
          disabled={processando}
          className="bg-brand text-brand-foreground hover:bg-brand/90"
        >
          Salvar evidência
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
