import type {
  AudioFileExt,
  ExportPreset,
  GroupBus,
  MasterBus,
  MeterReadings,
  MixerProject,
  MixerTrack,
  ReturnTrack,
  SidechainCell,
  TrackIcon,
  UploadedStem
} from '@/types/mixer';

const TRACK_COLORS = ['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#b388eb', '#ff9f1c', '#6ee7b7', '#f472b6'];
const TRACK_ICONS: TrackIcon[] = ['drum', 'bass', 'vox', 'keys', 'guitar', 'synth', 'mic', 'fx', 'other'];

const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

export const DEFAULT_RETURNS: ReturnTrack[] = [
  { id: 'return-reverb', name: 'A Reverb', effect: 'reverb', macro: 0.4, volume: 0.8, enabled: true },
  { id: 'return-delay', name: 'B Delay', effect: 'delay', macro: 0.35, volume: 0.72, enabled: true },
  { id: 'return-saturation', name: 'C Saturation', effect: 'saturation', macro: 0.22, volume: 0.66, enabled: true }
];

export const DEFAULT_MASTER: MasterBus = {
  volume: 0.9,
  limiterEnabled: true,
  loudnessTarget: '-14 LUFS'
};

export const DEFAULT_EXPORT_PRESETS: ExportPreset[] = [
  { id: 'stems', name: 'Full Stems', description: 'All uploaded stems with processing metadata.', selected: true },
  { id: 'instrumental', name: 'Instrumental', description: 'Vocal tracks muted in export render recipe.', selected: false },
  { id: 'acapella', name: 'Acapella', description: 'Only vocal tracks enabled.', selected: false },
  { id: 'tv-mix', name: 'TV Mix', description: 'Lead vocals ducked for broadcast.', selected: false }
];

export const parseStemExtension = (name: string): AudioFileExt => {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'wav' || ext === 'aiff' || ext === 'mp3') return ext;
  return 'wav';
};

const nameFromFile = (fileName: string): string => fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

export const buildTracksFromStems = (stems: UploadedStem[], returns: ReturnTrack[]): MixerTrack[] => {
  return stems.map((stem, index) => {
    const sends = Object.fromEntries(returns.map((ret) => [ret.id, 0.2]));
    const sendAutomation = Object.fromEntries(returns.map((ret) => [ret.id, []]));
    return {
      id: uid('track'),
      name: nameFromFile(stem.fileName) || `Track ${index + 1}`,
      color: TRACK_COLORS[index % TRACK_COLORS.length],
      icon: TRACK_ICONS[index % TRACK_ICONS.length],
      volume: 0.8,
      pan: 0,
      stereoWidth: 1,
      mute: false,
      solo: false,
      arm: false,
      clipGainDb: 0,
      phaseInvert: false,
      filter: {
        hpHz: 20,
        lpHz: 20000
      },
      eq: {
        lowGainDb: 0,
        midGainDb: 0,
        highGainDb: 0
      },
      sends,
      alignment: {
        offsetMs: 0,
        warpLock: true
      },
      automation: {
        volume: [],
        sends: sendAutomation
      },
      groupId: null,
      comments: [],
      stem: {
        fileName: stem.fileName,
        extension: stem.extension,
        contentType: stem.contentType,
        sizeBytes: stem.sizeBytes,
        storagePath: stem.storagePath,
        downloadURL: stem.downloadURL,
        ...(Array.isArray(stem.waveformPeaks) ? { waveformPeaks: stem.waveformPeaks } : {}),
        ...(typeof stem.durationSec === 'number' ? { durationSec: stem.durationSec } : {})
      }
    };
  });
};

export const buildDefaultSidechain = (tracks: MixerTrack[]): SidechainCell[] => {
  return tracks.flatMap((fromTrack) =>
    tracks
      .filter((toTrack) => toTrack.id !== fromTrack.id)
      .map((toTrack) => ({ fromTrackId: fromTrack.id, toTrackId: toTrack.id, amount: 0 }))
  );
};

export const createProjectFromStems = (name: string, stems: UploadedStem[], projectId?: string): MixerProject => {
  const now = Date.now();
  const returns = [...DEFAULT_RETURNS];
  const tracks = buildTracksFromStems(stems, returns);
  const groups: GroupBus[] = [];

  return {
    id: projectId ?? uid('project'),
    name,
    stemsUploaded: stems.length,
    tracks,
    trackOrder: tracks.map((track) => track.id),
    groups,
    returns,
    master: { ...DEFAULT_MASTER },
    sidechain: buildDefaultSidechain(tracks),
    exportPresets: [...DEFAULT_EXPORT_PRESETS],
    snapshots: { A: null, B: null },
    activeSnapshotSlot: 'A',
    createdAt: now,
    updatedAt: now
  };
};

export const createEmptyGroup = (index: number): GroupBus => ({
  id: uid('group'),
  name: `Group ${index + 1}`,
  color: '#2a9d8f',
  mute: false,
  solo: false,
  volume: 0.8,
  fxAmount: 0.2,
  trackIds: []
});

export const sanitizeProject = (project: MixerProject): MixerProject => {
  const safeTrackOrder = project.trackOrder.filter((id) => project.tracks.some((track) => track.id === id));
  const anyMissing = project.tracks.filter((track) => !safeTrackOrder.includes(track.id) && !track.groupId);

  const safeGroups = project.groups.map((group) => ({
    ...group,
    trackIds: group.trackIds.filter((id) => project.tracks.some((track) => track.id === id && track.groupId === group.id))
  }));

  return {
    ...project,
    tracks: project.tracks.map((track) => ({
      ...track,
      comments: Array.isArray((track as { comments?: unknown[] }).comments) ? track.comments : []
    })),
    trackOrder: [...safeTrackOrder, ...anyMissing.map((track) => track.id)],
    groups: safeGroups,
    updatedAt: Date.now()
  };
};

export const createSimulatedMeters = (seed = 0.8): MeterReadings => {
  const peak = Math.min(1, Math.max(0.05, seed + (Math.random() - 0.5) * 0.3));
  const rms = Math.min(1, Math.max(0.03, peak - 0.12 - Math.random() * 0.06));
  const lufsShort = -24 + peak * 18;
  return {
    peak,
    rms,
    lufsShort
  };
};
