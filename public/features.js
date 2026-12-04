import { FEATURES } from './markets.js';

/** The copy for each market tool: its nav label, the question it answers, and a line of explanation. */
export const FEATURE_COPY = {
  overview: { label: 'Overview', question: 'Should I exit this size now?', text: 'One verdict and an Exit Score from 0 to 100, with every factor and its weight.' },
  capacity: { label: 'Capacity', question: 'How much can I sell in my window?', text: 'Right now, on a bad day, and on a bad day with the busiest pool gone.' },
  timing: { label: 'Timing', question: 'When should I sell?', text: 'Which UTC hours carry the volume and which to avoid, so a bot can schedule the exit.' },
  impact: { label: 'Impact', question: 'What will selling do to the price?', text: 'The realized price move per dollar sold, with a 95% bound and the Jupiter quote on the same curve.' },
  flow: { label: 'Flow', question: 'Is the crowd already leaving?', text: 'Buys against sells, large trades, a stampede detector, top traders and the holders trend.' },
  execute: { label: 'Execute', question: 'What do I get if I sell now?', text: 'A live Jupiter quote, an exit ladder around your size, and a Blink that sells one slice from your own wallet.' },
  replay: { label: 'Risk Replay', question: 'How big a position fits my loss budget?', text: 'The largest position that fits your deadline and loss budget, replayed hour by hour on real history.' },
  watch: { label: 'Exit Watch', question: 'Who tells my bot when this changes?', text: 'A watch that re-checks every five minutes and calls your signed webhook when the exit changes.' },
};

export const featureList = () => FEATURES.map((id, index) => ({ id, step: index + 1, ...FEATURE_COPY[id] }));
