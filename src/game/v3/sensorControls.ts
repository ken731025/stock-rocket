export interface SensorControlSnapshot {
  micEnabled: boolean;
  micVolume: number;
  micThreshold: number;
  micThrusting: boolean;
  sonicBoom: boolean;
  micError: string | null;

  tiltEnabled: boolean;
  tiltBeta: number;
  tiltGamma: number;
  tiltThrusting: boolean;
  tiltError: string | null;

  batterySupported: boolean;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  lowBatteryMarginCall: boolean;

  anyThrusting: boolean;
}

export interface SensorControlOptions {
  micThreshold?: number;
  sonicBoomThreshold?: number;
  /** 手機陀螺儀前後傾角門檻（度），小於此角度（向上抬起）即觸發推進 */
  tiltThrustBetaDeg?: number;
  vibrationCooldownMs?: number;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class SensorControlManager {
  private micEnabled = false;
  private micVolume = 0;
  private micThreshold: number;
  private readonly sonicBoomThreshold: number;
  private micThrusting = false;
  private sonicBoom = false;
  private micError: string | null = null;

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaStream: MediaStream | null = null;
  private micBuffer: Uint8Array<ArrayBuffer> | null = null;

  private tiltEnabled = false;
  private tiltBeta = 45;
  private tiltGamma = 0;
  private tiltThrusting = false;
  private tiltError: string | null = null;
  private readonly tiltThrustBetaDeg: number;
  private orientationListener: ((ev: DeviceOrientationEvent) => void) | null = null;

  private batterySupported = false;
  private batteryLevel: number | null = null;
  private batteryCharging: boolean | null = null;
  private lowBatteryMarginCall = false;
  private batteryRef: BatteryManagerLike | null = null;
  private batteryListener: (() => void) | null = null;

  private readonly vibrationCooldownMs: number;
  private lastVibrationMs = 0;

  constructor(options: SensorControlOptions = {}) {
    this.micThreshold = clamp(options.micThreshold ?? 0.22, 0.04, 0.75);
    this.sonicBoomThreshold = clamp(options.sonicBoomThreshold ?? 0.85, 0.5, 0.99);
    this.tiltThrustBetaDeg = options.tiltThrustBetaDeg ?? 32;
    this.vibrationCooldownMs = Math.max(40, options.vibrationCooldownMs ?? 140);
  }

  /**
   * 調整聲控靈敏度（0 = 需大聲嘶吼，1 = 辦公室輕聲吹氣模式）
   */
  public setMicSensitivity(sensitivity01: number): void {
    const s = clamp(sensitivity01, 0, 1);
    this.micThreshold = Number((0.52 - s * 0.46).toFixed(3));
  }

  public setMicThreshold(threshold: number): void {
    this.micThreshold = clamp(threshold, 0.04, 0.8);
  }

  /**
   * 啟動麥克風聲控模式（吶喊推力）
   */
  public async enableMicMode(): Promise<{ ok: boolean; error?: string }> {
    this.micError = null;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.micError = '目前瀏覽器不支援麥克風存取，已自動維持鍵盤／觸控操控。';
      return { ok: false, error: this.micError };
    }

    const AudioCtxCtor =
      typeof window !== 'undefined'
        ? window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;

    if (!AudioCtxCtor) {
      this.micError = '目前環境不支援 Web Audio API。';
      return { ok: false, error: this.micError };
    }

    try {
      this.disableMicMode();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioCtxCtor();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.35;
      source.connect(analyser);

      this.mediaStream = stream;
      this.audioCtx = ctx;
      this.analyser = analyser;
      this.micBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.micEnabled = true;
      return { ok: true };
    } catch {
      this.disableMicMode();
      this.micError = '未取得麥克風權限，請於瀏覽器允許音訊存取後再試。';
      return { ok: false, error: this.micError };
    }
  }

