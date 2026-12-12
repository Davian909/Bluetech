"use client";

/* Panel LAPOR MASYARAKAT — mengirim laporan warga ke database (POST /api/reports)
   agar langsung masuk ke halaman Admin untuk ditinjau & ditindaklanjuti.
   Demi privasi pelapor, daftar laporan warga lain TIDAK ditampilkan ke publik
   (hanya tanda terima laporan yang dikirim pada sesi peramban ini). */

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  MapPin,
  Megaphone,
  Paperclip,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { LaporStatus } from "@/lib/bluetech-data";
import { JENIS_LAPOR_PUBLIK } from "@/lib/bluetech-data";
import { LOKASI_LOSARI } from "@/lib/losari-data";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface TandaTerimaLaporan {
  id: string;
  code: string;
  category: string;
  location: string;
  status: LaporStatus;
  createdAt: string;
}

const STATUS_CFG: Record<LaporStatus, { label: string; cls: string; icon: React.ElementType }> = {
  diterima: { label: "Diterima (Tinjauan Admin)", cls: "bg-ocean-500/12 text-ocean-600 dark:text-ocean-200", icon: FileText },
  diproses: { label: "Diproses", cls: "bg-warning/12 text-warning", icon: Loader2 },
  selesai: { label: "Selesai", cls: "bg-reef-500/12 text-reef-600 dark:text-reef-200", icon: CheckCircle2 },
};

function StatusLapor({ status }: { status: LaporStatus }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.diterima;
  const Icon = cfg.icon;
  return (
    <span className={cn("inline-flex h-7.5 items-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-semibold", cfg.cls)}>
      <Icon className={cn("size-3.5", status === "diproses" && "animate-spin")} />
      {cfg.label}
    </span>
  );
}

