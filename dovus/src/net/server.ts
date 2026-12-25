/** Oda sunucusunun adresi (`sunucu/`). Boşken "Arkadaşınla oyna" düğmesi görünmez. */
const ADDRESS = '';

/** Geliştirirken bilgisayardaki sunucu kullanılır: `?oda=ws://127.0.0.1:8787`. */
const local = () => (import.meta.env.DEV || import.meta.env.MODE === 'deneme') && new URLSearchParams(location.search).get('oda');

/**
 * claude.ai sayfası dışarıya bağlanamaz; internetten maç yalnızca telefondaki uygulamada olur.
 * Uygulama kendini `localhost` diye açar.
 */
export function roomServer(): string | null {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return null;
  return local() || ADDRESS || null;
}
