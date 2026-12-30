import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { downloadTextFile } from '../utils/patchBuilder';

interface DiffViewerProps {
  title: string;
  subtitle?: string;
  content: string;
  filename: string;
  downloadUrl?: string;
  maxHeightClass?: string;
}

export function DiffViewer({
  title,
  subtitle,
  content,
  filename,
  downloadUrl,
  maxHeightClass = 'max-h-[540px]',
}: DiffViewerProps) {
  const [copied, setCopied] = useState(false);
  const lines = content.split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="border border-slate-800 rounded-lg bg-[#0F1522] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-[#131A26]">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-100 truncate">{title}</div>
          {subtitle && (
            <div className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已複製' : '複製內容'}
          </button>
          {downloadUrl ? (
            <a
              href={downloadUrl}
              download={filename}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              下載 {filename}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => downloadTextFile(filename, content)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              下載 {filename}
            </button>
          )}
        </div>
      </div>
      <div className={`overflow-auto ${maxHeightClass} p-4 text-xs leading-relaxed font-mono`}>
        {lines.map((line, i) => {
          let cls = 'text-slate-300';
          let bg = '';
          if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git')) {
            cls = 'text-slate-100 font-semibold';
          } else if (line.startsWith('@@')) {
            cls = 'text-sky-300';
            bg = 'bg-sky-950/35';
          } else if (line.startsWith('+')) {
            cls = 'text-emerald-300';
            bg = 'bg-emerald-950/35';
          } else if (line.startsWith('-')) {
            cls = 'text-rose-300';
            bg = 'bg-rose-950/35';
          } else if (line.startsWith('#') || line.startsWith('//')) {
            cls = 'text-slate-500';
          }
          return (
            <div key={i} className={`flex px-2 -mx-2 whitespace-pre ${bg}`}>
              <span className="select-none text-slate-600 w-9 pr-3 text-right shrink-0 tabular-nums">
                {i + 1}
              </span>
              <span className={cls}>{line || ' '}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
