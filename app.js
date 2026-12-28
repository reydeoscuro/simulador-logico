// Simulador de lógica combinacional. Sin dependencias externas.
const MAX_VARIABLES = 5;
const MAX_GATES = 24;
const PRECEDENCE = { AND: 3, NAND: 3, XOR: 2, XNOR: 2, OR: 1, NOR: 1 };
const OPERATORS = new Set([...Object.keys(PRECEDENCE), "NOT"]);
const SYMBOLS = new Map([
  ["¬","NOT"], ["!","NOT"], ["~","NOT"], ["∧","AND"], ["&","AND"],
  ["·","AND"], ["⋅","AND"], ["*","AND"], [".","AND"], ["∨","OR"],
  ["|","OR"], ["+","OR"], ["⊕","XOR"], ["^","XOR"],
  ["⊙","XNOR"], ["↑","NAND"], ["↓","NOR"]
]);

function tokenize(raw) {
  const expr = String(raw).trim().toUpperCase().replace(/^F\s*=\s*/, "");
  if (!expr) throw new Error("Escribe una expresión booleana.");
  if (expr.length > 400) throw new Error("La expresión es demasiado larga (máximo 400 caracteres).");
  const tokens = [];
  const push = (type, value = type) => tokens.push({ type, value });
  for (let i = 0; i < expr.length;) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if ("()".includes(ch)) { push(ch); i++; continue; }
    if ("'’′".includes(ch)) { push("POST_NOT", "NOT"); i++; continue; }
    if (expr.startsWith("&&", i) || expr.startsWith("||", i)) {
      push("OP", ch === "&" ? "AND" : "OR"); i += 2; continue;
    }
    if (SYMBOLS.has(ch)) { push("OP", SYMBOLS.get(ch)); i++; continue; }
    if (ch === "0" || ch === "1") { push("CONST", ch); i++; continue; }
    const word = expr.slice(i).match(/^[A-Z]+/);
    if (word) {
      const value = word[0];
      if (OPERATORS.has(value)) push("OP", value);
      else for (const letter of value) push("VAR", letter);
      i += value.length; continue;
    }
    throw new Error(`Carácter no válido: «${ch}».`);
  }
  // Producto implícito: AB, A(B+C), A'B, (A+B)(C+D).
  const result = [];
  for (const t of tokens) {
    const prev = result.at(-1);
    const ends = prev && ["VAR","CONST",")","POST_NOT"].includes(prev.type);
    const starts = ["VAR","CONST","("].includes(t.type) || (t.type === "OP" && t.value === "NOT");
    if (ends && starts) result.push({type:"OP",value:"AND"});
    result.push(t);
  }
  return result;
}

function buildAST(tokens) {
  let pos = 0;
  let gates = 0;
  function make(op, left, right) {
    if (++gates > MAX_GATES) throw new Error(`Usa como máximo ${MAX_GATES} compuertas por expresión.`);
    return right
      ? { type: "BINARY", op, left, right, label: `(${left.label} ${op} ${right.label})` }
      : { type: "UNARY", op, left, label: `NOT ${left.label}` };
  }
  function primary() {
    const t = tokens[pos++];
    if (!t) throw new Error("Falta un operando al final de la expresión.");
    let node;
    if (t.type === "OP" && t.value === "NOT") return make("NOT", primary());
    if (t.type === "VAR") node = { type: "VAR", name: t.value, label: t.value };
    else if (t.type === "CONST") node = { type: "CONST", value: Number(t.value), label: t.value };
    else if (t.type === "(") {
      node = binary(1);
      if (tokens[pos]?.type !== ")") throw new Error("Falta cerrar un paréntesis.");
      pos++;
    } else throw new Error(`Se esperaba una variable, 0, 1 o paréntesis; se encontró «${t.value}».`);
    while (tokens[pos]?.type === "POST_NOT") { pos++; node = make("NOT", node); }
    return node;
  }
  function binary(min) {
    let left = primary();
    while (tokens[pos]?.type === "OP" && PRECEDENCE[tokens[pos].value] >= min) {
      const op = tokens[pos++].value;
      left = make(op, left, binary(PRECEDENCE[op] + 1));
    }
    return left;
  }
  const ast = binary(1);
  if (pos < tokens.length) throw new Error(`Token inesperado: «${tokens[pos].value}».`);
  return ast;
}

