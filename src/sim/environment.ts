/** The physical world a stage is driven in. The simulation takes it as an input and must not assume Earth. */
export interface Environment {
  readonly id: string;
  /** Acceleration of free fall, in m/s². */
  readonly gravity: number;
  /** Density of the air, in kg/m³. */
  readonly airDensity: number;
}

/** The two values Loose Gravel has as literals. `test/reference.test.ts` holds them to the reference. */
export const EARTH: Environment = Object.freeze({ id: 'earth', gravity: 9.81, airDensity: 1.2 });
