// Datei ausgeben: in der APK über Capacitor (Cache-Datei + Teilen-Dialog: Drucken, Drive, Dateien …),
// im Browser als Download.
function plugin(name) {
  const cap = globalThis.Capacitor;
  return cap?.Plugins?.[name] || cap?.registerPlugin?.(name);
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function saveFile(data, name, type = 'application/json') {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  if (globalThis.Capacitor?.isNativePlatform?.()) {
    const r = await plugin('Filesystem').writeFile({ path: name, data: toBase64(bytes), directory: 'CACHE' });
    await plugin('Share').share({ title: name, files: [r.uri], dialogTitle: 'Speichern, drucken oder teilen' });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
