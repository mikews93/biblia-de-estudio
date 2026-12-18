/**
 * Cuándo «Mi año con la Palabra» sale solo en «Hoy en Zarza» (Mike, 2026-12-18: «funciones escondidas»): del 20 de
 * diciembre al 10 de enero, cuando la gente mira su año. En enero muestra el año que terminó. Fuera de esas fechas
 * sigue en «Todo en Zarza», como siempre. Puro, para probarlo sin React.
 */
export function añoDeTemporada(hoy = new Date()): number | null {
  const m = hoy.getMonth();
  const d = hoy.getDate();
  if (m === 11 && d >= 20) return hoy.getFullYear();
  if (m === 0 && d <= 10) return hoy.getFullYear() - 1;
  return null;
}
