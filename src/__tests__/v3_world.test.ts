import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LIVE_TICKER_CATALOG,
  LiveTickerFeed,
  MAX_SAFE_LIVE_SLOPE,
  normalizeReturnToSlope,
  type WebSocketLike,
} from '../game/v3/liveTickerTrack';
import {
  decodeCustomChart,
  encodeCustomChart,
  extractCurveFromImageData,
  normalizeHandDrawnCurve,
  sampleCustomChartSlope,
} from '../game/v3/snapChartTrack';
import { SensorControlManager } from '../game/v3/sensorControls';
import {
  ENGINE_SOUND_CATALOG,
  HQ_DECOR_CATALOG,
  HQ_LEVELS,
  ROCKET_TRAIL_CATALOG,
  TycoonHqStore,
  drawHqBackgroundAccent,
} from '../game/v3/tycoonHq';
import {
  SQUAWK_NEWS_BANK,
  SquawkBoxManager,
  classifyHeadlineSentiment,
} from '../game/v3/squawkBox';
import {
  computeWhatIfReceipt,
  drawMacroWeather,
  getDailyDefaultMacroWeather,
  renderThermalReceiptCanvas,
  resolveMacroWeather,
} from '../game/v3/macroWeatherReceipt';

function createMockContext2D() {
  const gradStub = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    createLinearGradient: vi.fn(() => gradStub),
    createRadialGradient: vi.fn(() => gradStub),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;
  return ctx;
}

function createMockCanvas() {
  const ctx = createMockContext2D();
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
  } as unknown as HTMLCanvasElement;
  return { canvas, ctx };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('#13 實盤天梯 (liveTickerTrack.ts)', () => {
  it('normalizeReturnToSlope 應正確映射正負方向並嚴格限制於 [-0.85, +0.85]', () => {
    expect(LIVE_TICKER_CATALOG.length).toBeGreaterThanOrEqual(5);

    const upSlope = normalizeReturnToSlope(2.5);
    const downSlope = normalizeReturnToSlope(-2.5);
    expect(upSlope).toBeLessThan(0); // 上漲＝Canvas Y 負斜率
    expect(downSlope).toBeGreaterThan(0); // 下跌＝Canvas Y 正斜率

    expect(Math.abs(normalizeReturnToSlope(9999))).toBeLessThanOrEqual(MAX_SAFE_LIVE_SLOPE);
    expect(Math.abs(normalizeReturnToSlope(-9999))).toBeLessThanOrEqual(MAX_SAFE_LIVE_SLOPE);
    expect(normalizeReturnToSlope(Number.NaN)).toBe(0);
  });

  it('LiveTickerFeed 應支援 Binance aggTrade 即時串流與離線自動切換模擬推演', () => {
    let createdSocket: WebSocketLike | null = null;
    const feed = new LiveTickerFeed({
      symbol: 'BTCUSDT',
      wsFactory: () => {
        createdSocket = {
          readyState: 1,
          onopen: null,
          onmessage: null,
          onerror: null,
          onclose: null,
          close: vi.fn(),
        };
        return createdSocket;
      },
    });

    feed.connect('BTCUSDT');
    expect(feed.getStatus()).toBe('CONNECTING');

    createdSocket!.onopen?.({});
    expect(feed.getStatus()).toBe('LIVE');

    createdSocket!.onmessage?.({ data: JSON.stringify({ p: '95000.0', q: '1.5', T: 1000 }) });
    createdSocket!.onmessage?.({ data: JSON.stringify({ p: '96200.0', q: '4.2', T: 2000 }) });

    const liveSnap = feed.getSnapshot();
    expect(liveSnap.tickCount).toBe(2);
    expect(liveSnap.changePct).toBeGreaterThan(1);
    expect(liveSnap.normalizedSlope).toBeLessThan(0);
    expect(Math.abs(liveSnap.normalizedSlope)).toBeLessThanOrEqual(MAX_SAFE_LIVE_SLOPE);

    // 模擬斷線錯誤 -> 無縫切回 SIMULATED
    createdSocket!.onerror?.(new Error('network lost'));
    expect(feed.getStatus()).toBe('SIMULATED');

    const afterStep = feed.stepSimulated(0.4, 5000);
    expect(afterStep.tickCount).toBeGreaterThan(2);
    expect(Math.abs(afterStep.normalizedSlope)).toBeLessThanOrEqual(MAX_SAFE_LIVE_SLOPE);
    feed.disconnect();
  });

  it('非 Binance 標的（如 NVDA / TSM2330）與逾時應直接進入高擬真實盤模擬不卡死', () => {
    vi.useFakeTimers();
    const nvdaFeed = new LiveTickerFeed({ symbol: 'NVDA' });
    nvdaFeed.connect('NVDA');
    expect(nvdaFeed.getStatus()).toBe('SIMULATED');
    const snap = nvdaFeed.stepSimulated(0.5);
    expect(snap.tickCount).toBeGreaterThan(0);

    // 測試連線逾時自動降級
    const slowFeed = new LiveTickerFeed({
      symbol: 'ETHUSDT',
      connectTimeoutMs: 600,
      wsFactory: () => ({
        readyState: 0,
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        close: vi.fn(),
      }),
    });
    slowFeed.connect('ETHUSDT');
    expect(slowFeed.getStatus()).toBe('CONNECTING');
    vi.advanceTimersByTime(650);
    expect(slowFeed.getStatus()).toBe('SIMULATED');
    slowFeed.disconnect();
  });
});

