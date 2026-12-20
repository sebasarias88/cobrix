"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Camera, ImageOff, X } from "lucide-react";
import { compressImage, imageUrl, uploadImage } from "@/lib/services";
import { cn } from "@/lib/format";
import { Spinner } from "@/components/ui/primitives";
import { toastError } from "@/components/ui/overlay";

/** A private photo: its short-lived link is requested only when it is shown. */
export function PhotoThumb({ fileKey, className, onOpen }: { fileKey: string; className?: string; onOpen?: (url: string) => void }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    imageUrl(fileKey)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
    };
  }, [fileKey]);

  const box = cn("relative flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-surface-2", className);
  if (url === undefined) return <div className={cn(box, "motion-safe:animate-pulse")} aria-busy="true" aria-label="Cargando foto" />;
  if (url === null) {
    return (
      <div className={box} title="Sin conexión o foto no disponible">
        <ImageOff className="size-5 text-faint" aria-hidden="true" />
      </div>
    );
  }
  return (
    <button type="button" className={box} onClick={() => onOpen?.(url)} aria-label="Ver foto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="size-full object-cover" />
    </button>
  );
}

/** Takes a photo with the camera (or picks one), compresses it and uploads it. */
export function AddPhotoButton({
  folder,
  onUploaded,
  label = "Agregar foto",
  className,
}: {
  folder: "clients" | "collaterals";
  onUploaded: (key: string) => void | Promise<void>;
  label?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            const blob = await compressImage(file);
            const key = await uploadImage(blob, folder);
            await onUploaded(key);
          } catch (err) {
            toastError(err);
          } finally {
            setBusy(false);
          }
        }}
      />
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => input.current?.click()}
        className={cn(
          "flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs font-semibold text-muted transition-colors hover:border-jade hover:text-text",
          className,
        )}
      >
        {busy ? <Spinner className="size-5" /> : <Camera className="size-5" aria-hidden="true" />}
        {busy ? "Subiendo…" : label}
      </button>
    </>
  );
}

/** Full-screen viewer for a photo. */
export function PhotoViewer({ url, onClose }: { url: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!url) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [url, onClose]);
  return (
    <AnimatePresence>
      {url && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Foto"
        >
          <button className="absolute top-[max(env(safe-area-inset-top),16px)] right-4 flex size-11 items-center justify-center rounded-full bg-white/10 text-white" aria-label="Cerrar">
            <X className="size-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <motion.img initial={{ scale: 0.96 }} animate={{ scale: 1 }} src={url} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
