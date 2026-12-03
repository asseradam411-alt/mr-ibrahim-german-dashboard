import React, { useEffect, useState } from 'react';
import { Check, Copy, CreditCard, Download, QrCode, X } from 'lucide-react';
import {
  downloadStudentIdCardPng,
  downloadStudentQrPng,
  generateQrDataUrl,
  getStudentQrValue,
} from '../lib/qr.ts';
import type { StudentRow, TeacherStampConfig } from '../lib/types.ts';
import { TeacherStampBadge } from './TeacherStampBadge.tsx';

interface StudentQrCodeDisplayProps {
  studentId: string;
  studentName: string;
  size?: number;
}

export const StudentQrCodeDisplay: React.FC<StudentQrCodeDisplayProps> = ({
  studentId,
  studentName,
  size = 180,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const normalizedId = getStudentQrValue(studentId);

  useEffect(() => {
    let active = true;
    generateQrDataUrl(normalizedId, size * 2)
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [normalizedId, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="border border-zinc-700 rounded-lg bg-zinc-950 flex items-center justify-center text-xs text-zinc-400"
      >
        Generating QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={`QR code for student ${studentName} (${normalizedId})`}
      className="border border-zinc-700 rounded-lg bg-white p-1.5 block"
    />
  );
};

interface StudentQrModalProps {
  student: StudentRow;
  stamp?: TeacherStampConfig;
  secondaryStamp?: TeacherStampConfig;
  onClose: () => void;
}

export const StudentQrModal: React.FC<StudentQrModalProps> = ({
  student,
  stamp,
  secondaryStamp,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const normalizedId = getStudentQrValue(student.studentId);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(normalizedId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDownloadCard = async () => {
    setDownloadingCard(true);
    try {
      await downloadStudentIdCardPng(student, stamp, secondaryStamp);
    } finally {
      setDownloadingCard(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-qr-modal-title"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md overflow-hidden">
        <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-4 h-4 text-[#FFCE00]" aria-hidden="true" />
            <h2
              id="student-qr-modal-title"
              className="text-base font-bold text-zinc-50"
            >
              Student ID QR Code
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close QR code for ${student.studentName}`}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <StudentQrCodeDisplay
            studentId={student.studentId}
            studentName={student.studentName}
            size={200}
          />

          {((stamp && stamp.enabled) || (secondaryStamp && secondaryStamp.enabled)) && (
            <div className="flex items-center justify-center gap-4 pt-1 flex-wrap">
              {stamp && stamp.enabled && (
                <TeacherStampBadge stamp={stamp} size={74} onDarkBackground />
              )}
              {secondaryStamp && secondaryStamp.enabled && (
                <TeacherStampBadge
                  stamp={secondaryStamp}
                  size={72}
                  onDarkBackground
                />
              )}
            </div>
          )}

          <div className="space-y-1">
            <p className="text-base font-bold text-zinc-50">{student.studentName}</p>
            <p className="text-xs text-zinc-400">
              <span className="font-mono font-semibold text-[#FFCE00] tabular-nums">
                {normalizedId}
              </span>{' '}
              <span aria-hidden="true">·</span> {student.studentLevel}
            </p>
            <p className="text-xs text-zinc-400">
              Guardian: {student.parentName} ·{' '}
              <span className="font-mono tabular-nums">{student.parentPhone}</span>
            </p>
          </div>

          <div className="w-full pt-3 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => downloadStudentQrPng(student.studentId, student.studentName)}
              className="py-2 px-3 rounded-lg text-xs font-semibold bg-zinc-950 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download QR (.png)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={downloadingCard}
              className="py-2 px-3 rounded-lg text-xs font-semibold bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{downloadingCard ? 'Preparing...' : 'Download ID Card'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyId}
            className="text-xs font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-400">Copied {normalizedId}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Student ID ({normalizedId})</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
