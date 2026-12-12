"use client";

/**
 * Kartu Destinasi Wisata Berfoto (Spesifikasi 4.4) — dipakai bersama untuk:
 *   - Kartu HOVER (thumbnail 480 px, kategori, nama, 1–2 baris deskripsi singkat)
 *   - Kartu KLIK / PIN (foto penuh, deskripsi lengkap, koordinat, kredit bila ada)
 * Dilengkapi skeleton saat memuat, rasio 16:10 tetap, lazy-load, serta fallback netral
 * bila foto kosong atau gagal dimuat (tidak pernah menampilkan ikon gambar rusak).
 */

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DestinationCardProps {
  mode: "hover" | "pinned";
  title: string;
  category: string;
  description: string;
  longDescription?: string;
  color: string;
  photo?: string | null;
  thumbnail?: string | null;
  alt?: string | null;
  extra?: string | null;
  credit?: string | null;
  coordText?: string;
  dataStatus?: "asli" | "olahan" | "simulasi";
}

function DestinationPhotoFrame({
  src,
  alt,
  compact,
}: {
  src: string | null | undefined;
  alt: string;
  compact: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn(
        "relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-black/10 bg-secondary",
        compact ? "mb-1.5" : "mb-2",
      )}
    >
      {src && !failed ? (
        <>
          {!loaded ? (
            <div className="absolute inset-0 animate-pulse bg-ocean-100/80 dark:bg-ocean-800/70" />
          ) : null}
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              "size-full object-cover object-center transition-opacity duration-200",
              loaded ? "opacity-100" : "opacity-0",
            )}
          />
        </>
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground/75">
          <ImageOff className={compact ? "size-4" : "size-5"} />
          <span className="text-[10px]">Foto belum tersedia</span>
        </div>
      )}
    </div>
  );
}

export function DestinationCardContent({
  mode,
  title,
  category,
  description,
  longDescription,
  color,
  photo,
  thumbnail,
  alt,
  extra,
  credit,
  coordText,
  dataStatus = "asli",
}: DestinationCardProps) {
  const isHover = mode === "hover";
  const imgSrc = isHover ? (thumbnail ?? photo) : (photo ?? thumbnail);
  const badgeText =
    dataStatus === "asli" ? "Data asli" : dataStatus === "olahan" ? "Olahan" : "Simulasi";

  return (
    <div
      className={cn(
        "text-left font-sans leading-snug text-ocean-900 dark:text-ocean-50",
        isHover ? "w-[220px]" : "w-[255px]",
      )}
    >
      <DestinationPhotoFrame
        src={imgSrc}
        alt={alt || `Foto ${title}`}
        compact={isHover}
      />

      <div className="flex flex-wrap items-center justify-between gap-1">
        <span
          className="inline-block rounded-full px-2 py-0.5 text-[9.5px] font-semibold text-white"
          style={{ backgroundColor: color }}
        >
          {category}
        </span>
        <span className="rounded-full border border-ocean-500/25 bg-ocean-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-ocean-700 dark:text-ocean-200">
          {badgeText}
        </span>
      </div>

      <p className={cn("mt-1 font-bold text-ocean-950 dark:text-white", isHover ? "text-[12.5px]" : "text-[13.5px]")}>
        {title}
      </p>

      <p
        className={cn(
          "mt-0.5 text-ocean-700 dark:text-ocean-200",
          isHover ? "line-clamp-2 text-[11px]" : "text-[11.5px] leading-relaxed",
        )}
      >
        {isHover ? description : (longDescription || description)}
      </p>

      {isHover ? (
        <p className="mt-1.5 text-[10px] font-medium text-ocean-500 dark:text-ocean-300">
          Klik penanda untuk foto penuh &amp; detail
        </p>
      ) : (
        <>
          {extra ? <p className="mt-1 text-[10.5px] text-ocean-600 dark:text-ocean-300">{extra}</p> : null}
          {credit ? (
            <p className="mt-1 text-[10px] italic text-muted-foreground">Kredit foto: {credit}</p>
          ) : null}
          {coordText ? (
            <p className="mt-2 rounded bg-ocean-50 px-2 py-1 font-mono text-[10.5px] text-ocean-700 dark:bg-ocean-800/80 dark:text-ocean-100">
              {coordText}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