function formatWaktu(iso: string): string {
  try {
    return new Date(iso).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function PublicLapor() {
  const { toast } = useToast();
  const [riwayatSesi, setRiwayatSesi] = useState<TandaTerimaLaporan[]>([]);
  const [nama, setNama] = useState("");
  const [jenis, setJenis] = useState(JENIS_LAPOR_PUBLIK[0]);
  const [lokasi, setLokasi] = useState(LOKASI_LOSARI[0]);
  const [deskripsi, setDeskripsi] = useState("");
  const [fotoNama, setFotoNama] = useState<string | null>(null);
  const [website, setWebsite] = useState(""); // Honeypot anti-spam tersembunyi
  const [mengirim, setMengirim] = useState(false);

  const submit = async () => {
    if (nama.trim().length < 2 || deskripsi.trim().length < 10) {
      toast({
        title: "Formulir belum lengkap",
        description: "Mohon isi nama pelapor (min. 2 karakter) dan uraian kondisi (min. 10 karakter).",
      });
      return;
    }
    setMengirim(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterName: nama.trim(),
          category: jenis,
          location: lokasi,
          description: deskripsi.trim(),
          photoName: fotoNama,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          title: "Gagal mengirim laporan",
          description: data?.error || "Terjadi kesalahan saat menyimpan ke server.",
        });
        return;
      }
      if (data?.item) {
        setRiwayatSesi((prev) => [data.item as TandaTerimaLaporan, ...prev]);
      }
      setNama("");
      setDeskripsi("");
      setFotoNama(null);
      setWebsite("");
      toast({
        title: "Laporan tersimpan",
        description: `Nomor laporan ${data?.item?.code ?? ""} berhasil masuk ke antrean tinjauan Admin.`,
      });
    } catch {
      toast({
        title: "Koneksi gagal",
        description: "Tidak dapat menghubungi server saat mengirim laporan.",
      });
    } finally {
      setMengirim(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.05fr]">
      {/* Formulir pengiriman laporan publik */}
      <div className="pub-card rounded-2xl p-5 md:p-6">
        <h3 className="flex items-center gap-2 text-[15.5px] font-bold text-foreground">
          <Megaphone className="size-4.5 text-reef-500" />
          Formulir Laporan Warga
        </h3>
        <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
          Laporan yang dikirim langsung tersimpan di sistem dan diteruskan ke halaman <b>Admin</b>{" "}
          untuk diverifikasi serta ditindaklanjuti.
        </p>

        <div className="mt-4 flex flex-col gap-4">
          {/* Honeypot tersembunyi untuk menyaring bot otomatis */}
          <div aria-hidden="true" className="pointer-events-none fixed -left-[9999px] opacity-0">
            <label htmlFor="lapor-website">Situs Web</label>
            <input
              id="lapor-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-foreground">Nama Pelapor</span>
            <input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              maxLength={80}
              placeholder="Contoh: Rudi (warga sekitar Losari)"
              className="pub-input h-11 rounded-xl px-3.5 text-[13.5px] outline-none"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">Jenis Kejadian</span>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value)}
                className="pub-input h-11 rounded-xl px-3 text-[13.5px] outline-none"
              >
                {JENIS_LAPOR_PUBLIK.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">Lokasi (Pantai Losari)</span>
              <select
                value={lokasi}
                onChange={(e) => setLokasi(e.target.value)}
                className="pub-input h-11 rounded-xl px-3 text-[13.5px] outline-none"
              >
                {LOKASI_LOSARI.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-foreground">Uraian Kondisi</span>
            <textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              rows={4}
              maxLength={1500}
              placeholder="Jelaskan kondisi yang ditemui di lapangan (ketinggian air, lokasi spesifik, perkiraan waktu kejadian)..."
              className="pub-input rounded-xl px-3.5 py-3 text-[13.5px] outline-none"
            />
            <span className="text-right text-[11px] text-muted-foreground">
              {deskripsi.length} / 1.500 karakter
            </span>
          </label>

          <div className="rounded-xl border border-dashed border-reef-500/40 bg-reef-500/5 p-3.5">
            <label className="flex cursor-pointer items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-reef-500/12 text-reef-600 dark:text-reef-200">
                <Paperclip className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-foreground">
                  {fotoNama ?? "Lampirkan nama foto lapangan (opsional)"}
                </span>
                <span className="block text-[11.5px] text-muted-foreground">
                  Hanya mencatat nama berkas sebagai referensi petugas (tidak mengunggah file pribadi).
                </span>
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setFotoNama(e.target.files?.[0]?.name ?? null)}
              />
            </label>
          </div>

          <Button
            type="button"
            disabled={mengirim}
            onClick={submit}
            className="pub-btn-masyarakat h-11 gap-2 rounded-xl text-[14px] font-semibold text-white"
          >
            {mengirim ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {mengirim ? "Menyimpan..." : "Kirim Laporan"}
          </Button>
        </div>
      </div>

      {/* Tanda terima sesi & perlindungan privasi pelapor */}
      <div className="pub-card flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-[15.5px] font-bold text-foreground">
            <FileText className="size-4.5 text-ocean-500" />
            Tanda Terima Laporan Anda (Sesi Ini)
          </h3>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[11.5px] font-semibold text-muted-foreground">
            {riwayatSesi.length} terkirim
          </span>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-ocean-500/25 bg-ocean-500/8 p-3.5 text-[12px] leading-relaxed text-foreground/85">
          <ShieldCheck className="mt-0.5 size-4.5 shrink-0 text-ocean-600 dark:text-ocean-300" />
          <p>
            <b>Perlindungan privasi pelapor:</b> Identitas pelapor dan detail laporan warga tidak
            ditampilkan secara terbuka ke publik. Seluruh laporan masuk tersimpan aman dan hanya
            dapat dilihat serta ditindaklanjuti oleh petugas pada halaman <b>Admin</b>.
          </p>
        </div>

        {riwayatSesi.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-secondary/25 px-5 py-10 text-center">
            <p className="text-[13.5px] font-semibold text-foreground">
              Belum ada laporan yang Anda kirim pada sesi ini
            </p>
            <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-muted-foreground">
              Setelah Anda menekan tombol <b>Kirim Laporan</b>, nomor tanda terima akan muncul di
              sini dan laporan langsung masuk ke antrean tinjauan Admin.
            </p>
          </div>
        ) : (
          <ul className="flex max-h-[380px] flex-col gap-3 overflow-y-auto pr-1">
            {riwayatSesi.map((l) => (
              <li key={l.id} className="pub-row rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13.5px] font-bold text-foreground">
                    {l.category} <span className="font-mono font-normal text-muted-foreground">· {l.code}</span>
                  </p>
                  <StatusLapor status={l.status} />
                </div>
                <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3" /> {l.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" /> {formatWaktu(l.createdAt)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