function evalGate(op, a, b = 0) {
  switch (op) {
    case "NOT": return 1 - a;
    case "AND": return a & b;
    case "OR": return a | b;
    case "NAND": return 1 - (a & b);
    case "NOR": return 1 - (a | b);
    case "XOR": return a ^ b;
    case "XNOR": return 1 - (a ^ b);
    default: throw new Error("Compuerta no soportada: " + op);
  }
}
function evalNode(node, env, steps) {
  if (node.type === "VAR") return env[node.name];
  if (node.type === "CONST") return node.value;
  const val = evalGate(node.op, evalNode(node.left, env, steps),
    node.right ? evalNode(node.right, env, steps) : 0);
  steps[node.label] = val;
  return val;
}
function buildTruthTable(ast) {
  const variables = new Set(), sub = new Set();
  function walk(n) {
    if (n.type === "VAR") variables.add(n.name);
    if (n.left) walk(n.left);
    if (n.right) walk(n.right);
    if (n.left && n !== ast && n.label !== ast.label) sub.add(n.label);
  }
  walk(ast);
  const vars = [...variables].sort(), subExprs = [...sub];
  if (vars.length > MAX_VARIABLES) throw new Error(`Máximo de ${MAX_VARIABLES} variables (32 filas).`);
  const rows = Array.from({length: 2 ** vars.length}, (_, index) => {
    const env = Object.fromEntries(vars.map((v, j) => [v, (index >> (vars.length - 1 - j)) & 1]));
    const steps = {};
    const output = evalNode(ast, env, steps);
    return { index, env, steps, output };
  });
  return { vars, subExprs, rows };
}
function compile(raw) {
  const ast = buildAST(tokenize(raw));
  return { ast, ...buildTruthTable(ast) };
}

if (typeof module !== "undefined") module.exports = { tokenize, buildAST, evalGate, buildTruthTable, compile };

