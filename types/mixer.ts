export type AudioFileExt = 'wav' | 'aiff' | 'mp3';

export type TrackIcon = 'mic' | 'drum' | 'bass' | 'keys' | 'guitar' | 'synth' | 'fx' | 'vox' | 'other';

export type LoudnessTarget = '-16 LUFS' | '-14 LUFS' | '-12 LUFS' | '-10 LUFS';

export type ExportPresetId = 'stems' | 'instrumental' | 'acapella' | 'tv-mix';

export type ReturnEffect = 'reverb' | 'delay' | 'saturation';

export type SnapshotSlot = 'A' | 'B';

export type MeterReadings = {
  peak: number;
  rms: number;
  lufsShort: number;
};

export type AutomationPoint = {
  id: string;
  timeMs: number;
  value: number;
};

export type TrackAutomation = {
  volume: AutomationPoint[];
  sends: Record<string, AutomationPoint[]>;
};

export type TrackFilter = {
  hpHz: number;
  lpHz: number;
};

export type TrackEQ = {
  lowGainDb: number;
  midGainDb: number;
  highGainDb: number;
};

export type TrackAlignment = {
  offsetMs: number;
  warpLock: boolean;
};

export type TrackStem = {
  fileName: string;
  extension: AudioFileExt;
  contentType: string;
  sizeBytes: number;
  storagePath: string;
  downloadURL: string;
  waveformPeaks?: number[];
  durationSec?: number;
};

export type TrackComment = {
  id: string;
  timeSec: number;
  text: string;
  createdAt: number;
};

export type MixerTrack = {
  id: string;
  name: string;
  color: string;
  icon: TrackIcon;
  volume: number;
  pan: number;
  stereoWidth: number;
  mute: boolean;
  solo: boolean;
  arm: boolean;
  clipGainDb: number;
  phaseInvert: boolean;
  filter: TrackFilter;
  eq: TrackEQ;
  sends: Record<string, number>;
  alignment: TrackAlignment;
  automation: TrackAutomation;
  groupId: string | null;
  comments: TrackComment[];
  stem: TrackStem;
};

export type GroupBus = {
  id: string;
  name: string;
  color: string;
  mute: boolean;
  solo: boolean;
  volume: number;
  fxAmount: number;
  trackIds: string[];
};

export type ReturnTrack = {
  id: string;
  name: string;
  effect: ReturnEffect;
  macro: number;
  volume: number;
  enabled: boolean;
};

export type MasterBus = {
  volume: number;
  limiterEnabled: boolean;
  loudnessTarget: LoudnessTarget;
};

export type SidechainCell = {
  fromTrackId: string;
  toTrackId: string;
  amount: number;
};

export type ExportPreset = {
  id: ExportPresetId;
  name: string;
  description: string;
  selected: boolean;
};

export type SnapshotState = {
  tracks: MixerTrack[];
  groups: GroupBus[];
  returns: ReturnTrack[];
  master: MasterBus;
  sidechain: SidechainCell[];
  trackOrder: string[];
};

export type MixerSnapshot = {
  id: string;
  slot: SnapshotSlot;
  savedAt: number;
  state: SnapshotState;
};

export type MixerProject = {
  id: string;
  name: string;
  stemsUploaded: number;
  tracks: MixerTrack[];
  trackOrder: string[];
  groups: GroupBus[];
  returns: ReturnTrack[];
  master: MasterBus;
  sidechain: SidechainCell[];
  exportPresets: ExportPreset[];
  snapshots: Record<SnapshotSlot, MixerSnapshot | null>;
  activeSnapshotSlot: SnapshotSlot;
  createdAt: number;
  updatedAt: number;
};

export type ProjectListItem = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

export type UploadedStem = {
  fileName: string;
  extension: AudioFileExt;
  contentType: string;
  sizeBytes: number;
  storagePath: string;
  downloadURL: string;
  waveformPeaks?: number[];
  durationSec?: number;
};
