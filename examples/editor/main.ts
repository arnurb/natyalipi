import { sketch } from '../../src';
import { browserHost, EDITOR_COLS, EDITOR_ROWS, makeEditor } from './editor';
import { startAnalytics } from '../site/analytics';
import { type ParityInspector, mountParityInspector } from '../parity/inspector';

startAnalytics('/editor', 'Editor');

const handle = sketch({ cols: EDITOR_COLS, rows: EDITOR_ROWS, fontSize: 14 }, makeEditor({ host: browserHost() }), document.getElementById('stage')!);

// Terminal parity panel: built the first time it opens, and idle while closed. ?parity=1 opens it.
const panel = document.getElementById('parity') as HTMLDetailsElement;
let inspector: ParityInspector | undefined;
panel.addEventListener('toggle', () => {
  if (panel.open && !inspector) {
    inspector = mountParityInspector({
      source: () => handle.g.buffer,
      cols: EDITOR_COLS,
      rows: EDITOR_ROWS,
      fontSize: 9,
      controls: document.getElementById('parity-controls')!,
      screen: document.getElementById('parity-screens')!,
      inspector: document.getElementById('parity-inspector')!,
      name: () => 'editor',
      inspectorOpen: false,
    });
  } else inspector?.setActive(panel.open);
});
if (new URLSearchParams(location.search).get('parity') === '1') panel.open = true;
