import { useEffect, useState } from "react";
import { Button } from "../../shared/ui/Button";
import { calendarPocStatus, startCalendarPoc } from "./calendar-poc-api";
import type { CalendarPocResult } from "./calendar-poc-api";

const resultMessages: Record<CalendarPocResult, string> = {
  passed:
    "Teste concluído: CRUD, disponibilidade, sincronização completa e incremental, repetição sem duplicatas e conflito de versão verificados. Recuperação de 410 simulado concluída. A agenda de teste foi removida.",
  failed:
    "Não foi possível completar o teste. Confira a configuração e tente novamente.",
  denied: "A autorização foi cancelada. Sua conta Cherry permanece conectada.",
  "cleanup-required":
    "Não foi possível confirmar a limpeza. Confira se existe uma agenda Cherry POC na conta Google de teste e remova-a manualmente.",
};

export function CalendarPoc({
  blocked,
  busy,
  onStart,
}: {
  blocked: boolean;
  busy: boolean;
  onStart: (action: () => Promise<void>) => void;
}) {
  const [status, setStatus] = useState<Awaited<
    ReturnType<typeof calendarPocStatus>
  > | null>(null);

  useEffect(() => {
    let active = true;
    void calendarPocStatus()
      .then((next) => {
        if (active) setStatus(next);
      })
      .catch(() => {
        // A local-only experimental capability must not block account access.
      });
    return () => {
      active = false;
    };
  }, []);

  if (!status?.enabled) return null;
  return (
    <section
      className="cherry-panel"
      id="calendar-poc"
      aria-labelledby="calendar-poc-title"
    >
      <p className="cherry-eyebrow cherry-muted">
        Foundation · Ambiente de teste
      </p>
      <h2 className="cherry-subheading" id="calendar-poc-title">
        Google Calendar
      </h2>
      <p>
        Teste a integração com uma conta Google de teste. Vamos solicitar
        autorização separada, criar uma agenda temporária, verificar
        disponibilidade, sincronização e prevenção de duplicatas, e remover os
        dados de teste.
      </p>
      <p className="cherry-muted">
        O erro 410 é simulado; a recuperação consulta a agenda de teste real.
        Sua agenda pessoal não será alterada. O teste não mantém uma conexão
        permanente; você pode revogar o acesso no Google depois. Entre novamente
        na Cherry antes de iniciar se a sessão tiver mais de cinco minutos.
      </p>
      {status.result && (
        <p
          role="status"
          className={`cherry-feedback${status.result === "passed" ? "" : " cherry-feedback--error"}`}
        >
          {resultMessages[status.result]}
        </p>
      )}
      <Button
        variant="secondary"
        blocked={blocked}
        busy={busy}
        onClick={() => onStart(startCalendarPoc)}
      >
        {status.result ? "Executar novo teste" : "Autorizar e executar teste"}
      </Button>
    </section>
  );
}
