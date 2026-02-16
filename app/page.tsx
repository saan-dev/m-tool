'use client';

import { useEffect, useRef, useState } from 'react';
import { Mixer } from '@/components/mixer';
import { UploadDropzone } from '@/components/upload-dropzone';
import { listProjects, getProject, updateProject } from '@/lib/firestore-projects';
import { firebaseReady } from '@/lib/firebase';
import { sanitizeProject } from '@/lib/defaults';
import type { MixerProject, ProjectListItem } from '@/types/mixer';

export default function HomePage() {
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [project, setProject] = useState<MixerProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [dirty, setDirty] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    const load = async () => {
      if (!firebaseReady) {
        setError('Firebase is not configured. Add environment variables and restart the app.');
        setLoading(false);
        return;
      }

      try {
        const items = await listProjects();
        setProjects(items);
        if (items.length > 0) {
          const loaded = await getProject(items[0].id);
          if (loaded) {
            setProject(sanitizeProject(loaded));
          }
        }
      } catch (loadError) {
        const message = loadError instanceof Error ? loadError.message : 'Failed to load projects';
        setError(message);
      } finally {
        setLoading(false);
        hydrated.current = true;
      }
    };

    void load();
  }, []);

  useEffect(() => {
    if (!project || !dirty || !hydrated.current) return;

    const timer = window.setTimeout(async () => {
      try {
        setSaveStatus('saving');
        const sanitized = sanitizeProject(project);
        await updateProject(sanitized);
        setSaveStatus('saved');
        setDirty(false);
        setProjects((current) => {
          const exists = current.some((item) => item.id === sanitized.id);
          const nextItem = {
            id: sanitized.id,
            name: sanitized.name,
            createdAt: sanitized.createdAt,
            updatedAt: sanitized.updatedAt
          };
          if (!exists) return [nextItem, ...current];
          return [nextItem, ...current.filter((item) => item.id !== sanitized.id)];
        });
      } catch {
        setSaveStatus('error');
      }
    }, 700);

    return () => window.clearTimeout(timer);
  }, [project, dirty]);

  const selectProject = async (id: string) => {
    try {
      setLoading(true);
      const loaded = await getProject(id);
      if (!loaded) {
        setError('Project not found.');
        return;
      }
      setProject(sanitizeProject(loaded));
      setError(null);
    } catch {
      setError('Failed to load project.');
    } finally {
      setLoading(false);
    }
  };

  const onProjectCreated = (created: MixerProject) => {
    setProject(created);
    setProjects((current) => [
      {
        id: created.id,
        name: created.name,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt
      },
      ...current.filter((item) => item.id !== created.id)
    ]);
    setSaveStatus('saved');
    setError(null);
  };

  return (
    <main className="mx-auto min-h-screen max-w-[1700px] p-4 lg:p-6">
      <header className="ableton-panel mb-4 rounded-sm p-3 shadow-panel">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Stems-First MVP</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-100">Mixer (Next.js + Tailwind + Firebase)</h1>
        <p className="mt-1 text-sm text-slate-400">Upload already-exported stems. No DAW rendering or freeze/bounce in this app.</p>
      </header>

      <div className="grid gap-3 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-3">
          <UploadDropzone onProjectCreated={onProjectCreated} />

          <section className="ableton-panel rounded-sm p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Projects</p>
              <span className="text-[11px] text-slate-500">{projects.length}</span>
            </div>
            <div className="space-y-1">
              {projects.length === 0 ? <p className="text-sm text-slate-500">No projects yet</p> : null}
              {projects.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void selectProject(item.id)}
                  className={`w-full rounded border px-2 py-2 text-left text-xs transition ${
                    project?.id === item.id
                      ? 'border-focus bg-[#303030] text-slate-100'
                      : 'border-[#555] bg-[#242424] text-slate-300 hover:border-[#888]'
                  }`}
                >
                  <p className="font-medium">{item.name}</p>
                  <p className="text-[10px] text-slate-500">Updated {new Date(item.updatedAt).toLocaleString()}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="ableton-panel rounded-sm p-3 text-xs text-slate-400">
            <p>Status: {loading ? 'Loading...' : saveStatus}</p>
            {error ? <p className="mt-1 text-rose-300">{error}</p> : null}
          </section>
        </aside>

        <section>
          {!project && !loading ? (
            <div className="ableton-panel rounded-sm p-8 text-center text-slate-400">
              Upload stems to create your first project.
            </div>
          ) : null}
          {project ? (
            <Mixer
              project={project}
              onChange={(nextProject) => {
                setProject(nextProject);
                setDirty(true);
                setSaveStatus('idle');
              }}
            />
          ) : null}
        </section>
      </div>
    </main>
  );
}
