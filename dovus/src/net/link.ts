/**
 * İki telefon arasındaki yol. Oda sunucusu iki telefonu buluşturur; sonra telefonlar birbirine doğrudan
 * bağlanmayı dener (WebRTC). Olmazsa veya kesilirse tuşlar da sunucudan geçer. Sunucuyla bağlantı
 * koparsa kendiliğinden yeniden kurulur.
 */

export interface LinkEvents {
  /** Odaya girildi. */
  onRoom(code: string, seat: 0 | 1): void;
  /** `missing`: böyle bir oda yok. `full`: oda dolu. `offline`: sunucuya hiç ulaşılamadı. */
  onRefused(reason: 'missing' | 'full' | 'offline'): void;
  /** Öbür telefon odada mı? */
  onHere(here: boolean): void;
  /** Öbür telefon bilerek çıktı. */
  onLeft(): void;
  /** Öbür telefonun son durumu. */
  onState(state: unknown): void;
  onPacket(data: ArrayBuffer): void;
}

/** Bu süre sessiz kalan sunucu bağlantısı kopmuş sayılır; sunucu her "ping"e yanıt verir (ms). */
const SILENCE = 3500;
const PING_EVERY = 1000;
/** Bu sürede açılmayan bağlantı baştan denenir (ms). */
const OPENING = 2500;
/** Kopunca yeniden denemeden önceki bekleme (ms). */
const RETRY = 600;
/** İlk bağlantı bu sürede kurulamazsa vazgeçilir (ms). */
const FIRST_TRY = 10_000;
/** Doğrudan yoldan bu kadar süre bir şey gelmezse tuşlar sunucudan da yollanır (ms). */
const DIRECT_SILENCE = 400;
/** Tuşların sunucudan geçerken en sık yollanma aralığı (ms). Ücretsiz sınır çabuk dolmasın. */
const RELAY_EVERY = 32;
/** Doğrudan yol kurulamadıysa yeniden denemeden önceki bekleme (ms) ve en çok deneme. */
const DIRECT_RETRY = 8000;
const DIRECT_TRIES = 4;
/** Telefonun dışarıdan görünen adresini söyleyen açık, ücretsiz sunucu. */
const STUN = 'stun:stun.cloudflare.com:3478';

type Signal = { offer: string } | { answer: string } | { candidate: RTCIceCandidateInit };

export class Link {
  private socket: WebSocket | null = null;
  private peer: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private seat: 0 | 1 | null = null;
  private code: string | null;
  private key = '';
  private closed = false;
  private here = false;
  /** Öbür telefona son söylenen durum. Kopup dönene yeniden söylenir. */
  private state: unknown = null;
  private heardServer = 0;
  private heardDirect = -Infinity;
  private relayedAt = -Infinity;
  private triedDirect = -Infinity;
  private tries = 0;
  private early: RTCIceCandidateInit[] = [];
  private readonly started = performance.now();
  private readonly timer: ReturnType<typeof setInterval>;

  /** `code` verilirse o odaya girer, verilmezse yeni oda kurar. */
  constructor(
    private readonly server: string,
    code: string | null,
    private readonly events: LinkEvents,
  ) {
    this.code = code;
    this.timer = setInterval(() => this.watch(), PING_EVERY);
    window.addEventListener('online', this.renew);
    this.open();
  }

  /** Tuşlar sunucuya uğramadan mı gidiyor? */
  get direct(): boolean {
    return this.channel?.readyState === 'open' && performance.now() - this.heardDirect < DIRECT_SILENCE;
  }

  /** Doğrudan yol açık mı? Tuş gelmese de sayılır. */
  private get linked(): boolean {
    return this.channel?.readyState === 'open' && this.peer?.connectionState === 'connected';
  }

  /** Durumunu öbür telefona söyler. Yalnızca sonuncusu önemlidir. */
  say(state: unknown): void {
    this.state = state;
    this.tell({ state });
  }

  /** Tuş paketi yollar. Kaybolabilir; sonraki paket eksiği taşır. */
  send(packet: ArrayBuffer): void {
    const { channel } = this;
    // Birikmiş paket varken yenisi eklenirse hepsi gecikir.
    if (channel?.readyState === 'open' && channel.bufferedAmount < 2000) channel.send(packet);
    if (this.direct) return;
    const now = performance.now();
    if (now - this.relayedAt < RELAY_EVERY || this.socket?.readyState !== WebSocket.OPEN || this.socket.bufferedAmount > 2000) return;
    this.relayedAt = now;
    this.socket.send(packet);
  }

  /** Odadan bilerek çıkar. */
  close(): void {
    if (this.closed) return;
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send('!leave');
    this.stop();
  }

  private stop(): void {
    this.closed = true;
    clearInterval(this.timer);
    window.removeEventListener('online', this.renew);
    this.dropSocket();
    this.dropPeer();
  }

  private tell(word: { state: unknown } | { rtc: Signal }): void {
    if (this.here && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(word));
  }

  // --- Oda sunucusu ---

