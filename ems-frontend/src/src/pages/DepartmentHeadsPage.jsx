import React, { useEffect, useState } from 'react';
import { Users, ShieldCheck, Mail, Phone, Building2, Plus, X, CheckSquare, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const DEFAULT_HEAD_MAP = {
  'sales and marketing': 'P.GANGA',
  'market and account': 'P.GANGA',
  'coi (center of information)': 'S Raja & Gokulnath R D',
  coi: 'S Raja & Gokulnath R D',
  'software development': 'Sankarganesh Rathinavel',
  it: 'Sankarganesh Rathinavel'
};

const DEFAULT_TEAM_LEADER_MAP = {
  'coi (center of information)': 'Srimathi Ravichandran & Gayathri.P',
  coi: 'Srimathi Ravichandran & Gayathri.P',
  'sales and marketing': 'Deepak K',
  'market and account': 'Deepak K',
  marketing: 'Deepak K'
};

const COI_BRANCHES = [
  {
    name: 'Training & Implementation',
    effectiveFrom: '',
    headName: '',
    headEmpId: '',
    leaderRole: 'Team Leader',
    leaderName: 'Srimathi Ravichandran',
    leaderEmpId: 'TSMG016',
    members: [{ name: 'Chandru S M', empId: 'TSMG032' }]
  },
  {
    name: 'Placement, Internship & Hackathon',
    effectiveFrom: 'From Jan 1, 2027',
    headName: 'Sankarganesh Rathinavel',
    headEmpId: 'TSMG001',
    leaderRole: 'Team Leader',
    leaderName: 'Gayathri.P',
    leaderEmpId: 'TSMG031',
    members: [{ name: 'BAALASURIYAA T.R.S', empId: 'TSMG033' }]
  }
];

const isCoiDeptName = (name = '') => {
  const n = String(name).trim().toLowerCase();
  return n === 'coi' || n.includes('center of information') || n.startsWith('coi ');
};

const norm = (s = '') => String(s).trim().toLowerCase();
const isActiveStaff = (e) => {
  const st = norm(e.status);
  return st !== 'relieved' && st !== 'inactive' && st !== 'terminated' && e.isActive !== false;
};

export default function DepartmentHeadsPage() {
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedHeadName, setSelectedHeadName] = useState('');
  const [saving, setSaving] = useState(false);
  const [viewDeptMembers, setViewDeptMembers] = useState(null);
  const [teamLeaderInput, setTeamLeaderInput] = useState('');
  const [savingLeader, setSavingLeader] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [deptRes, empRes, taskRes] = await Promise.all([
        api.get('/departments'),
        api.get('/employees').catch(() => ({ data: [] })),
        api.get('/tasks').catch(() => ({ data: [] }))
      ]);
      const deptList = deptRes.data?.data || deptRes.data || [];
      const empList = empRes.data?.data || empRes.data || [];
      const taskList = taskRes.data?.data || taskRes.data || [];
      setDepartments(Array.isArray(deptList) ? deptList : []);
      setEmployees(Array.isArray(empList) ? empList.filter(isActiveStaff) : []);
      setTasks(Array.isArray(taskList) ? taskList : []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load department heads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAssignHead = async (e) => {
    e.preventDefault();
    if (!selectedDeptId || !selectedHeadName) {
      toast.error('Please select both department and employee');
      return;
    }
    try {
      setSaving(true);
      await api.put(`/departments/${selectedDeptId}`, { head: selectedHeadName });
      toast.success('Department head assigned');
      setShowAddModal(false);
      setSelectedDeptId('');
      setSelectedHeadName('');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to assign head');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTeamLeader = async () => {
    if (!viewDeptMembers?.dept?._id || !teamLeaderInput) return;
    try {
      setSavingLeader(true);
      await api.put(`/departments/${viewDeptMembers.dept._id}`, { teamLeader: teamLeaderInput });
      toast.success('Team Leader updated');
      setViewDeptMembers((prev) => ({
        ...prev,
        dept: { ...prev.dept, teamLeader: teamLeaderInput }
      }));
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update Team Leader');
    } finally {
      setSavingLeader(false);
    }
  };

  const backendOrigin = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');

  const assignedDepartments = departments.filter((dept) => {
    const headName = dept.head || DEFAULT_HEAD_MAP[norm(dept.name)];
    return Boolean(headName && headName.trim());
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border-2 border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-red-600" />
            Department Heads
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Assigned Team Heads, Team Leaders, active members, and team tasks.
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-xl transition"
        >
          <Plus className="w-4 h-4" />
          Add / Assign Head
        </button>
      </div>

      {loading ? (
        <div className="bg-white p-8 rounded-2xl border-2 border-slate-200 text-center text-gray-500 text-sm">
          Loading department heads...
        </div>
      ) : assignedDepartments.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border-2 border-slate-200 text-center text-gray-500 text-sm">
          No department heads assigned yet. Click <strong>Add / Assign Head</strong> to assign one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {assignedDepartments.map((dept) => {
            const headName = dept.head || DEFAULT_HEAD_MAP[norm(dept.name)];
            const teamLeaderName = dept.teamLeader || DEFAULT_TEAM_LEADER_MAP[norm(dept.name)] || '';
            const headEmp = employees.find((e) => norm(e.name) === norm(headName));
            const teamMembers = employees.filter((e) => norm(e.department) === norm(dept.name));
            const deptTasks = tasks.filter(
              (t) => norm(t.department) === norm(dept.name) || norm(t.assignedTo?.department) === norm(dept.name)
            );
            const rawPhoto = headEmp?.profilePhoto || headEmp?.photo || headEmp?.avatar || '';
            const photoUrl = rawPhoto
              ? rawPhoto.startsWith('http') || rawPhoto.startsWith('data:')
                ? rawPhoto
                : `${backendOrigin}${rawPhoto}`
              : null;

            return (
              <div
                key={dept._id}
                onClick={() => {
                  setTeamLeaderInput(teamLeaderName);
                  setViewDeptMembers({ dept, headName, teamLeaderName, teamMembers, deptTasks });
                }}
                className="bg-white p-5 rounded-2xl border-2 border-slate-200 hover:border-red-400 shadow-sm space-y-4 cursor-pointer transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-600">
                      <Building2 className="w-3.5 h-3.5" />
                      Department
                    </span>
                    <h2 className="text-lg font-bold text-gray-900 mt-0.5">{dept.name}</h2>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {teamMembers.length}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 inline-flex items-center gap-1">
                      <CheckSquare className="w-3.5 h-3.5" />
                      {deptTasks.length}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={headName}
                      className="w-12 h-12 rounded-full object-cover border border-gray-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-red-600 text-white font-bold flex items-center justify-center shrink-0">
                      {headName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase text-gray-400">Team Head</div>
                    <div className="text-sm font-bold text-gray-900 truncate">{headName}</div>
                    {teamLeaderName && !isCoiDeptName(dept.name) && (
                      <div className="text-xs text-emerald-700 font-semibold truncate">
                        Team Leader: {teamLeaderName}
                      </div>
                    )}
                  </div>
                </div>

                {isCoiDeptName(dept.name) && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Branches & Leaders (2)
                    </div>
                    {COI_BRANCHES.map((b) => (
                      <div key={b.name} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="text-xs font-bold text-slate-900">{b.name}</div>
                          {b.effectiveFrom && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                              {b.effectiveFrom}
                            </span>
                          )}
                        </div>
                        {b.headName && (
                          <div className="text-[11px] text-red-700 font-bold">
                            Head: {b.headName} ({b.headEmpId})
                          </div>
                        )}
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          {b.leaderRole}: {b.leaderName} ({b.leaderEmpId})
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Member: {b.members.map((m) => `${m.name} (${m.empId})`).join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {headEmp && (
                  <div className="text-xs text-gray-500 space-y-1 pt-1">
                    {headEmp.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{headEmp.email}</span>
                      </div>
                    )}
                    {headEmp.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span>{headEmp.phone}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewDeptMembers && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl max-h-[85vh] overflow-y-auto border-2 border-slate-200">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{viewDeptMembers.dept.name}</h3>
                <p className="text-xs text-gray-500">
                  Team Head: <strong>{viewDeptMembers.headName}</strong> • {viewDeptMembers.teamMembers.length} Active Members
                </p>
              </div>
              <button onClick={() => setViewDeptMembers(null)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 flex flex-wrap items-center gap-2">
              <UserCheck className="w-4 h-4 text-red-600 shrink-0" />
              <span className="text-xs font-bold text-gray-700">Team Leader:</span>
              <select
                value={teamLeaderInput}
                onChange={(e) => setTeamLeaderInput(e.target.value)}
                className="flex-1 min-w-[180px] px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
              >
                <option value="">Select Team Leader</option>
                {viewDeptMembers.teamMembers.map((m) => (
                  <option key={m._id} value={m.name}>{m.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={savingLeader || !teamLeaderInput}
                onClick={handleSaveTeamLeader}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg disabled:opacity-50"
              >
                {savingLeader ? 'Saving...' : 'Save Leader'}
              </button>
            </div>

            {isCoiDeptName(viewDeptMembers.dept.name) && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase text-gray-500">COI Branches (2 Teams)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {COI_BRANCHES.map((b) => (
                    <div key={b.name} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="text-sm font-bold text-slate-900">{b.name}</div>
                        {b.effectiveFrom && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            {b.effectiveFrom}
                          </span>
                        )}
                      </div>
                      {b.headName && (
                        <div className="text-xs font-bold text-red-700">
                          Head: {b.headName} ({b.headEmpId})
                        </div>
                      )}
                      <div className="text-xs font-semibold text-emerald-700">
                        {b.leaderRole}: {b.leaderName} ({b.leaderEmpId})
                      </div>
                      <div className="text-xs text-slate-600">
                        Member: <span className="font-semibold text-slate-800">{b.members.map((m) => `${m.name} (${m.empId})`).join(', ')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">Active Team Members</h4>
              {viewDeptMembers.teamMembers.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-3">No active team members found.</p>
              ) : (
                <div className="space-y-2">
                  {viewDeptMembers.teamMembers.map((m) => (
                    <div key={m._id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <div className="text-sm font-bold text-gray-900">{m.name}</div>
                        <div className="text-xs text-gray-500">{m.designation || 'Team Member'}</div>
                      </div>
                      <div className="text-right text-xs text-gray-500">
                        <div>{m.email || ''}</div>
                        <div>{m.phone || ''}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">
                Assigned Team Tasks ({viewDeptMembers.deptTasks?.length || 0})
              </h4>
              {!viewDeptMembers.deptTasks?.length ? (
                <p className="text-sm text-gray-500 text-center py-3">No tasks assigned to this team yet.</p>
              ) : (
                <div className="space-y-2">
                  {viewDeptMembers.deptTasks.map((t) => (
                    <div key={t._id} className="p-3 bg-blue-50/50 rounded-xl border border-blue-200 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-gray-900 truncate">{t.title}</div>
                        <div className="text-xs text-gray-500 truncate">{t.description}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-blue-200 text-blue-700 shrink-0">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignHead}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border-2 border-slate-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Assign Department Head</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Department *</label>
              <select
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Team Head (Employee) *</label>
              <select
                value={selectedHeadName}
                onChange={(e) => setSelectedHeadName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp.name}>
                    {emp.name} {emp.designation ? `(${emp.designation})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Head'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
