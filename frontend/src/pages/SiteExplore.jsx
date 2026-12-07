import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../utils/api.js';
import { Search, RefreshCw } from 'lucide-react';
import { useFilters } from './DashboardLayout.jsx';

const DIMENSIONS = [
  { value: 'url', label: 'Page URL' },
  { value: 'source', label: 'Source' },
  { value: 'device', label: 'Device' },
  { value: 'country', label: 'Country' },
  { value: 'type', label: 'Event type' },
];
const METRICS = [
  { value: 'count', label: 'Event count' },
  { value: 'unique_sessions', label: 'Unique sessions' },
  { value: 'unique_users', label: 'Unique users' },
];

export default function SiteExplore() {
  const { id } = useParams();
  const filters = useFilters();
  const range = filters?.dateRange ?? 7;

  const [dimension, setDimension] = useState('url');
  const [metric, setMetric] = useState('count');
  const [eventType, setEventType] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  async function run() {
    setLoading(true);
    try {
      const to = Math.floor(Date.now() / 1000);
      const from = to - range * 86400;
      const params = new URLSearchParams({ dimension, metric, from, to });
      if (eventType) params.set('eventType', eventType);
      const result = await api.get(`/analytics/${id}/query?${params}`);
      setData(result);
    } catch { setData(null); }
    setLoading(false);
  }

  useEffect(() => { run(); }, [id, range]);

  const max = data?.results?.[0]?.value || 1;

  return (
    <div className="p-6 flex-1 overflow-auto bg-trackflow-bg">
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-trackflow-text">Explore</h1>
          <p className="text-[13px] text-trackflow-text-3 mt-0.5">Build a custom dimension × metric query</p>
        </div>
      </div>

      <div className="bg-white border border-trackflow-bg-3 rounded-xl p-4 mb-5 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-trackflow-text-3 uppercase tracking-wide">Dimension</label>
          <select value={dimension} onChange={e => setDimension(e.target.value)} className="px-2.5 py-1.5 border border-trackflow-border rounded-md text-[12px] bg-white outline-none">
            {DIMENSIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-trackflow-text-3 uppercase tracking-wide">Metric</label>
          <select value={metric} onChange={e => setMetric(e.target.value)} className="px-2.5 py-1.5 border border-trackflow-border rounded-md text-[12px] bg-white outline-none">
            {METRICS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-trackflow-text-3 uppercase tracking-wide">Event type filter (optional)</label>
          <input value={eventType} onChange={e => setEventType(e.target.value)} placeholder="e.g. click" className="px-2.5 py-1.5 border border-trackflow-border rounded-md text-[12px] bg-trackflow-bg outline-none w-36 font-mono" />
        </div>
        <button onClick={run} className="flex items-center gap-1.5 px-3.5 py-1.5 bg-trackflow-accent text-white rounded-md text-xs font-medium cursor-pointer hover:bg-trackflow-accent-hover">
          <Search size={12} /> Run query
        </button>
        <button onClick={run} className="ml-auto bg-white border border-trackflow-bg-3 rounded-lg p-1.5 cursor-pointer flex items-center text-trackflow-text-2 hover:border-trackflow-border-2">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="bg-white border border-trackflow-bg-3 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-trackflow-bg-2 flex justify-between items-center">
          <h3 className="text-[11px] font-medium text-trackflow-text-2 tracking-wide uppercase">
            {DIMENSIONS.find(d => d.value === dimension)?.label} × {METRICS.find(m => m.value === metric)?.label}
          </h3>
          {data && <span className="text-[11px] text-trackflow-text-3">{data.total?.toLocaleString()} events scanned</span>}
        </div>
        {loading ? (
          <div className="p-12 text-center text-trackflow-text-3 text-sm">Loading…</div>
        ) : !data?.results?.length ? (
          <div className="p-12 text-center text-trackflow-text-3 text-sm">No data for this query</div>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-trackflow-bg">
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-trackflow-text-3 tracking-wide">{DIMENSIONS.find(d => d.value === dimension)?.label}</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-medium text-trackflow-text-3 tracking-wide">{METRICS.find(m => m.value === metric)?.label}</th>
                <th className="px-4 py-2.5 text-left text-[11px] font-medium text-trackflow-text-3 tracking-wide w-1/3"></th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((r, i) => (
                <tr key={i} className="border-t border-trackflow-bg-2 hover:bg-trackflow-bg">
                  <td className="px-4 py-2 text-[12px] text-trackflow-text font-mono truncate max-w-[300px]">{r.dimension}</td>
                  <td className="px-4 py-2 text-right font-mono text-[12px] text-trackflow-text">{r.value.toLocaleString()}</td>
                  <td className="px-4 py-2">
                    <div className="h-1.5 bg-trackflow-bg-2 rounded-full overflow-hidden">
                      <div className="h-full bg-trackflow-text rounded-full" style={{ width: `${Math.round((r.value / max) * 100)}%` }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
