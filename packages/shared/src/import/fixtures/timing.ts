/** Melhor tempo (ms) de 3 execuções: ignora picos de carga da máquina, mas uma regex quadrática continua lenta nas 3. */
export function bestOf3(fn: () => unknown): number {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    fn();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}
