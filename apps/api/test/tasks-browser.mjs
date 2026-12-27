import assert from "node:assert/strict";
import { selectOption } from "./action-plans-browser.mjs";

// Runs only inside the existing disposable browser/database harness.
export async function verifyTasks({
  command,
  evaluate,
  waitFor,
  click,
  recordAction,
  prisma,
}) {
  const owner = await prisma.authPrincipal.findUniqueOrThrow({
    where: { email: "browser-smoke@example.invalid" },
  });
  const plan = await prisma.actionPlan.findFirstOrThrow({
    where: { ownerId: owner.id, title: "Segunda etapa" },
  });
  const viewport = async (width, mobile) => {
    await command("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile,
    });
    await waitFor(`innerWidth === ${width}`);
  };
  const press = async (key, code) => {
    for (const type of ["keyDown", "keyUp"])
      await command("Input.dispatchKeyEvent", {
        type,
        key,
        code: key,
        windowsVirtualKeyCode: code,
        ...(key === "Enter" && type === "keyDown" ? { text: "\r" } : {}),
      });
  };
  const ready = () =>
    waitFor(
      "!document.querySelector('dialog:modal') && Boolean(document.querySelector('.cherry-tasks [aria-busy=false]')) && document.querySelector('[id^=new-task-button-]')?.disabled === false",
    );
  const type = (text) => command("Input.insertText", { text });
  const fits = async (label) =>
    assert.equal(
      await evaluate(
        "document.documentElement.scrollWidth <= innerWidth && (document.querySelector('dialog:modal')?.scrollWidth ?? 0) <= innerWidth",
      ),
      true,
      label,
    );
  const titles = () =>
    evaluate(
      "Array.from(document.querySelectorAll('.cherry-tasks .cherry-task-name')).map(item => item.textContent)",
    );

  await viewport(1200, false);
  await evaluate(
    "document.querySelector('[aria-label=\"Ver plano Segunda etapa\"]').click()",
  );
  await ready();
  assert.match(
    await evaluate("document.querySelector('.cherry-tasks').textContent"),
    /Nenhuma tarefa ainda/,
  );

  // Create with every field; Enter adds checklist items instead of submitting.
  const capture = async (title) => {
    await waitFor(
      "document.activeElement?.matches('.cherry-quick-capture input')",
    );
    await type(title);
  };
  await click("Nova tarefa");
  await capture("Marcar aula");
  await click("Mais detalhes");
  await waitFor(
    "document.activeElement?.id === 'task-title' && document.activeElement.value === 'Marcar aula'",
  );
  await evaluate("document.querySelector('#task-due').click()");
  await waitFor("Boolean(document.querySelector('#task-calendar'))");
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('#task-calendar .cherry-calendar-modes'))",
    ),
    false,
  );
  await evaluate(
    "document.querySelector('#task-calendar [aria-label=\"Próximo mês\"]').click()",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.cherry-calendar-clear').textContent",
    ),
    "Sem prazo",
  );
  const dueDay = await evaluate(
    "document.querySelector('#task-calendar [data-calendar-value]').dataset.calendarValue",
  );
  await evaluate(
    "document.querySelector('#task-calendar [data-calendar-value]').click()",
  );
  await evaluate("document.querySelector('#task-estimate').focus()");
  await type("15");
  await evaluate(
    "document.querySelector('input[name=task-priority][value=HIGH]').click()",
  );
  await click("Adicionar item");
  await waitFor("document.activeElement?.id.startsWith('task-checklist-')");
  await type("Comparar horários");
  await press("Enter", 13);
  await waitFor(
    "document.querySelectorAll('.cherry-task-checklist li').length === 2 && document.activeElement?.value === ''",
  );
  await type("Confirmar presença");
  await click("Salvar tarefa");
  await ready();
  assert.deepEqual(await titles(), ["Marcar aula"]);
  const row = await evaluate(
    "document.querySelector('.cherry-tasks [data-task-id]').textContent",
  );
  for (const text of ["A fazer", "15 min", "2 itens", "Alta"])
    assert.ok(row.includes(text), text);
  const load = () =>
    prisma.task.findFirstOrThrow({
      where: { ownerId: owner.id, actionPlanId: plan.id },
      include: {
        occurrences: true,
        checklist: { orderBy: { position: "asc" } },
      },
    });
  const created = await load();
  assert.equal(created.dueDate.toISOString().slice(0, 10), dueDay);
  assert.equal(created.occurrences.length, 1);
  assert.equal(created.occurrences[0].recurrenceKey, "single");
  assert.deepEqual(created.occurrences[0].dueDate, created.dueDate);

  // Editing reorders by button and keeps the identity of task, items and occurrence.
  await recordAction("Marcar aula", "Editar");
  await waitFor("Boolean(document.querySelector('dialog:modal #task-title'))");
  await evaluate(
    "document.querySelector('[aria-label=\"Mover Confirmar presença para cima\"]').click()",
  );
  await waitFor(
    "document.querySelector('.cherry-task-checklist input').value === 'Confirmar presença' && document.activeElement?.value === 'Confirmar presença'",
  );
  await evaluate(
    "document.querySelector('#task-title').focus(); document.querySelector('#task-title').select()",
  );
  await type("Marcar aula experimental");
  await click("Salvar tarefa");
  await ready();
  const edited = await load();
  assert.equal(edited.id, created.id);
  assert.equal(edited.title, "Marcar aula experimental");
  assert.equal(edited.occurrences[0].id, created.occurrences[0].id);
  assert.deepEqual(
    edited.checklist.map(({ id }) => id),
    created.checklist.map(({ id }) => id).reverse(),
  );

  // Reading happens beside the list, by keyboard, and returns to the task name.
  const openTask = async (title) => {
    await evaluate(
      `document.querySelector('[aria-label="Ver tarefa ${title}"]').click()`,
    );
    await waitFor("document.activeElement?.id === 'task-panel-title'");
  };
  const closePanel = async (title) => {
    await press("Escape", 27);
    await waitFor(
      `!document.querySelector('#task-panel') && document.activeElement?.getAttribute('aria-label') === 'Ver tarefa ${title}'`,
    );
  };
  await openTask("Marcar aula experimental");
  await waitFor(
    "document.querySelector('#task-panel .cherry-task-items')?.textContent === 'Confirmar presençaComparar horários'",
  );
  assert.equal(
    await evaluate("document.querySelector('.cherry-main').inert"),
    false,
  );
  await fits("task panel beside the list");
  await closePanel("Marcar aula experimental");

  // A stale form cannot overwrite a concurrent edit.
  await recordAction("Marcar aula experimental", "Editar");
  await waitFor("Boolean(document.querySelector('dialog:modal #task-title'))");
  await prisma.task.update({
    where: { id: created.id },
    data: { notes: "Edição externa", version: { increment: 1 } },
  });
  await click("Salvar tarefa");
  await waitFor(
    "document.querySelector('dialog:modal .cherry-conflict')?.textContent.includes('Edição externa')",
  );
  assert.equal((await load()).notes, "Edição externa");
  await click("Usar a versão atual");
  await waitFor(
    "document.querySelector('dialog:modal #task-notes')?.value === 'Edição externa' && !document.querySelector('.cherry-conflict')",
  );
  await click("Cancelar");
  await ready();

  // Archiving reviews future sessions, keeps them and can be undone by keyboard.
  const start = Date.now() + 5 * 86400000;
  const session = await prisma.session.create({
    data: {
      ownerId: owner.id,
      occurrenceId: created.occurrences[0].id,
      startAt: new Date(start),
      endAt: new Date(start + 1800000),
      timezone: "UTC",
    },
  });
  await recordAction("Marcar aula experimental", "Arquivar");
  await waitFor(
    "document.querySelector('#task-archive-description')?.textContent.includes('1 sessão')",
  );
  await click("Arquivar tarefa");
  await ready();
  assert.deepEqual(await titles(), []);
  assert.deepEqual(
    await prisma.session.findUniqueOrThrow({ where: { id: session.id } }),
    session,
  );
  await selectOption(command, `task-filter-${plan.id}`, "archived");
  await ready();
  assert.deepEqual(await titles(), ["Marcar aula experimental"]);
  await evaluate(
    "document.querySelector('[aria-label=\"Opções de Marcar aula experimental\"]').focus()",
  );
  await press("ArrowDown", 40);
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Editar Marcar aula experimental'",
  );
  await press("ArrowDown", 40);
  await press("Enter", 13);
  await waitFor(
    "document.querySelector('.cherry-tasks')?.textContent.includes('Nenhuma tarefa arquivada')",
  );
  assert.equal((await load()).archivedAt, null);
  await selectOption(command, `task-filter-${plan.id}`, "active");
  await ready();
  assert.deepEqual(await titles(), ["Marcar aula experimental"]);

  // Marking every item by keyboard keeps the task open; only the person completes it.
  const occurrence = () =>
    prisma.taskOccurrence.findUniqueOrThrow({
      where: { id: created.occurrences[0].id },
      include: {
        checklist: { where: { isDone: true } },
        transitions: { orderBy: { occurredAt: "asc" } },
      },
    });
  const chip = () =>
    evaluate(
      "document.querySelector('.cherry-tasks [data-task-id] .cherry-state').textContent",
    );
  const panelState = (text) =>
    waitFor(
      `document.querySelector('#task-panel .cherry-state')?.textContent === '${text}'`,
    );
  await openTask("Marcar aula experimental");
  for (const index of [0, 1]) {
    await evaluate(
      `document.querySelectorAll('.cherry-task-items input')[${index}].focus()`,
    );
    await press(" ", 32);
    await waitFor(
      `document.querySelectorAll('.cherry-task-items input')[${index}].checked && document.querySelector('.cherry-task-items').getAttribute('aria-busy') === 'false' && document.activeElement === document.querySelectorAll('.cherry-task-items input')[${index}]`,
    );
  }
  const marked = await occurrence();
  assert.equal(marked.checklist.length, 2);
  assert.equal(marked.status, "TODO");
  assert.equal(marked.transitions.length, 0);
  await click("Iniciar");
  await ready();
  assert.equal(await chip(), "Em andamento");
  await panelState("Em andamento");

  // Completing with reserved time asks first and leaves the session alone.
  await click("Concluir");
  await waitFor(
    "document.querySelector('#task-status-description')?.textContent.includes('1 sessão')",
  );
  assert.equal((await occurrence()).status, "IN_PROGRESS");
  await click("Concluir tarefa");
  await ready();
  assert.equal(await chip(), "Concluída");
  await panelState("Concluída");
  await closePanel("Marcar aula experimental");
  assert.deepEqual(
    await prisma.session.findUniqueOrThrow({ where: { id: session.id } }),
    session,
  );
  await selectOption(command, `task-status-filter-${plan.id}`, "TODO");
  await ready();
  assert.deepEqual(await titles(), []);
  await selectOption(command, `task-status-filter-${plan.id}`, "DONE");
  await ready();
  assert.deepEqual(await titles(), ["Marcar aula experimental"]);
  await openTask("Marcar aula experimental");
  assert.equal(
    await evaluate(
      "document.querySelector('#task-panel').textContent.includes('Conclusão') && Array.from(document.querySelectorAll('.cherry-task-items input')).every(item => item.checked && item.disabled)",
    ),
    true,
  );
  await click("Reabrir");
  await panelState("A fazer");
  await ready();
  assert.deepEqual(await titles(), []);
  await selectOption(command, `task-status-filter-${plan.id}`, "all");
  await ready();
  assert.equal(await chip(), "A fazer");
  const reopened = await occurrence();
  assert.equal(reopened.completedAt, null);
  assert.deepEqual(
    reopened.transitions.map(({ toStatus }) => toStatus),
    ["IN_PROGRESS", "DONE", "TODO"],
  );

  // The row control completes and reopens without opening the task.
  await evaluate(
    "document.querySelector('[aria-label=\"Fechar detalhe\"]').click()",
  );
  const toggle = (label) =>
    evaluate(
      `document.querySelector('[aria-label="${label} Marcar aula experimental"]').click()`,
    );
  await toggle("Concluir");
  await waitFor(
    "document.querySelector('#task-status-description')?.textContent.includes('1 sessão')",
  );
  await click("Concluir tarefa");
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Reabrir Marcar aula experimental'",
  );
  assert.equal((await occurrence()).status, "DONE");
  await toggle("Reabrir");
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Concluir Marcar aula experimental'",
  );
  assert.equal((await occurrence()).status, "TODO");

  // Inbox captures without a plan and stays usable on narrow screens.
  await viewport(390, true);
  await fits("plan screen at 390px");
  await selectNavigation(evaluate, "inbox");
  await waitFor("Boolean(document.querySelector('#planning-inbox'))");
  await ready();
  await click("Nova tarefa");
  await capture("Ideia solta");
  await fits("quick capture at 390px");
  await click("Mais detalhes");
  await waitFor("document.activeElement?.id === 'task-title'");
  await click("Adicionar item");
  await waitFor("document.activeElement?.id.startsWith('task-checklist-')");
  await type("Anotar detalhes");
  await fits("task form at 390px");
  await viewport(320, true);
  await fits("task form at 320px");
  await click("Salvar tarefa");
  await ready();
  assert.deepEqual(await titles(), ["Ideia solta"]);
  await fits("inbox at 320px");
  // On a phone the whole row opens the task; its state and menu stay apart.
  assert.deepEqual(
    await evaluate(`
      (() => {
        const row = document.querySelector('.cherry-task-row');
        row.scrollIntoView({ block: 'center' });
        const box = row.getBoundingClientRect();
        const at = (x, y) =>
          document.elementFromPoint(x, y)?.closest('button')?.className ?? '';
        const center = (selector) => {
          const target = row.querySelector(selector).getBoundingClientRect();
          return at(target.x + target.width / 2, target.y + target.height / 2);
        };
        return [
          at(box.x + box.width / 2, box.y + 3),
          at(box.x + box.width / 2, box.bottom - 3),
          center('.cherry-task-toggle'),
          center('.cherry-area-menu-trigger'),
        ];
      })()
    `),
    [
      "cherry-task-name",
      "cherry-task-name",
      "cherry-task-toggle",
      "cherry-area-menu-trigger",
    ],
  );
  const captured = await prisma.task.findFirstOrThrow({
    where: { ownerId: owner.id, title: "Ideia solta" },
    include: { occurrences: true },
  });
  assert.equal(captured.actionPlanId, null);
  assert.equal(captured.occurrences.length, 1);

  // Cancelling is confirmed, differs from archiving and can be undone.
  await openTask("Ideia solta");
  await fits("task details at 320px");
  assert.equal(
    await evaluate(
      "Array.from(document.querySelectorAll('.cherry-main, .cherry-tabs')).every(item => item.inert)",
    ),
    true,
  );
  await click("Cancelar tarefa");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #task-status-title'))",
  );
  await fits("status confirmation at 320px");
  await click("Voltar");
  await ready();
  assert.equal(await chip(), "A fazer");
  await click("Cancelar tarefa");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #task-status-title'))",
  );
  await click("Cancelar tarefa");
  await ready();
  assert.equal(await chip(), "Cancelada");
  const cancelled = await prisma.task.findUniqueOrThrow({
    where: { id: captured.id },
  });
  assert.equal(cancelled.archivedAt, null);
  await panelState("Cancelada");
  await click("Reabrir");
  await panelState("A fazer");
  await ready();
  assert.equal(await chip(), "A fazer");
  await closePanel("Ideia solta");

  // The quick capture keeps its text across screens and adds with Enter.
  await click("Nova tarefa");
  await capture("Captura rápida");
  await fits("quick capture at 320px");
  await press("Escape", 27);
  await selectNavigation(evaluate, "areas");
  await waitFor("!document.querySelector('#planning-inbox')");
  await selectNavigation(evaluate, "inbox");
  await click("Continuar rascunho");
  await waitFor(
    "document.querySelector('.cherry-quick-capture input')?.value === 'Captura rápida'",
  );
  await press("Enter", 13);
  await waitFor(
    "Boolean(document.querySelector('[aria-label=\"Ver tarefa Captura rápida\"]')) && document.activeElement === document.querySelector('.cherry-quick-capture input') && document.activeElement.value === ''",
  );
  assert.equal(
    await prisma.task.count({
      where: { ownerId: owner.id, title: "Captura rápida", actionPlanId: null },
    }),
    1,
  );
  assert.equal(
    await evaluate("document.querySelector('.cherry-main').inert"),
    false,
  );

  await selectNavigation(evaluate, "projects");
  await waitFor(
    "Boolean(document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]'))",
  );
  await evaluate(
    "document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]').click()",
  );
}

const selectNavigation = (evaluate, view) =>
  evaluate(
    `document.querySelector('.cherry-tabs [data-view=${view}]').click()`,
  );
