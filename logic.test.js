const test = require("node:test");
const assert = require("node:assert/strict");
const { compile } = require("../app");
const results = exp => compile(exp).rows.map(r=>r.output).join("");
const cases = {
  "A AND B":"0001", "A OR B":"0111", "A XOR B":"0110",
  "A NAND B":"1110", "A NOR B":"1000", "A XNOR B":"1001",
  "NOT A":"10", "A":"01", "0":"0", "1":"1",
  "NOT NOT A":"01", "A''":"01", "(A AND B) OR NOT C":"10101011",
  "F = AB + A'B":"0101", "A'B + AB'":"0110",
  "(A+B)'":"1000", "A(B+C)":"00000111",
  "A && B":"0001", "A∧B":"0001", "A⊕B":"0110",
  "A NOR B AND C":"11100000",
  "A + B·C":"00011111",
  "A OR B OR C OR D OR E":"0"+"1".repeat(31)
};
for (const [expression, expected] of Object.entries(cases)) {
  test(expression, () => assert.equal(results(expression),expected));
}
for(const exp of ["", "A AND", "AND A B", "A AND OR B", "(A+B", "A+B)", "()", "A$B", "A+B+C+D+E+F", "A+".repeat(25)+"A"]) {
  test("Rechaza: "+exp,()=>assert.throws(()=>compile(exp)));
}
test("La tabla conserva los valores intermedios", ()=>{
  const t=compile("(A AND B) OR NOT C");
  assert.deepEqual(t.subExprs,["(A AND B)","NOT C"]);
  assert.equal(t.rows[7].steps["(A AND B)"],1);
  assert.equal(t.rows[7].steps["NOT C"],0);
});
