import { LHS_1140_B } from '../src/sim/environment.ts';
import { driveBareLand } from './land-drive.ts';

// Landing a crest of north-cut under 1.87 g, the body touches the snow once and takes 0.2% damage: the bump stops
// are as on Earth (setUpFor does not scale them).
driveBareLand(LHS_1140_B, 0.01);
