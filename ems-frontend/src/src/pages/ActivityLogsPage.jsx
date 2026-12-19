import React, { useEffect, useState } from 'react';
import API from '../services/api';
import { History, Search, Clock, Shield, LogIn } from 'lucide-react';

const ActivityLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const { data } = await API.get('/activity-logs');
      setLogs(data);
    } catch (err) {
      console.error('Failed to load activity logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    return (
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.performedBy.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200/60 uppercase tracking-wider inline-flex items-center gap-1.5">
              <History className="w-3 h-3 text-indigo-500" /> Audit & Tracking
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">System Audit Log</h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">Chronological stream of system activities, personnel updates, and task status changes.</p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="card-saas p-4">
        <div className="relative">
          <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search audit stream by action or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-saas w-full pl-10 text-sm"
          />
        </div>
      </div>

      {/* Activity Timeline */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-slate-900 border-t-transparent"></div>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="card-saas text-center py-16 space-y-3">
          <History className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-700">No activity logs recorded</h3>
          <p className="text-xs text-slate-500">System actions will automatically be recorded here.</p>
        </div>
      ) : (
        <div className="card-saas p-6">
          <div className="relative border-l border-slate-200 ml-4 space-y-6 py-1">
            {filteredLogs.map((log) => {
              const isAdminLogin = log.action === 'ADMIN_LOGIN';
              const isEmpLogin = log.action === 'EMPLOYEE_LOGIN';

              return (
                <div key={log._id} className="relative pl-6 group">
                  {/* Timeline Dot */}
                  <div className={`absolute -left-[5px] top-2 w-2.5 h-2.5 rounded-full ring-4 ring-white ${
                    isAdminLogin ? 'bg-[#DC2C2B]' : isEmpLogin ? 'bg-emerald-600' : 'bg-slate-900'
                  }`}></div>
                  
                  {/* Event Card */}
                  <div className={`bg-white border rounded-xl p-4 space-y-1.5 hover:border-slate-300 transition-colors shadow-2xs ${
                    isAdminLogin ? 'border-red-200/90 bg-gradient-to-r from-red-50/30 to-white' :
                    isEmpLogin ? 'border-emerald-200/80 bg-gradient-to-r from-emerald-50/20 to-white' :
                    'border-slate-200'
                  }`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div className="flex items-center gap-2">
                        {isAdminLogin ? (
                          <LogIn className="w-4 h-4 text-[#DC2C2B]" />
                        ) : isEmpLogin ? (
                          <LogIn className="w-4 h-4 text-emerald-600" />
                        ) : null}
                        <span className="text-sm font-black text-slate-900">{log.action}</span>
                        {(isAdminLogin || isEmpLogin) && (
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                            isAdminLogin ? 'bg-red-100 text-red-700 border border-red-200' : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                          }`}>
                            Auth Session
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-600 font-mono font-semibold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 font-medium leading-relaxed">{log.description}</p>
                    
                    {/* Actor Tag */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <Shield className={`w-3.5 h-3.5 ${isAdminLogin ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
                      <span className="text-xs text-slate-700 font-bold font-mono uppercase">
                        {log.performedBy}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityLogsPage;
