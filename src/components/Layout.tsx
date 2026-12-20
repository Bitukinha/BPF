import { Link } from "@tanstack/react-router";
import { BarChart3, FileText, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import nutrimilhoLogo from "@/assets/nutrimilho-logo.png";

/**
 * Cabeçalho comum. Na tela de evidências recebe onNew (botão "Nova evidência");
 * na de indicadores mostra o atalho de volta para as evidências.
 */
export function TopBar({ onNew }: { onNew?: () => void }) {
  return (
    <header className="border-b bg-white shadow-sm print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
        <Link to="/" className="shrink-0">
          <img src={nutrimilhoLogo} alt="Nutrimilho" className="h-9 w-auto" />
        </Link>
        <div className="ml-2 hidden min-w-0 border-l pl-3 sm:block">
          <p className="text-sm font-semibold text-foreground">Evidências de Auditoria de BPF</p>
          <p className="text-xs text-muted-foreground">
            Registro de qualidade — Boas Práticas de Fabricação
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {onNew ? (
            <Button size="sm" variant="outline" asChild className="gap-1 px-2 sm:px-3">
              <Link to="/indicadores">
                <BarChart3 className="h-4 w-4" />
                <span className="hidden sm:inline">Indicadores</span>
              </Link>
            </Button>
          ) : (
            <Button size="sm" variant="outline" asChild className="gap-1 px-2 sm:px-3">
              <Link to="/">
                <FileText className="h-4 w-4" />
                <span className="hidden sm:inline">Evidências</span>
              </Link>
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            className="gap-1 px-2 sm:px-3"
          >
            <Printer className="h-4 w-4" /> <span className="hidden sm:inline">PDF</span>
          </Button>
          {onNew && (
            <Button
              size="sm"
              onClick={onNew}
              className="bg-[color:var(--accent-yellow)] px-2 text-foreground hover:brightness-95 sm:px-3"
            >
              <Plus className="h-4 w-4 sm:mr-1" />{" "}
              <span className="hidden sm:inline">Nova evidência</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t bg-white py-4 text-center text-xs text-muted-foreground print:hidden">
      © 2026 Nutrimilho - (Novaes Tech) | Todos os direitos reservados
    </footer>
  );
}
