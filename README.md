# Simulador de compuertas lógicas — revisión del MVP

Proyecto integrador de segundo semestre de Software. Versión revisada a partir del repositorio público `reydeoscuro/simulador-logico`, commit `15a8ec8`. No se modifica el repositorio remoto.

## Ejecutar

1. Extrae el ZIP.
2. Abre `index.html` en un navegador actualizado. No se requiere instalar dependencias ni servidor.
3. Escribe una expresión y pulsa **Generar circuito y tabla** (también funciona Enter).
4. Selecciona una fila o usa los controles de simulación. El circuito indica 0/1 con valores y colores; F es la salida. El área del circuito y la tabla son desplazables, y puedes ajustar el zoom.

## Sintaxis

- Variables de una letra de A a Z (sin distinguir mayúsculas y minúsculas); hasta cinco distintas.
- Constantes: 0 y 1.
- Operadores: AND, OR, NOT, NAND, NOR, XOR y XNOR. Separa los operadores escritos como palabras con espacios.
- Notación de álgebra booleana: `AB + C'`, `A·B`, `A(B+C)`, `¬A`, `A ⊕ B`. También se admite `F = expresión`.
- Precedencia: NOT/apóstrofo > AND/NAND > XOR/XNOR > OR/NOR. Las operaciones binarias del mismo nivel se asocian a la izquierda. Se recomienda usar paréntesis en expresiones que mezclen NAND, NOR y otras compuertas.

## Cambios realizados

- **Circuito:** la versión publicada original tenía un SVG vacío y no incluía un generador gráfico en app.js. La revisión dibuja compuertas y cables a partir del árbol sintáctico, con colores de estado y valores de señal.
- **Tabla:** columna final F independiente, incluso para una variable sola o una constante; resultados intermedios en orden de evaluación.
- **Análisis de expresiones:** validación de operandos y paréntesis, soporte de producto implícito y complemento por apóstrofo. Se corrigió la prioridad de NOR para agruparla con OR.
- **Simulación:** anterior, siguiente, reproducción, pausa y reinicio sincronizados con circuito y tabla; los botones de operadores insertan donde está el cursor.
- **Interfaz:** diseño adaptativo, zonas desplazables, zoom, estados de validación y soporte para selección de filas con teclado.
- **Alcance:** circuitos combinacionales de hasta cinco variables (32 filas) y 24 compuertas. El circuito se representa como árbol, con terminales repetidas para variables compartidas. No simplifica expresiones, no incluye retardos físicos ni circuitos secuenciales.

## Verificación

Ejecuta con Node.js 18 o superior:

```sh
node --test tests/logic.test.js
```

34 pruebas de lógica y validación pasaron en Node.js. Incluyen todas las compuertas, constantes, expresiones con paréntesis, notación habitual, límites y errores.

La web original se comprobó en Chrome: generaba ocho filas correctas para su expresión inicial. No fue posible abrir la revisión local en el navegador del entorno de trabajo; la inspección visual y las pruebas de interacción de la versión modificada quedan pendientes en un navegador real.

Casos de prueba manual:
- `(A AND B) OR NOT C`: ocho filas; salidas 1, 0, 1, 0, 1, 0, 1, 1.
- `A XOR B`: cuatro filas; F = 0, 1, 1, 0.
- `A'`: F = 1, 0; símbolo de NOT.
- `A AND`: mensaje de error, sin resultados obsoletos.
- Cambiar la fila, reproducir, pausar, reiniciar y verificar que F, cables y tabla coincidan.
- Revisar en móvil, con una expresión larga y con cinco variables.

## Publicar en GitHub Pages

Crea una rama de revisión en tu copia del repositorio. Sustituye los tres archivos principales (`index.html`, `style.css`, `app.js`) y añade este README y `tests/`. Conserva `docs/` y `.github/`, que ya forman parte del proyecto original. Haz las pruebas manuales y, cuando estés conforme, integra la rama en `main` mediante un pull request. GitHub Pages actualizará la web si está configurada para publicar desde esa rama y raíz.

URL original: https://reydeoscuro.github.io/simulador-logico/
Repositorio: https://github.com/reydeoscuro/simulador-logico
