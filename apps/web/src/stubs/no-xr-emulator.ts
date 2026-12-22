/** Stands in for @react-three/xr's headset emulator, which Seatfirst never starts (see next.config.ts). */
class NotIncluded {
  constructor() {
    throw new Error('The XR emulator is not part of this build.');
  }
}

export { NotIncluded as DevUI, NotIncluded as SyntheticEnvironmentModule };
