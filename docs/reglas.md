# Melon Escape — reglas básicas

El juego se construye desde cero, poco a poco. `prototype/` es solo una cantera de ideas.

## El melón
1. Es un melón y **está quieto**. Nunca se mueve por sí mismo.
2. Solo le afecta lo externo: la gravedad, los elementos y las mecánicas.
3. En reposo y sin cambios a su alrededor, no tiembla ni se desliza.
4. Es un óvalo con peso y ángulo, como un balón de rugby: hace la peonza al arrancar y al frenar, y rueda de frente en marcha.

- Frena más en llano que en rampa, y más sobre arena que sobre piedra. Encajado, se queda como caiga. Al pararse conserva la postura en la que acabe el giro: no se le fuerza a quedar en óvalo.

- En el agua flota tumbado y el agua lo frena. Solo el agua que cae lo empuja, y poco.

## Los elementos (idea tomada de Noita)
Cada celda es un material con reglas cortas. Se calcula de abajo arriba.

| Material | Regla |
|---|---|
| Arena | Cae si abajo está libre; si no, prueba las dos diagonales. Forma montículos. |
| Agua | Cae; si no puede, se desplaza a los lados hasta nivelarse. Se hunde bajo el aceite. |
| Madera | No cae. Sujeta melón, arena y agua hasta que arde. |
| Aceite | Corre como el agua y flota sobre ella; la arena se hunde en él. Arde y hace de mecha, y el agua no lo apaga. El melón flota en él; no resbala. **(en pruebas)** |
| Fuego | Elige un vecino al azar y prende la madera. El agua lo apaga y se vuelve vapor. El melón no se quema. |
| Vapor | Como el agua, pero hacia arriba. Atraviesa el agua, levanta el melón si se junta debajo y al rato se condensa. |

Los bloques activos de 64×64 se dejan para cuando el mapa crezca.

## Gráficos
Pixel art mejorado: melón liso y con volumen, escenario plano, luz y efectos, fondos por área.

## Plan
1. Melón solo en una sala con rampa: que ruede y repose bien. **Hecho**: forma 1,40, modo mixto (los demás en `archivo/movimientos/`).
2. Arena. **Hecho.** Cae y se apila; el melón se apoya en la que está asentada y los granos en movimiento lo empujan.
3. Agua, fuego y madera, hechos. Vapor **(en pruebas)**.
4. Fábrica de niveles **(en pruebas)**: trazos de piedra y madera, elementos, melón, salida y lo que puede gastar el jugador. Los niveles aprobados van a `levels/levels.js`.
5. Gráficos (antes de publicar niveles) y objetos nuevos según los pida cada nivel: colchoneta, aspa, noria.

## Fábrica y niveles
- Los borradores se guardan solos en el móvil. Publicar, ordenar, renombrar y borrar se hace desde el propio juego, con una llave de GitHub que solo se guarda en el navegador.
- Los publicados viven en `levels/levels.js`, un nivel por línea.

## Menús
- Estilo claro y plano (inspirado en Monument Valley), con el melón de líneas y colores suaves, pero con volumen (luz, sombra y brillo). Hechos los menús, el escenario y los objetos en plano. Reintentar va abajo.
- Solo modo historia: Días (8 habitaciones cada uno) y Fábrica por familias (Terreno, Elementos, Objetos). Los niveles sueltos están en `levels/archivo/`.

## Sonido
- Efectos (Kenney, CC0) copiados de «Ceniza y arena» a `audio/`; una canción por día, alternando «Quiet Horizon» (días 1, 3…) y «Twilight Embers» (días 2, 4…), con fundido; se eligen en `src/audio/sound.js`. Solo en el modo historia, con botón para silenciar. Faltan agua, arena, fuego y ventilador. **(en pruebas)**

## Siguiente
1. Hecho: roca en bloques y tubo de metal. El melón vuelca al asomar por el borde de una pieza dibujada.
2. Modo historia **(en pruebas)**: habitaciones de una pantalla, sin paredes; el melón pasa a la siguiente a la misma altura y velocidad; franja de entrada libre; materiales propios de cada habitación; pinchos y reintentar; cronómetro y récord. Una sola fábrica con selector. Las habitaciones forman días de 8 según su orden (amanecer, día, atardecer y noche, 2 cada uno); cada día tiene su récord y, al completarlo, se puede empezar en el siguiente. El fondo tiene parallax: montes y árboles se desplazan según avanza el melón, también en los niveles sueltos.
3. Objetos de uno en uno: botón con puerta, colchoneta, cinta, ventilador **(en pruebas)**, catapulta **(en pruebas)**, con el cubo que la dispara colocado donde se quiera (unido a la cuchara por una cuerda). La antorcha es una llama fija que solo apaga el agua si la cubre: prende el aceite y la madera seca que la tocan. El balancín se descartó: demasiado riesgo de que el melón se comporte raro. El botón lo pulsan el melón o la arena posada; cualquier botón abre todas las puertas del nivel, que bajan al soltarlo sin aplastar al melón. Una habitación puede limitar dónde se vierte (una tolva colgada, con un haz de luz; la madera y el vapor no caen de ella).
   - Idea en prueba: habitaciones «máquina», donde el jugador solo enciende la mecha (la primera es «🤖 El relojero»). Las habitaciones que propone Claude llevan 🤖 en el nombre.

