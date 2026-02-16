'use client';

import { useMemo, useRef, useState } from 'react';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import { createProjectFromStems, parseStemExtension } from '@/lib/defaults';
import { createProject } from '@/lib/firestore-projects';
import { storage } from '@/lib/firebase';
import type { MixerProject, UploadedStem } from '@/types/mixer';

type UploadDropzoneProps = {
  onProjectCreated: (project: MixerProject) => void;
};

const ACCEPTED_EXTENSIONS = ['wav', 'aiff', 'mp3'];

const isAudioStem = (file: File): boolean => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  return Boolean(ext && ACCEPTED_EXTENSIONS.includes(ext));
};

const sanitizeName = (name: string) => name.replace(/[^a-zA-Z0-9_.-]/g, '_');

const buildProjectName = (files: File[]) => {
  if (!files.length) return `Mix Project ${new Date().toLocaleDateString()}`;
  if (files.length === 1) return files[0].name.replace(/\.[^/.]+$/, '');
  return `Mix Project (${files.length} stems)`;
};

const LOCAL_DEMO_STEMS = [
  {
    id: 'drums',
    fileName: 'DRUMS.wav',
    contentType: 'audio/wav'
  },
  {
    id: 'outro-lead',
    fileName: 'OUTRO LEAD-1.wav',
    contentType: 'audio/wav'
  }
] as const;

const analyzeWaveform = async (file: File): Promise<{ waveformPeaks: number[]; durationSec: number } | null> => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const context = new AudioCtx();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
    const channel = decoded.getChannelData(0);
    const bars = 180;
    const block = Math.max(1, Math.floor(channel.length / bars));
    const peaks: number[] = [];

    for (let i = 0; i < bars; i += 1) {
      const start = i * block;
      const end = Math.min(channel.length, start + block);
      let peak = 0;
      for (let j = start; j < end; j += 1) {
        const value = Math.abs(channel[j]);
        if (value > peak) peak = value;
      }
      peaks.push(peak);
    }

    await context.close();
    return { waveformPeaks: peaks, durationSec: decoded.duration };
  } catch {
    return null;
  }
};

export function UploadDropzone({ onProjectCreated }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressByFile, setProgressByFile] = useState<Record<string, number>>({});

  const progress = useMemo(() => {
    const values = Object.values(progressByFile);
    if (!values.length) return 0;
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }, [progressByFile]);

  const uploadFiles = async (files: File[]) => {
    setError(null);
    if (!files.length) {
      setError('Please select at least one stem file.');
      return;
    }
    if (!storage) {
      setError('Firebase Storage is not configured. Add NEXT_PUBLIC_FIREBASE_* environment variables.');
      return;
    }
    const activeStorage = storage;

    const invalid = files.find((file) => !isAudioStem(file));
    if (invalid) {
      setError(`Unsupported file type for "${invalid.name}". Allowed: .wav, .aiff, .mp3`);
      return;
    }

    setIsUploading(true);
    setProgressByFile({});

    try {
      const projectId = `project_${Math.random().toString(36).slice(2, 10)}`;
      const uploadedStems = await Promise.all(
        files.map(async (file) => {
          const waveform = await analyzeWaveform(file);
          return new Promise<UploadedStem>((resolve, reject) => {
            const safeName = sanitizeName(file.name);
            const path = `projects/${projectId}/stems/${Date.now()}_${safeName}`;
            const fileRef = storageRef(activeStorage, path);
            const task = uploadBytesResumable(fileRef, file, { contentType: file.type || 'audio/wav' });

            task.on(
              'state_changed',
              (snapshot) => {
                const fileProgress = snapshot.totalBytes
                  ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
                  : 0;
                setProgressByFile((current) => ({ ...current, [file.name]: fileProgress }));
              },
              (uploadError) => {
                reject(uploadError);
              },
              async () => {
                try {
                  const downloadURL = await getDownloadURL(task.snapshot.ref);
                  resolve({
                    fileName: file.name,
                    extension: parseStemExtension(file.name),
                    contentType: file.type || 'audio/wav',
                    sizeBytes: file.size,
                    storagePath: path,
                    downloadURL,
                    waveformPeaks: waveform?.waveformPeaks,
                    durationSec: waveform?.durationSec
                  });
                } catch (urlError) {
                  reject(urlError);
                }
              }
            );
          });
        })
      );

      const project = createProjectFromStems(buildProjectName(files), uploadedStems, projectId);
      onProjectCreated(project);
      void createProject(project).catch((persistError) => {
        const message = persistError instanceof Error ? persistError.message : 'Failed to save project to Firestore.';
        setError(message);
      });
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'Failed to upload stems.';
      setError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const loadLocalDemoProject = async () => {
    setError(null);
    setIsUploading(true);
    try {
      const projectId = `project_demo_${Math.random().toString(36).slice(2, 10)}`;
      const stems: UploadedStem[] = LOCAL_DEMO_STEMS.map((stem) => ({
        fileName: stem.fileName,
        extension: parseStemExtension(stem.fileName),
        contentType: stem.contentType,
        sizeBytes: 0,
        storagePath: `local-demo/${stem.id}`,
        downloadURL: `/api/dev-local-stem?id=${encodeURIComponent(stem.id)}`
      }));

      const project = createProjectFromStems('Demo Local Stems', stems, projectId);
      onProjectCreated(project);
      void createProject(project).catch((persistError) => {
        const message = persistError instanceof Error ? persistError.message : 'Failed to save demo project to Firestore.';
        setError(message);
      });
    } catch (demoError) {
      const message = demoError instanceof Error ? demoError.message : 'Failed to load local demo project.';
      setError(message);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section className="ableton-panel rounded-sm p-4 shadow-panel">
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        multiple
        accept=".wav,.aiff,.mp3,audio/wav,audio/aiff,audio/mpeg"
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          void uploadFiles(files);
        }}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const files = Array.from(event.dataTransfer.files || []);
          void uploadFiles(files);
        }}
        disabled={isUploading}
        className={`w-full rounded-sm border-2 border-dashed px-5 py-8 text-left transition ${
          isDragging
            ? 'border-focus bg-[#303030]'
            : 'border-[#666] bg-[#242424] hover:border-[#8a8a8a] hover:bg-[#2c2c2c]'
        } ${isUploading ? 'cursor-not-allowed opacity-75' : ''}`}
      >
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Stem Upload</p>
        <p className="mt-2 text-xl font-semibold text-slate-100">Drag/drop stems or click to browse</p>
        <p className="mt-2 text-sm text-slate-300">Supports multiple files: .wav, .aiff, .mp3</p>
        {isUploading ? (
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-200">Uploading stems: {progress}%</p>
          </div>
        ) : null}
      </button>

      <div className="mt-3 min-h-6 text-sm">
        {error ? <p className="text-rose-300">{error}</p> : null}
        {!error && !isUploading ? <p className="text-slate-400">Files upload to Firebase Storage, then metadata is saved to Firestore.</p> : null}
      </div>

      <button
        type="button"
        onClick={() => void loadLocalDemoProject()}
        disabled={isUploading}
        className="mt-3 w-full rounded-sm border border-[#777] bg-[#333] px-3 py-2 text-xs text-slate-100 disabled:opacity-60"
      >
        Load Demo (DRUMS + OUTRO LEAD)
      </button>
    </section>
  );
}