describe('#14 套牢照妖鏡 (snapChartTrack.ts)', () => {
  it('extractCurveFromImageData 應從紅綠像素抽出曲線並準確標註最高套牢點與斷崖點', () => {
    const width = 80;
    const height = 60;
    const data = new Uint8ClampedArray(width * height * 4);
    // 填暗灰背景
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = 20;
      data[i * 4 + 1] = 24;
      data[i * 4 + 2] = 32;
      data[i * 4 + 3] = 255;
    }

    // 在圖上畫出一條「先漲到 x=28 最高點（y=8）、再於 x=30..45 斷崖急殺到 y=52」的紅綠折線
    for (let x = 0; x < width; x++) {
      let y = 40;
      let isUp = true;
      if (x <= 28) {
        y = Math.round(42 - (x / 28) * 34); // 42 -> 8
        isUp = true;
      } else if (x <= 46) {
        y = Math.round(8 + ((x - 28) / 18) * 44); // 8 -> 52 急殺
        isUp = false;
      } else {
        y = 50;
        isUp = false;
      }
      for (let dy = -1; dy <= 1; dy++) {
        const py = Math.max(0, Math.min(height - 1, y + dy));
        const off = (py * width + x) * 4;
        data[off] = isUp ? 255 : 20;
        data[off + 1] = isUp ? 40 : 235;
        data[off + 2] = 50;
        data[off + 3] = 255;
      }
    }

    const curve = extractCurveFromImageData({ width, height, data }, 40, '我的套牢台積');
    expect(curve.samples).toHaveLength(40);
    expect(Math.max(...curve.samples)).toBeLessThanOrEqual(1);
    expect(Math.min(...curve.samples)).toBeGreaterThanOrEqual(-1);

    // 最高套牢點應落在 x=28/80 ≈ index 14 附近
    expect(curve.bagholdPeakIndex).toBeGreaterThanOrEqual(10);
    expect(curve.bagholdPeakIndex).toBeLessThanOrEqual(18);
    // 斷崖點應位於最高點之後
    expect(curve.cliffDropIndex).toBeGreaterThan(curve.bagholdPeakIndex);
    expect(curve.markers.some((m) => m.kind === 'baghold_peak')).toBe(true);
    expect(curve.markers.some((m) => m.kind === 'cliff_drop')).toBe(true);

    // URL 短字串編解碼可完整還原
    const encoded = encodeCustomChart(curve);
    expect(encoded.startsWith('v1.')).toBe(true);
    const decoded = decodeCustomChart(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.samples).toHaveLength(40);
    expect(decoded!.name).toBe('我的套牢台積');
    for (let i = 0; i < 40; i++) {
      expect(Math.abs(decoded!.samples[i] - curve.samples[i])).toBeLessThan(0.05);
    }
    expect(decodeCustomChart('invalid-data')).toBeNull();

    const slope = sampleCustomChartSlope(curve, 0.45);
    expect(Math.abs(slope)).toBeLessThanOrEqual(0.82);
  });

  it('normalizeHandDrawnCurve 應將手繪點列轉換並標準化至 [-1, +1]', () => {
    const curve = normalizeHandDrawnCurve(
      [
        { x: 0, y: 100 },
        { x: 50, y: 10 },
        { x: 100, y: 90 },
      ],
      24,
      '手繪山峰'
    );
    expect(curve.samples).toHaveLength(24);
    expect(curve.samples[curve.bagholdPeakIndex]).toBeCloseTo(1, 1);
  });
});

