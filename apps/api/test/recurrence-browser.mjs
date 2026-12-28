import assert from "node:assert/strict";
import { selectOption } from "./action-plans-browser.mjs";

// Runs only inside the existing disposable browser/database harness, starting
// and ending on the project page.
export async function verifyRecurrence({
  command,
  evaluate,
  waitFor,
  click,
  prisma,
}) {
  const owner = await prisma.authPrincipal.findUniqueOrThrow({
    where: { email: "browser-smoke@example.invalid" },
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
  const type = (text) => command("Input.insertText", { text });
  const go = (view) =>
    evaluate(
      `document.querySelector('.cherry-tabs [data-view=${view}]').click()`,
    );
  const ready = () =>
    waitFor(
      "!document.querySelector('dialog:modal') && Boolean(document.querySelector('.cherry-tasks [aria-busy=false]')) && document.querySelector('[id^=new-task-button-]')?.disabled === false",
    );
  const fits = async (label) =>
    assert.equal(
      await evaluate(
        "document.documentElement.scrollWidth <= innerWidth && (document.querySelector('dialog:modal')?.scrollWidth ?? 0) <= innerWidth",
      ),
      true,
      label,
    );
  const choose = (name, value) =>
    evaluate(
      `document.querySelector('input[name=${name}][value="${value}"]').click()`,
    );
  const fill = async (id, value) => {
    await evaluate(
      `document.querySelector('#${id}').focus(); document.querySelector('#${id}').select()`,
    );
    await type(value);
  };
  const row = "[data-task-id] .cherry-task-name";
  const names = () =>
    evaluate(
      `Array.from(document.querySelectorAll('${row}')).filter(item => item.textContent.startsWith('Revisar metas')).map(item => item.getAttribute('aria-label'))`,
    );

  await viewport(1200, false);
  await go("inbox");
  await ready();
  await click("Nova tarefa");
  await click("Mais detalhes");
  await waitFor("document.activeElement?.id === 'task-title'");
  await type("Revisar metas");
  await choose("task-recurrence", "MONTHLY");
  await waitFor("Boolean(document.querySelector('#task-month-day'))");
  assert.equal(
    await evaluate("Boolean(document.querySelector('#task-due'))"),
    false,
  );
  await fill("task-month-day", "31");
  await waitFor(
    "document.querySelector('dialog:modal').textContent.includes('Meses sem o dia 31 são pulados.')",
  );
  await viewport(320, true);
  await choose("task-recurrence", "WEEKLY");
  await waitFor(
    "document.querySelectorAll('input[name=task-weekday]').length === 7",
  );
  await fits("weekly recurrence form at 320px");
  await viewport(1200, false);
  await choose("task-recurrence", "DAILY");
  await click("Adicionar item");
  await waitFor("document.activeElement?.id.startsWith('task-checklist-')");
  await type("Ler anotações");
  await click("Salvar tarefa");
  await ready();

  const task = await prisma.task.findFirstOrThrow({
    where: { ownerId: owner.id, title: "Revisar metas" },
    include: {
      recurrence: true,
      occurrences: { orderBy: { plannedDate: "asc" } },
    },
  });
  assert.equal(
    task.recurrence.timezone,
    await evaluate("Intl.DateTimeFormat().resolvedOptions().timeZone"),
  );
  assert.equal(task.occurrences.length, 91);
  const [first] = await names();
  assert.equal((await names()).length, 1);

  // Completing from the row advances the series to the next date.
  await evaluate(
    `document.querySelector('[aria-label="${first.replace("Ver tarefa", "Concluir")}"]').click()`,
  );
  await waitFor(
    `Array.from(document.querySelectorAll('${row}')).some(item => item.textContent.startsWith('Revisar metas') && item.getAttribute('aria-label') !== ${JSON.stringify(first)}) && document.activeElement?.classList.contains('cherry-task-toggle')`,
  );
  await ready();
  const [second] = await names();

  // Any date opens from the panel, with a checklist of its own.
  await evaluate(`document.querySelector('[aria-label="${second}"]').click()`);
  await waitFor("document.activeElement?.id === 'task-panel-title'");
  await evaluate("document.querySelector('.cherry-task-items input').click()");
  await waitFor(
    "document.querySelector('.cherry-task-items input').checked && document.querySelector('.cherry-task-items').getAttribute('aria-busy') === 'false'",
  );
  await evaluate(
    "document.querySelector('.cherry-task-dates [data-side=forward]').click()",
  );
  await waitFor(
    "document.querySelector('.cherry-task-items input')?.checked === false && document.activeElement?.id === 'task-panel-title'",
  );
  await click("Cancelar esta data");
  await waitFor(
    "document.querySelector('#task-status-description')?.textContent.includes('as outras continuam')",
  );
  await click("Cancelar esta data");
  await ready();
  assert.deepEqual(await names(), [second]);
  const states = await prisma.taskOccurrence.findMany({
    where: { taskId: task.id },
    orderBy: { plannedDate: "asc" },
    take: 4,
    include: { checklist: { where: { isDone: true } } },
  });
  assert.deepEqual(
    states.map(({ status, checklist }) => [status, checklist.length]),
    [
      ["DONE", 0],
      ["TODO", 1],
      ["CANCELLED", 0],
      ["TODO", 0],
    ],
  );

  await viewport(320, true);
  await fits("recurring task panel at 320px");
  await evaluate(
    "document.querySelector('[aria-label=\"Fechar detalhe\"]').click()",
  );
  await waitFor("!document.querySelector('#task-panel')");
  await fits("recurring task list at 320px");
  await selectOption(command, "task-status-filter-inbox", "DONE");
  await ready();
  assert.deepEqual(await names(), [first]);

  await go("projects");
  await waitFor(
    "Boolean(document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]'))",
  );
  await evaluate(
    "document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]').click()",
  );
}
