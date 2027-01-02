/* GP SERIE STUDIO - datos de concepto visual.
 * Los modelos y parámetros de este archivo son de demostración; los datos reales se leen del pedal y el catálogo de modelos está en real-catalog.js.
 * Las imágenes de efectos y dispositivos son arte propio de GP SERIE STUDIO (Clean Rig).
 */
(function () {
  'use strict';

  const effectTypes = {
    NR: {
      label: 'NR',
      color: '#98a6b5',
      models: {
        gate1: { name: 'Gate 1', image: 'assets/effects/nr-gate1.png' }
      },
      params: [
        { key: 'thresh', label: 'THRESH', min: 0, max: 100, step: 1, value: 38 },
        { key: 'decay', label: 'DECAY', min: 0, max: 100, step: 1, value: 28 },
        { key: 'release', label: 'RELEASE', min: 0, max: 100, step: 1, value: 32 }
      ]
    },
    PRE: {
      label: 'PRE',
      color: '#f0c64e',
      models: {
        bBoost: { name: 'B-Boost', image: 'assets/effects/pre-bboost.png' }
      },
      params: [
        { key: 'gain', label: 'GAIN', min: 0, max: 100, step: 1, value: 56 },
        { key: 'tone', label: 'TONE', min: 0, max: 100, step: 1, value: 54 },
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 70 },
        { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, value: 100 }
      ]
    },
    WAH: {
      label: 'WAH',
      color: '#f29b5b',
      models: {
        bWah: { name: 'B-Wah', image: 'assets/effects/wah-bwah.png' }
      },
      params: [
        { key: 'pedal', label: 'PEDAL', min: 0, max: 100, step: 1, value: 35 },
        { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, value: 45 },
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 75 }
      ]
    },
    DST: {
      label: 'DST',
      color: '#ff6b58',
      models: {
        bluesOd: { name: 'Blues OD', image: 'assets/effects/dst-bluesod.png' },
        chief: { name: 'Chief', image: 'assets/effects/dst-chief.png' }
      },
      params: [
        { key: 'drive', label: 'DRIVE', min: 0, max: 100, step: 1, value: 44 },
        { key: 'tone', label: 'TONE', min: 0, max: 100, step: 1, value: 58 },
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 65 },
        { key: 'bias', label: 'BIAS', min: 0, max: 100, step: 1, value: 50 }
      ]
    },
    AMP: {
      label: 'AMP',
      color: '#ffb64c',
      models: {
        silverTwin: { name: 'Silver Twin', image: 'assets/effects/amp-silvertwin.png' },
        flagman1: { name: 'Flagman+ 1', image: 'assets/effects/amp-flagman1.png' },
        tweedy: { name: 'Tweedy', image: 'assets/effects/amp-tweedy.png' }
      },
      params: [
        { key: 'gain', label: 'GAIN', min: 0, max: 100, step: 1, value: 52 },
        { key: 'bass', label: 'BASS', min: 0, max: 100, step: 1, value: 48 },
        { key: 'mid', label: 'MID', min: 0, max: 100, step: 1, value: 52 },
        { key: 'treble', label: 'TREBLE', min: 0, max: 100, step: 1, value: 56 }
      ]
    },
    CAB: {
      label: 'CAB',
      color: '#c9a36a',
      models: {
        ac: { name: 'AC', image: 'assets/effects/cab-ac.png' },
        ampg2x12: { name: 'AMPG 2x12', image: 'assets/effects/cab-ampg2x12.png' }
      },
      params: [
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 68 },
        { key: 'lowCut', label: 'LOW CUT', min: 20, max: 500, step: 1, value: 90, unit: ' Hz' },
        { key: 'highCut', label: 'HIGH CUT', min: 1000, max: 12000, step: 100, value: 6000, unit: ' Hz' },
        { key: 'mic', label: 'MIC', min: 0, max: 100, step: 1, value: 50 }
      ]
    },
    EQ: {
      label: 'EQ',
      color: '#83d17a',
      models: {
        guitarEq1: { name: 'Guitar EQ 1', image: 'assets/effects/eq-guitareq1.png' }
      },
      params: [
        { key: 'low', label: 'LOW', min: 0, max: 100, step: 1, value: 50 },
        { key: 'mid', label: 'MID', min: 0, max: 100, step: 1, value: 52 },
        { key: 'high', label: 'HIGH', min: 0, max: 100, step: 1, value: 54 },
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 60 }
      ]
    },
    MOD: {
      label: 'MOD',
      color: '#bf98ff',
      models: {
        bChorus: { name: 'B-Chorus', image: 'assets/effects/mod-bchorus.png' }
      },
      params: [
        { key: 'rate', label: 'RATE', min: 0, max: 100, step: 1, value: 32 },
        { key: 'depth', label: 'DEPTH', min: 0, max: 100, step: 1, value: 42 },
        { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, value: 38 },
        { key: 'tone', label: 'TONE', min: 0, max: 100, step: 1, value: 52 }
      ]
    },
    DLY: {
      label: 'DLY',
      color: '#65d7ff',
      models: {
        digitalDelayS: { name: 'Digital Delay S', image: 'assets/effects/dly-digitaldelays.png' },
        pingPong: { name: 'Ping Pong', image: 'assets/effects/dly-pingpong.png' }
      },
      params: [
        { key: 'time', label: 'TIME', min: 40, max: 1200, step: 10, value: 420, unit: ' ms' },
        { key: 'feedback', label: 'FEEDBACK', min: 0, max: 100, step: 1, value: 32 },
        { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, value: 28 },
        { key: 'tone', label: 'TONE', min: 0, max: 100, step: 1, value: 50 }
      ]
    },
    RVB: {
      label: 'RVB',
      color: '#7c8dff',
      models: {
        hall: { name: 'Hall', image: 'assets/effects/rvb-hall.png' },
        shimmer: { name: 'Shimmer', image: 'assets/effects/rvb-shimmer.png' }
      },
      params: [
        { key: 'decay', label: 'DECAY', min: 0, max: 100, step: 1, value: 38 },
        { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, value: 26 },
        { key: 'damp', label: 'DAMP', min: 0, max: 100, step: 1, value: 42 },
        { key: 'preDelay', label: 'PRE-DLY', min: 0, max: 200, step: 5, value: 20, unit: ' ms' }
      ]
    },
    N2S: {
      label: 'N→S',
      color: '#d8d8d8',
      models: {
        n2s: { name: 'N→S', image: 'assets/effects/n2s.png' }
      },
      params: [
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 50 },
        { key: 'send', label: 'SEND', min: 0, max: 100, step: 1, value: 40 },
        { key: 'return', label: 'RETURN', min: 0, max: 100, step: 1, value: 45 }
      ]
    },
    VOL: {
      label: 'VOL',
      color: '#f4f0e6',
      models: {
        volume: { name: 'Volume', image: 'assets/effects/vol-volume.png' }
      },
      params: [
        { key: 'level', label: 'LEVEL', min: 0, max: 100, step: 1, value: 80 }
      ]
    }
  };

  const devices = {
    gp5: {
      id: 'gp5',
      name: 'GP-5',
      kicker: 'COMPACT MODELER',
      image: 'assets/devices/gp-5.png',
      patchCount: 100,
      patchDigits: 2,
      specs: ['100 presets', '10 bloques', '.prst 507 B'],
      blocks: [
        { type: 'NR', model: 'gate1' },
        { type: 'PRE', model: 'bBoost' },
        { type: 'DST', model: 'bluesOd' },
        { type: 'AMP', model: 'silverTwin' },
        { type: 'CAB', model: 'ac' },
        { type: 'EQ', model: 'guitarEq1' },
        { type: 'MOD', model: 'bChorus' },
        { type: 'DLY', model: 'digitalDelayS' },
        { type: 'RVB', model: 'hall' },
        { type: 'N2S', model: 'n2s' }
      ],
      baseNames: [
        'Great Pedal', 'Neo Soul', 'Star Night', 'Power Lead', 'Clean Dream',
        'Hard Rock', 'Funk Machine', 'Warm Clean', 'Ambient Wash', 'Solo Flight'
      ]
    },
    gp180: {
      id: 'gp180',
      name: 'GP-180',
      kicker: 'HD MODELING TECH II',
      image: 'assets/devices/gp-180.png',
      patchCount: 200,
      patchDigits: 3,
      specs: ['200 presets', '12 bloques', '.prst 1.128 B'],
      blocks: [
        { type: 'NR', model: 'gate1' },
        { type: 'PRE', model: 'bBoost' },
        { type: 'WAH', model: 'bWah' },
        { type: 'DST', model: 'bluesOd' },
        { type: 'AMP', model: 'tweedy' },
        { type: 'CAB', model: 'ac' },
        { type: 'EQ', model: 'guitarEq1' },
        { type: 'MOD', model: 'bChorus' },
        { type: 'DLY', model: 'digitalDelayS' },
        { type: 'RVB', model: 'hall' },
        { type: 'N2S', model: 'n2s' },
        { type: 'VOL', model: 'volume' }
      ],
      baseNames: [
        'New Gen.', 'Tweedy OD', 'Blues in Motion', 'Neon Room', 'Wide Horizon',
        'Night Drive', 'Velvet Clean', 'Southern Echo', 'Liquid Lead', 'Honey Bloom'
      ]
    }
  };

  window.GP_STUDIO_DATA = {
    version: '1.8.0',
    author: 'Hno. Sistem',
    effectTypes: effectTypes,
    devices: devices
  };
})();