describe('#15 吶喊推力＆黑科技體感艙 (sensorControls.ts)', () => {
  it('應正確偵測聲控推進、破音音爆、陀螺儀傾角、震動節流與低電量融資警報', async () => {
    const mgr = new SensorControlManager({ micThreshold: 0.25, sonicBoomThreshold: 0.85 });

    const quiet = mgr.evaluateMicLevel(0.12);
    expect(quiet.thrusting).toBe(false);
    expect(quiet.sonicBoom).toBe(false);

    const shout = mgr.evaluateMicLevel(0.92);
    expect(shout.thrusting).toBe(true);
    expect(shout.sonicBoom).toBe(true);

    mgr.setMicSensitivity(1); // 輕聲模式
    expect(mgr.evaluateMicLevel(0.1).thrusting).toBe(true);

    mgr.handleOrientation(20, 0);
    expect(mgr.getSnapshot().tiltThrusting).toBe(true);
    mgr.handleOrientation(60, 0);
    expect(mgr.getSnapshot().tiltThrusting).toBe(false);

    // Mock navigator.vibrate + getBattery
    const vibrateMock = vi.fn(() => true);
    let batteryListener: (() => void) | null = null;
    const fakeBattery = {
      level: 0.14,
      charging: false,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'levelchange') batteryListener = fn;
      }),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('navigator', {
      vibrate: vibrateMock,
      getBattery: vi.fn(async () => fakeBattery),
    });

    expect(mgr.triggerEdgeVibration(0.9, 1000)).toBe(true);
    expect(mgr.triggerEdgeVibration(0.9, 1050)).toBe(false); // 冷卻節流中
    expect(mgr.triggerEdgeVibration(0.9, 1250)).toBe(true);
    expect(vibrateMock).toHaveBeenCalledTimes(2);

    const batRes = await mgr.watchBatteryMarginCall();
    expect(batRes.supported).toBe(true);
    expect(batRes.lowBatteryMarginCall).toBe(true);

    fakeBattery.level = 0.65;
    (batteryListener as (() => void) | null)?.();
    expect(mgr.getSnapshot().lowBatteryMarginCall).toBe(false);

    // 無麥克風裝置時優雅降級不拋錯
    const micRes = await mgr.enableMicMode();
    expect(micRes.ok).toBe(false);
    expect(micRes.error).toBeTruthy();

    mgr.dispose();
  });
});

describe('#16 股海總部＆火箭改裝廠 (tycoonHq.ts)', () => {
  it('應正確累計資產升級 4 階總部、領取離線股息複利、購買擺件與改裝並繪製背景', () => {
    const memStorage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => memStorage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStorage.set(k, v);
      },
      removeItem: (k: string) => {
        memStorage.delete(k);
      },
    });

    const t0 = 1_700_000_000_000;
    const store = new TycoonHqStore('test_hq_key', t0);
    expect(HQ_LEVELS).toHaveLength(4);
    expect(HQ_DECOR_CATALOG).toHaveLength(6);
    expect(ROCKET_TRAIL_CATALOG).toHaveLength(4);
    expect(ENGINE_SOUND_CATALOG).toHaveLength(4);
    expect(store.getCurrentLevel().level).toBe(0);

    // 完局進帳升級到 Lv1
    const run1 = store.recordRunEarnings(3500, 3, t0);
    expect(run1.cashEarned).toBeGreaterThan(5000);
    expect(run1.leveledUp).toBe(true);
    expect(store.getCurrentLevel().level).toBe(1);

    // 購買黃金牛並確認離線股息率提高
    const rateBefore = store.getHourlyDividendRate();
    const buyRes = store.buyDecor('golden_bull');
    expect(buyRes.ok).toBe(true);
    expect(store.getHourlyDividendRate()).toBeGreaterThan(rateBefore);

    // 模擬離線 10 小時後領取複利股息
    const t10h = t0 + 10 * 3600 * 1000;
    const pending = store.getPendingOfflineDividends(t10h);
    expect(pending.amount).toBeGreaterThan(rateBefore * 10);
    const claimed = store.claimOfflineDividends(t10h);
    expect(claimed.claimed).toBe(pending.amount);
    expect(store.getPendingOfflineDividends(t10h).amount).toBe(0);

    // 購買並裝備鈔票雨尾焰與 V8 引擎音色
    store.recordRunEarnings(20000, 0, t10h);
    expect(store.buyOrEquipTrail('cash_rain').ok).toBe(true);
    expect(store.getState().equippedTrailId).toBe('cash_rain');
    expect(store.buyOrEquipEngineSound('v8_roar').ok).toBe(true);
    expect(store.getState().equippedEngineSoundId).toBe('v8_roar');

    // 重新讀取 localStorage 驗證持久化
    const reloaded = new TycoonHqStore('test_hq_key', t10h);
    expect(reloaded.getState().equippedTrailId).toBe('cash_rain');
    expect(reloaded.getState().ownedDecorIds).toContain('golden_bull');

    // 繪製 4 種等級＋全部 6 種擺件皆零報錯且 save/restore 平衡
    const ctx = createMockContext2D();
    const allDecors = HQ_DECOR_CATALOG.map((d) => d.id);
    for (let lv = 0; lv <= 3; lv++) {
      expect(() => drawHqBackgroundAccent(ctx, lv, allDecors, 960, 540, lv * 1.3)).not.toThrow();
    }
    expect(ctx.save).toHaveBeenCalledTimes(4);
    expect(ctx.restore).toHaveBeenCalledTimes(4);
  });
});

