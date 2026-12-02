class RiffmeshMixerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._framesSincePost = 0;
    this._peakL = 0;
    this._peakR = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output) return true;

    const chCount = output.length;
    for (let ch = 0; ch < chCount; ch++) {
      const out = output[ch];
      const inp = input && input[ch] ? input[ch] : null;
      if (!inp) {
        out.fill(0);
        continue;
      }

      let peak = 0;
      for (let i = 0; i < out.length; i++) {
        const raw = inp[i];
        // Transparent passthrough up to 0.96, gentle soft knee ceiling above
        let sample = raw;
        if (raw > 0.96) {
          sample = 0.96 + 0.039 * Math.tanh((raw - 0.96) / 0.04);
        } else if (raw < -0.96) {
          sample = -0.96 - 0.039 * Math.tanh((-raw - 0.96) / 0.04);
        }
        out[i] = sample;

        const abs = sample < 0 ? -sample : sample;
        if (abs > peak) peak = abs;
      }

      if (ch === 0 && peak > this._peakL) this._peakL = peak;
      if (ch === 1 && peak > this._peakR) this._peakR = peak;
    }

    this._framesSincePost += output[0]?.length || 128;
    if (this._framesSincePost >= 2048) {
      this.port.postMessage({
        peakL: this._peakL > 1 ? 1 : this._peakL,
        peakR: (this._peakR || this._peakL) > 1 ? 1 : this._peakR || this._peakL
      });
      this._framesSincePost = 0;
      this._peakL *= 0.65;
      this._peakR *= 0.65;
    }

    return true;
  }
}

registerProcessor('riffmesh-mixer', RiffmeshMixerProcessor);