if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const input = $("expr-input"), svg = $("circuit-svg"), table = $("truth-table");
  const state = { ast:null, vars:[], subExprs:[], rows:[], activeIndex:-1, timer:null,
    speedMs:1000, signals:[], zoom:1, width:0, height:0 };
  const NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs = {}, text = "") {
    const elem = document.createElementNS(NS, tag);
    for (const [k,v] of Object.entries(attrs)) elem.setAttribute(k, v);
    if (text) elem.textContent = text;
    return elem;
  }
  const level = (n, row) => n.type === "VAR" ? row.env[n.name] : n.type === "CONST" ? n.value : row.steps[n.label];
  function signal(element, node, text = false) {
    state.signals.push({ element, node, text });
    return element;
  }
  // Disposición en árbol: cada rama ocupa su propia altura y las entradas
  // repetidas representan la misma señal. Todas las conexiones son explícitas.
  function renderCircuit() {
    svg.replaceChildren(); state.signals = [];
    let leaf = 0;
    const depth = n => n.left ? 1 + Math.max(depth(n.left), n.right ? depth(n.right) : 0) : 0;
    const maxDepth = depth(state.ast);
    const nodes = [], wires = [];
    const spacing = 158, startX = 38, leafGap = 86;
    function layout(n, d) {
      const p = { n, x: n.left ? startX + (maxDepth-d)*spacing : startX, y:0, children:[] };
      if (!n.left) p.y = 45 + leaf++ * leafGap;
      else {
        p.children.push(layout(n.left, d+1));
        if (n.right) p.children.push(layout(n.right, d+1));
        p.y = p.children.reduce((sum,c)=>sum+c.y,0)/p.children.length;
      }
      nodes.push(p); return p;
    }
    const root = layout(state.ast, 0);
    const width = Math.max(320, startX + maxDepth*spacing + 210), height = Math.max(220, 90+(leaf-1)*leafGap);
    state.width=width; state.height=height;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const endX = p => p.x + (p.n.left ? 75 : 65);
    // Draw wires first so component bodies stay on top.
    for (const p of nodes) p.children.forEach((c, i) => {
      const y = p.y + (p.children.length === 2 ? (i ? 12 : -12) : 0);
      const start = endX(c), end = p.x;
      const mid = start+(end-start)*(i ? 0.68 : 0.46);
      wires.push(signal(el("path",{d:`M ${start} ${c.y} H ${mid} V ${y} H ${end}`, class:"wire"}),c.n));
    });
    const ox = width-80;
    wires.push(signal(el("path",{d:`M ${endX(root)} ${root.y} H ${ox}`, class:"wire"}),root.n));
    svg.append(...wires);
    for (const p of nodes) {
      const n=p.n, g=el("g",{transform:`translate(${p.x},${p.y})`});
      if (!n.left) {
        g.append(el("rect",{width:65,height:34,y:-17,rx:7,class:"terminal"}));
        g.append(el("text",{x:13,y:5,class:"terminal-label"},n.label));
        const bit = signal(el("text",{x:45,y:5,class:"bit","text-anchor":"middle"}),n,true);
        g.append(bit);
      } else {
        const invert = ["NOT","NAND","NOR","XNOR"].includes(n.op);
        const bodyEnd = invert ? 62 : 75;
        const shapeClass = "gate-shape";
        if (n.op === "NOT") {
          g.append(el("path",{d:`M 0 -23 L ${bodyEnd} 0 L 0 23 Z`,class:shapeClass}));
        } else if (n.op === "AND" || n.op === "NAND") {
          g.append(el("path",{d:`M 0 -25 H 32 Q ${bodyEnd+3} -25 ${bodyEnd} 0 Q ${bodyEnd+3} 25 32 25 H 0 Z`,class:shapeClass}));
        } else {
          g.append(el("path",{d:`M 0 -25 Q 36 -27 ${bodyEnd} 0 Q 36 27 0 25 Q 20 0 0 -25 Z`,class:shapeClass}));
          if (n.op === "XOR" || n.op === "XNOR") g.append(el("path",{d:"M -8 -25 Q 12 0 -8 25",class:"gate-extra"}));
          g.append(el("path",{d:"M 0 -12 H 7 M 0 12 H 7",class:"gate-extra"}));
        }
        if (invert) g.append(el("circle",{cx:68,cy:0,r:6,class:shapeClass}));
        g.append(el("text",{x:35,y:-34,class:"gate-label","text-anchor":"middle"}, n.op));
        g.append(signal(el("text",{x:36,y:5,class:"bit","text-anchor":"middle"}),n,true));
      }
      svg.append(g);
    }
    const out = el("g",{transform:`translate(${ox},${root.y})`});
    out.append(el("rect",{width:60,height:38,y:-19,rx:8,class:"output-terminal"}));
    out.append(el("text",{x:12,y:5,class:"terminal-label"},"F"));
    out.append(signal(el("text",{x:42,y:5,class:"bit","text-anchor":"middle"}),root.n,true));
    svg.append(out);
    svg.setAttribute("aria-label","Circuito lógico. " + state.ast.label);
    const wrap=$("canvas-wrap");
    state.zoom=Math.max(.7,Math.min(1,(wrap.clientWidth-24)/width)); resizeCircuit();
  }
  function resizeCircuit() {
    if (!state.width) return;
    svg.style.width = state.width*state.zoom+"px";
    svg.style.height= state.height*state.zoom+"px";
    $("zoom-val").textContent=Math.round(state.zoom*100)+"%";
  }
  function updateSignals(row) {
    for (const s of state.signals) {
      const bit=level(s.node,row);
      s.element.classList.toggle("high",bit===1);
      s.element.classList.toggle("low",bit===0);
      if (s.text) s.element.textContent=String(bit);
    }
  }
  function renderTable() {
    const head=table.querySelector("thead"), body=table.querySelector("tbody");
    head.replaceChildren(); body.replaceChildren();
    const tr=document.createElement("tr");
    [...state.vars,...state.subExprs,"F"].forEach((name,i,cols)=>{
      const th=document.createElement("th"); th.scope="col"; th.textContent=name;
      if(i===cols.length-1) { th.className="output-col"; th.title=state.ast.label; }
      tr.append(th);
    });
    head.append(tr);
    state.rows.forEach((row,i)=>{
      const tr=document.createElement("tr");
      tr.dataset.row=String(i); tr.tabIndex=0;
      tr.setAttribute("aria-label",`Fila ${i+1}: ${state.vars.map(v=>v+"="+row.env[v]).join(", ")}. F=${row.output}`);
      [...state.vars.map(v=>row.env[v]),...state.subExprs.map(s=>row.steps[s]),row.output].forEach((v,j,cols)=>{
        const td=document.createElement("td"); td.textContent=String(v);
        if(j===cols.length-1) td.className="output-col";
        tr.append(td);
      });
      const select=()=>{ stopAnimation(); setActiveRow(i); };
      tr.addEventListener("click",select);
      tr.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){e.preventDefault(); select();} });
      body.append(tr);
    });
  }
  function setActiveRow(index, scroll=false) {
    if(!state.rows.length)return;
    state.activeIndex=(index+state.rows.length)%state.rows.length;
    const row=state.rows[state.activeIndex];
    table.querySelectorAll("tbody tr").forEach((tr,i)=>{
      const active=i===state.activeIndex;
      tr.classList.toggle("active-row",active);
      if(active) tr.setAttribute("aria-current","true"); else tr.removeAttribute("aria-current");
      if(active && scroll) {
        const wrap=$("table-wrap");
        const top=tr.getBoundingClientRect().top-wrap.getBoundingClientRect().top;
        if(top<40)wrap.scrollTop+=top-40;
        else if(top+tr.offsetHeight>wrap.clientHeight)wrap.scrollTop+=top+tr.offsetHeight-wrap.clientHeight;
      }
    });
    const values=state.vars.map(v=>v+"="+row.env[v]).join(", ");
    $("row-summary").textContent=`Paso ${state.activeIndex+1} de ${state.rows.length} · ${values ? values+" → " : ""}F=${row.output}`;
    $("output-value").textContent=String(row.output);
    $("output-value").classList.toggle("on",row.output===1);
    updateSignals(row);
  }
  function syncControls() {
    $("btn-play").disabled=!state.rows.length||state.timer!==null;
    $("btn-pause").disabled=state.timer===null;
    $("btn-next").disabled=!state.rows.length;
    $("btn-prev").disabled=!state.rows.length;
    $("btn-reset").disabled=!state.rows.length;
    ["zoom-in","zoom-out","zoom-fit"].forEach(id=>$(id).disabled=!state.rows.length);
  }
  function stopAnimation() {
    if(state.timer!==null)clearInterval(state.timer);
    state.timer=null; syncControls();
  }
  function startAnimation() {
    if(!state.rows.length||state.timer!==null)return;
    state.timer=setInterval(()=>setActiveRow(state.activeIndex+1,true),state.speedMs);
    syncControls();
  }
  function showStatus(text,kind) {
    $("status-box").textContent=text; $("status-box").dataset.kind=kind;
  }
  function clearResult() {
    state.ast=null; state.vars=[]; state.subExprs=[]; state.rows=[]; state.activeIndex=-1;
    state.signals=[]; state.width=0; state.height=0;
    table.querySelector("thead").replaceChildren(); table.querySelector("tbody").replaceChildren();
    svg.replaceChildren(); svg.style.width=""; svg.style.height="";
    svg.setAttribute("aria-label","Circuito lógico sin generar");
    $("empty-circuit").hidden=false; $("row-summary").textContent="Fila activa: —";
    $("output-value").textContent="—"; $("output-value").classList.remove("on");
    $("expression-label").textContent=""; $("zoom-val").textContent="100%"; syncControls();
  }
  function generate() {
    stopAnimation();
    try {
      Object.assign(state,compile(input.value));
      input.setAttribute("aria-invalid","false");
      $("empty-circuit").hidden=true;
      $("expression-label").textContent="F = "+state.ast.label;
      renderTable(); renderCircuit(); setActiveRow(0);
      $("table-wrap").scrollTop=0; $("canvas-wrap").scrollTo(0,0); syncControls();
      showStatus(`${state.vars.length} variable(s) · ${state.rows.length} fila(s) generada(s).`,"success");
    } catch(err) {
      clearResult(); input.setAttribute("aria-invalid","true");
      showStatus(err.message,"error");
    }
  }
  document.querySelectorAll("#fast-input button").forEach(btn=>{
    btn.addEventListener("click",()=>{
      const token=btn.dataset.token;
      const start=input.selectionStart, end=input.selectionEnd;
      const value=["(",")","'"].includes(token)?token:` ${token} `;
      input.setRangeText(value,start,end,"end"); input.focus();
      input.dispatchEvent(new Event("input"));
    });
  });
  input.addEventListener("input",()=>{
    stopAnimation(); input.setAttribute("aria-invalid","false");
    if(state.rows.length)clearResult();
    showStatus("Pulsa Generar para actualizar el resultado.","idle");
  });
  $("btn-generate").addEventListener("click",generate);
  input.addEventListener("keydown",e=>{if(e.key==="Enter") generate();});
  $("speed-range").addEventListener("input",()=>{
    const seconds=Number($("speed-range").value);
    state.speedMs=seconds*1000; $("speed-val").textContent=seconds.toFixed(1)+" s";
    if(state.timer!==null){stopAnimation();startAnimation();}
  });
  $("btn-play").addEventListener("click",startAnimation);
  $("btn-pause").addEventListener("click",stopAnimation);
  $("btn-next").addEventListener("click",()=>{stopAnimation();setActiveRow(state.activeIndex+1,true);});
  $("btn-prev").addEventListener("click",()=>{stopAnimation();setActiveRow(state.activeIndex-1,true);});
  $("btn-reset").addEventListener("click",()=>{stopAnimation();setActiveRow(0,true);});
  $("zoom-in").addEventListener("click",()=>{state.zoom=Math.min(2.5,state.zoom+.2);resizeCircuit();});
  $("zoom-out").addEventListener("click",()=>{state.zoom=Math.max(.35,state.zoom-.2);resizeCircuit();});
  $("zoom-fit").addEventListener("click",()=>{
    const wrap=$("canvas-wrap");
    state.zoom=Math.max(.15,Math.min(1,(wrap.clientWidth-24)/state.width,(wrap.clientHeight-24)/state.height));
    resizeCircuit();
  });
  generate();
}
