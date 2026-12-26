const state = {
  expr: "(A AND B) OR NOT C",
  vars: [],
  ast: null,
  subExprs: [],
  rows: [],
  activeIndex: -1,
  timer: null,
  speedMs: 1000,
};

const exprInput = document.getElementById("expr-input");
const statusBox = document.getElementById("status-box");
const rowSummary = document.getElementById("row-summary");
const speedRange = document.getElementById("speed-range");
const speedVal = document.getElementById("speed-val");
const tableEl = document.getElementById("truth-table");

// --- 1. Tokenizador ---
function tokenize(raw) {
  const normalized = raw
    .toUpperCase()
    .replace(/¬/g, " NOT ")
    .replace(/·|\*/g, " AND ")
    .replace(/\+/g, " OR ")
    .replace(/\(/g, " ( ")
    .replace(/\)/g, " ) ");

  const parts = normalized.trim().split(/\s+/).filter(Boolean);
  const tokens = [];

  for (const p of parts) {
    if (["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"].includes(p)) {
      tokens.push({ type: "OP", value: p });
    } else if (p === "(" || p === ")") {
      tokens.push({ type: p });
    } else if (/^[A-Z]$/.test(p)) {
      tokens.push({ type: "VAR", value: p });
    } else {
      throw new Error(`Token no válido: "${p}"`);
    }
  }
  return tokens;
}

// --- 2. Shunting Yard -> AST ---
const PRECEDENCE = { NOT: 4, NAND: 3, NOR: 3, AND: 3, XOR: 2, XNOR: 2, OR: 1 };
const UNARY = new Set(["NOT"]);

function buildAST(tokens) {
  const output = [];
  const ops = [];

  const popOp = () => {
    const op = ops.pop();
    if (UNARY.has(op.value)) {
      const operand = output.pop();
      if (!operand) throw new Error(`Falta operando para ${op.value}`);
      output.push({
        type: "UNARY",
        op: op.value,
        left: operand,
        label: `${op.value} ${operand.label}`,
      });
    } else {
      const right = output.pop();
      const left = output.pop();
      if (!left || !right) throw new Error(`Faltan operandos para ${op.value}`);
      output.push({
        type: "BINARY",
        op: op.value,
        left,
        right,
        label: `(${left.label} ${op.value} ${right.label})`,
      });
    }
  };

  for (const t of tokens) {
    if (t.type === "VAR") {
      output.push({ type: "VAR", name: t.value, label: t.value });
    } else if (t.type === "OP") {
      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top.type !== "OP") break;
        const shouldPop = UNARY.has(t.value)
          ? PRECEDENCE[top.value] > PRECEDENCE[t.value]
          : PRECEDENCE[top.value] >= PRECEDENCE[t.value];
        if (!shouldPop) break;
        popOp();
      }
      ops.push(t);
    } else if (t.type === "(") {
      ops.push(t);
    } else if (t.type === ")") {
      while (ops.length && ops[ops.length - 1].type !== "(") {
        popOp();
      }
      if (!ops.length) throw new Error("Paréntesis ')' sin abrir.");
      ops.pop();
    }
  }

  while (ops.length) {
    if (ops[ops.length - 1].type === "(") throw new Error("Paréntesis '(' sin cerrar.");
    popOp();
  }

  if (output.length !== 1) throw new Error("Expresión incompleta o mal formada.");
  return output[0];
}

function evalGate(op, a, b = 0) {
  switch (op) {
    case "NOT": return a ? 0 : 1;
    case "AND": return a && b ? 1 : 0;
    case "OR": return a || b ? 1 : 0;
    case "NAND": return !(a && b) ? 1 : 0;
    case "NOR": return !(a || b) ? 1 : 0;
    case "XOR": return a !== b ? 1 : 0;
    case "XNOR": return a === b ? 1 : 0;
    default: throw new Error(`Compuerta no soportada: ${op}`);
  }
}

function collectSubExprs(node, acc = []) {
  if (node.type !== "VAR" && !acc.includes(node.label)) {
    acc.push(node.label);
  }
  if (node.left) collectSubExprs(node.left, acc);
  if (node.right) collectSubExprs(node.right, acc);
  return acc;
}

function evalNode(node, env, steps) {
  if (node.type === "VAR") return env[node.name];
  if (node.type === "UNARY") {
    const val = evalGate(node.op, evalNode(node.left, env, steps));
    steps[node.label] = val;
    return val;
  }
  const l = evalNode(node.left, env, steps);
  const r = evalNode(node.right, env, steps);
  const val = evalGate(node.op, l, r);
  steps[node.label] = val;
  return val;
}