  private open(): void {
    const query = this.key ? `?key=${this.key}` : '';
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.server + (this.code ? `/room/${this.code}${query}` : '/new'));
    } catch {
      return this.refuse('offline');
    }
    this.socket = socket;
    socket.binaryType = 'arraybuffer';
    this.heardServer = performance.now();
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      this.heardServer = performance.now();
      if (typeof data !== 'string') this.events.onPacket(data);
      else if (data !== 'pong') this.hear(data);
    };
    socket.onclose = () => {
      this.dropSocket();
      if (!this.closed) setTimeout(() => this.reopen(), RETRY);
    };
  }

  private readonly reopen = (): void => {
    if (this.closed || this.socket) return;
    if (this.seat === null && performance.now() - this.started > FIRST_TRY) return this.refuse('offline');
    this.open();
  };

  /** İnternet geri geldi veya bağlantı sustu: beklemeden baştan bağlanır. */
  private readonly renew = (): void => {
    this.dropSocket();
    this.reopen();
  };

  private dropSocket(): void {
    const { socket } = this;
    this.socket = null;
    if (!socket) return;
    socket.onmessage = socket.onclose = null;
    // Kapanırken önce yollanmış sözler gider.
    socket.close();
  }

  private refuse(reason: 'missing' | 'full' | 'offline'): void {
    this.stop();
    this.events.onRefused(reason);
  }

  private watch(): void {
    const { socket } = this;
    if (socket?.readyState === WebSocket.OPEN) socket.send('ping');
    const now = performance.now();
    if (socket && now - this.heardServer > (socket.readyState === WebSocket.OPEN ? SILENCE : OPENING)) this.renew();
    if (this.linked) this.tries = 0;
    else if (this.seat === 0 && this.here && this.tries < DIRECT_TRIES && now - this.triedDirect > DIRECT_RETRY) this.offer().catch(console.warn);
  }

  /** Sunucunun kendi sözleri `!` ile başlar, gerisi öbür telefondandır. */
  private hear(text: string): void {
    let word: Record<string, unknown>;
    try {
      word = JSON.parse(text.startsWith('!') ? text.slice(1) : text) as Record<string, unknown>;
    } catch {
      return;
    }
    if (typeof word !== 'object' || word === null) return;
    if (!text.startsWith('!')) {
      if ('state' in word) this.events.onState(word.state);
      if ('rtc' in word) this.signal(word.rtc as Signal).catch(console.warn);
      return;
    }
    if ('room' in word) {
      const { code, seat, key } = word.room as { code: string; seat: 0 | 1; key: string };
      const first = this.seat === null;
      [this.code, this.seat, this.key] = [code, seat, key];
      if (first) this.events.onRoom(code, seat);
    }
    if ('refused' in word) this.refuse(word.refused === 'full' ? 'full' : 'missing');
    if ('here' in word) {
      this.here = word.here === true;
      this.events.onHere(this.here);
      if (this.here && this.state !== null) this.tell({ state: this.state });
      if (this.here && this.seat === 0 && !this.linked) {
        this.tries = 0;
        this.offer().catch(console.warn);
      }
    }
    if ('left' in word) {
      this.here = false;
      this.dropPeer();
      // Kuran çıktıysa oda da kapandı.
      if (this.seat === 1) this.stop();
      this.events.onLeft();
    }
  }

  // --- Doğrudan yol ---

  private connect(): RTCPeerConnection {
    this.dropPeer();
    const peer = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
    this.peer = peer;
    // İki taraf da kanalı aynı numarayla açar. Geç kalan paket beklenmez.
    const channel = peer.createDataChannel('keys', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    channel.binaryType = 'arraybuffer';
    channel.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      this.heardDirect = performance.now();
      this.events.onPacket(data);
    };
    this.channel = channel;
    peer.onicecandidate = ({ candidate }) => candidate && this.tell({ rtc: { candidate: candidate.toJSON() } });
    return peer;
  }

  /** Odayı kuran önerir, katılan yanıtlar. */
  private async offer(): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;
    this.triedDirect = performance.now();
    this.tries++;
    const peer = this.connect();
    await peer.setLocalDescription();
    if (peer === this.peer) this.tell({ rtc: { offer: peer.localDescription!.sdp } });
  }

  private async signal(signal: Signal): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined' || typeof signal !== 'object' || signal === null) return;
    if ('offer' in signal) {
      if (this.seat !== 1) return;
      const peer = this.connect();
      await peer.setRemoteDescription({ type: 'offer', sdp: signal.offer });
      await this.addEarly(peer);
      await peer.setLocalDescription();
      if (peer === this.peer) this.tell({ rtc: { answer: peer.localDescription!.sdp } });
    } else if ('answer' in signal) {
      const { peer } = this;
      if (peer?.signalingState !== 'have-local-offer') return;
      await peer.setRemoteDescription({ type: 'answer', sdp: signal.answer });
      await this.addEarly(peer);
    } else if ('candidate' in signal) {
      // Adres, önerinin kendisinden önce gelebilir.
      if (this.peer?.remoteDescription) await this.peer.addIceCandidate(signal.candidate);
      else this.early.push(signal.candidate);
    }
  }

  private async addEarly(peer: RTCPeerConnection): Promise<void> {
    for (const candidate of this.early.splice(0)) await peer.addIceCandidate(candidate).catch(() => {});
  }

  private dropPeer(): void {
    this.early = [];
    this.heardDirect = -Infinity;
    this.channel = null;
    this.peer?.close();
    this.peer = null;
  }
}
