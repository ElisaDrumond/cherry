import assert from "node:assert/strict";

// Values travel as protocol arguments, never as part of the evaluated code.
export async function selectOption(command, id, value) {
  const page = await command("Runtime.evaluate", {
    expression: "globalThis",
  });
  const result = await command("Runtime.callFunctionOn", {
    objectId: page.result.objectId,
    functionDeclaration:
      "function (id, value) { const field = document.getElementById(id); field.value = value; field.dispatchEvent(new Event('change', { bubbles: true })); }",
    arguments: [{ value: id }, { value }],
  });
  assert.equal(result.exceptionDetails, undefined, "Browser selection failed");
}

// Runs only inside the existing disposable browser/database harness.
export async function verifyActionPlans({
  command,
  evaluate,
  waitFor,
  click,
  recordAction,
  prisma,
  reauthenticate,
}) {
  const owner = await prisma.authPrincipal.findUniqueOrThrow({
    where: { email: "browser-smoke@example.invalid" },
  });
  const project = await prisma.project.findFirstOrThrow({
    where: { ownerId: owner.id, title: "Projeto de teste" },
  });
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor(
    "document.querySelector('#project-action-plans')?.textContent.includes('primeiro plano')",
  );
  assert.equal(
    await evaluate(
      "Array.from(document.querySelectorAll('.cherry-sidebar a,.cherry-sidebar button')).some(item => item.textContent === 'Planos de ação')",
    ),
    false,
  );
  async function create(name) {
    await click("Novo plano");
    await waitFor("document.activeElement?.id === 'plan-name'");
    await command("Input.insertText", { text: name });
  }
  const select = (id, value) => selectOption(command, id, value);
  const choose = async (name, value) => {
    const option = `document.querySelector('input[name=${name}][value=${value}]')`;
    await waitFor(`Boolean(${option})`);
    await evaluate(`${option}.click()`);
  };
  const titles = () =>
    evaluate(
      "Array.from(document.querySelectorAll('.cherry-plan-name')).map(item => item.textContent)",
    );
  const listReady = () =>
    waitFor(
      "!document.querySelector('#project-action-plans [aria-busy=true]') && document.querySelector('#new-plan-button')?.disabled === false",
    );
  await create("Plano de estudo");
  await evaluate("document.querySelector('#plan-start').click()");
  await waitFor("Boolean(document.querySelector('#plan-calendar'))");
  // Plans explicitly accept historical civil dates; projects keep their own restriction.
  const year = Number(
    await evaluate(
      "document.querySelector('#plan-calendar').dataset.calendarYear",
    ),
  );
  const pastYear = new Date().getUTCFullYear() - 1;
  for (let cursor = year; cursor > pastYear; cursor--)
    await evaluate(
      "document.querySelector('#plan-calendar [aria-label=\"Ano anterior\"]').click()",
    );
  const pastMonth = `${pastYear}-02`;
  await waitFor(
    `Boolean(document.querySelector('#plan-calendar [data-calendar-value="${pastMonth}"]:not(:disabled)'))`,
  );
  await evaluate(
    `document.querySelector('#plan-calendar [data-calendar-value="${pastMonth}"]').click()`,
  );
  await click("Salvar plano");
  await listReady();
  await waitFor(
    "document.querySelector('.cherry-plan-name')?.textContent === 'Plano de estudo'",
  );
  let plan = await prisma.actionPlan.findFirstOrThrow({
    where: { projectId: project.id, title: "Plano de estudo" },
  });
  assert.equal(plan.startPrecision, "MONTH");
  assert.equal(plan.startDate.toISOString().slice(0, 7), pastMonth);
  await recordAction("Plano de estudo", "Editar");
  await waitFor("Boolean(document.querySelector('dialog:modal #plan-name'))");
  assert.match(
    await evaluate("document.querySelector('#plan-start').textContent"),
    new RegExp(String(pastYear)),
  );
  await evaluate("document.querySelector('#plan-due').click()");
  await waitFor("Boolean(document.querySelector('#plan-calendar'))");
  await evaluate(
    "Array.from(document.querySelectorAll('#plan-calendar button')).find(item => item.textContent === 'Dia exato').click()",
  );
  await waitFor(
    "Boolean(document.querySelector('#plan-calendar .cherry-calendar-grid[data-mode=day]'))",
  );
  const dueDay = await evaluate(
    "document.querySelector('#plan-calendar [data-calendar-value]:not(:disabled)').dataset.calendarValue",
  );
  await evaluate(
    `document.querySelector('#plan-calendar [data-calendar-value="${dueDay}"]').click()`,
  );
  await evaluate("document.querySelector('#plan-description').focus()");
  await command("Input.insertText", { text: "Etapas do estudo" });
  await click("Salvar plano");
  await listReady();
  plan = await prisma.actionPlan.findUniqueOrThrow({ where: { id: plan.id } });
  assert.equal(plan.duePrecision, "DAY");
  assert.equal(plan.dueDate.toISOString().slice(0, 10), dueDay);
  await evaluate(
    "document.querySelector('[aria-label=\"Ver plano Plano de estudo\"]').click()",
  );
  await waitFor(
    "document.querySelector('#action-plan-detail')?.textContent.includes('Etapas do estudo')",
  );
  // The plan has its own screen: title and focus follow, and the project stays behind.
  await waitFor(
    "document.activeElement?.id === 'planning-projects-title' && document.activeElement.textContent === 'Plano de estudo'",
  );
  assert.equal(
    await evaluate("document.querySelector('.cherry-back').textContent"),
    "Voltar para Projeto de teste",
  );
  await recordAction("Plano de estudo", "Editar");
  await waitFor("Boolean(document.querySelector('dialog:modal #plan-name'))");
  await evaluate("document.querySelector('#plan-description').focus()");
  await command("Input.insertText", { text: "Revisto: " });
  await click("Salvar plano");
  await waitFor(
    "!document.querySelector('dialog:modal') && document.querySelector('#action-plan-detail')?.textContent.includes('Revisto: ')",
  );
  await click("Voltar para Projeto de teste");
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Ver plano Plano de estudo'",
  );
  await create("Segunda etapa");
  await click("Salvar plano");
  await listReady();
  assert.deepEqual(await titles(), ["Plano de estudo", "Segunda etapa"]);
  // Actual hover geometry and real pointer events, scoped to the new plan rows.
  await evaluate(
    "document.querySelector('[aria-label=\"Reordenar Segunda etapa\"]').scrollIntoView({ block: 'center' }); document.activeElement?.blur()",
  );
  await command("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
  if (
    await evaluate("matchMedia('(hover: hover) and (pointer: fine)').matches")
  )
    await waitFor(
      "getComputedStyle(document.querySelector('.cherry-plan .cherry-area-menu-trigger')).opacity === '0'",
    );
  const points = await evaluate(
    `(() => { const from = document.querySelector('[aria-label="Reordenar Segunda etapa"]').getBoundingClientRect(); const to = document.querySelector('.cherry-plan').getBoundingClientRect(); return { x: from.x + from.width / 2, y: from.y + from.height / 2, tx: to.x + 22, ty: to.y + to.height / 4 }; })()`,
  );
  await command("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: points.tx,
    y: points.ty,
  });
  await waitFor(
    "getComputedStyle(document.querySelector('.cherry-plan .cherry-area-menu-trigger')).opacity === '1'",
  );
  await command("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: points.x,
    y: points.y,
  });
  await command("Input.dispatchMouseEvent", {
    type: "mousePressed",
    button: "left",
    buttons: 1,
    clickCount: 1,
    x: points.x,
    y: points.y,
  });
  await waitFor(
    "Boolean(document.querySelector('.cherry-plan[data-dragging]'))",
  );
  await command("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    button: "left",
    buttons: 1,
    x: points.tx,
    y: points.ty,
  });
  await waitFor(
    "Boolean(document.querySelector('.cherry-plan[data-drop=before]'))",
  );
  await command("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    button: "left",
    buttons: 0,
    clickCount: 1,
    x: points.tx,
    y: points.ty,
  });
  await listReady();
  assert.deepEqual(await titles(), ["Segunda etapa", "Plano de estudo"]);
  await evaluate(
    "document.querySelector('[aria-label=\"Reordenar Segunda etapa\"]').focus()",
  );
  await command("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ArrowDown",
    code: "ArrowDown",
    windowsVirtualKeyCode: 40,
  });
  await command("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "ArrowDown",
    code: "ArrowDown",
    windowsVirtualKeyCode: 40,
  });
  await listReady();
  assert.deepEqual(await titles(), ["Plano de estudo", "Segunda etapa"]);
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Reordenar Segunda etapa'",
  );
  // The menu moves a plan without dragging and keeps focus on its row.
  await recordAction("Segunda etapa", "Mover", "para cima");
  await listReady();
  assert.deepEqual(await titles(), ["Segunda etapa", "Plano de estudo"]);
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Opções de Segunda etapa'",
  );
  await recordAction("Segunda etapa", "Mover", "para baixo");
  await listReady();
  assert.deepEqual(await titles(), ["Plano de estudo", "Segunda etapa"]);
  // Expanding shows the tasks in place; collapsing hides them again.
  const expanded = `document.querySelector('#plan-tasks-${plan.id}')`;
  await evaluate(`document.querySelector('#plan-toggle-${plan.id}').click()`);
  await waitFor(
    `${expanded}?.textContent.includes('Nenhuma tarefa neste plano ainda.')`,
  );
  await click("Expandir tudo");
  await waitFor(
    "document.querySelectorAll('.cherry-plan-tasks:not([hidden])').length === 2",
  );
  await click("Recolher tudo");
  await waitFor(`${expanded}.hidden`);
  // Keyboard menu opens, cycles and returns focus with Escape.
  await evaluate(
    "document.querySelector('[aria-label=\"Opções de Plano de estudo\"]').focus()",
  );
  await command("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ArrowDown",
    code: "ArrowDown",
    windowsVirtualKeyCode: 40,
  });
  await command("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "ArrowDown",
    code: "ArrowDown",
    windowsVirtualKeyCode: 40,
  });
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Mover Plano de estudo para baixo'",
  );
  assert.equal(
    await evaluate(
      "Array.from(document.querySelectorAll('[id^=plan-menu-] [role=menuitem]')).some(item => item.textContent === 'Excluir')",
    ),
    true,
  );
  await command("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await command("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Opções de Plano de estudo'",
  );
  // A concurrent editor wins; the modal cannot silently overwrite it.
  await recordAction("Plano de estudo", "Editar");
  await waitFor("Boolean(document.querySelector('#plan-name'))");
  await evaluate("document.querySelector('#plan-description').focus()");
  await command("Input.insertText", { text: "Escrita com o form aberto. " });
  const mine = await evaluate(
    "document.querySelector('#plan-description').value.trim()",
  );
  assert.equal(
    await evaluate(`
      fetch('/api/v1/plans/${plan.id}')
        .then(response => response.json())
        .then(({ version }) => fetch('/api/v1/plans/${plan.id}', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version, title: 'Estudo atualizado externamente' }),
        }))
        .then(response => response.status)
    `),
    200,
  );
  await click("Salvar plano");
  await waitFor(
    "document.activeElement?.id === 'edit-conflict-title' && document.querySelector('dialog:modal .cherry-conflict').textContent.includes('Estudo atualizado externamente')",
  );
  const refused = await prisma.actionPlan.findUniqueOrThrow({
    where: { id: plan.id },
  });
  assert.equal(refused.title, "Estudo atualizado externamente");
  assert.notEqual(refused.description, mine);
  // Only the field changed here replaces the version saved elsewhere.
  await click("Salvar minhas alterações");
  await listReady();
  const merged = await prisma.actionPlan.findUniqueOrThrow({
    where: { id: plan.id },
  });
  assert.equal(merged.title, "Estudo atualizado externamente");
  assert.equal(merged.description, mine);
  await recordAction("Estudo atualizado externamente", "Editar");
  await waitFor("Boolean(document.querySelector('#plan-name'))");
  await evaluate(
    "document.querySelector('#plan-name').focus(); document.querySelector('#plan-name').select()",
  );
  await command("Input.insertText", { text: "Plano de estudo" });
  await click("Salvar plano");
  await listReady();
  // Existing history is fixture data, not a new task/scheduling feature.
  const task = await prisma.task.create({
    data: {
      ownerId: owner.id,
      actionPlanId: plan.id,
      title: "Existing plan history",
    },
  });
  const occurrence = await prisma.taskOccurrence.create({
    data: { ownerId: owner.id, taskId: task.id, recurrenceKey: "single" },
  });
  const start = Date.now() + 86400000;
  const session = await prisma.session.create({
    data: {
      ownerId: owner.id,
      occurrenceId: occurrence.id,
      startAt: new Date(start),
      endAt: new Date(start + 1800000),
      timezone: "UTC",
    },
  });
  await recordAction("Plano de estudo", "Arquivar");
  await waitFor(
    "document.querySelector('#plan-transition-description')?.textContent.includes('1 sessão')",
  );
  const secondSession = await prisma.session.create({
    data: {
      ownerId: owner.id,
      occurrenceId: occurrence.id,
      startAt: new Date(start + 3600000),
      endAt: new Date(start + 5400000),
      timezone: "UTC",
    },
  });
  await click("Arquivar plano");
  await waitFor(
    "document.querySelector('dialog:modal [role=alert]')?.textContent.includes('impacto')",
  );
  await click("Atualizar revisão");
  await waitFor(
    "document.querySelector('#plan-transition-description')?.textContent.includes('2 sessão')",
  );
  await click("Arquivar plano");
  await listReady();
  assert.deepEqual(await titles(), ["Segunda etapa"]);
  assert.deepEqual(
    await prisma.session.findUniqueOrThrow({ where: { id: session.id } }),
    session,
  );
  assert.deepEqual(
    await prisma.session.findUniqueOrThrow({ where: { id: secondSession.id } }),
    secondSession,
  );
  assert.deepEqual(
    await prisma.task.findUniqueOrThrow({ where: { id: task.id } }),
    task,
  );
  await select("plan-filter", "ARCHIVED");
  await waitFor(
    "document.querySelector('.cherry-plan-name')?.textContent === 'Plano de estudo'",
  );
  await recordAction("Plano de estudo", "Restaurar");
  await waitFor(
    "Boolean(document.querySelector('input[name=restore-plan-status]'))",
  );
  assert.equal(
    await evaluate(
      "Array.from(document.querySelectorAll('dialog:modal button')).find(button => button.textContent === 'Restaurar plano').disabled",
    ),
    true,
  );
  await choose("restore-plan-status", "PAUSED");
  await click("Restaurar plano");
  await waitFor(
    "document.querySelector('#project-action-plans')?.textContent.includes('Nenhum plano arquivado')",
  );
  await select("plan-filter", "current");
  await listReady();
  assert.deepEqual(await titles(), ["Segunda etapa", "Plano de estudo"]);
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.cherry-plan')[1].querySelector('.cherry-state').textContent",
    ),
    "Pausado",
  );
  // Deletion is explicit, cancellable and never removes a plan with tasks.
  await create("Plano descartável");
  await click("Salvar plano");
  await listReady();
  const disposable = await prisma.actionPlan.findFirstOrThrow({
    where: { projectId: project.id, title: "Plano descartável" },
  });
  await recordAction("Plano descartável", "Excluir");
  await waitFor(
    "document.querySelector('dialog:modal #plan-delete-title')?.textContent === 'Excluir Plano descartável?'",
  );
  await click("Cancelar");
  await waitFor("!document.querySelector('dialog:modal')");
  assert.equal(
    await prisma.actionPlan.count({ where: { id: disposable.id } }),
    1,
  );
  await recordAction("Plano descartável", "Excluir");
  await waitFor("Boolean(document.querySelector('#plan-delete-title'))");
  await click("Excluir plano");
  await waitFor("!document.querySelector('dialog:modal')");
  await listReady();
  assert.deepEqual(await titles(), ["Segunda etapa", "Plano de estudo"]);
  assert.equal(
    await prisma.actionPlan.count({ where: { id: disposable.id } }),
    0,
  );
  await recordAction("Plano de estudo", "Excluir");
  await waitFor("Boolean(document.querySelector('#plan-delete-title'))");
  await click("Excluir plano");
  await waitFor(
    "document.querySelector('dialog:modal [role=alert]')?.textContent.includes('tarefas vinculadas')",
  );
  assert.equal(await prisma.actionPlan.count({ where: { id: plan.id } }), 1);
  assert.equal(await prisma.task.count({ where: { id: task.id } }), 1);
  await click("Cancelar");
  await listReady();
  // A saved plan stays saved when only the following project refresh fails.
  await create("Plano confirmado");
  await evaluate(
    `window.plansOriginalFetch = window.fetch; window.plansSaved = false; window.fetch = async (input, options) => { const method = options?.method ?? 'GET'; if (window.plansSaved && method === 'GET' && String(input).endsWith('/projects/${project.id}')) throw new TypeError('Controlled refresh failure'); const response = await window.plansOriginalFetch(input, options); if (method === 'POST' && String(input).endsWith('/plans')) window.plansSaved = response.ok; return response; };`,
  );
  await click("Salvar plano");
  await waitFor(
    "Array.from(document.querySelectorAll('.cherry-snackbar[data-visible]')).some(item => item.textContent.includes('Plano criado, mas não foi possível atualizar a tela.'))",
  );
  await waitFor(
    "Array.from(document.querySelectorAll('#planning-projects [role=alert]')).some(item => item.textContent.includes('Não foi possível carregar este projeto.'))",
  );
  await waitFor("document.activeElement?.id === 'planning-projects-title'");
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('dialog:modal, #project-action-plans'))",
    ),
    false,
  );
  await evaluate(
    "window.fetch = window.plansOriginalFetch; delete window.plansOriginalFetch; delete window.plansSaved",
  );
  await click("Tentar novamente");
  await listReady();
  assert.deepEqual(await titles(), [
    "Segunda etapa",
    "Plano de estudo",
    "Plano confirmado",
  ]);
  assert.equal(
    await prisma.actionPlan.count({
      where: { projectId: project.id, title: "Plano confirmado" },
    }),
    1,
  );
  await recordAction("Plano confirmado", "Excluir");
  await waitFor("Boolean(document.querySelector('#plan-delete-title'))");
  await click("Excluir plano");
  await waitFor("!document.querySelector('dialog:modal')");
  await listReady();
  // Pagination and keyboard movement across page boundaries use the same versions.
  const max = await prisma.actionPlan.aggregate({
    where: { projectId: project.id },
    _max: { position: true },
  });
  await prisma.actionPlan.createMany({
    data: Array.from({ length: 25 }, (_, index) => ({
      ownerId: owner.id,
      projectId: project.id,
      title: `Etapa paginada ${String(index + 1).padStart(2, "0")}`,
      position: max._max.position + index + 1,
    })),
  });
  await select("plan-filter", "ARCHIVED");
  await waitFor(
    "document.querySelector('#project-action-plans')?.textContent.includes('Nenhum plano arquivado')",
  );
  await select("plan-filter", "current");
  await listReady();
  assert.equal((await titles()).length, 25);
  await evaluate(
    "Array.from(document.querySelectorAll('#project-action-plans button')).find(button => button.textContent === 'Próxima').click()",
  );
  await listReady();
  assert.deepEqual(await titles(), ["Etapa paginada 24", "Etapa paginada 25"]);
  await evaluate(
    "document.querySelector('[aria-label=\"Reordenar Etapa paginada 24\"]').focus()",
  );
  await command("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ArrowUp",
    code: "ArrowUp",
    windowsVirtualKeyCode: 38,
  });
  await command("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "ArrowUp",
    code: "ArrowUp",
    windowsVirtualKeyCode: 38,
  });
  await listReady();
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Reordenar Etapa paginada 24'",
  );
  assert.equal((await titles()).at(-1), "Etapa paginada 24");
  // Real touch media keeps the contextual menu available on a narrow viewport.
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await command("Emulation.setTouchEmulationEnabled", { enabled: true });
  await evaluate(
    "document.querySelector('[aria-label=\"Opções de Segunda etapa\"]').scrollIntoView({ block: 'center' })",
  );
  await waitFor(
    "getComputedStyle(document.querySelector('.cherry-plan .cherry-area-menu-trigger')).opacity === '1'",
  );
  assert.equal(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    true,
  );
  await recordAction("Segunda etapa", "Editar");
  await waitFor("Boolean(document.querySelector('dialog:modal #plan-name'))");
  assert.equal(
    await evaluate(
      "document.querySelector('dialog:modal').getBoundingClientRect().width <= innerWidth",
    ),
    true,
  );
  await click("Cancelar");
  // A project archived elsewhere cannot be mutated by a stale open plan form.
  await recordAction("Segunda etapa", "Editar");
  await waitFor("Boolean(document.querySelector('#plan-name'))");
  await prisma.project.update({
    where: { id: project.id },
    data: { status: "ARCHIVED", version: { increment: 1 } },
  });
  await click("Salvar plano");
  await waitFor(
    "document.querySelector('dialog:modal')?.textContent.includes('O projeto foi arquivado')",
  );
  await click("Fechar");
  await waitFor(
    "document.querySelector('#new-plan-button')?.disabled === true",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('#project-action-plans .cherry-area-menu-trigger, #project-action-plans .cherry-area-handle').length",
    ),
    0,
  );
  await evaluate(
    "document.querySelector('[aria-label=\"Ver plano Segunda etapa\"]').click()",
  );
  await waitFor("Boolean(document.querySelector('#action-plan-detail'))");
  await waitFor(
    "Boolean(document.querySelector('.cherry-tasks [aria-busy=false]'))",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('#planning-projects .cherry-area-menu-trigger').length",
    ),
    0,
  );
  assert.equal(
    await evaluate("document.querySelector('[id^=new-task-button-]').disabled"),
    true,
  );
  await click("Voltar para Projeto de teste");
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Ver plano Segunda etapa'",
  );
  await recordAction("Projeto de teste", "Restaurar");
  await choose("restore-project-status", "PAUSED");
  await click("Restaurar projeto");
  await listReady();
  // Recover from an unavailable list without keeping stale content as current.
  await evaluate(
    `window.plansOriginalFetch = window.fetch; window.fetch = async (input, ...options) => { if (String(input).includes('/plans?')) throw new TypeError('Controlled list failure'); return window.plansOriginalFetch(input, ...options); };`,
  );
  await select("plan-filter", "ARCHIVED");
  await waitFor(
    "Array.from(document.querySelectorAll('#project-action-plans [role=alert]')).some(item => item.textContent.includes('carregar os planos'))",
  );
  await evaluate(
    "window.fetch = window.plansOriginalFetch; delete window.plansOriginalFetch",
  );
  await evaluate(
    "Array.from(document.querySelectorAll('#project-action-plans button')).find(button => button.textContent === 'Tentar novamente').click()",
  );
  await waitFor(
    "document.querySelector('#project-action-plans')?.textContent.includes('Nenhum plano arquivado')",
  );
  await select("plan-filter", "current");
  await listReady();
  // An API 401 must invoke the same ended-session flow as other modules.
  await evaluate(
    `window.plansOriginalFetch = window.fetch; window.fetch = async (input, ...options) => String(input).includes('/plans?') ? new Response(null, { status: 401 }) : window.plansOriginalFetch(input, ...options);`,
  );
  await select("plan-filter", "ARCHIVED");
  await waitFor(
    "document.body.textContent.includes('Sua sessão foi encerrada.')",
  );
  await evaluate(
    "window.fetch = window.plansOriginalFetch; delete window.plansOriginalFetch",
  );
  await reauthenticate();
  await listReady();
  assert.deepEqual((await titles()).slice(0, 2), [
    "Segunda etapa",
    "Plano de estudo",
  ]);
  await command("Emulation.setTouchEmulationEnabled", { enabled: false });
  await command("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await waitFor("innerWidth === 320");
  assert.equal(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    true,
  );
}