describe('#17 真實財經對講機 (squawkBox.ts)', () => {
  it('應內建 36 條快訊、正確倒數 3 秒觸發異變指令並容錯離線拉取', async () => {
    expect(SQUAWK_NEWS_BANK).toHaveLength(36);
    expect(classifyHeadlineSentiment('Bitcoin surges to record high')).toBe('BULLISH');
    expect(classifyHeadlineSentiment('Market crash fears on inflation')).toBe('BEARISH');
    expect(classifyHeadlineSentiment('Wild whipsaw session')).toBe('WHIPSAW');

    const box = new SquawkBoxManager({
      voiceEnabled: false,
      rng: () => 0.1,
      minIntervalSec: 22,
      maxIntervalSec: 32,
      countdownSec: 3,
    });

    // 測試離線失敗時自動回退內建庫
    const failFetch = await box.fetchLiveHeadlines(async () => {
      throw new Error('offline');
    });
    expect(failFetch.usingFallback).toBe(true);

    // 推進 24 秒觸發第一條快訊
    let spawned = false;
    let mutated = false;
    for (let i = 0; i < 60; i++) {
      const tick = box.update(0.5);
      if (tick.newAlert) spawned = true;
      if (tick.mutationTriggered) {
        mutated = true;
        expect(['BULL_RUN', 'FLASH_CRASH', 'WHIPSAW', 'SQUEEZE']).toContain(
          tick.mutationTriggered.eventType
        );
      }
    }
    expect(spawned).toBe(true);
    expect(mutated).toBe(true);

    // 測試成功拉取公開即時頭條
    const okFetch = await box.fetchLiveHeadlines(async () => ({
      ok: true,
      json: async () => ({
        Data: [{ id: 1, title: 'NVDA rally hits record high on AI demand' }],
      }),
    }));
    expect(okFetch.usingFallback).toBe(false);
    expect(okFetch.loadedLive).toBe(1);
    const liveAlert = box.triggerNow();
    expect(liveAlert.isLiveFeed).toBe(true);
    expect(liveAlert.item.sentiment).toBe('BULLISH');
  });
});

describe('#18 現實大盤天象館＆平行時空對帳單 (macroWeatherReceipt.ts)', () => {
  it('應切換 4 種大盤天象並無誤繪製粒子疊層', () => {
    const weathers = [
      resolveMacroWeather(1.8, 66),
      resolveMacroWeather(-2.4, 22),
      resolveMacroWeather(0.1, 50),
      resolveMacroWeather(3.6, 88),
    ];
    expect(weathers.map((w) => w.kind)).toEqual([
      'BULL_FIREWORKS',
      'BEAR_CYBER_STORM',
      'SIDEWAYS_FOG',
      'MANIA_METEORS',
    ]);

    const daily = getDailyDefaultMacroWeather(new Date('2026-12-26T04:00:00Z'));
    expect(daily.label.length).toBeGreaterThan(0);

    const ctx = createMockContext2D();
    for (const w of weathers) {
      expect(() => drawMacroWeather(ctx, w, 1280, 720, 4.35)).not.toThrow();
    }
    expect(ctx.save).toHaveBeenCalledTimes(4);
    expect(ctx.restore).toHaveBeenCalledTimes(4);
  });

  it('應正確計算 2018 平行時空對帳單並繪製 540x880 鋸齒邊熱感應紙收據', () => {
    const receipt = computeWhatIfReceipt(2850, 215.4, 52.3, new Date('2026-12-26T05:00:00Z'));
    expect(receipt.tsmcFinalTwd).toBeGreaterThan(receipt.principalTwd);
    expect(receipt.btcFinalTwd).toBeGreaterThan(receipt.tsmcFinalTwd);
    expect(receipt.bobaCups).toBeGreaterThan(1000);
    expect(receipt.tokyoTickets).toBeGreaterThan(1);
    expect(receipt.taipeiDownPaymentRatio).toBeGreaterThan(0);

    const { canvas, ctx } = createMockCanvas();
    expect(() => renderThermalReceiptCanvas(canvas, receipt)).not.toThrow();
    expect(canvas.width).toBe(540);
    expect(canvas.height).toBe(880);
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
    expect(ctx.fillText).toHaveBeenCalled();
  });
});
