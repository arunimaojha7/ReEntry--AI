import { useEffect, useState } from 'react';
import { Check, Copy, Download, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';

export function ExtensionView() {
  const [files, setFiles] = useState<Array<{ name: string; content: string }>>([]);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<string>('manifest.json');
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getExtensionFiles()
      .then((res) => {
        if (!active) return;
        setFiles(res.files);
        setApiBaseUrl(res.apiBaseUrl || window.location.origin);
        if (res.files.length > 0) {
          setSelectedFile(res.files[0].name);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentFile = files.find((f) => f.name === selectedFile) ?? files[0] ?? null;

  async function handleCopy() {
    if (!currentFile) return;
    await navigator.clipboard.writeText(currentFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleCopyUrl() {
    if (!apiBaseUrl) return;
    await navigator.clipboard.writeText(apiBaseUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  return (
    <div className="space-y-8">
      {/* Download & Installation Hero Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-medium text-teal-700">Chrome Extension · Manifest V3</p>
            <h2 className="text-xl font-semibold text-slate-900">
              Install the ReEntry AI Browser Extension
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Download the ready-to-load Manifest V3 extension package pre-configured for this
              ReEntry AI backend. Open any job listing on LinkedIn Jobs, Naukri.com, or Indeed to
              view your live skill compatibility sidebar without leaving the page.
            </p>
          </div>
          <a
            href="/api/extension/download"
            download="reentry-ai-chrome-extension.zip"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Download Extension (.zip)
          </a>
        </div>

        {/* Pre-configured Live Backend URL */}
        {apiBaseUrl && (
          <div className="mt-5 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-600">
                Pre-configured Backend URL (paste this in the extension popup if updating an older install)
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-900 truncate">{apiBaseUrl}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5 text-green-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedUrl ? 'Copied URL' : 'Copy Backend URL'}
            </button>
          </div>
        )}

        {/* Step-by-Step Setup Instructions */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 md:grid-cols-4">
          {[
            {
              step: '01. Download & Unzip',
              body: 'Download the ZIP archive above and extract the reentry-ai-extension folder to your computer.',
            },
            {
              step: '02. Load Unpacked',
              body: 'Open chrome://extensions, enable Developer mode, click Load unpacked, and pick the extracted folder (or click Reload if updating).',
            },
            {
              step: '03. Activate Session',
              body: 'Open your Backend URL once in Chrome (or click Open ReEntry AI Dashboard in the popup) so Chrome shares your active session.',
            },
            {
              step: '04. Match Live Jobs',
              body: 'Visit LinkedIn Jobs, Naukri.com, or Indeed and click the ReEntry AI Match sidebar button.',
            },
          ].map((item) => (
            <div key={item.step} className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">{item.step}</p>
              <p className="text-xs leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Ethical & Architectural Safeguards */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-teal-700" />
          <h3 className="text-base font-semibold text-slate-900">
            Functional &amp; Ethical Commitments Built Into the Extension
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 md:grid-cols-2">
          <div className="space-y-2">
            <p>
              <strong className="text-slate-900">No automated applications:</strong> ReEntry AI never
              submits applications or triggers Apply buttons automatically—you always make the final decision.
            </p>
            <p>
              <strong className="text-slate-900">Respects platform terms of service:</strong> Reads only
              the visible job listing DOM on user-opened tabs when requested; performs no background scraping.
            </p>
            <p>
              <strong className="text-slate-900">Zero career-gap penalty:</strong> Scoring strictly evaluates
              technical skills, domain knowledge, projects, education, and soft skills—never employment interruptions.
            </p>
          </div>
          <div className="space-y-2">
            <p>
              <strong className="text-slate-900">Transparent skill provenance:</strong> Distinguishes
              explicitly demonstrated CV skills from transferable inferences and project-acquired skills.
            </p>
            <p>
              <strong className="text-slate-900">Respectful gap framing:</strong> Skills absent from your CV
              are labeled &ldquo;Not demonstrated&rdquo; rather than assuming you lack the capability.
            </p>
            <p>
              <strong className="text-slate-900">Database-grounded project recommendations:</strong> All
              upskilling projects come strictly from the developer-provided SQLite project catalog.
            </p>
          </div>
        </div>
      </section>

      {/* Live Source Code Inspector */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Manifest V3 Extension Source Files
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Inspect the modular content scripts, platform adapters, service worker, and popup included in the package
            </p>
          </div>
          {currentFile && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-green-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : `Copy ${currentFile.name}`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2">
          {files.map((file) => (
            <button
              key={file.name}
              type="button"
              onClick={() => setSelectedFile(file.name)}
              className={`rounded-md px-3 py-1.5 font-mono text-xs transition-colors whitespace-nowrap cursor-pointer ${
                selectedFile === file.name
                  ? 'bg-white font-medium text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {file.name}
            </button>
          ))}
        </div>

        <div className="max-h-[460px] overflow-auto bg-slate-950 p-5">
          {loading ? (
            <p className="font-mono text-xs text-slate-400">Loading extension source files...</p>
          ) : currentFile ? (
            <pre className="font-mono text-xs leading-relaxed text-slate-200 whitespace-pre">
              {currentFile.content}
            </pre>
          ) : (
            <p className="font-mono text-xs text-slate-400">No extension files found.</p>
          )}
        </div>
      </section>
    </div>
  );
}
