/*
 * 프린터 연결
 *  - system    : 태블릿/PC의 기본 인쇄 창(window.print) 사용
 *  - usb       : USB 직접 연결(WebUSB, 안드로이드 크롬 / PC 크롬·엣지)
 *  - bluetooth : 저전력 블루투스(BLE) 프린터(Web Bluetooth, 안드로이드 크롬)
 *  - serial    : 시리얼/COM 포트(Web Serial, PC 크롬·엣지)
 *  - screen    : 인쇄하지 않고 화면에만 보여 주기(시험 운영용)
 */
window.Printer = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const usb = {
    dev: null, ep: null,
    supported: () => 'usb' in navigator,
    async request() { await this.open(await navigator.usb.requestDevice({ filters: [] })); },
    async auto() {
      if (!this.supported()) return false;
      const ds = await navigator.usb.getDevices();
      for (const d of ds) { try { await this.open(d); return true; } catch (e) { /* 다음 장치 */ } }
      return false;
    },
    async open(d) {
      if (!d.opened) await d.open();
      if (d.configuration === null) await d.selectConfiguration(1);
      for (const itf of d.configuration.interfaces) {
        for (const alt of itf.alternates) {
          const ep = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
          if (!ep) continue;
          if (!itf.claimed) await d.claimInterface(itf.interfaceNumber);
          if (alt.alternateSetting) await d.selectAlternateInterface(itf.interfaceNumber, alt.alternateSetting);
          this.dev = d; this.ep = ep.endpointNumber;
          return;
        }
      }
      throw new Error('이 USB 장치에서 인쇄 통로를 찾지 못했습니다.');
    },
    connected() { return !!(this.dev && this.dev.opened); },
    name() { return this.dev ? (this.dev.productName || 'USB 프린터') : ''; },
    async write(bytes) {
      if (!this.connected()) throw new Error('USB 프린터가 연결되어 있지 않습니다.');
      for (let i = 0; i < bytes.length; i += 16384) await this.dev.transferOut(this.ep, bytes.subarray(i, i + 16384));
    }
  };

  // 저가형 BLE 감열 프린터들이 흔히 쓰는 서비스 UUID
  const BLE_SERVICES = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    '0000ff00-0000-1000-8000-00805f9b34fb',
    '0000fee7-0000-1000-8000-00805f9b34fb',
    '0000ae30-0000-1000-8000-00805f9b34fb'
  ];
  const ble = {
    dev: null, ch: null,
    supported: () => 'bluetooth' in navigator,
    async request() {
      this.dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
      await this.connect();
    },
    async auto() { return false; }, // 브라우저 보안상 새로고침 후에는 다시 '연결'을 눌러야 합니다.
    async connect() {
      const server = await this.dev.gatt.connect();
      for (const svc of await server.getPrimaryServices()) {
        for (const c of await svc.getCharacteristics()) {
          if (c.properties.writeWithoutResponse || c.properties.write) { this.ch = c; return; }
        }
      }
      throw new Error('이 블루투스 장치에서 인쇄 통로를 찾지 못했습니다.');
    },
    connected() { return !!(this.dev && this.dev.gatt.connected && this.ch); },
    name() { return this.dev ? (this.dev.name || '블루투스 프린터') : ''; },
    async write(bytes) {
      if (!this.dev) throw new Error('블루투스 프린터가 연결되어 있지 않습니다.');
      if (!this.dev.gatt.connected) await this.connect();
      const fast = this.ch.properties.writeWithoutResponse;
      for (let i = 0; i < bytes.length; i += 120) {
        const part = bytes.slice(i, i + 120);
        if (fast) { await this.ch.writeValueWithoutResponse(part); if ((i / 120) % 8 === 7) await sleep(15); }
        else await this.ch.writeValueWithResponse(part);
      }
    }
  };

  const serial = {
    port: null,
    supported: () => 'serial' in navigator,
    async request() { await this.open(await navigator.serial.requestPort()); },
    async auto() {
      if (!this.supported()) return false;
      const ps = await navigator.serial.getPorts();
      if (!ps.length) return false;
      await this.open(ps[0]); return true;
    },
    async open(p) { if (!p.writable) await p.open({ baudRate: 9600 }); this.port = p; },
    connected() { return !!(this.port && this.port.writable); },
    name() { return this.port ? '시리얼 프린터' : ''; },
    async write(bytes) {
      if (!this.connected()) throw new Error('시리얼 프린터가 연결되어 있지 않습니다.');
      const w = this.port.writable.getWriter();
      try { await w.write(bytes); } finally { w.releaseLock(); }
    }
  };

  const direct = { usb, bluetooth: ble, serial };

  async function systemPrint(canvas, mm) {
    const area = document.getElementById('printArea');
    area.innerHTML = '';
    const img = new Image();
    img.src = canvas.toDataURL('image/png');
    img.style.width = `${mm}mm`;
    await img.decode().catch(() => {});
    area.appendChild(img);
    await sleep(50);
    window.print();
  }

  return {
    direct,
    sleep,
    /** 설정에 맞는 방법으로 인쇄합니다. 실패하면 예외를 던집니다. */
    async print(canvas, settings) {
      const mode = settings.printMode;
      if (mode === 'screen') return;
      if (mode === 'system') return systemPrint(canvas, settings.paper === 58 ? 48 : 72);
      const t = direct[mode];
      if (!t) throw new Error('인쇄 방식을 확인해 주세요.');
      const bytes = Receipt.toEscPos(canvas, { cut: settings.cut !== false });
      await t.write(bytes);
    },
    status(mode) {
      if (mode === 'screen') return { ok: true, text: '화면 보기 모드 (인쇄 안 함)' };
      if (mode === 'system') return { ok: true, text: '기기 인쇄 창 사용' };
      const t = direct[mode];
      if (!t || !t.supported()) return { ok: false, text: '이 브라우저는 이 연결 방식을 지원하지 않습니다' };
      return t.connected() ? { ok: true, text: `연결됨: ${t.name()}` } : { ok: false, text: '연결 안 됨' };
    }
  };
})();
