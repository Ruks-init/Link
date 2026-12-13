const FORMAT_GROUPS = [
  {
    title: 'Videos & Clips',
    extensions: 'MP4 · WebM · MOV · M4V · OGV',
    description:
      'Direct video streams save cleanly to your device with live transfer progress and optional MP3 audio extraction.',
  },
  {
    title: 'Movies & Features',
    extensions: 'MKV · AVI · 1080p / 4K MP4',
    description:
      'Large movie files over 250 MB hand off straight to your browser download stream to avoid memory overhead.',
  },
  {
    title: 'Music & Audio',
    extensions: 'MP3 · FLAC · WAV · AAC · OGG · M4A',
    description:
      'Download original lossless or compressed tracks directly, or extract 192 kbps MP3 audio from any video link.',
  },
  {
    title: 'Files & Archives',
    extensions: 'ZIP · PDF · ISO · DMG · TAR · JSON',
    description:
      'Grab documents, installers, archives, or embedded media links discovered inside public HTML pages.',
  },
];

export function FormatsGuide() {
  return (
    <section
      id="supported-formats"
      aria-label="Supported formats and capabilities"
      className="border-t border-slate-200 pt-10"
    >
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Supported Media & File Formats
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Works with direct asset URLs and public web pages containing HTML5 or OpenGraph media.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {FORMAT_GROUPS.map((group) => (
          <div
            key={group.title}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <h3 className="text-sm font-semibold text-slate-900">{group.title}</h3>
            <p className="mt-1 font-mono text-xs text-blue-700">{group.extensions}</p>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              {group.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
