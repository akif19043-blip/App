import { DurableObject } from 'cloudflare:workers';

/**
 * "Arkadaşınla oyna" odaları (Cloudflare Worker). Bir odada en çok iki telefon olur; sunucu birinin
 * yolladığını olduğu gibi öbürüne verir. Oyunu bilmez, hiçbir şeyi saklamaz: odadan geriye kalan
 * tek kayıt, kopanın yerine dönmesi için verilen anahtardır ve oda boşalınca silinir.
 */

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
}

type Seat = 0 | 1;
type Keys = [string | null, string | null];

/** Sesli harf yok ki kod bir kelimeye benzemesin. Birbirine karışan harfler de yok. */
const LETTERS = 'BCDFGHJKLMNPRSTVYZ';
/** Boş oda bu kadar bekler; kopan ikisi de dönebilsin. */
const EMPTY = 60_000;
/** En uzun mesaj. Bağlantı kurma bilgisi birkaç bin harftir. */
const LONGEST = 16_384;

const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Altı Güç oda sunucusu çalışıyor.\n');
    const enter = (code: string, query: string) => env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`https://room/${code}?${query}`, request));
    if (pathname === '/new') {
      for (let attempt = 0; attempt < 8; attempt++) {
        const response = await enter(newCode(), 'new');
        if (response.status === 101) return response;
      }
      return new Response('Boş oda bulunamadı.', { status: 503 });
    }
    const code = /^\/room\/([A-Z]{4})$/.exec(pathname)?.[1];
    if (!code) return new Response('Yok.', { status: 404 });
    return enter(code, new URLSearchParams({ key: searchParams.get('key') ?? '' }).toString());
  },
} satisfies ExportedHandler<Env>;

/** Sunucunun kendi sözleri `!` ile başlar; telefonlar böyle başlayan bir söz yollayamaz. */
const tell = (socket: WebSocket, word: object) => socket.send(`!${JSON.stringify(word)}`);

export class Room extends DurableObject<Env> {
  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    // Bağlantının açık kaldığı bununla anlaşılır; oda uykudan uyanmaz.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    const keys = await this.keys();
    const key = searchParams.get('key');
    let seat: Seat;
    if (searchParams.has('new')) {
      // Aynı kod çıktıysa dışarıdaki döngü başka kod dener.
      if (keys[0]) return new Response('Dolu.', { status: 409 });
      seat = 0;
    } else {
      const back = key ? keys.indexOf(key) : -1;
      if (!keys[0] || (key && back < 0)) return this.refuse('missing');
      if (back < 0 && keys[1]) return this.refuse('full');
      seat = back < 0 ? 1 : (back as Seat);
    }
    keys[seat] ??= crypto.randomUUID();
    await this.ctx.storage.put('keys', keys);
    // Kopan telefon geri geldi; eski bağlantısı henüz kapanmamış olabilir.
    for (const old of this.at(seat)) old.close(4000, 'replaced');

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [String(seat)]);
    tell(server, { room: { code: pathname.slice(1), seat, key: keys[seat] } });
    const others = this.other(seat);
    tell(server, { here: others.length > 0 });
    for (const socket of others) tell(socket, { here: true });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const seat = this.seatOf(socket);
    if (seat === null) return;
    if (data === '!leave') return this.leave(seat);
    if ((typeof data === 'string' ? data.length : data.byteLength) > LONGEST) return socket.close(1009, 'too long');
    if (typeof data === 'string' && data.startsWith('!')) return;
    for (const other of this.other(seat)) other.send(data);
  }

  async webSocketClose(socket: WebSocket): Promise<void> {
    socket.close();
    const seat = this.seatOf(socket);
    // Yerine yenisi geldiyse öbür telefon için bir şey değişmedi.
    if (seat === null || this.at(seat).some((open) => open !== socket)) return;
    for (const other of this.other(seat)) tell(other, { here: false });
    if (this.ctx.getWebSockets().every((open) => open === socket)) await this.ctx.storage.setAlarm(Date.now() + EMPTY);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    await this.webSocketClose(socket);
  }

  async alarm(): Promise<void> {
    if (this.ctx.getWebSockets().length === 0) await this.ctx.storage.deleteAll();
  }

  /** Bilerek çıkan. Kuran çıkınca oda kapanır; katılan çıkınca yeri boşalır, başkası gelebilir. */
  private async leave(seat: Seat): Promise<void> {
    for (const other of this.other(seat)) tell(other, { left: true });
    if (seat === 0) {
      await this.ctx.storage.deleteAll();
      for (const socket of this.ctx.getWebSockets()) socket.close(1000, 'closed');
      return;
    }
    const keys = await this.keys();
    await this.ctx.storage.put('keys', [keys[0], null] satisfies Keys);
    for (const socket of this.at(seat)) socket.close(1000, 'left');
  }

  /** Reddedilen de bağlanır, çünkü tarayıcı bağlanamayana sebebini söylemez. */
  private refuse(reason: 'missing' | 'full'): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    tell(server, { refused: reason });
    server.close(4001, reason);
    return new Response(null, { status: 101, webSocket: client });
  }

  private keys = async (): Promise<Keys> => (await this.ctx.storage.get<Keys>('keys')) ?? [null, null];

  private seatOf(socket: WebSocket): Seat | null {
    const [tag] = this.ctx.getTags(socket);
    return tag === '0' ? 0 : tag === '1' ? 1 : null;
  }

  private at = (seat: Seat): WebSocket[] => this.ctx.getWebSockets(String(seat)).filter(({ readyState }) => readyState === WebSocket.OPEN);
  private other = (seat: Seat): WebSocket[] => this.at(seat === 0 ? 1 : 0);
}
