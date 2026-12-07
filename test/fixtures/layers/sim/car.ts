// Not real code: every import here breaks a rule, and test/layers.test.ts expects to be told so.
import { Scene } from 'three';
import { rules } from '../game/rules.ts';
import { grip } from './tyre';
export const scene = new Scene(), r = rules, g = grip, fs = await import('node:fs');
