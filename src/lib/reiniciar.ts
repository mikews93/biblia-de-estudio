// Vuelve a abrir la app (para que todo salga en el idioma nuevo). En la web, recargando la página.
export async function reiniciarApp() {
  globalThis.location?.reload();
}
