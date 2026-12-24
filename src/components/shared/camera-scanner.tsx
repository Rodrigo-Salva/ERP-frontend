'use client';

import { Camera } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlays/dialog';

interface Detector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}
type DetectorClass = new () => Detector;

const detectorClass = () =>
  (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;

/**
 * Solo hay lector donde el navegador lo trae (Chrome en Android) y la página es segura
 * (HTTPS o localhost); en el resto, el botón no aparece.
 */
const supported = () =>
  Boolean(detectorClass()) && Boolean(navigator.mediaDevices?.getUserMedia);

export function CameraScanner({
  onCode,
  label = 'Escanear con la cámara',
}: {
  onCode: (code: string) => void;
  /** Texto del botón; en formularios apretados puede ser más corto. */
  label?: string;
}) {
  const available = useSyncExternalStore(
    () => () => {},
    supported,
    () => false,
  );
  const [open, setOpen] = useState(false);
  if (!available) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Camera aria-hidden className="size-4" /> {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Escanear código"
        description="Apunta la cámara al código de barras."
      >
        {open ? (
          <Viewfinder
            onCode={(code) => {
              setOpen(false);
              onCode(code);
            }}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function Viewfinder({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  });

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const detector = new (detectorClass()!)();
    async function look() {
      if (stopped || !video.current) return;
      // Un cuadro que no se puede leer no detiene la búsqueda.
      const [hit] = await detector.detect(video.current).catch(() => []);
      if (stopped) return;
      if (hit) found.current(hit.rawValue);
      else timer = setTimeout(() => void look(), 250);
    }
    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      // El diálogo pudo cerrarse mientras se pedía permiso.
      if (stopped || !video.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.current.srcObject = stream;
      await video.current.play();
      await look();
    }
    start().catch(() => {
      if (!stopped) setFailed(true);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return failed ? (
    <p role="alert" className="text-sm text-danger">
      No se pudo usar la cámara. Revisa que le hayas dado permiso.
    </p>
  ) : (
    <video ref={video} muted playsInline className="w-full rounded-lg" />
  );
}