  public disableMicMode(): void {
    this.micEnabled = false;
    this.micVolume = 0;
    this.micThrusting = false;
    this.sonicBoom = false;

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // 忽略停止例外
        }
      }
      this.mediaStream = null;
    }

    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // 忽略關閉例外
      }
      this.audioCtx = null;
    }

    this.analyser = null;
    this.micBuffer = null;
  }

  /**
   * 讀取最新麥克風音量（0~1）並回傳推進與破音音爆狀態
   */
  public sampleMicVolume(): { volume: number; thrusting: boolean; sonicBoom: boolean } {
    if (!this.micEnabled || !this.analyser || !this.micBuffer) {
      return { volume: 0, thrusting: false, sonicBoom: false };
    }

    this.analyser.getByteTimeDomainData(this.micBuffer);
    let sumSq = 0;
    for (let i = 0; i < this.micBuffer.length; i++) {
      const centered = (this.micBuffer[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / this.micBuffer.length);
    // 適度增益，使一般喊叫落在 0.3~0.95 區間
    const normalized = clamp(rms * 2.6, 0, 1);
    return this.evaluateMicLevel(normalized);
  }

  /**
   * 根據標準化音量 0~1 計算推進與音爆狀態（亦方便單元測試直接驗證）
   */
  public evaluateMicLevel(volume01: number): {
    volume: number;
    thrusting: boolean;
    sonicBoom: boolean;
  } {
    const v = clamp(Number.isFinite(volume01) ? volume01 : 0, 0, 1);
    this.micVolume = v;
    this.micThrusting = v >= this.micThreshold;
    this.sonicBoom = v > this.sonicBoomThreshold;
    return {
      volume: this.micVolume,
      thrusting: this.micThrusting,
      sonicBoom: this.sonicBoom,
    };
  }

  /**
   * 啟動手機陀螺儀傾斜控盤（支援 iOS Safari 權限彈窗）
   */
  public async enableTiltMode(): Promise<{ ok: boolean; error?: string }> {
    this.tiltError = null;
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      this.tiltError = '目前裝置不支援陀螺儀感測器。';
      return { ok: false, error: this.tiltError };
    }

    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission();
        if (res !== 'granted') {
          this.tiltError = '未取得動態與方向感測器權限。';
          return { ok: false, error: this.tiltError };
        }
      } catch {
        this.tiltError = '請求陀螺儀權限失敗，請透過點擊按鈕重新啟用。';
        return { ok: false, error: this.tiltError };
      }
    }

    this.disableTiltMode();
    this.orientationListener = (ev: DeviceOrientationEvent) => {
      this.handleOrientation(ev.beta, ev.gamma);
    };
    window.addEventListener('deviceorientation', this.orientationListener);
    this.tiltEnabled = true;
    return { ok: true };
  }

  public disableTiltMode(): void {
    if (typeof window !== 'undefined' && this.orientationListener) {
      window.removeEventListener('deviceorientation', this.orientationListener);
    }
    this.orientationListener = null;
    this.tiltEnabled = false;
    this.tiltThrusting = false;
  }

  /**
   * 處理陀螺儀傾角（手機向上抬起／前傾低於門檻角度時啟動推進）
   */
  public handleOrientation(beta: number | null, gamma: number | null): void {
    const safeBeta = typeof beta === 'number' && Number.isFinite(beta) ? beta : 45;
    const safeGamma = typeof gamma === 'number' && Number.isFinite(gamma) ? gamma : 0;
    this.tiltBeta = safeBeta;
    this.tiltGamma = safeGamma;
    this.tiltThrusting = safeBeta <= this.tiltThrustBetaDeg;
  }

  /**
   * 貼邊危險區觸覺心跳震動（附節流冷卻避免過度震動）
   */
  public triggerEdgeVibration(intensity01: number, nowMs = Date.now()): boolean {
    const intensity = clamp(Number.isFinite(intensity01) ? intensity01 : 0, 0, 1);
    if (intensity < 0.15) return false;
    if (nowMs - this.lastVibrationMs < this.vibrationCooldownMs) return false;

    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return false;
    }

    const pulseMs = Math.round(18 + intensity * 52);
    try {
      const ok = navigator.vibrate(intensity > 0.78 ? [pulseMs, 30, pulseMs] : pulseMs);
      this.lastVibrationMs = nowMs;
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  /**
   * 筆電／手機低電量「⚡ 融資維持率不足警告」彩蛋監控（< 20% 觸發）
   */
  public async watchBatteryMarginCall(): Promise<{
    supported: boolean;
    level: number | null;
    lowBatteryMarginCall: boolean;
  }> {
    const nav =
      typeof navigator !== 'undefined' ? (navigator as NavigatorWithBattery) : undefined;
    if (!nav || typeof nav.getBattery !== 'function') {
      this.batterySupported = false;
      this.batteryLevel = null;
      this.batteryCharging = null;
      this.lowBatteryMarginCall = false;
      return { supported: false, level: null, lowBatteryMarginCall: false };
    }

    try {
      const battery = await nav.getBattery();
      this.cleanupBatteryListener();
      this.batteryRef = battery;
      this.batterySupported = true;

      const syncBattery = () => {
        this.batteryLevel = clamp(battery.level, 0, 1);
        this.batteryCharging = Boolean(battery.charging);
        this.lowBatteryMarginCall = this.batteryLevel < 0.2;
      };

      syncBattery();
      this.batteryListener = syncBattery;
      battery.addEventListener?.('levelchange', syncBattery);
      battery.addEventListener?.('chargingchange', syncBattery);

      return {
        supported: true,
        level: this.batteryLevel,
        lowBatteryMarginCall: this.lowBatteryMarginCall,
      };
    } catch {
      this.batterySupported = false;
      this.lowBatteryMarginCall = false;
      return { supported: false, level: null, lowBatteryMarginCall: false };
    }
  }

  public getSnapshot(): SensorControlSnapshot {
    return {
      micEnabled: this.micEnabled,
      micVolume: this.micVolume,
      micThreshold: this.micThreshold,
      micThrusting: this.micThrusting,
      sonicBoom: this.sonicBoom,
      micError: this.micError,

      tiltEnabled: this.tiltEnabled,
      tiltBeta: this.tiltBeta,
      tiltGamma: this.tiltGamma,
      tiltThrusting: this.tiltThrusting,
      tiltError: this.tiltError,

      batterySupported: this.batterySupported,
      batteryLevel: this.batteryLevel,
      batteryCharging: this.batteryCharging,
      lowBatteryMarginCall: this.lowBatteryMarginCall,

      anyThrusting:
        (this.micEnabled && this.micThrusting) || (this.tiltEnabled && this.tiltThrusting),
    };
  }

  public dispose(): void {
    this.disableMicMode();
    this.disableTiltMode();
    this.cleanupBatteryListener();
  }

  private cleanupBatteryListener(): void {
    if (this.batteryRef && this.batteryListener) {
      this.batteryRef.removeEventListener?.('levelchange', this.batteryListener);
      this.batteryRef.removeEventListener?.('chargingchange', this.batteryListener);
    }
    this.batteryRef = null;
    this.batteryListener = null;
  }
}
