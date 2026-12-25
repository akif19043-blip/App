/**
 * Oda sunucusunu gerçek bağlantılarla dener. Önce `npm run dev`, sonra başka pencerede `npm test`.
 * Yayındaki sunucu için: `npm test -- wss://…workers.dev`
 */
import assert from 'node:assert/strict';

const server = process.argv[2] ?? 'ws://127.0.0.1:8787';

/** Bir telefonun sunucuyla bağlantısı. Gelenler sırayla birikir. */
class Phone {
  inbox = [];
  waiting = null;
  closed = false;

  constructor(path) {
    this.socket = new WebSocket(server + path);
    this.socket.binaryType = 'arraybuffer';
    this.socket.onmessage = ({ data }) => {
      this.inbox.push(typeof data === 'string' && data.startsWith('!') ? JSON.parse(data.slice(1)) : data);
      this.waiting?.();
    };
    this.socket.onclose = () => {
      this.closed = true;
      this.waiting?.();
    };
  }

  async next(ms = 5000) {
    if (!this.inbox.length && !this.closed) {
      await new Promise((done) => {
        this.waiting = done;
        setTimeout(done, ms);
      });
    }
    return this.inbox.shift();
  }

  async room() {
    const word = await this.next();
    assert.ok(word?.room, `oda beklenirken: ${JSON.stringify(word)}`);
    return word.room;
  }
}

const tests = {
  async 'oda kurulur, katılınır, sözler aynen geçer'() {
    const host = new Phone('/new');
    const { code, seat } = await host.room();
    assert.match(code, /^[BCDFGHJKLMNPRSTVYZ]{4}$/);
    assert.equal(seat, 0);
    assert.deepEqual(await host.next(), { here: false });
    const guest = new Phone(`/room/${code}`);
    assert.equal((await guest.room()).seat, 1);
    assert.deepEqual(await guest.next(), { here: true });
    assert.deepEqual(await host.next(), { here: true });
    host.socket.send('{"a":1}');
    assert.equal(await guest.next(), '{"a":1}');
    guest.socket.send(new Uint8Array([1, 2, 3]));
    assert.deepEqual([...new Uint8Array(await host.next())], [1, 2, 3]);
    host.socket.send('ping');
    assert.equal(await host.next(), 'pong');
    // Bir telefon sunucunun ağzından konuşamaz.
    guest.socket.send('!{"left":true}');
    guest.socket.send('son');
    assert.equal(await host.next(), 'son');

    const third = new Phone(`/room/${code}`);
    assert.deepEqual(await third.next(), { refused: 'full' });
    host.socket.send('!leave');
    assert.deepEqual(await guest.next(), { left: true });
    await guest.next();
    assert.ok(guest.closed, 'kuran çıkınca oda kapanır');
    assert.deepEqual(await new Phone(`/room/${code}`).next(), { refused: 'missing' });
  },

  async 'kopan, anahtarıyla yerine döner'() {
    const host = new Phone('/new');
    const { code, key } = await host.room();
    await host.next();
    const guest = new Phone(`/room/${code}`);
    await guest.room();
    await guest.next();
    await host.next();
    host.socket.close();
    assert.deepEqual(await guest.next(), { here: false });
    assert.deepEqual(await new Phone(`/room/${code}?key=yanlis`).next(), { refused: 'missing' });
    const back = new Phone(`/room/${code}?key=${key}`);
    assert.equal((await back.room()).seat, 0);
    assert.deepEqual(await back.next(), { here: true });
    assert.deepEqual(await guest.next(), { here: true });
    // Eskisi kapanmadan yenisi gelirse öbürü yalnızca "burada" duyar.
    const again = new Phone(`/room/${code}?key=${key}`);
    await again.room();
    assert.deepEqual(await guest.next(), { here: true });
    guest.socket.send('selam');
    assert.deepEqual(await again.next(), { here: true });
    assert.equal(await again.next(), 'selam');
    assert.equal(await guest.next(400), undefined);
    again.socket.send('!leave');
  },

  async 'katılan çıkınca yerine başkası gelebilir'() {
    const host = new Phone('/new');
    const { code } = await host.room();
    await host.next();
    const guest = new Phone(`/room/${code}`);
    await guest.room();
    await host.next();
    guest.socket.send('!leave');
    assert.deepEqual(await host.next(), { left: true });
    const other = new Phone(`/room/${code}`);
    assert.equal((await other.room()).seat, 1);
    let word = await host.next();
    if (word.here === false) word = await host.next();
    assert.deepEqual(word, { here: true });
    host.socket.send('!leave');
  },

  async 'bozuk istek ve çok uzun mesaj sunucuyu bozmaz'() {
    assert.deepEqual(await new Phone('/room/QQQQ').next(), { refused: 'missing' });
    for (const path of ['/room/abcd', '/room/BCDFG', '/baska']) {
      const phone = new Phone(path);
      assert.equal(await phone.next(), undefined);
      assert.ok(phone.closed);
    }
    const host = new Phone('/new');
    await host.room();
    await host.next();
    host.socket.send('x'.repeat(20_000));
    await host.next();
    assert.ok(host.closed);
  },
};

let failed = 0;
await Promise.all(
  Object.entries(tests).map(async ([name, test]) => {
    try {
      await test();
      console.log(`✓ ${name}`);
    } catch (error) {
      failed++;
      console.log(`× ${name}\n  ${error.message}`);
    }
  }),
);
process.exit(failed ? 1 : 0);
