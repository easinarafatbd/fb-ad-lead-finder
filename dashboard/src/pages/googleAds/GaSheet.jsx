// Google Ads plugin — the data as a spreadsheet (like a project sheet of the FB part): a project, one folder
// (keyword / website), one search, or all leads. Built fresh from the database each time; Excel download.
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Workbook } from '@fortune-sheet/react';
import '@fortune-sheet/react/dist/index.css';
import { toast } from 'sonner';
import { ArrowLeft, ChevronRight, Download, Lock, RefreshCw, Zap } from 'lucide-react';
import { api, download, qs } from '../../lib/api';
import { usePerk } from '../../components/PlanGate';
import { formatNumber } from '../../lib/utils';
import { Button, Skeleton } from '../../components/ui';
import { SheetIcon } from '../../components/FileIcons';

export default function GaSheet() {
  const [params] = useSearchParams();
  const canExcel = usePerk('excelExport');
  const [d, setD] = useState(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState('');
  const query = qs(Object.fromEntries([...params.entries()].filter(([k]) => ['project', 'keyword', 'search', 'sort'].includes(k))));

  const load = useCallback(async () => {
    const r = await api(`/google-ads/sheet?${query}`);
    // start with A1 selected — without a selection FortuneSheet's name box shows "NaN"
    setD({ ...r, sheet: { ...r.sheet, luckysheet_select_save: [{ row: [0, 0], column: [0, 0] }] } });
    setVersion((v) => v + 1);
  }, [query]);
  useEffect(() => {
    setD(null);
    load().catch((e) => toast.error(e.message));
  }, [load]);

  const refresh = async () => {
    setBusy('refresh');
    try {
      await load();
      toast.success('Latest data loaded');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  const exportXlsx = async () => {
    setBusy('export');
    try {
      await download(`/google-ads/sheet.xlsx?${query}`, `${(d?.title || 'google-ads').replace(/[^\w\- ]+/g, ' ').trim()}.xlsx`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  const project = params.get('project');
  const keyword = params.get('keyword');
  const backTo = project ? `/google-ads/projects/${project}${keyword ? `/f/${encodeURIComponent(keyword)}` : ''}` : '/google-ads/leads';

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-white/10 dark:bg-slate-900">
        <Link to={backTo} aria-label="Back" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <SheetIcon size={34} tone="green" />
        <div className="min-w-0">
          <h1 className="truncate font-display text-base font-extrabold leading-tight">{d?.title || '…'}</h1>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 truncate text-xs text-slate-500">
            <Link to="/google-ads/projects" className="hover:text-indigo-600">Google Ads</Link>
            {d?.path?.map((x) => (
              <span key={x.to} className="inline-flex items-center gap-1">
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
                <Link to={x.to} className="hover:text-indigo-600">{x.name}</Link>
              </span>
            ))}
            {keyword && (
              <>
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
                <span>{keyword}</span>
              </>
            )}
          </nav>
        </div>
        {d && (
          <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30 md:inline-flex" title="Built from the database each time you open it or press New data">
            <Zap className="h-3.5 w-3.5" /> <span>Live · {formatNumber(d.count)} rows</span>
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-xs text-slate-400 lg:inline">Edits here are not saved — download Excel to keep them</span>
          <Button size="sm" onClick={refresh} loading={busy === 'refresh'} title="Load the latest data">
            {busy !== 'refresh' && <RefreshCw className="h-3.5 w-3.5" />} <span>New data</span>
          </Button>
          <Button
            size="sm"
            variant={canExcel ? 'primary' : undefined}
            title={canExcel ? 'Download as Excel' : 'Excel export is not in your plan'}
            onClick={canExcel ? exportXlsx : () => toast.message('Excel export is not in your plan', { description: 'Upgrade in Billing — or use CSV on the Leads page.' })}
            loading={busy === 'export'}
          >
            {busy !== 'export' && (canExcel ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5 text-slate-400" />)} <span>Excel</span>
          </Button>
        </div>
      </div>
      <div className="relative flex-1 bg-white">
        {d ? (
          <Workbook key={version} data={[d.sheet]} lang="en" showFormulaBar allowEdit />
        ) : (
          <div className="space-y-2 p-6">
            {Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-8" />)}
          </div>
        )}
      </div>
    </div>
  );
}