function buildTruthTable(ast) {
  const vars = Array.from(
    new Set(
      (function getVars(n, list = []) {
        if (n.type === "VAR") list.push(n.name);
        if (n.left) getVars(n.left, list);
        if (n.right) getVars(n.right, list);
        return list;
      })(ast)
    )
  ).sort();

  if (vars.length === 0) throw new Error("Agrega al menos una variable (A, B, C...).");
  if (vars.length > 5) throw new Error("Máximo recomendado: 5 variables para mantener legibilidad.");

  const subExprs = collectSubExprs(ast);
  const total = 1 << vars.length;
  const rows = [];

  for (let i = 0; i < total; i++) {
    const env = {};
    vars.forEach((v, idx) => {
      env[v] = (i >> (vars.length - 1 - idx)) & 1;
    });
    const steps = {};
    const output = evalNode(ast, env, steps);
    rows.push({ index: i, env, steps, output });
  }

  return { vars, subExprs, rows };
}

function renderTable() {
  if (!tableEl) return;
  const thead = tableEl.querySelector("thead");
  const tbody = tableEl.querySelector("tbody");

  const cols = [...state.vars, ...state.subExprs];
  thead.innerHTML = `<tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr>`;

  tbody.innerHTML = state.rows
    .map((row, idx) => {
      const cells = [
        ...state.vars.map((v) => `<td>${row.env[v]}</td>`),
        ...state.subExprs.map((expr) => `<td>${row.steps[expr]}</td>`),
      ];
      return `<tr data-row="${idx}">${cells.join("")}</tr>`;
    })
    .join("");

  tbody.querySelectorAll("tr").forEach((tr) => {
    tr.addEventListener("click", () => setActiveRow(Number(tr.dataset.row)));
  });
}

function setActiveRow(idx) {
  if (!state.rows.length) return;
  state.activeIndex = ((idx % state.rows.length) + state.rows.length) % state.rows.length;
  const row = state.rows[state.activeIndex];

  tableEl?.querySelectorAll("tbody tr").forEach((tr, i) => {
    tr.classList.toggle("active-row", i === state.activeIndex);
  });

  const envText = state.vars.map((v) => `${v}=${row.env[v]}`).join(", ");
  if (rowSummary) {
    rowSummary.textContent = `Paso ${state.activeIndex + 1} de ${state.rows.length} | ${envText} → F=${row.output}`;
  }
}

function stopAnimation() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

// --- 3. Eventos UI ---
document.querySelectorAll("#fast-input button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const token = btn.dataset.token;
    const current = exprInput.value.trim();
    exprInput.value = `${current} ${token}`.trim();
    exprInput.focus();
  });
});

speedRange?.addEventListener("input", () => {
  const seconds = Number(speedRange.value);
  state.speedMs = seconds * 1000;
  if (speedVal) speedVal.textContent = `${seconds.toFixed(1)} s`;
  if (state.timer) {
    stopAnimation();
    startAnimation();
  }
});

function startAnimation() {
  if (!state.rows.length || state.timer) return;
  if (state.activeIndex < 0) setActiveRow(0);
  state.timer = setInterval(() => {
    setActiveRow(state.activeIndex + 1);
  }, state.speedMs);
}

document.getElementById("btn-generate")?.addEventListener("click", () => {
  stopAnimation();
  try {
    const expr = exprInput.value.trim();
    if (!expr) throw new Error("Escribe una expresión booleana.");
    const tokens = tokenize(expr);
    const ast = buildAST(tokens);
    const { vars, subExprs, rows } = buildTruthTable(ast);

    state.expr = expr;
    state.ast = ast;
    state.vars = vars;
    state.subExprs = subExprs;
    state.rows = rows;

    renderTable();
    setActiveRow(0);
    statusBox.textContent = `OK: ${vars.length} variables, ${rows.length} filas generadas.`;
  } catch (err) {
    statusBox.textContent = `Error: ${err.message}`;
  }
});

document.getElementById("btn-play")?.addEventListener("click", startAnimation);
document.getElementById("btn-pause")?.addEventListener("click", stopAnimation);
document.getElementById("btn-next")?.addEventListener("click", () => {
  stopAnimation();
  setActiveRow(state.activeIndex + 1);
});